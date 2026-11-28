/**
 * 象棋 — table SHELL ONLY (chaguan-ui v2 xiangqi-playing skin).
 * The repo has no xiangqi rules engine; per product rule we do NOT invent one here.
 * Shows the board in the opening position, real self name/level, an AI-seat placeholder,
 * and a 「敬请期待」 ribbon. Action buttons only toast. Landscape stage is letterboxed
 * (scaled to fit), never CSS-rotated.
 */
const STAGE_W = 844;
const STAGE_H = 390;

function esc(v) { return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

export function xiangqiOpening() {
  return [
    [0, 0, 'b', '车'], [1, 0, 'b', '马'], [2, 0, 'b', '象'], [3, 0, 'b', '士'], [4, 0, 'b', '将'], [5, 0, 'b', '士'], [6, 0, 'b', '象'], [7, 0, 'b', '马'], [8, 0, 'b', '车'],
    [1, 2, 'b', '炮'], [7, 2, 'b', '炮'], [0, 3, 'b', '卒'], [2, 3, 'b', '卒'], [4, 3, 'b', '卒'], [6, 3, 'b', '卒'], [8, 3, 'b', '卒'],
    [0, 6, 'r', '兵'], [2, 6, 'r', '兵'], [4, 6, 'r', '兵'], [6, 6, 'r', '兵'], [8, 6, 'r', '兵'], [1, 7, 'r', '炮'], [7, 7, 'r', '炮'],
    [0, 9, 'r', '车'], [1, 9, 'r', '马'], [2, 9, 'r', '相'], [3, 9, 'r', '仕'], [4, 9, 'r', '帅'], [5, 9, 'r', '仕'], [6, 9, 'r', '相'], [7, 9, 'r', '马'], [8, 9, 'r', '车'],
  ];
}

export function xiangqiBoardSVG(pieces = xiangqiOpening()) {
  const X0 = 30, Y0 = 30, C = 34, W = 332, H = 366;
  const px = (i) => X0 + C * i;
  const py = (j) => Y0 + C * j;
  let s = `<defs>
 <linearGradient id="cgxqWood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F0C57A"/><stop offset=".5" stop-color="#DDA24E"/><stop offset="1" stop-color="#C98B38"/></linearGradient>
 <linearGradient id="cgxqRim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8A5424"/><stop offset="1" stop-color="#5B3414"/></linearGradient>
 <radialGradient id="cgxqPc" cx=".38" cy=".3" r=".9"><stop offset="0" stop-color="#FFF4D2"/><stop offset=".6" stop-color="#F0CF8E"/><stop offset="1" stop-color="#D9A55A"/></radialGradient>
 <pattern id="cgxqGrain" width="40" height="6" patternUnits="userSpaceOnUse"><path d="M0 3q10-2 20 0t20 0" stroke="rgba(120,70,20,.12)" fill="none"/></pattern>
</defs>
<rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="18" fill="url(#cgxqRim)"/>
<rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="18" fill="none" stroke="#F5D06A" stroke-width="2.5" opacity=".9"/>
<rect x="11" y="11" width="${W - 22}" height="${H - 22}" rx="11" fill="url(#cgxqWood)"/>
<rect x="11" y="11" width="${W - 22}" height="${H - 22}" rx="11" fill="url(#cgxqGrain)"/>`;
  const ln = 'stroke="#5A3510" stroke-width="1.6" stroke-linecap="round"';
  s += `<rect x="${px(0)}" y="${py(0)}" width="${C * 8}" height="${C * 9}" fill="none" stroke="#5A3510" stroke-width="3"/>`;
  for (let j = 1; j < 9; j++) s += `<line x1="${px(0)}" y1="${py(j)}" x2="${px(8)}" y2="${py(j)}" ${ln}/>`;
  for (let i = 1; i < 8; i++) s += `<line x1="${px(i)}" y1="${py(0)}" x2="${px(i)}" y2="${py(4)}" ${ln}/><line x1="${px(i)}" y1="${py(5)}" x2="${px(i)}" y2="${py(9)}" ${ln}/>`;
  [[3, 0, 5, 2], [5, 0, 3, 2], [3, 7, 5, 9], [5, 7, 3, 9]].forEach((d) => { s += `<line x1="${px(d[0])}" y1="${py(d[1])}" x2="${px(d[2])}" y2="${py(d[3])}" ${ln}/>`; });
  const mark = (i, j) => {
    let o = ''; const g = 4, l = 8;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([dx, dy]) => {
      if ((i === 0 && dx < 0) || (i === 8 && dx > 0)) return;
      const x = px(i) + dx * g, y = py(j) + dy * g;
      o += `<path d="M${x + dx * l} ${y}H${x}V${y + dy * l}" fill="none" stroke="#5A3510" stroke-width="1.5"/>`;
    });
    return o;
  };
  [[1, 2], [7, 2], [1, 7], [7, 7], [0, 3], [2, 3], [4, 3], [6, 3], [8, 3], [0, 6], [2, 6], [4, 6], [6, 6], [8, 6]].forEach((p) => { s += mark(p[0], p[1]); });
  const ry = (py(4) + py(5)) / 2;
  s += `<text x="${px(1.5)}" y="${ry + 8}" text-anchor="middle" class="cgxq-pc" font-size="23" fill="#7A4A1E" opacity=".85" letter-spacing="6">楚河</text>
    <text x="${px(6.5)}" y="${ry + 8}" text-anchor="middle" class="cgxq-pc" font-size="23" fill="#7A4A1E" opacity=".85" letter-spacing="6">汉界</text>
    <text x="${px(4)}" y="${ry + 6}" text-anchor="middle" class="cgxq-pc" font-size="17" fill="#7A4A1E" opacity=".28" letter-spacing="4">茶馆</text>`;
  for (const [i, j, c, t] of pieces) {
    const x = px(i), y = py(j), col = c === 'r' ? '#C8281E' : '#1d2438';
    s += `<g><ellipse cx="${x}" cy="${y + 5}" rx="16.5" ry="15.5" fill="#6B3E16"/><circle cx="${x}" cy="${y + 2.5}" r="16.5" fill="#A8702E"/>
   <circle cx="${x}" cy="${y}" r="16.5" fill="url(#cgxqPc)" stroke="#8A5424" stroke-width="1.2"/><circle cx="${x}" cy="${y}" r="13" fill="none" stroke="${col}" stroke-width="1.5"/>
   <text x="${x}" y="${y + 6.4}" text-anchor="middle" class="cgxq-pc" font-size="19" fill="${col}">${t}</text>
   <path d="M${x - 10} ${y - 9}a14 14 0 0 1 14-6" stroke="rgba(255,255,255,.7)" stroke-width="2" fill="none" stroke-linecap="round"/></g>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" aria-label="象棋棋盘（开局摆子）">${s}</svg>`;
}

const CLOCK = '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 3h6"/></svg>';

function fit(layer) {
  const stage = layer.querySelector('.cgxq-stage');
  if (!stage) return;
  const vw = layer.clientWidth || window.innerWidth;
  const vh = layer.clientHeight || window.innerHeight;
  const k = Math.min(vw / STAGE_W, vh / STAGE_H);
  stage.style.transform = `translate(-50%, -50%) scale(${k})`;
}

export function mountXiangqiShell({ asset = './public/assets/chaguan-v2/', profile = {}, avatarHTML = () => '', toast = () => {} } = {}) {
  let layer = document.getElementById('cgXiangqi');
  if (!layer) {
    layer = document.createElement('section');
    layer.id = 'cgXiangqi';
    layer.className = 'cg-xq-layer';
    layer.setAttribute('aria-label', '象棋（敬请期待）');
    document.body.appendChild(layer);
    layer.addEventListener('click', (e) => {
      const t = e.target instanceof Element ? e.target : null;
      if (!t) return;
      if (t.closest('[data-cgxq-back]')) { closeXiangqiShell(); return; }
      if (t.closest('[data-cgxq-act]')) toast('象棋对局即将上线 · 敬请期待');
    });
    window.addEventListener('resize', () => { if (!layer.hidden) fit(layer); });
  }
  const name = esc(profile.name || '茶馆');
  const lv = profile.lv ? `<span class="cgxq-lv">Lv.${esc(profile.lv)}</span>` : '';
  layer.innerHTML = `<div class="cgxq-stage">
    <img class="cgxq-bg" src="${asset}bg-xiangqi.webp" alt="">
    <div class="cgxq-veil"></div>
    <button class="cg-ibtn cgxq-back" type="button" data-cgxq-back aria-label="返回大厅"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
    <div class="cgxq-opp"><div class="cg-avt"><img src="${asset}avatar-4.webp" alt=""></div><div class="cgxq-nm"><i class="cgxq-side b">黑</i>AI 对手 <span class="cgxq-lv">待开放</span></div></div>
    <div class="cgxq-timers cgxq-timers-opp"><span class="cgxq-tm"><small>总</small>--:--</span><span class="cgxq-tm">${CLOCK}--:--</span></div>
    <div class="cgxq-gshadow" style="left:30px;top:322px;width:150px"></div>
    <img class="cgxq-char" src="${asset}char-master.webp" style="left:44px;top:100px;height:232px" alt="">
    <div class="cgxq-boardwrap"><div class="cgxq-board">${xiangqiBoardSVG()}</div></div>
    <div class="cgxq-gshadow" style="left:640px;top:236px;width:130px"></div>
    <img class="cgxq-char" src="${asset}char-spirit.webp" style="left:650px;top:62px;height:182px" alt="">
    <div class="cgxq-turn"><i></i>敬请期待</div>
    <div class="cgxq-me"><div class="cgxq-row"><div class="cg-avt">${avatarHTML(profile.name)}</div>
      <div><div class="cgxq-nm"><i class="cgxq-side r">红</i>${name} ${lv}</div>
      <div class="cgxq-timers"><span class="cgxq-tm"><small>总</small>--:--</span><span class="cgxq-tm on">${CLOCK}--:--</span></div></div></div></div>
    <div class="cgxq-acts"><button class="cg-btn cg-btn-glass" type="button" data-cgxq-act>悔棋</button><button class="cg-btn cg-btn-glass" type="button" data-cgxq-act>求和</button><button class="cg-btn cg-btn-red" type="button" data-cgxq-act>认输</button></div>
    <div class="cgxq-soon" role="note"><b>象棋 · 敬请期待</b><small>棋桌界面预览 · 规则引擎未接入，暂不可落子</small></div>
  </div>`;
  layer.hidden = false;
  document.documentElement.classList.add('cg-xq-open');
  fit(layer);
  requestAnimationFrame(() => fit(layer));
  return layer;
}

export function closeXiangqiShell() {
  const layer = document.getElementById('cgXiangqi');
  if (layer) layer.hidden = true;
  document.documentElement.classList.remove('cg-xq-open');
}
