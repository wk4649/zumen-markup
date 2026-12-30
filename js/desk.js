// 計算・時計の小窓: 電卓、長さ(直角三角形)、比、ストップウォッチ(作図時間の記録)、タイマー
import * as G from './geom.js';
import * as S from './shapes.js';
import * as DB from './store.js';
import { icon } from './icons.js';
import { raw, tr, locale } from './i18n.js';
import { evalExpr, fmt, triangle, pitch, brace, ratio, hms, parseHm } from './calc.js';
const $ = (s) => document.querySelector(s), TABS = [['calc', '電卓'], ['tri', '長さ'], ['ratio', '比'], ['watch', 'ストップウォッチ'], ['timer', 'タイマー']], KEYS = ['C', '(', ')', '⌫', '√', 'x²', '÷', '×', '7', '8', '9', '−', '4', '5', '6', '+', '1', '2', '3', '=', '0', '00', '.'];
const DEF = { tab: 'calc', pos: null, hist: [], w: { n: '', t: 0, on: 0 }, log: [], tm: { min: 10, left: 6e5, end: 0 } }, coarse = () => matchMedia('(pointer:coarse)').matches;
const MARK = { // 絵の文字と、入力欄と同じ番号
  t: (x, y, s, a = 'middle') => `<text x="${x}" y="${y}" text-anchor="${a}">${tr(s)}</text>`, n: (k, x, y) => `<g data-n="${k}" transform="translate(${x} ${y})"><circle r="8"/><text y="4" text-anchor="middle">${k}</text></g>`,
};
export class Desk {
  constructor(app) { this.app = app; this.s = structuredClone(DEF); this.f = { tri: {}, triG: [], bp: {}, bpG: [], bs: {}, bsG: [], ratio: {}, ratioG: [] }; this.res = ''; this.rung = false; }
  get ui() { return this.app.ui; }
  async init() {
    this.s = { ...structuredClone(DEF), ...await DB.kvGet('desk').catch(() => null) }; const E = this.E = $('#desk'); $('#deskb').onclick = () => this.toggle();
    E.addEventListener('keydown', (e) => { if (e.isComposing) return; if (e.key === 'Escape') { e.preventDefault(); this.close(); } else if (this.s.tab === 'calc' && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName) && !e.ctrlKey && !e.metaKey && !e.altKey && /^([\d.+\-*/()^]|Backspace)$/.test(e.key)) { e.preventDefault(); this.press({ '*': '×', '/': '÷', '-': '−', Backspace: '⌫' }[e.key] || e.key); } if (!e.ctrlKey && !e.metaKey) e.stopPropagation(); });
    addEventListener('resize', () => this.place()); document.addEventListener('visibilitychange', () => { if (!document.hidden) { this.check(); this.tick(); } }); this.arm(); this.check(); this.tick();
  }
  async mut(f) { const s = await DB.kvGet('desk').catch(() => null); if (s) { this.s.log = s.log || []; } f(this.s); await this.save(); } // 記録は、別の画面で足した分を消さないよう読み直してから変える
  save() { return DB.kvSet('desk', structuredClone(this.s)).catch(() => this.ui.toast('この端末に記録できませんでした')); }
  now() { const w = this.s.w; return w.t + (w.on ? Math.max(0, Date.now() - w.on) : 0); }
  left() { const t = this.s.tm; return t.end ? Math.max(0, t.end - Date.now()) : t.left; }
  toggle(tab) { if (!this.E.hidden && (!tab || tab === this.s.tab)) return this.close(); this.open(tab); }
  open(tab) { if (tab) this.s.tab = tab; else if (this.s.tm.end) this.s.tab = 'timer'; else if (this.s.w.on) this.s.tab = 'watch'; this.E.hidden = false; this.draw(); this.place(); this.tick(); }
  close() { if (this.rung) this.quiet(); this.E.hidden = true; this.tick(); }
  lang() { this.tick(); if (!this.E.hidden) this.draw(); }
  place() { const E = this.E; if (E.hidden) return; const w = E.offsetWidth, h = E.offsetHeight, p = this.s.pos || (innerWidth < 640 ? [(innerWidth - w) / 2, innerHeight - h - 8] : [innerWidth - w - 16, 64]); E.style.left = G.clamp(p[0], 4, Math.max(4, innerWidth - w - 4)) + 'px'; E.style.top = G.clamp(p[1], 4, Math.max(4, innerHeight - h - 4)) + 'px'; }
  draw() {
    const { el, btn } = this.ui.kit, E = this.E, tab = this.s.tab, head = el('header', { title: 'ドラッグで移動' }, el('i', { className: 'dots', html: icon('grip') }), el('b', {}, '計算・時計'), btn('x', '閉じる', () => this.close()));
    head.onpointerdown = (e) => { if (e.target.closest('button')) return; e.preventDefault(); const r = E.getBoundingClientRect(), d = [e.clientX - r.left, e.clientY - r.top]; try { head.setPointerCapture(e.pointerId); } catch { /* 合成イベント */ } head.onpointermove = (m) => { this.s.pos = [m.clientX - d[0], m.clientY - d[1]]; this.place(); }; head.onpointerup = head.onpointercancel = () => { head.onpointermove = head.onpointerup = head.onpointercancel = null; this.s.pos = [parseFloat(E.style.left), parseFloat(E.style.top)]; this.save(); }; };
    const tabs = el('div', { className: 'dt', role: 'tablist' }, TABS.map(([k, l]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(k === tab), className: k === tab ? 'on' : '', onclick: () => { this.s.tab = k; this.save(); this.draw(); this.place(); } }, l)));
    this.res = ''; this.body = el('div', { className: 'db' }); E.replaceChildren(head, tabs, this.body); this[tab](this.body); this.tick();
  }
  field(o) { return this.ui.kit.el('input', { className: 'field', type: 'text', inputMode: 'decimal', autocomplete: 'off', spellcheck: false, ...o }); }
  out() { // 答えの行: コピーと、図面へ置く
    const { el, btnT } = this.ui.kit, v = el('output', {}), a = btnT('clip', 'コピー', async () => { if (!this.res) return; try { await navigator.clipboard.writeText(this.res.replace(/,/g, '')); this.ui.toast('コピーしました'); } catch { this.ui.toast('コピーできませんでした'); } }), b = btnT('text', '図面に置く', () => this.put()), row = el('div', { className: 'do' }, v, el('div', {}, a, b));
    this.show = (t, l = '') => { this.res = t; v.replaceChildren(l ? el('small', {}, l) : '', t || '—'); a.disabled = b.disabled = !t; b.hidden = !this.app.m.doc; }; this.show(''); return row;
  }
  put() { const T = this.app.t; if (!this.res || !this.app.m.doc) return; const s = T.st('word'); T.closeEditor(); T.insert([S.fitText({ id: 'x', type: 'text', x: 0, y: 0, w: 10, h: 10, auto: true, text: this.res, size: s.size, color: s.color, op: 1, angle: 0 })]); this.ui.toast('図面の中央に置きました。ドラッグで動かせます'); }
  // ---- 電卓 ----
  calc(B) {
    const { el } = this.ui.kit, x = this.x = this.field({ className: 'field dx', value: this.ex || '', placeholder: '式を入力 例: 1200+350×2', 'aria-label': '計算の式', inputMode: coarse() ? 'none' : 'decimal' }), hist = this.hl = el('div', { className: 'dh' });
    x.oninput = () => { this.fresh = false; this.live(); }; x.onkeydown = (e) => { if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); this.press('='); } };
    const pad = el('div', { className: 'dk' }, KEYS.map((k) => el('button', { type: 'button', className: k === '=' ? 'primary eq' : /^[\d.]/.test(k) ? 'n' : '', 'aria-label': { C: '全部消す', '⌫': '1文字消す' }[k] || null, onpointerdown: (e) => e.preventDefault(), onclick: () => this.press(k) }, raw(k)))); B.append(x, this.out(), pad, hist); this.live(); this.hists(); if (!coarse()) x.focus({ preventScroll: true });
  }
  live() { this.ex = this.x.value; const v = evalExpr(this.ex); this.show(fmt(v)); return v; }
  press(k) {
    const x = this.x; if (k === '=') { const v = this.live(); if (!Number.isFinite(v)) { if (this.ex.trim()) this.ui.toast('式を確認してください'); return; } const r = fmt(v).replace(/,/g, ''); if (this.ex.trim() !== r) { this.s.hist = [[this.ex.trim(), r], ...this.s.hist].slice(0, 20); this.save(); this.hists(); } x.value = r; this.fresh = true; this.live(); x.setSelectionRange(r.length, r.length); return; }
    let a = x.selectionStart ?? x.value.length, b = x.selectionEnd ?? a; const t = k === 'x²' ? '²' : k; if (k === 'C') { x.value = ''; a = 0; } else if (k === '⌫') { if (a === b) a = Math.max(0, a - 1); x.value = x.value.slice(0, a) + x.value.slice(b); } else { if (this.fresh && /^[\d.(√]/.test(t)) { x.value = ''; a = b = 0; } x.value = x.value.slice(0, a) + t + x.value.slice(b); a += t.length; } this.fresh = false; x.setSelectionRange(a, a); this.live();
  }
  hists() { const { el } = this.ui.kit; this.hl.replaceChildren(...this.s.hist.map(([e, r]) => el('button', { type: 'button', title: 'この答えを使う', onclick: () => { this.fresh = false; this.press(r); } }, el('span', {}, raw(e)), el('b', {}, raw('= ' + fmt(+r)))))); if (this.s.hist.length) this.hl.append(el('button', { type: 'button', className: 'dc', onclick: () => { this.s.hist = []; this.save(); this.hists(); } }, '履歴を消す')); }
  // ---- 入れた分だけ残し、残りを計算する欄 ----
  solver(k, defs, max, solve, after) { // after: 答えの出し方を自分で決めるとき
    // defs: [記号, 名前, 小数の桁]
    const F = this.f[k], O = k + 'G', I = {}; let pick = null; const run = () => {
      const g = {}; let bad = false; for (const q of this.f[O]) { const v = evalExpr(F[q]); if (Number.isFinite(v)) g[q] = v; else bad = true; } const r = !bad && this.f[O].length === max ? solve(g) : null; const calc = defs.filter(([q]) => !this.f[O].includes(q));
      for (const [q, , d] of calc) { I[q].value = r ? fmt(r[q], d) : ''; I[q].classList.toggle('got', !!r); } for (const q of this.f[O]) I[q].classList.remove('got'); if (after) return after(r, !r && !bad && this.f[O].length === max); const c = r && (calc.find(([q]) => q === pick) || calc[0]); if (c) this.show(fmt(r[c[0]], c[2]), max === 2 ? c[1] : ''); else this.show(''); this.msg.textContent = tr(!r && !bad && this.f[O].length === max ? 'この組み合わせでは計算できません。数字を確認してください' : max === 2 ? '分かっている2つを入れると、残りが出ます' : '分かっている3つを入れると、残りの1つが出ます'); };
    for (const [q, l] of defs) { const i = I[q] = this.field({ 'aria-label': l, value: this.f[O].includes(q) ? F[q] : '' }); i.oninput = () => { const L = this.f[O].filter((z) => z !== q && !(k === 'tri' && 'ts'.includes(z) && 'ts'.includes(q))); if (i.value.trim()) { F[q] = i.value; L.push(q); while (L.length > max) L.shift(); } this.f[O] = L; run(); }; i.onfocus = () => { if (!after && i.classList.contains('got')) { pick = q; run(); } i.select(); }; }
    this.msg = this.ui.kit.el('p', { className: 'hint' }); const clear = this.ui.kit.el('button', { type: 'button', className: 'dc', onclick: () => { this.f[k] = {}; this.f[O] = []; this.draw(); } }, '全部消す'); return { I, run, clear };
  }
  tri(B) {
    const m = this.s.tri === 'brace'; B.append(this.ui.kit.el('div', { className: 'chips' }, [[false, '直角三角形'], [true, '勾配ブレース']].map(([v, l]) => this.ui.kit.el('button', { type: 'button', className: v === m ? 'on' : '', 'aria-pressed': String(v === m), onclick: () => { this.s.tri = v ? 'brace' : ''; this.save(); this.draw(); this.place(); } }, l)))); if (m) this.braceTab(B); else this.triTab(B);
  }
  braceTab(B) { // 平面の三角形と勾配から、屋根面のブレースの実長
    const { el } = this.ui.kit, P = [['a', 'ヨコ(勾配と直角)', 2], ['b', 'タテ(勾配の方向)', 2], ['c', '平面のナナメ', 2], ['t', '平面の角度', 3]], Q = [['s', '勾配(10に対して)', 3], ['t', '勾配の角度', 3], ['h', '高低差', 2]], list = el('div', { className: 'dv' }); let p = null, pick = 'L', bad = false;
    const pl = this.solver('bp', P, 2, triangle, (r, x) => { p = r; bad = x; sl.run(); }), sl = this.solver('bs', Q, 1, (g) => pitch(g, p?.b), (r, x) => {
      const v = p && r && r.h != null ? brace(p.a, p.b, r.h) : null, R = v ? [['L', 'ブレースの実長', fmt(v.L, 2)], ['r', 'タテの勾配なりの長さ', fmt(v.r, 2)], ['t', '屋根面での角度', fmt(v.t, 3) + '°'], ['i', 'ブレースの傾き', fmt(v.i, 3) + '°']] : [], c = R.find(([k]) => k === pick);
      this.show(c?.[2] || '', c?.[1] || ''); list.replaceChildren(...R.map(([k, l, t]) => el('button', { type: 'button', className: k === pick ? 'on' : '', 'aria-pressed': String(k === pick), onclick: () => { pick = k; sl.run(); } }, el('span', {}, l), el('b', {}, raw(t)))));
      this.msg.textContent = tr(bad || (x && (p || this.f.bsG[0] !== 'h')) ? 'この組み合わせでは計算できません。数字を確認してください' : v ? '芯から芯までの長さです。端の引きは入っていません' : '平面の2つと、勾配の1つを入れてください'); });
    const ans = this.out(); ans.classList.add('stay'); const { t, n } = MARK, rows = (d, I, o) => el('div', { className: 'dg two' }, d.map(([q, l], i) => el('label', { 'data-n': i + o }, el('span', {}, el('b', { className: 'no' }, raw(String(i + o))), l), I[q], el('em', {}, raw(q === 't' ? '°' : q === 's' ? '/10' : '')))));
    B.append(el('div', { className: 'df', html: `<svg viewBox="10 0 382 120" aria-hidden="true"><path d="M14 22H104V92H14z M45 92A31 31 0 0 0 38.500 73"/><path class="s" d="M14 92L104 22"/>${t(59, 14, '平面')}${n(1, 46, 107)}${t(57, 112, 'ヨコ', 'start')}${n(2, 104, 57)}${t(115, 62, 'タテ', 'start')}${n(3, 59, 57)}${n(4, 56, 81)}<path d="M168 112H238L290 84"/><path d="M168 112L290 84" stroke-dasharray="4 3"/><path d="M290 84V24"/><path class="r" d="M168 112H238L290 24H220z"/><path d="M255.600 102.500A20 20 0 0 0 248.200 94.800"/><path class="s" d="M168 112L290 24"/>${t(255, 15, '屋根面')}${n(5, 264, 68)}${n(6, 274, 85)}${n(7, 290, 50)}${t(301, 55, '高低差', 'start')}</svg>` }), el('h4', {}, '平面(どれか2つ)'), rows(P, pl.I, 1), el('h4', {}, '勾配(どれか1つ)'), rows(Q, sl.I, 5), this.msg, ans, list, el('button', { type: 'button', className: 'dc', onclick: () => { Object.assign(this.f, { bp: {}, bpG: [], bs: {}, bsG: [] }); this.draw(); } }, '全部消す')); this.mark(B); pl.run();
  }
  triTab(B) {
    const { el } = this.ui.kit, defs = [['a', 'ヨコ(底辺)', 2], ['b', 'タテ(高さ)', 2], ['c', 'ナナメ(斜辺)', 2], ['t', '角度', 3], ['s', '勾配(10に対して)', 3]], { I, run, clear } = this.solver('tri', defs, 2, triangle), { t, n } = MARK;
    B.append(el('div', { className: 'df', html: `<svg viewBox="0 0 300 106" aria-hidden="true"><path class="s" d="M60 82H230V18z"/><path d="M220 82V72H230 M98 82A38 38 0 0 0 95.600 68.600"/>${n(1, 128, 95)}${t(139, 100, 'ヨコ', 'start')}${n(2, 230, 52)}${t(241, 57, 'タテ', 'start')}${n(3, 130, 55.600)}${t(119, 49, 'ナナメ', 'end')}${n(4, 116, 73)}${t(126, 78, '角度', 'start')}${n(5, 192, 32.300)}${t(181, 26, '勾配', 'end')}</svg>` }), el('div', { className: 'dg' }, defs.map(([q, l], i) => el('label', { 'data-n': i + 1 }, el('span', {}, el('b', { className: 'no' }, raw(String(i + 1))), l), I[q], el('em', {}, raw(q === 't' ? '°' : q === 's' ? '/10' : ''))))), this.msg, this.out(), clear); this.mark(B); run();
  }
  mark(B) { // 入力している欄と同じ番号を、絵の上で目立たせる
    const f = (e) => { const k = e.type === 'focusin' && e.target.closest('label')?.dataset.n; for (const g of B.querySelectorAll('.df g')) g.classList.toggle('on', g.dataset.n === k); }; for (const g of B.querySelectorAll('.dg')) g.addEventListener('focusin', f), g.addEventListener('focusout', f);
  }
  ratio(B) { const { el } = this.ui.kit, { I, run, clear } = this.solver('ratio', [['a', '左の1つ目', 4], ['b', '左の2つ目', 4], ['c', '右の1つ目', 4], ['d', '右の2つ目', 4]], 3, (g) => { const r = ratio(g); return r && { [r.k]: r.v }; }), c = (s) => el('b', {}, raw(s)); B.append(el('div', { className: 'dr' }, I.a, c(':'), I.b, c('='), I.c, c(':'), I.d), this.msg, this.out(), el('p', { className: 'hint' }, '例: 縮尺1:50の図面で24mmの長さは、1:50=24:□ で 1,200mm'), clear); run(); }
  // ---- ストップウォッチ ----
  watch(B) {
    const { el, btn, btnT } = this.ui.kit, s = this.s, w = s.w, n = el('input', { className: 'field', value: w.n || this.app.m.doc?.name || '', placeholder: '図面や作業の名前', maxLength: 80, 'aria-label': '図面や作業の名前' }); n.onchange = () => { w.n = n.value.trim(); this.save(); }; const re = () => { this.save(); this.draw(); this.place(); };
    const go = () => { if (w.on) { w.t = this.now(); w.on = 0; } else { w.n = n.value.trim(); w.on = Date.now(); } re(); }, rec = async () => { const ms = this.now(); if (ms < 1000) return; const name = n.value.trim() || tr('名前なし'); await this.mut((x) => { x.log = [{ id: S.uid(), n: name, d: Date.now(), ms }, ...x.log].slice(0, 1000); x.w = { n: '', t: 0, on: 0 }; }); this.draw(); this.place(); this.ui.toast(`作図時間を記録しました: ${hms(ms)}`); };
    const zero = async () => { if (this.now() > 6e4 && !await this.ui.confirm('計測を取り消す', '記録せずに0に戻します。', '0に戻す', true)) return; this.s.w = { ...this.s.w, t: 0, on: 0 }; re(); };
    B.append(n, this.big = el('div', { className: 'dn', role: 'timer' }), el('div', { className: 'ds' }, btnT(w.on ? 'pause' : 'play', w.on ? '一時停止' : w.t ? '再開' : '開始', go, { className: w.on ? '' : 'primary' }), btnT('check', '記録して終わる', rec, { className: w.on ? 'primary' : '', disabled: this.now() < 1 }), btn('undo', '0に戻す', zero)), this.late = el('p', { className: 'hint dw', hidden: true }, '長い時間、動いたままです。止め忘れのときは、記録した後に鉛筆で時間を直せます'));
    const by = new Map(); for (const r of s.log) by.set(r.n, [...(by.get(r.n) || []), r]); const list = el('div', { className: 'dl' }), del = (r) => this.mut((x) => { x.log = x.log.filter((q) => q.id !== r.id); }).then(() => { this.draw(); this.ui.toast('記録を消しました', '元に戻す', () => this.mut((x) => { x.log = [...x.log, r].sort((a, b) => b.d - a.d); }).then(() => { if (!this.E.hidden) this.draw(); })); });
    const fix = async (r) => { const v = await this.ui.ask('作図時間を直す(時:分)', hms(r.ms).replace(/:\d\d$/, ''), '例: 1:30', 'text'); if (v == null) return; const ms = parseHm(v); if (!(ms > 0)) return this.ui.toast('「1:30」のように入れてください'); await this.mut((x) => { x.log = x.log.map((q) => (q.id === r.id ? { ...q, ms } : q)); }); this.draw(); };
    for (const [k, l] of by) { const sum = l.reduce((t, r) => t + r.ms, 0); list.append(el('div', { className: 'dq' }, el('b', {}, raw(k)), el('span', {}, `合計 ${hms(sum)}(${l.length}回)`)), ...l.map((r) => el('div', { className: 'dp' }, el('span', {}, raw(new Date(r.d).toLocaleString(locale(), { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }))), el('b', {}, raw(hms(r.ms))), btn('edit', '時間を直す', () => fix(r)), btn('trash', '記録を消す', () => del(r))))); }
    if (by.size) { const all = s.log.reduce((t, r) => t + r.ms, 0); B.append(el('div', { className: 'da' }, el('span', {}, `図面・作業 ${by.size}件`), el('span', {}, `1件の平均 ${hms(all / by.size)}`), btn('save', '作図時間をCSVで出力', () => this.csv())), list); } else B.append(el('p', { className: 'hint' }, '開始すると、アプリを閉じても時間は進みます。終わったら「記録して終わる」で、図面ごとの作図時間が残ります。'));
  }
  csv() { const q = (v) => { let s = String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; }, z = (n) => String(n).padStart(2, '0'), R = [['日付', '図面や作業の名前', '作図時間', '分'].map((x) => tr(x)), ...this.s.log.map((r) => { const d = new Date(r.d); return [`${d.getFullYear()}/${z(d.getMonth() + 1)}/${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`, r.n, hms(r.ms), (r.ms / 6e4).toFixed(1)]; })]; return this.app.give(new File(['\ufeff' + R.map((l) => l.map(q).join(',')).join('\r\n')], tr('作図時間') + '.csv', { type: 'text/csv' }), 'CSVができました', `${R.length - 1}件の記録を出力しました。Excelで開けます。`); }
  // ---- タイマー ----
  timer(B) {
    const { el, btn, btnT } = this.ui.kit, t = this.s.tm, on = !!t.end, set = (m) => { if (!(m > 0)) return; t.min = Math.min(1440, m); t.left = t.min * 6e4; t.end = 0; re(); }, re = () => { this.save(); this.arm(); this.draw(); }, i = this.field({ value: String(t.min), 'aria-label': 'タイマーの分' }); i.onchange = () => { const v = evalExpr(i.value); if (v > 0) set(v); else i.value = t.min; }; i.disabled = on;
    this.big = el('div', { className: 'dn' + (this.rung ? ' ring' : ''), role: 'timer' }); if (this.rung) { B.append(this.big, el('p', { className: 'dz', role: 'alert' }, '時間になりました'), el('div', { className: 'ds' }, btnT('check', '止める', () => { this.quiet(); this.draw(); }, { className: 'primary' }))); return; }
    const go = () => { if (t.end) { t.left = this.left(); t.end = 0; } else { this.sound(); const v = evalExpr(i.value); if (v > 0 && v !== t.min) { t.min = Math.min(1440, v); t.left = t.min * 6e4; } if (!(t.left > 0)) t.left = t.min * 6e4; t.end = Date.now() + t.left; } re(); };
    B.append(el('div', { className: 'chips' }, [5, 10, 15, 30, 45, 60].map((m) => el('button', { type: 'button', disabled: on, className: t.min === m ? 'on' : '', onclick: () => set(m) }, `${m}分`))), el('label', { className: 'dm' }, i, el('span', {}, '分')), this.big, el('div', { className: 'ds' }, btnT(on ? 'pause' : 'play', on ? '一時停止' : t.left < t.min * 6e4 ? '再開' : '開始', go, { className: 'primary' }), btn('undo', 'はじめに戻す', () => set(t.min))), el('p', { className: 'hint' }, '時間になると音と画面で知らせます。iPhone・iPadは、アプリを閉じたり別のアプリを開いたりすると鳴りません。'));
  }
  sound() { try { this.ac ??= new (window.AudioContext || window.webkitAudioContext)(); this.ac.resume(); } catch { /* 音が使えない端末は画面だけ */ } }
  arm() { const t = this.s.tm; if (!this.wk && t.end) try { this.wk = new Worker(new URL('./tick.js', import.meta.url)); this.wk.onmessage = () => this.check(); } catch { /* 画面の更新で確かめる */ } this.wk?.postMessage(t.end ? Math.max(0, t.end - Date.now()) + 5 : null); }
  check() { const t = this.s.tm; if (!t.end || Date.now() < t.end) return; t.end = 0; t.left = t.min * 6e4; this.save(); this.rung = true; this.ot ??= document.title; document.title = tr('時間になりました'); this.open('timer'); const at = Date.now(), beep = () => { const A = this.ac; if (A?.state === 'running') for (const [d, f] of [[0, 880], [.18, 880], [.36, 1175]]) { const o = A.createOscillator(), g = A.createGain(), s = A.currentTime + d; o.frequency.value = f; g.gain.setValueAtTime(.0001, s); g.gain.exponentialRampToValueAtTime(.3, s + .02); g.gain.exponentialRampToValueAtTime(.0001, s + .15); o.connect(g).connect(A.destination); o.start(s); o.stop(s + .16); } }; beep(); this.bz = setInterval(() => { if (Date.now() - at > 3e4) clearInterval(this.bz); else beep(); }, 1200); }
  quiet() { this.rung = false; clearInterval(this.bz); if (this.ot != null) { document.title = this.ot; this.ot = null; } }
  // ---- 表示の更新 ----
  tick() {
    clearTimeout(this.tt); this.check(); const w = this.s.w.on, t = this.s.tm.end, open = !this.E.hidden, txt = t ? hms(this.left() + 999) : w ? hms(this.now()) : '', b = $('#clk'); if (b) { b.classList.toggle('wide', !txt); b.classList.toggle('run', !!txt); b.querySelector('span').textContent = txt; } $('#deskb').textContent = tr('計算・時計') + (txt ? ' ' + txt : '');
    if (open && this.big?.isConnected) { this.big.textContent = this.s.tab === 'timer' ? hms(this.rung ? 0 : this.left() + (t ? 999 : 0)) : hms(this.now()); if (this.s.tab === 'watch' && this.late) this.late.hidden = !(w && Date.now() - w > 6 * 36e5); } if (w || t) this.tt = setTimeout(() => this.tick(), 250);
  }
}
