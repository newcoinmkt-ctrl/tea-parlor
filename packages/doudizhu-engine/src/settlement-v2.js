/**
 * P0-02 · 斗地主倍数与结算（茶馆落地公式，doc §3.6）
 *
 *   农民i份 = 房间底分 × 叫分 × 公共倍数 × 地主加倍 × 农民i加倍   （可选 capMultiple 封顶「份倍数」）
 *   公共倍数 = 抢地主(2^n) × 明牌 × 2^(炸弹+王炸) × 春天/反春(×2)
 *   地主收/付 = Σ 农民份
 *   积分最小化：输赢不超过自己携带筹码；地主不够赔 → 按两农民应得比例分配，某农民封顶后的溢出转给另一农民；
 *               地主赢但农民不够付 → 只收农民携带（地主少收的部分不向他人补扣）。
 * 纯函数；整数筹码；结果永不产生负余额（delta ≥ -carry）。
 */

const LABEL = {
  bid: '叫分', rob: '抢地主', show: '明牌', bomb: '炸弹', rocket: '王炸', spring: '春天', antiSpring: '反春',
  landlordDouble: '地主加倍', farmerDouble: '加倍',
};

function int(n) { return Math.max(0, Math.floor(Number(n) || 0)); }
function carryOf(carry, i) {
  if (!Array.isArray(carry)) return Infinity;
  const v = carry[i];
  if (v == null || v === Infinity) return Infinity;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : Infinity;
}

/** Split `total` across weights (integers, sum exact), each capped by caps[i]; overflow goes to others. */
export function allocateCapped(total, weights, caps) {
  const n = weights.length;
  const out = Array(n).fill(0);
  let remain = int(total);
  let open = weights.map((w, i) => (w > 0 && caps[i] > 0 ? i : -1)).filter((i) => i >= 0);
  let guard = 0;
  while (remain > 0 && open.length && guard++ < 10) {
    const wsum = open.reduce((s, i) => s + weights[i], 0);
    const give = open.map((i) => Math.floor((remain * weights[i]) / wsum));
    // remainder to largest weight first (deterministic)
    let left = remain - give.reduce((a, b) => a + b, 0);
    const order = open.map((_, k) => k).sort((a, b) => weights[open[b]] - weights[open[a]] || open[a] - open[b]);
    for (const k of order) { if (left <= 0) break; give[k] += 1; left -= 1; }
    let used = 0;
    const next = [];
    open.forEach((i, k) => {
      const room = caps[i] - out[i];
      const g = Math.min(room, give[k]);
      out[i] += g;
      used += g;
      if (out[i] < caps[i]) next.push(i);
    });
    remain -= used;
    if (used === 0) break;
    open = next;
  }
  return out;
}

/**
 * @param {object} o
 * @param {number} o.landlord          landlord seat 0..2
 * @param {boolean} o.landlordWin
 * @param {number} o.roomBase          房间底分 (chips)
 * @param {number} o.bid               叫分 1..3
 * @param {number} [o.bombs]           普通炸弹个数
 * @param {number} [o.rockets]         王炸个数
 * @param {boolean} [o.spring]         地主春天
 * @param {boolean} [o.antiSpring]     农民反春
 * @param {number} [o.robCount]        抢地主次数（每次 ×2）
 * @param {number} [o.showMultiple]    明牌倍数（1 = 未明牌）
 * @param {number} [o.landlordDouble]  地主加倍系数 1|2
 * @param {number[]} [o.farmerDoubles] 每座加倍系数（只读农民位）1|2|4
 * @param {number} [o.capMultiple]     封顶倍数（0 = 不封顶）
 * @param {Array<number|null>} [o.carry] 每座携带筹码（null/Infinity = 不限）
 */
export function computeDdzSettlementV2(o) {
  const L = o.landlord;
  if (!Number.isInteger(L) || L < 0 || L > 2) throw new Error('invalid_landlord');
  const roomBase = Math.max(0, Number(o.roomBase) || 0);
  const bid = Math.min(3, Math.max(1, Math.floor(Number(o.bid) || 1)));
  const bombs = int(o.bombs);
  const rockets = int(o.rockets);
  const robCount = int(o.robCount);
  const showMultiple = Math.max(1, Math.floor(Number(o.showMultiple) || 1));
  const landlordDouble = Math.max(1, Math.floor(Number(o.landlordDouble) || 1));
  const fd = Array.isArray(o.farmerDoubles) ? o.farmerDoubles : [1, 1, 1];
  const capMultiple = int(o.capMultiple);
  const spring = !!o.spring && !!o.landlordWin;
  const antiSpring = !!o.antiSpring && !o.landlordWin;

  const items = [
    { key: 'bid', label: LABEL.bid, note: `地主叫 ${bid} 分`, mul: bid, on: true },
    { key: 'rob', label: LABEL.rob, note: robCount ? `${robCount} 次` : '', mul: 2 ** robCount, on: robCount > 0 },
    { key: 'show', label: LABEL.show, note: '', mul: showMultiple, on: showMultiple > 1 },
    { key: 'bomb', label: LABEL.bomb, note: bombs ? `${bombs} 个` : '', mul: 2 ** bombs, on: bombs > 0 },
    { key: 'rocket', label: LABEL.rocket, note: rockets ? `${rockets} 个` : '', mul: 2 ** rockets, on: rockets > 0 },
    { key: 'spring', label: LABEL.spring, note: '农民未出牌', mul: spring ? 2 : 1, on: spring },
    { key: 'antiSpring', label: LABEL.antiSpring, note: '地主只出一手', mul: antiSpring ? 2 : 1, on: antiSpring },
    { key: 'landlordDouble', label: LABEL.landlordDouble, note: '', mul: landlordDouble, on: landlordDouble > 1 },
  ];
  const publicMul = items.filter((x) => x.key !== 'bid').reduce((m, x) => m * x.mul, 1);
  const farmers = [0, 1, 2].filter((i) => i !== L);

  const shares = [0, 0, 0];
  const shareMul = [0, 0, 0];
  const capped = [false, false, false];
  for (const f of farmers) {
    const fdv = Math.max(1, Math.floor(Number(fd[f]) || 1));
    let m = bid * publicMul * fdv;
    if (capMultiple > 0 && m > capMultiple) { m = capMultiple; capped[f] = true; }
    shareMul[f] = m;
    shares[f] = Math.round(roomBase * m);
  }
  const rawDue = farmers.reduce((s, f) => s + shares[f], 0);

  const carries = [0, 1, 2].map((i) => carryOf(o.carry, i));
  const deltas = [0, 0, 0];
  const carryLimited = [false, false, false];
  if (o.landlordWin) {
    // each farmer pays min(share, carry); landlord wins ≤ own carry → scale farmer payments proportionally
    const pay = farmers.map((f) => Math.min(shares[f], carries[f]));
    farmers.forEach((f, k) => { if (pay[k] < shares[f]) carryLimited[f] = true; });
    let total = pay.reduce((a, b) => a + b, 0);
    if (total > carries[L]) {
      carryLimited[L] = true;
      const scaled = allocateCapped(carries[L], pay, pay);
      farmers.forEach((f, k) => { pay[k] = scaled[k]; });
      total = carries[L];
    }
    farmers.forEach((f, k) => { deltas[f] = -pay[k]; });
    deltas[L] = total;
  } else {
    const landlordPays = Math.min(rawDue, carries[L]);
    if (landlordPays < rawDue) carryLimited[L] = true;
    const caps = [0, 1, 2].map((i) => (i === L ? 0 : Math.min(shares[i], carries[i])));
    farmers.forEach((f) => { if (caps[f] < shares[f]) carryLimited[f] = true; });
    const weights = [0, 1, 2].map((i) => (i === L ? 0 : shares[i]));
    const got = allocateCapped(landlordPays, weights, caps);
    const paid = got.reduce((a, b) => a + b, 0);
    farmers.forEach((f) => { deltas[f] = got[f]; });
    deltas[L] = -paid;
  }
  for (let i = 0; i < 3; i++) if (Object.is(deltas[i], -0)) deltas[i] = 0;

  const fmt = (n) => Number(n).toLocaleString('en-US');
  const formulaFor = (f) => {
    const parts = [fmt(roomBase), String(bid)];
    for (const it of items) if (it.key !== 'bid' && it.on) parts.push(String(it.mul));
    const fdv = Math.max(1, Math.floor(Number(fd[f]) || 1));
    if (fdv > 1) parts.push(String(fdv));
    return `${parts.join(' × ')}${capped[f] ? `（封顶 ×${capMultiple}）` : ''}`;
  };

  return Object.freeze({
    version: 2,
    landlordIndex: L,
    winnerSide: o.landlordWin ? 'landlord' : 'farmer',
    roomBase,
    bid,
    publicMultiple: publicMul,
    items: items.map((x) => ({ ...x })),
    untriggered: items.filter((x) => !x.on).map((x) => x.label),
    farmerDoubles: [0, 1, 2].map((i) => (i === L ? 1 : Math.max(1, Math.floor(Number(fd[i]) || 1)))),
    shareMultiple: shareMul,
    shares,
    rawDue,
    capMultiple,
    multipleCapped: capped,
    carry: carries.map((c) => (c === Infinity ? null : c)),
    carryLimited,
    deltas,
    formulas: [0, 1, 2].map((i) => (i === L ? '' : formulaFor(i))),
    spring,
    antiSpring,
    bombs,
    rockets,
  });
}
