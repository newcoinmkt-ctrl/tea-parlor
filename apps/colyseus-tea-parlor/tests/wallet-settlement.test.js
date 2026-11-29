import assert from 'node:assert/strict';
import test from 'node:test';
import { createWalletService } from '../../wallet-service/src/index.js';
import { DdzTable } from '../src/ddzLogic.js';

function setup() {
  const wallet = createWalletService();
  const table = new DdzTable({ match: true });
  for (const uid of ['101', '102', '103']) {
    wallet.issuePoints({ userId: uid, amount: 100, idempotencyKey: `seed:${uid}` });
    table.occupy(uid, uid, 100);
  }
  table.forfeitScores = [10, -5, -5];
  return { table, wallet };
}

test('a server result settles once with the same round key across retries', async () => {
  const { table, wallet } = setup();
  const calls = [];
  const writer = {
    applySettlementIntent(intent, options) {
      calls.push(intent.idempotencyKey);
      if (calls.length === 1) throw new Error('temporary persistence failure');
      return wallet.applySettlementIntent(intent, options);
    },
  };
  assert.equal((await table.maybePostWallet(writer)).status, 'pending');
  assert.equal(wallet.getAccount('101').available, 100);
  assert.equal((await table.maybePostWallet(writer)).status, 'committed');
  await table.maybePostWallet(writer);
  assert.equal(calls.length, 2);
  assert.equal(calls[0], calls[1]);
  assert.equal(wallet.getAccount('101').available, 110);
  assert.equal(wallet.getAccount('102').available, 95);
});

test('AI fill is a practice result and leaves the wallet unchanged', async () => {
  const { table, wallet } = setup();
  table.seats[2].kind = 'ai';
  assert.equal((await table.maybePostWallet(wallet)).status, 'practice');
  assert.equal(wallet.getAccount('101').available, 100);
});

test('pending result survives restart and settles exactly once', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { createSettlementQueue } = await import('../src/settlement-queue.js');
  const { createPersistentWalletService } = await import('../../wallet-service/src/index.js');
  const dir = mkdtempSync(join(tmpdir(), 'tea-wallet-retry-'));
  try {
    const file = join(dir, 'pending.json');
    const ledger = join(dir, 'wallet.json');
    const first = createPersistentWalletService({ file: ledger });
    for (const uid of ['101', '102', '103']) {
      first.issuePoints({ userId: uid, amount: 100, idempotencyKey: `seed:${uid}` });
    }
    const interrupted = createSettlementQueue({
      file,
      wallet: {
        applySettlementIntent() { throw new Error('temporary ledger failure'); },
      },
    });
    const { table } = setup();
    assert.equal((await table.maybePostWallet(interrupted)).status, 'pending');
    const reopened = createPersistentWalletService({ file: ledger });
    createSettlementQueue({ file, wallet: reopened }).retryPending();
    const restarted = createPersistentWalletService({ file: ledger });
    createSettlementQueue({ file, wallet: restarted }).retryPending();
    assert.equal(restarted.getAccount('101').available, 110);
    assert.equal(restarted.queryLedger({ userId: '101', type: 'settlement' }).length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
