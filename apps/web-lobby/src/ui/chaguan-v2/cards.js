/** chaguan-ui v2 playing-card markup (port of tables/common.js cardHTML). Pure. */
const SUITS = { s: '♠', h: '♥', c: '♣', d: '♦' };
const SUIT_FROM_GLYPH = { '♠': 's', '♥': 'h', '♣': 'c', '♦': 'd' };

/** Parse a legacy card text like "K♠", "10♥", "大王", "小王" → { rank, suit }. */
export function parseCardText(t = '') {
  const s = String(t).trim();
  if (/大王|BJ/.test(s)) return { rank: 'BJ', suit: '' };
  if (/小王|SJ/.test(s)) return { rank: 'SJ', suit: '' };
  const glyph = (s.match(/[♠♥♣♦]/) || [])[0] || '';
  const rank = s.replace(/[♠♥♣♦]/g, '').trim() || '?';
  return { rank, suit: SUIT_FROM_GLYPH[glyph] || 's' };
}

export function cardHTML(rank, suit, opts = {}) {
  const w = opts.w || 58;
  const red = suit === 'h' || suit === 'd';
  const style = `--w:${w}px;${opts.style || ''}`;
  if (rank === 'BJ' || rank === 'SJ') {
    const big = rank === 'BJ';
    return `<div class="cg-card joker ${big ? 'red' : ''} ${opts.cls || ''}" style="${style}"><div class="jk">${big ? '大王' : '小王'}</div>`
      + `<svg viewBox="0 0 24 24"><path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z" fill="${big ? '#D8392B' : '#1d2438'}"/><circle cx="12" cy="12" r="2.6" fill="#fff"/></svg></div>`;
  }
  const face = ['J', 'Q', 'K'].includes(rank);
  const rk = rank === '10' ? '<div class="rk t10">10</div>' : `<div class="rk">${rank}</div>`;
  return `<div class="cg-card ${red ? 'red' : ''} ${opts.cls || ''}" style="${style}">${rk}<div class="st">${SUITS[suit] || ''}</div>`
    + `${face ? `<div class="face">${rank}</div>` : `<div class="bigst">${SUITS[suit] || ''}</div>`}</div>`;
}

export function cardFromText(t, opts) {
  const { rank, suit } = parseCardText(t);
  return cardHTML(rank, suit, opts);
}
