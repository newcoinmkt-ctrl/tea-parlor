import { readWalletSnapshot, writeWalletSnapshot } from '../../wallet-service/src/persistence.js';

// Single-process outbox. Persist the intent before touching the ledger. If the
// process stops after ledger commit, the next attempt reuses the same key.
export function createSettlementQueue({ wallet, file, logger = console }) {
  const saved = file ? readWalletSnapshot(file) : null;
  if (saved && !Array.isArray(saved.pending)) throw new Error('settlement_queue_snapshot_invalid');
  const pending = new Map((saved?.pending ?? []).map((item) => [item.intent.idempotencyKey, item]));
  const persist = () => { if (file) writeWalletSnapshot(file, { pending: [...pending.values()] }); };

  function attempt(key) {
    const item = pending.get(key);
    const result = wallet.applySettlementIntent(item.intent, { participants: item.participants });
    if (!result.ok) return result;
    pending.delete(key);
    try {
      persist();
    } catch (error) {
      pending.set(key, item);
      throw error;
    }
    return result;
  }

  return {
    getAccount: (...args) => wallet.getAccount(...args),
    applySettlementIntent(intent, { participants }) {
      const key = intent.idempotencyKey;
      if (!pending.has(key)) {
        pending.set(key, structuredClone({ intent, participants }));
        try {
          persist();
        } catch (error) {
          pending.delete(key);
          throw error;
        }
      }
      return attempt(key);
    },
    retryPending() {
      for (const key of pending.keys()) {
        try {
          const result = attempt(key);
          if (!result.ok) logger.warn('[settlement] retry pending', key, result.reason);
        } catch {
          logger.warn('[settlement] retry persistence failed', key);
        }
      }
    },
  };
}
