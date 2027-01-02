// 書式のコピーの「まとめて写す」: 写す先(囲んだ範囲・このページ・指定したページ・全図面)を選び、プレビューで確かめてから1回で写す
import * as G from './geom.js';
import * as S from './shapes.js';
import { raw, tr } from './i18n.js';
import { KINDS, kindOf } from './issue.js';
import { Shot } from './shot.js';
import { tip } from './tipbar.js';
import { can, give, keys, same } from './fmt.js';
const spans = (l) => { const o = []; for (const i of l) { const e = o.at(-1); if (e && e[1] === i) e[1]++; else o.push([i + 1, i + 1]); } return o.map(([a, b]) => (a === b ? a : `${a}-${b}`)).join(', '); }; // ページの番目 → 「1-3, 5」
const tint = (a) => [a.color, a.fill, a.fc, a.cap?.color, a.cap?.fill, a.cap?.fc].map((c) => (c || '').toLowerCase()).join();
class Area extends Shot { // 写す範囲を囲む。動かし方は「範囲を画像でコピー」と同じ
  constructor(t, k) { super(t); this.k = k; }
  get kind() { const P = this.k.P; return P ? ['fmt', P.L.length, P.K.length, P.C.length, P.all.length, this.k.o.all].join() : 'fmt'; } // 件数が変わったら、ボタンも作り直す
  keys({ el, btn, btnT }) {
    const k = this.k, P = k.P, n = P?.L.length || 0, t = (all, l) => el('button', { type: 'button', className: k.o.all === all ? 'on' : '', 'aria-pressed': String(k.o.all === all), onclick: () => { k.o.all = all; this.t.overlay(); } }, l);
    return [...(P && P.K.length !== P.C.length ? [el('div', { className: 'two', role: 'group', 'aria-label': '写す相手' }, t(false, '同じ種類だけ'), t(true, '全部の種類'))] : []), n ? btnT('fmt', `写す(${n}件)`, () => this.copy(), { className: 'primary' }) : el('span', { className: 'no', role: 'status' }, P?.all.length ? (P.C.length ? '同じ種類の物はありません' : 'もう同じ書式です') : '写せる書き込みがありません'), btn('x', '囲み直す', () => this.clear())];
  }
  copy() { if (this.shown() && this.k.P?.L.length) this.k.run(); }
}
export class Bulk {
  constructor(f) { this.f = f; this.t = f.t; this.sel = new Area(f.t, this); this.o = { w: 'page', pg: '', all: false }; this.st = ''; this.off = new Set(); this.memo = new WeakMap(); this.P = this.sig = null; } // st: 'area' 範囲を囲む・'look' プレビュー。o: { w: 写す先, pg: ページの指定, all: 種類を問わない }。off: プレビューで外した物
  fresh() { this.memo = new WeakMap(); this.sig = null; } // 見本や条件が変わったら、写した後の姿を作り直す
  rest() { const on = this.st; this.st = ''; this.was = this.warned = false; this.off.clear(); this.sel.r = null; if (on) this.sync(); }
  get opt() { return { only: this.f.only, bulk: true }; }
  info(a) { let x = this.memo.get(a); if (!x) { const o = this.opt, b = give(this.f.src, a, o); this.memo.set(a, (x = { b, k: kindOf(a), n: keys(this.f.src, a, o).length, ch: !same(a, b), col: tint(a) !== tint(b) })); } return x; }
  where() { const P = this.t.m.pages, one = (id) => [P.findIndex((p) => p.id === id)].filter((i) => i >= 0); return this.st === 'area' ? one(this.sel.r?.id) : this.o.w === 'all' ? P.map((_, i) => i) : this.o.w === 'pages' ? this.t.ui.parseRange(this.o.pg, P.length) : one(this.at); }
  plan() { // all: 写せる物すべて、C: 見た目が変わる物、K: そのうち見本と同じ種類、T: 写す相手、L: 外した物を除いた残り、pg: 変わるページ、col: 色も変わる数
    const M = this.t.m, b = this.st === 'area' && this.sel.r?.b, all = []; for (const i of this.where()) { const p = M.pages[i]; for (const a of p.annots) if (can(a) && !a.sn && this.info(a).n && (!b || S.outline(a).every((q) => q[0] >= b[0] && q[0] <= b[2] && q[1] >= b[1] && q[1] <= b[3]))) all.push({ a, p, i, ...this.info(a) }); }
    const C = all.filter((x) => x.ch), K = C.filter((x) => x.k === this.f.src.kind), T = this.o.all ? C : K, L = T.filter((x) => !this.off.has(x.a.id)); return { all, C, K, T, L, pg: [...new Set(L.map((x) => x.i))], col: L.filter((x) => x.col).length };
  }
  sync() { // 写した後の姿を図面に出す。図面の中身は、「写す」を押すまで変えない
    const V = this.t.v, sig = this.st ? [this.st, this.t.m.pages, this.sel.r, this.f.src, this.o.all, this.was, [...this.off].join()] : null; if (sig && this.sig && sig.every((x, i) => x === this.sig[i])) return; this.sig = sig; this.P = sig && this.plan(); V.swap = null;
    if (this.P && !this.was) { const by = new Map(); for (const x of this.P.L) { if (!by.has(x.p)) by.set(x.p, new Map()); by.get(x.p).set(x.a, x.b); } V.swap = new Map([...by].map(([p, m]) => [p.id, p.annots.map((a) => m.get(a) || a)])); } V.draw();
  }
  // ---- 写す先を選ぶ窓 ----
  async open() {
    const { ui, m, v } = this.t, { el } = ui.kit, o = this.o, f = this.f.src; if (!f || !m.pages.length) return; this.rest(); this.f.show(); this.at = m.pages[v.current()].id; let P, go = '';
    const chip = (on, fn, ...c) => el('button', { type: 'button', className: on ? 'on' : '', 'aria-pressed': String(!!on), onclick: () => { fn(); draw(); } }, ...c), cf = el('div', { className: 'chips fch', role: 'group', 'aria-label': '写す書式' }), cw = el('div', { className: 'chips' }), ck = el('div', { className: 'chips' }), sum = el('p', { className: 'rs', role: 'status' }), sub = el('p', { className: 'hint' });
    const pg = el('input', { className: 'field', value: o.pg, placeholder: '例: 1-3,5', 'aria-label': 'ページ範囲', oninput: () => { o.pg = pg.value; draw(); } });
    const draw = () => {
      P = this.plan(); const n = P.L.length, k = P.pg.length; pg.hidden = o.w !== 'pages'; cf.replaceChildren(...this.f.chips(draw));
      cw.replaceChildren(el('button', { type: 'button', onclick: (e) => { go = 'area'; e.target.closest('dialog').querySelector('.bt button').click(); } }, '範囲を囲む'), chip(o.w === 'page', () => { o.w = 'page'; }, `このページ全部(${m.pages.findIndex((p) => p.id === this.at) + 1}ページ目)`), chip(o.w === 'pages', () => { o.w = 'pages'; setTimeout(() => pg.focus(), 30); }, 'ページを指定'), chip(o.w === 'all', () => { o.w = 'all'; }, `全図面(全${m.pages.length}ページ)`));
      ck.replaceChildren(chip(!o.all, () => { o.all = false; }, `見本と同じ種類だけ(${tr(KINDS[f.kind])}) ${P.K.length}件`), chip(o.all, () => { o.all = true; }, `全部の種類 ${P.C.length}件`));
      sum.textContent = tr(n ? (k > 1 ? `${k}ページの${n}件に写します` : `${P.pg[0] + 1}ページ目の${n}件に写します`) : o.w === 'pages' && !this.where().length ? 'ページの番号を入れてください' : P.C.length ? `同じ種類で写す物はありません。「全部の種類」なら${P.C.length}件あります` : P.all.length ? 'もう全部同じ書式です' : '写せる書き込みがありません');
      sum.classList.toggle('warn', k > 1); sub.textContent = !n ? '' : tr(Array.isArray(this.f.only) ? `${this.f.label()}が変わります。ほかはそのままです` : !P.col ? '色は変わりません' : P.col < n ? `${P.col}件は色も変わります。色で意味を分けているときは「色以外」を選びます` : '色も変わります。色で意味を分けているときは「色以外」を選びます'); for (const b of sum.closest('dialog')?.querySelectorAll('.bt button:not(:first-child)') || []) b.disabled = !n;
    };
    draw(); const r = ui.dialog('まとめて写す', [el('div', { className: 'rc fa' }, el('p', { className: 'fs' }, ...(f.v.color ? [el('i', { className: 'swc', style: `background:${f.v.color}` })] : []), el('span', {}, this.f.name())), ...(this.f.groups().length > 1 ? [el('h3', {}, 'どの書式を写すか'), cf] : []), el('h3', {}, 'どこに写すか'), cw, pg, el('h3', {}, '何に写すか'), ck), sum, sub], [['やめる', null], ['プレビュー', 'look'], ['写す', async () => (await this.warn(P)) || false, 'primary']]); draw();
    const a = await r; this.f.show(); if (go) return this.area(); if (a === 'look') return this.look(); if (a === 'go') this.run();
  }
  async warn(P, seen) { // 複数のページ、または今見えていないページが変わるときは、写す前に確かめる
    const { ui, v } = this.t, { el } = ui.kit, n = P.L.length, k = P.pg.length; if (k < 2 && P.pg[0] === v.current()) return 'go';
    const r = await ui.dialog(k > 1 ? '複数のページに写します' : '見えていないページに写します', [el('div', { className: 'rs warn fw', role: 'alert' }, el('i', { 'aria-hidden': 'true' }, '!'), el('div', {}, el('b', {}, k > 1 ? `${k}ページの${n}件の見た目が変わります` : `${P.pg[0] + 1}ページ目の${n}件の見た目が変わります`), el('span', {}, k > 1 ? '今見えていないページの書き込みも変わります' : '今見えているページではありません'), ...(this.f.only ? [el('span', {}, `写す書式: ${this.f.label()}`)] : []), ...(P.col && !Array.isArray(this.f.only) ? [el('span', {}, `${P.col}件は色も変わります`)] : []))), el('p', { className: 'hint' }, `変わるページ: ${spans(P.pg)}`), el('p', { className: 'hint' }, '写した後でも「元に戻す」を1回押すと、全部のページが元に戻ります')], [['やめる', null], ...(seen ? [] : [['プレビュー', 'look']]), ['写す', 'go', 'primary']]); if (r === 'look') this.warned = true; return r;
  }
  // ---- 範囲・プレビュー ----
  area() { this.f.more = false; this.st = 'area'; this.sync(); this.show(); this.t.overlay(); this.t.ui.seg(); }
  look() { this.f.more = false; this.st = 'look'; this.sync(); const { v } = this.t; if (this.P.pg.length && !this.P.pg.includes(v.current())) v.go(this.P.pg[0]); this.show(); this.t.overlay(); if (!this.told) { this.told = true; this.t.ui.toast('青い枠の書き込みが変わります。押すと、その1件だけ外せます'); } }
  back() { if (!this.st) return false; this.rest(); this.f.show(); this.t.overlay(); this.t.ui.seg(); return true; }
  step(d) { const { v } = this.t, c = v.current(), L = [...new Set(this.P.T.map((x) => x.i))], i = d > 0 ? L.find((x) => x > c) : L.findLast((x) => x < c); if (i != null) { v.go(i); this.show(); } }
  show() {
    const { ui, v } = this.t, P = this.P, c = v.current(), end = ['終わる', () => this.t.use('hand')]; this.cur = this.key(); if (this.st === 'area') return tip(ui, { s: ['写したい所を、ドラッグで囲む', '範囲の「写す」を押す'], i: this.sel.r ? 1 : 0, t: this.f.name(), c: this.f.src.v.color, ...this.f.row(), b: [['‹ 戻る', () => this.back()], end] });
    const k = P.pg.length, n = P.L.length, g = [...new Set(P.T.map((x) => x.i))]; tip(ui, { h: this.was ? ['写す前', '元の図面です', 'old'] : ['プレビュー', 'まだ写していません'], t: [k > 1 ? `${k}ページの${n}件が変わります。このページは${P.L.filter((x) => x.i === c).length}件です` : `青い枠の${n}件が変わります`, ui.kit.el('span', { className: 'sm' }, raw(this.f.tail()))], ...this.f.row(), /* 小さい画面では、ボタンの代わりに「(太さだけ)」と出す */
      b: [...(g.length > 1 ? [['前のページ', () => this.step(-1), !g.some((x) => x < c), 'pg', 'left'], ['次のページ', () => this.step(1), !g.some((x) => x > c), 'pg', 'right']] : []), [this.was ? '写した後を見る' : '写す前を見る', () => { this.was = !this.was; this.sync(); this.show(); this.t.overlay(); }], ['‹ 戻る', () => this.open()], ['写す', () => this.apply(), !n, 'primary']] });
  }
  key() { return this.st === 'area' ? !!this.sel.r : this.t.v.current(); } // 案内の帯を書き直す目印
  tap(s) { // プレビュー中に押した書き込みを外す・戻す
    const { v, ui } = this.t, p = v.pageAt(...s), q = p && v.toPage(p, ...s), t = 8 / v.v.z, x = p && this.P.T.findLast((x) => x.p.id === p.id && (S.hit(x.b, q, t, p.mmpp) || S.hit(x.a, q, t, p.mmpp))); if (!x) return ui.toast('青い枠の書き込みを押すと、その1件だけ外せます'); if (!this.off.delete(x.a.id)) this.off.add(x.a.id); this.sync(); this.show(); this.t.overlay();
  }
  press(s) { const h = this.t.hitAt(s); if (h && can(h.a)) return this.f.at(s); if (this.sel.r) return this.sel.clear(); this.t.ui.toast('写したい所を、ドラッグで囲んでください'); } // 囲む途中でも、1つずつ押して写せる
  async apply() { const P = this.P; if (!P?.L.length) return; if (!this.warned && (await this.warn(P, true)) !== 'go') return; if (this.st) this.run(); }
  run() {
    const { ui, m } = this.t, { L, pg } = this.plan(), f = this.f.src, o = this.opt, x = this.f.tail(), n = L.length, k = pg.length, again = this.st === 'area'; if (!n) return; this.rest(); m.mapAnnots(new Set(L.map((x) => x.a.id)), (a) => give(f, a, o)); this.fresh(); if (again) this.area(); else { this.f.show(); this.t.overlay(); }
    ui.toast(raw(tr(k > 1 ? `${k}ページの${n}件に書式を写しました` : n > 1 ? `${n}件に書式を写しました` : '書式を写しました') + x), '元に戻す', () => ui.app.undo());
  }
  paint(c) { // 変わる書き込みを青い枠で示す。外した物は灰色の点線
    if (!this.st) return; const v = this.t.v, had = this.sig; this.sync(); if ((this.sig !== had && this.st === 'look') || this.cur !== this.key()) this.show(); const P = this.P, off = P.T.filter((x) => this.off.has(x.a.id)); c.save(); c.lineWidth = 1.5;
    for (const [L, col, dash, k] of [[P.L, '#2f6fed', [], this.was ? 'a' : 'b'], [off, '#7b8594', [4, 4], 'a']]) { c.beginPath(); for (const x of L) { if (!v.rectOf(x.p.id)?.on) continue; rim(x[k], x.p, v).forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q))); c.closePath(); } c.strokeStyle = col; c.setLineDash(dash); c.stroke(); } c.restore();
  }
}
function rim(a, p, v) { // 書き込みを囲む枠(画面の位置)。まっすぐな線は、線に沿った細い枠にする
  const M = v.mat(p), put = (q) => G.apply(M, q), out = (Q, d) => { const e = (i, j) => { const l = G.dist(Q[i], Q[j]) || 1; return [(Q[j][0] - Q[i][0]) / l, (Q[j][1] - Q[i][1]) / l]; }, u = e(0, 1), w = e(0, 3); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y], i) => [Q[i][0] + (u[0] * x + w[0] * y) * d, Q[i][1] + (u[1] * x + w[1] * y) * d]); };
  if (['line', 'ink'].includes(a.type) && a.pts.length === 2 && G.dist(...a.pts) > 1) { const [s, e] = a.pts.map(put), l = G.dist(s, e), h = Math.max(a.width * v.v.z / 2, 2), n = [-(e[1] - s[1]) / l * h, (e[0] - s[0]) / l * h]; return out([[s[0] - n[0], s[1] - n[1]], [e[0] - n[0], e[1] - n[1]], [e[0] + n[0], e[1] + n[1]], [s[0] + n[0], s[1] + n[1]]], 5); }
  return out((a.angle && !S.isPin(a) && a.w ? S.boxPts(a) : G.corners(S.shape(a, p.mmpp).box)).map(put), 5);
}
