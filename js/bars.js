// バーの位置(移動・固定・浮かせる)、ツールの並べ替え、定規
import { lockMenu, lockUp } from './raillock.js';
import { raw, tr } from './i18n.js';
import * as G from './geom.js';
import { icon } from './icons.js';
import { legend, meanZ } from './prefs.js';
import { fit } from './tipbar.js';
import { kindOf, dupTool } from './toolmenu.js';
import { MAX, addBar, barName, colPick, colsOf, conf, dropBar, isBar, moveTo, num, railMenu, segs, settle, sidePick } from './rails.js';
const $ = (s) => document.querySelector(s);
export const phone = () => innerWidth <= 640;
export const UIDEF = { d: { rail: 'left', rf: [.02, .1], rv: true, bar: null, wrap: false }, m: { rail: 'bottom', rf: [.02, .1], rv: true, bar: null, wrap: false } };
export const defLayout = (presets) => ['hand', 'g:select', 'sep', ...presets.map((p) => 'fav:' + p.id), 'sep', 'pen', 'hl', 'eraser', 'line', 'g:text', 'g:shape', 'g:mark', 'refer', 'g:measure', 'stamp', 'image', 'sign', 'g:other', 'sep', 'osnap', 'ruler', 'finger', 'custom'];

export class Bars {
  constructor(ui) { this.ui = ui; }
  get cfg() { return this.ui.set.ui[phone() ? 'm' : 'd']; }
  list() { return segs(this.ui.set.layout); } // 出しているバー(n: 番号、ids: 中のツール)
  el(n) { return this.els[n - 1]; }
  hz(c) { return c.rail === 'top' || c.rail === 'bottom' || (c.rail === 'float' && !c.rv); }
  side(s) { return this.els.find((e) => !e.hidden && e.dataset.at === s) || null; } // その辺にあるバー
  railOf(id) { return this.els.find((e) => !e.hidden && id && e.querySelector(`[data-id="${id}"]`)) || this.els[0]; }
  init() {
    this.els = [$('#rail')]; for (let n = 2; n <= MAX; n++) { const e = document.createElement('nav'); e.id = 'rail' + n; e.className = 'rail'; e.hidden = true; e.setAttribute('aria-label', tr(`バー${n}`)); this.els.at(-1).after(e); this.els.push(e); }
    this.grips(); this.ruler = new Ruler(this.ui); this.float('seg'); this.float('hist'); this.float('mean'); this.float('tipbar'); new ResizeObserver(() => this.place()).observe($('#stage')); addEventListener('resize', () => { this.apply(); this.ui.toolChanged(); });
    for (const R of this.els) R.addEventListener('contextmenu', (e) => { e.preventDefault(); const b = e.target.closest('[data-id]'); if (b && !this.moved) this.ui.toolMenu(b, b.dataset.id); else this.customize(); });
  }
  lockUp() { if (this.pinR.previousSibling !== this.gripR) this.gripR.after(this.pinR); lockUp(this.ui, this.pinR); }
  grips() { this.gripR?.remove(); this.gripB?.remove(); this.pinR?.remove(); this.pinR = this.ui.kit.btn('unlock', 'ツールの並びの鍵', () => { if ($('#pop').hidden || !$('#pop .lkr')) lockMenu(this.ui, this.pinR); else this.ui.closePopups(); }, { className: 'rpin', 'data-pop': 1 }); this.gripR = this.grip('ツールバーを移動', 'rail'); for (const g of this.gripX || []) g.remove(); this.gripX = [2, 3, 4].map((n) => this.grip('ツールバーを移動', 'rail', n)); this.gripB = this.grip('設定バーを移動', 'bar'); }
  apply() { // 設定 → 画面配置
    const E = $('#editor'), c = this.cfg, on = new Set(this.list().map((r) => r.n)); settle(this); E.dataset.rail = c.rail; this.shown = [...on].join();
    this.els.forEach((R, i) => { const n = i + 1; R.hidden = !on.has(n); if (R.hidden) return; const o = conf(this, n), k = colsOf(o); R.dataset.at = o.rail; R.classList.toggle('hz', this.hz(o)); R.classList.toggle('many', k > 1); R.style.setProperty('--n', k); });
    E.dataset.size = this.ui.set.size; E.classList.toggle('wrap', !!c.wrap); E.classList.toggle('min', !!this.ui.set.barMin); this.place();
  }
  place() {
    const s = $('#stage').getBoundingClientRect(), c = this.cfg, put = (el, f) => { if (!f) { el.style.left = el.style.top = el.style.maxWidth = ''; el.classList.remove('free'); return; } el.classList.add('free'); el.style.maxWidth = s.width - 12 + 'px'; const w = el.offsetWidth, h = el.offsetHeight; el.style.left = s.left + 6 + f[0] * Math.max(0, s.width - w - 12) + 'px'; el.style.top = s.top + 6 + f[1] * Math.max(0, s.height - h - 12) + 'px'; };
    this.ui.tset?.place(); if (this.drag) return; const B = $('#bar'); for (const { n } of this.list()) { const o = conf(this, n); put(this.el(n), o.rail === 'float' ? o.rf || [.1, .1] : null); } put(B, c.bar); const g = $('#seg'), b = !c.bar && B.childElementCount ? Math.max(12, s.bottom - B.getBoundingClientRect().top + 8) : this.ui.tset?.low ? Math.max(12, s.bottom - $('#tset').getBoundingClientRect().top + 8) : 12;
    const flt = (e, f, bottom) => { e.classList.toggle('moved', !!f); const x = e.style; if (f) { x.left = 6 + f[0] * Math.max(0, s.width - e.offsetWidth - 12) + 'px'; x.top = 6 + f[1] * Math.max(0, s.height - e.offsetHeight - 12) + 'px'; x.bottom = 'auto'; } else { x.left = x.top = ''; x.bottom = bottom + 'px'; } }; flt(g, c.seg, b); const mn = $('#mean'); flt(mn, c.mean, 0); if (!c.mean) mn.style.bottom = 'auto'; const tb = $('#tipbar'); if (!tb.hidden) { tb.style.left = tb.style.top = ''; fit(c.tipbar); flt(tb, c.tipbar, 0); if (!c.tipbar) tb.style.bottom = 'auto'; } flt($('#hist'), c.hist, b + (g.hidden || c.seg ? 0 : g.offsetHeight + 8));
  }
  sizer(e) { // 小窓の右下の角: 引っ張ると大きさが変わる(左上は動かない)
    const b = document.createElement('i'); b.className = 'rz'; b.title = tr('引っ張って大きさを変える'); e.append(b); b.onpointerdown = (v) => {
      v.preventDefault(); v.stopPropagation(); if (v.button) return; const M = this.ui.set.means, r = e.getBoundingClientRect(), s = $('#stage').getBoundingClientRect(), z0 = meanZ(this.ui.set), d0 = Math.max(20, Math.hypot(v.clientX - r.left, v.clientY - r.top)), x = r.left - s.left, y = r.top - s.top; this.drag = true; e.classList.add('moved', 'drag');
      const fix = () => { e.style.bottom = 'auto'; e.style.left = Math.max(6, Math.min(x, s.width - e.offsetWidth - 6)) + 'px'; e.style.top = Math.max(6, Math.min(y, s.height - e.offsetHeight - 6)) + 'px'; }; fix();
      const mv = (q) => { if (q.pointerId !== v.pointerId) return; M.z = Math.round(G.clamp(z0 * Math.hypot(q.clientX - r.left, q.clientY - r.top) / d0, .7, 3) * 100) / 100; e.style.setProperty('--mz', M.z); fix(); }, up = (q) => { if (q.pointerId !== v.pointerId) return; for (const [t, f] of [['pointermove', mv], ['pointerup', up], ['pointercancel', up]]) removeEventListener(t, f); this.drag = false; e.classList.remove('drag'); const R = e.getBoundingClientRect(); this.cfg.mean = [G.clamp((R.left - s.left - 6) / Math.max(1, s.width - R.width - 12), 0, 1), G.clamp((R.top - s.top - 6) / Math.max(1, s.height - R.height - 12), 0, 1)]; this.ui.app.saveSet(); legend(this.ui); this.place(); };
      for (const [t, f] of [['pointermove', mv], ['pointerup', up], ['pointercancel', up]]) addEventListener(t, f);
    };
  }
  float(k) { // 「移動/書く」「戻る/進む」「色の意味」・図面の上の案内: どこをつかんでもドラッグで動かせる。動かさなければ普通のタップ
    const e = $('#' + k); let d = null; const mv = (v) => { if (!d || v.pointerId !== d.id) return; if (!d.on) { if (Math.hypot(v.clientX - d.x, v.clientY - d.y) < 8) return; d.on = this.drag = true; e.classList.add('drag', 'moved'); if (k === 'tipbar') fit(true); } if (k === 'hist') $('#top').classList.toggle('drop', this.cfg.hf && !this.touch() && v.clientY < $('#top').getBoundingClientRect().bottom); const s = $('#stage').getBoundingClientRect(); e.style.bottom = 'auto'; e.style.left = Math.max(6, Math.min(s.width - e.offsetWidth - 6, v.clientX - d.dx - s.left)) + 'px'; e.style.top = Math.max(6, Math.min(s.height - e.offsetHeight - 6, v.clientY - d.dy - s.top)) + 'px'; };
    const up = (v) => { if (!d || v.pointerId !== d.id) return; const on = d.on; d = null; removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); if (!on) return; this.drag = false; e.classList.remove('drag'); this.skip = performance.now(); if (k === 'hist' && $('#top').classList.contains('drop')) { $('#top').classList.remove('drop'); if (v.type === 'pointerup') return this.hist(false); } if (v.type === 'pointerup') { const s = $('#stage').getBoundingClientRect(), r = e.getBoundingClientRect(); this.cfg[k] = [G.clamp((r.left - s.left - 6) / Math.max(1, s.width - r.width - 12), 0, 1), G.clamp((r.top - s.top - 6) / Math.max(1, s.height - r.height - 12), 0, 1)]; this.ui.app.saveSet(); } this.place(); };
    const grab = (v, o) => { d = { id: v.pointerId, x: v.clientX, y: v.clientY, ...o }; addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up); }; if (k === 'hist') this.grab = grab;
    e.addEventListener('pointerdown', (v) => { if (v.button || d) return; const r = e.getBoundingClientRect(); grab(v, { dx: v.clientX - r.left, dy: v.clientY - r.top, on: false }); });
    e.addEventListener('click', (v) => { if (performance.now() - (this.skip ?? -1e9) < 80) { v.stopPropagation(); v.preventDefault(); } }, true); e.addEventListener('contextmenu', (v) => v.preventDefault());
  }
  touch() { return $('#editor').classList.contains('touch'); }
  hist(on, at) { // パソコンの「戻る・進む」: 上のバーから出す・上のバーへ戻す
    this.cfg.hf = on; this.cfg.hist = on ? at || this.cfg.hist || [.5, 0] : null; this.ui.app.saveSet(); this.ui.toolChanged();
  }
  histGrip() { // 上のバーのつまみ。下へ引き出すと、好きな所に置ける。押すだけでも出る
    const b = this.ui.kit.btn('grip', '戻る・進むを移動', () => { if (performance.now() - (this.skip ?? -1e9) > 80) this.hist(true); }, { className: 'hu hg' });
    b.onpointerdown = (e) => { if (e.button) return; const x = e.clientX, y = e.clientY, off = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', off); removeEventListener('pointercancel', off); }, mv = (v) => { if (v.pointerId !== e.pointerId || Math.hypot(v.clientX - x, v.clientY - y) < 8) return; off(); this.hist(true); this.grab(v, { dx: 16, dy: 22, on: true }); this.drag = true; $('#hist').classList.add('drag', 'moved'); }; addEventListener('pointermove', mv); addEventListener('pointerup', off); addEventListener('pointercancel', off); }; return b;
  }
  grip(label, k, n = 1) { // n: 何本目のツールバーか
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'grip', title: tr(label) + tr('(ドラッグ) / メニュー(タップ)'), innerHTML: icon('grip') }); b.setAttribute('aria-label', tr(label)); b.dataset.pop = 1; let d = null; const el = () => (k === 'rail' ? this.el(n) : $('#' + k)), dock = $('#dock');
    b.onpointerdown = (e) => { if (e.button) return; b.setPointerCapture(e.pointerId); const r = el().getBoundingClientRect(); d = { x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, on: false }; };
    b.onpointermove = (e) => {
      if (!d) return; if (!d.on) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return; d.on = this.drag = true; this.ui.closePopups(); el().classList.add('free', 'drag'); if (k === 'rail') { el().dataset.at = 'float'; } const w = el().offsetWidth, h = el().offsetHeight; d.dx = Math.min(d.dx, w - 10); d.dy = Math.min(d.dy, h - 10); }
      el().style.left = e.clientX - d.dx + 'px'; el().style.top = e.clientY - d.dy + 'px'; d.to = k === 'rail' ? this.edge(e.clientX, e.clientY) : null; dock.hidden = !d.to; dock.dataset.to = d.to || '';
    };
    const end = (e, ok) => {
      const was = d; d = null; dock.hidden = true; if (!was?.on) return; this.drag = false; const s = $('#stage').getBoundingClientRect(), r = el().getBoundingClientRect(), c = this.cfg, f = [G.clamp((r.left - s.left - 6) / Math.max(1, s.width - r.width - 12), 0, 1), G.clamp((r.top - s.top - 6) / Math.max(1, s.height - r.height - 12), 0, 1)]; el().classList.remove('drag');
      if (ok) { if (k === 'bar') c.bar = f; else if (was.to) moveTo(this, n, was.to); else { const o = conf(this, n); o.rail = 'float'; o.rf = f; } this.ui.app.saveSet(); } this.moved = true; setTimeout(() => { this.moved = false; }, 50); this.apply(); this.ui.toolChanged();
    };
    b.onpointerup = (e) => end(e, true); b.onpointercancel = (e) => end(e, false); b.onclick = () => { if (this.moved) return; if (k === 'rail') railMenu(this.ui, b, n); else this.menu(k, b); }; return b;
  }
  edge(x, y) { const t = Math.max($('#top').getBoundingClientRect().bottom, $('#tabs').getBoundingClientRect().bottom), m = 54; return x < m ? 'left' : x > innerWidth - m ? 'right' : y < t + m ? 'top' : y > innerHeight - m ? 'bottom' : null; }
  menu(k, b) {
    const { btnT, el } = this.ui.kit, c = this.cfg, set = (f) => () => { f(); this.ui.app.saveSet(); this.ui.closePopups(); this.apply(); this.ui.toolChanged(); }, on = (x) => ({ className: x ? 'on' : '' });
    this.ui.pop(b, [btnT('dock-bottom', '下の中央に戻す', set(() => { c.bar = null; }), on(!c.bar)), btnT('dock-top', '上の中央へ', set(() => { c.bar = [.5, 0]; })), el('hr'), btnT('rect', '横長に表示', set(() => { c.wrap = false; }), on(!c.wrap)), btnT('pages', '縦長パネルで表示', set(() => { c.wrap = true; }), on(c.wrap)), el('hr'), btnT('minus', this.ui.set.barMin ? '設定バーを広げる' : '設定バーを小さくする', set(() => { this.ui.set.barMin = !this.ui.set.barMin; }))]);
  }
  // ---- 並び替え・編集の画面 ----
  customize() {
    const C = $('#cust'), { el, btn, btnT } = this.ui.kit, U = this.ui, S = U.set; U.closePopups(); C.hidden = false; let cur = null, sub = {};
    const tile = (id) => { const i = U.item(id), t = el('button', { type: 'button', className: 'tile' + (id === 'sep' ? ' sep' : isBar(id) ? ' bar' : ''), 'data-id': id, title: i.label, 'aria-label': i.label, html: (id === 'sep' ? '<i></i>' : icon(i.icon)) + '<small></small>' }); t.lastChild.textContent = tr(i.label); if (i.color) { const c = el('u'); c.style.background = i.color; t.append(c); } return U.face(t, i.face); };
    const A = el('div', { className: 'tiles', 'data-area': 'on' }), B = el('div', { className: 'tiles off', 'data-area': 'off' }), box = el('div', { className: 'cs' }), at = () => (cur ? (cur.on ? A : B).children[cur.i] : null), ids = (L) => [...L.children].map((t) => t.dataset.id);
    const fill = (all) => { const has = new Set(S.layout), off = ['sep', ...U.allItems().filter((x) => !has.has(x))]; if (all || ids(A).join() !== S.layout.join()) A.replaceChildren(...S.layout.map(tile)); if (all || ids(B).join() !== off.join()) B.replaceChildren(...off.map(tile)); }; // 変わらない側は作り直さない(動きが途切れないように)
    const pick = (on, i, see) => { const L = on ? A : B; cur = i >= 0 && L.children[i] ? { on, i, id: L.children[i].dataset.id } : null; for (const t of [...A.children, ...B.children]) { t.classList.remove('sel', 'set'); t.setAttribute('aria-pressed', 'false'); } const t = at(); t?.classList.add('sel'); t?.setAttribute('aria-pressed', 'true'); if (see) t?.scrollIntoView({ block: 'nearest' }); edit(); };
    const save = (t) => { // t: いま動かしたもの。続けて選んだ状態にする
      const l = ids(A), id = t?.dataset.id, on = t?.parentElement === A, i = on ? [...A.children].indexOf(t) : -1; if (l.join() !== S.layout.join()) { S.layout = l; this.apply(); U.app.saveSet(); this.redraw = null; U.toolChanged(); this.redraw = redraw; } fill(); if (id) { pick(on, on ? i : ids(B).indexOf(id), true); at()?.classList.add('set'); } };
    const step = (d) => { const t = at(), n = cur.i + d; if (!cur.on || !A.children[n]) return; this.slide([A, B], () => A.insertBefore(t, d < 0 ? A.children[n] : A.children[n].nextSibling)); save(t); };
    const swap = () => { const t = at(); if (!t) return; if (cur.on) { if (isBar(cur.id)) { cur = null; dropBar(U, num(t.dataset.id)); fill(); pick(true, -1); return; } if (cur.id === 'sep') { t.remove(); cur = null; save(); pick(true, -1); return; } B.append(t); } else A.append(cur.id === 'sep' ? t.cloneNode(true) : t); save(cur.on ? t : A.lastChild); };
    const edit = () => { // 選んだツールの設定
      if (!cur) { box.replaceChildren(el('p', {}, 'ツールを選ぶと、ここで色や太さなどを設定できます')); return; } const { id, on } = cur, I = U.item(id), P = S.presets.find((p) => 'fav:' + p.id === id), body = el('div', { className: 'bx' }), kids = [];
      const chips = (l, now, f) => el('div', { className: 'chips' }, l.map(([v, t]) => el('button', { type: 'button', className: v === now ? 'on' : '', onclick: () => f(v) }, t)));
      const head = el('div', { className: 'csh' }, U.face(el('i', { html: id === 'sep' ? '' : icon(I.icon) }), I.face), el('b', isBar(id) ? { 'data-bar': '' } : {}, I.label), ...(on ? [btn('left', '前へ移動', () => step(-1), { disabled: cur.i === 0 }), btn('right', '後へ移動', () => step(1), { disabled: cur.i === A.children.length - 1 })] : []), el('button', { type: 'button', className: on ? '' : 'primary', onclick: swap }, isBar(id) ? 'このバーをなくす' : on ? 'しまう' : 'バーに出す'), ...(on && !id.startsWith('g:') && !isBar(id) && kindOf(U, id) ? [btnT('copy', '複製', () => { dupTool(U, id, false); pick(true, cur.i + 1, true); })] : []));
      if (isBar(id)) { const n = num(id), again = () => { fill(true); pick(true, S.layout.indexOf(id)); }; body.className = ''; body.append(el('p', {}, 'この印から後ろのツールが、このバーに入ります。印もドラッグで動かせます'), el('div', { className: 'cust-s' }, ...sidePick(U, n, again)), colPick(U, n, again)); }
      else if (id.startsWith('g:')) { const l = U.groupTools(id.slice(2)), t = l.includes(sub[id]) ? sub[id] : l.includes(U.t.tool) ? U.t.tool : I.icon; kids.push(chips(l.map((x) => [x, U.toolName(x)]), t, (v) => { sub[id] = v; edit(); })); U.bar({ t, box: body }); }
      else if (P) { kids.push(el('div', { className: 'chips' }, btnT('edit', '名前を付ける', async () => { const n = await U.ask('お気に入りの名前', P.name || '', '例: 赤の細線'); if (n != null) { P.name = n.trim(); done(); } }), btnT('trash', 'お気に入りから外す', () => { S.presets = S.presets.filter((p) => p !== P); S.layout = S.layout.filter((x) => x !== id); cur = null; done(); }))); if (P.t === 'stamp') { U.useFav(P, false); U.bar({ t: P.t, box: body }); } else U.bar({ t: P.t, st: P.s, box: body }); }
      else if (id === 'finger') kids.push(chips([['auto', '自動(ペン検出で移動)'], ['on', '常に書く'], ['off', '常に移動']], S.finger, (v) => { S.finger = v; U.t.slide = false; done(); })); else if (id === 'osnap') kids.push(chips([[true, '入'], [false, '切']], !!S.osnap, (v) => { if (!!S.osnap !== v) U.snapToggle(); }));
      else if (id === 'ruler') body.append(this.ruler.panel()); else if (id === 'sep') body.append(el('p', {}, 'ツールの間に入れる線です')); else if (S.styles[id]) { if (id === 'stamp') U.toBase(id); U.bar({ t: id, box: body }); } else body.append(el('p', {}, 'このツールに、色や太さの設定はありません'));
      const y = box.scrollTop; box.replaceChildren(head, ...kids, body); box.scrollTop = y;
    };
    const done = () => { U.app.saveSet(); U.toolChanged(); }, redraw = () => { if (C.hidden || C.querySelector('.ghost')) return; const c = cur; fill(true); if (c) { const L = c.on ? A : B; pick(c.on, L.children[c.i]?.dataset.id === c.id ? c.i : ids(L).indexOf(c.id)); } else pick(true, -1); }; this.redraw = redraw;
    this.sortable(C, A, B, save, (t) => { const on = t.parentElement === A; pick(on, [...t.parentElement.children].indexOf(t)); }); fill();
    const size = el('div', { className: 'chips' }), sz = () => size.replaceChildren(...[['s', '小'], ['m', '標準'], ['l', '大']].map(([v, t]) => el('button', { type: 'button', className: S.size === v ? 'on' : '', onclick: () => { S.size = v; U.app.saveSet(); this.apply(); U.toolChanged(); sz(); } }, t))); sz();
    const close = () => { C.hidden = true; this.redraw = null; }; this.closeCust = close;
    C.replaceChildren(el('div', { className: 'ch' }, el('h2', {}, 'ツールの並び替え、編集'), el('button', { type: 'button', className: 'primary', onclick: close }, '完了')), el('div', { className: 'cb' },
      el('p', {}, '選ぶと、下で設定を変えられます。ドラッグで並べ替えます(指は少し押してから)。'), el('h3', {}, 'バーに出すツール'), A, el('div', { className: 'chips', style: 'margin-top:8px' }, btnT('plus', 'バーを追加', () => { const n = addBar(U); if (!n) return U.toast('バーは4本までです'); fill(true); pick(true, S.layout.indexOf('bar:' + n), true); })), el('h3', {}, 'しまってあるツール'), B, el('h3', {}, 'ボタンの大きさ'), size,
      el('div', { className: 'chips', style: 'margin-top:18px' }, el('button', { type: 'button', onclick: () => U.keyDialog() }, 'ショートカットキー'), el('button', { type: 'button', className: 'danger', onclick: async () => { if (await U.confirm('初期の並びに戻す', 'ツールの並びとバーの位置を最初の状態に戻します。お気に入りと色の設定は残ります。', '戻す')) { S.layout = defLayout(S.presets); S.ui = structuredClone(UIDEF); S.size = 'm'; S.barMin = false; cur = null; U.app.saveSet(); this.apply(); U.toolChanged(); sz(); } } }, '初期の並びに戻す'))), box);
    const t = U.t.tool, i = S.layout.findIndex((x) => x === t || (x.startsWith('g:') && U.groupTools(x.slice(2)).includes(t))); pick(true, S.layout.includes(t) ? S.layout.indexOf(t) : i, true);
  }
  slide(Ls, f) { // 並びが変わったとき、ほかのツールを今の場所からすべらせる
    const T = Ls.flatMap((L) => [...L.children]), b = new Map(T.map((t) => [t, t.getBoundingClientRect()])); f(); if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; for (const t of T) { const p = b.get(t); if (!t.isConnected) continue; for (const a of t.getAnimations()) if (a.id === 'slide') a.cancel(); const q = t.getBoundingClientRect(), x = p.left - q.left, y = p.top - q.top; if (Math.abs(x) + Math.abs(y) > 1) t.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 170, easing: 'ease-out', id: 'slide' }); }
  }
  settle(Ls) { for (const L of Ls) for (const a of L.getAnimations({ subtree: true })) if (a.id === 'slide') a.finish(); } // すべっている途中の物を行き先へ着かせる。途中の位置で置く場所を決めると、1つ隣に入る
  sortable(root, A, B, save, tap) {
    let d = null; const still = () => { this.dragged = true; setTimeout(() => { this.dragged = false; }, 50); };
    const start = () => { d.on = true; const r = d.t.getBoundingClientRect(); d.g = d.t.cloneNode(true); d.g.className += ' ghost'; d.g.style.width = r.width + 'px'; d.g.style.height = r.height + 'px'; d.dx = d.x - r.left; d.dy = d.y - r.top; d.t.classList.add('lift'); root.append(d.g); root.classList.add('moving'); pos(d.x, d.y); mark(); }, pos = (x, y) => { d.g.style.left = x - d.dx + 'px'; d.g.style.top = y - d.dy + 'px'; }, mark = () => { for (const L of [A, B]) L.classList.toggle('over', !!d?.on && d.t.parentElement === L); };
    const down = (e) => { const t = e.target.closest('.tile'); if (!t || e.button || d) return; d = { t, x: e.clientX, y: e.clientY, id: e.pointerId, on: false, touch: e.pointerType === 'touch', wait: 0 }; if (d.touch) d.tm = setTimeout(() => { if (d) start(); }, 170); };
    const seat = () => { // 指の下へ入れる。すべっている間は待つ(行ったり来たりを防ぐ)
      if (!d?.on) return; clearTimeout(d.tw); const now = performance.now(), [x, y] = d.p; if (now < d.wait) { d.tw = setTimeout(seat, d.wait - now + 5); return; } this.settle([A, B]);
      const h = document.elementsFromPoint(x, y), z = h.find((n) => n === A || n === B), o = h.find((n) => n.classList?.contains('tile') && n !== d.g && n !== d.t && (n.parentElement === A || n.parentElement === B)); let L, ref; if (o) { const q = o.getBoundingClientRect(), S = o.parentElement, k = [...S.children]; L = S; ref = d.t.parentElement === S ? (k.indexOf(d.t) < k.indexOf(o) ? o.nextSibling : o) : x < q.left + q.width / 2 ? o : o.nextSibling; } else if (z && d.t.parentElement !== z) { L = z; ref = null; } else return;
      if (d.t.parentElement === L && (ref === d.t || ref === d.t.nextSibling)) return; this.slide([A, B], () => L.insertBefore(d.t, ref)); d.wait = now + 180; mark();
    };
    const roll = () => { if (!d?.on) return; const sc = root.querySelector('.cb'), r = sc.getBoundingClientRect(), y = d.p[1], v = y < r.top + 40 ? -7 : y > r.bottom - 40 ? 7 : 0; if (v) { const o = sc.scrollTop; sc.scrollTop += v; if (sc.scrollTop !== o) seat(); d.rf = requestAnimationFrame(roll); } else d.rf = 0; };
    const move = (e) => { if (!d || e.pointerId !== d.id) return; if (!d.on) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return; if (d.touch) { clearTimeout(d.tm); d = null; return; } start(); } d.p = [e.clientX, e.clientY]; pos(...d.p); seat(); if (!d.rf) roll(); };
    const up = (e) => { if (!d || e.pointerId !== d.id) return; clearTimeout(d.tm); clearTimeout(d.tw); cancelAnimationFrame(d.rf); if (d.on) { if (d.p) { d.wait = 0; seat(); clearTimeout(d.tw); } const x = d; d = null; x.g.remove(); x.t.classList.remove('lift'); root.classList.remove('moving'); mark(); still(); save(x.t); } else d = null; };
    for (const L of [A, B]) { L.onpointerdown = down; L.onclick = (e) => { const t = e.target.closest('.tile'); if (t && !this.dragged) tap(t); }; L.onkeydown = (e) => { const t = e.target.closest('.tile'), k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!t || !k || L !== A) return; e.preventDefault(); e.stopPropagation(); const i = [...A.children].indexOf(t) + k, o = A.children[i]; if (o) { A.insertBefore(t, k < 0 ? o : o.nextSibling); save(t); A.children[i]?.focus(); } }; }
    root.onpointermove = move; root.onpointerup = up; root.onpointercancel = up; if (!root.dataset.t) { root.dataset.t = 1; root.addEventListener('touchmove', (e) => { if (root.querySelector('.ghost')) e.preventDefault(); }, { passive: false }); }
  }
}

// 画面上の定規。縁の近くから書き始めると、縁に沿った直線になる。目盛りは縮尺(なければ紙の上)のmm
export const RULER = { c: '#ffe9a6', op: .85, h: 64, px: 0, mm: 0, tick: true }; // px:画面での長さ(0=自動) mm:実寸で決めた長さ
const RC = [['#ffe9a6', '黄'], ['#bfe0ff', '青'], ['#c9f0c4', '緑'], ['#ffd0de', '桃'], ['#e3e7ec', '灰'], ['#2b3442', '黒']];
class Ruler {
  constructor(ui) {
    this.ui = ui; this.r = { x: 0, y: 0, a: 0 }; const e = (this.el = $('#ruler')); e.innerHTML = `<canvas></canvas>${[-1, 1].map((n) => `<i data-e="${n}" class="tn">${icon('rotr')}</i><i data-l="${n}" class="st">${icon('stretch')}</i>`).join('')}<span class="rc"><button type="button" data-k="a"></button><button type="button" data-k="s" data-pop="1"><em></em><span></span></button><small></small></span>`; let d = null;
    const act = async (k) => { if (k === 's') return this.menu(); if (k !== 'a') return; const t = await ui.ask('定規の角度(度)', String(this.deg()), '', 'text'), n = parseFloat(String(t ?? '').normalize('NFKC')); if (isFinite(n)) { this.r.a = -n * Math.PI / 180; this.draw(); } };
    e.onpointerdown = (v) => { v.stopPropagation(); e.setPointerCapture(v.pointerId); const s = this.at(v); d = { s, r: { ...this.r }, e: +v.target.dataset?.e || 0, l: +v.target.dataset?.l || 0, L: this.L, k: v.target.closest?.('button')?.dataset.k, m: false }; if (d.k !== 's') ui.closePopups(); };
    e.onpointermove = (v) => { if (!d) return; const s = this.at(v); if (G.dist(s, d.s) > 4) d.m = true; if (!d.m) return; if (d.l) return this.stretch(d, s); if (d.e) { const an = (p) => Math.atan2(p[1] - d.r.y, p[0] - d.r.x); let a = d.r.a + an(s) - an(d.s); const g = Math.PI / 12, n = Math.round(a / g) * g; if (Math.abs(a - n) < .03) a = n; this.r.a = a; } else { this.r.x = d.r.x + s[0] - d.s[0]; this.r.y = d.r.y + s[1] - d.s[1]; } this.draw(); };
    e.onpointerup = (v) => { const q = d; d = null; if (q && !q.m) act(q.k); else if (q?.l) { ui.app.saveSet(); this.draw(); } }; e.onpointercancel = () => { d = null; this.draw(); };
    e.addEventListener('click', (v) => { if (!v.detail) act(v.target.closest('button')?.dataset.k); }); // キーボードから
    const re = () => { if (this.on) this.draw(); }; ui.v.onview.push(re); ui.m.addEventListener('change', re);
  }
  get s() { return { ...RULER, ...this.ui.set.ruler }; }
  put(o) { this.ui.set.ruler = { ...this.s, ...o }; this.ui.app.saveSet(); if (this.on) this.draw(); }
  at(v) { return [v.clientX - this.ui.v.ox, v.clientY - this.ui.v.oy]; }
  deg() { let d = -this.r.a * 180 / Math.PI; d = ((d % 180) + 180) % 180; return Math.round(d * 10) / 10 % 180; }
  stretch(d, s) { // 端のつまみで伸び縮み。反対の端と角度は動かさない
    const v = this.ui.v, S = this.s, { k } = this.unit(), ux = Math.cos(d.r.a) * d.l, uy = Math.sin(d.r.a) * d.l, far = Math.min(ux > 1e-6 ? (v.W - d.r.x) / ux : ux < -1e-6 ? -d.r.x / ux : 1e9, uy > 1e-6 ? (v.H - d.r.y) / uy : uy < -1e-6 ? -d.r.y / uy : 1e9), hi = Math.min(Math.max(v.W, v.H) * 3, d.L + 2 * far); // 真ん中が画面の外へ出ない長さまで
    let L = d.L + (s[0] - d.s[0]) * ux + (s[1] - d.s[1]) * uy; if (this.step) L = Math.round(L / k / this.step) * this.step * k; L = Math.max(60, Math.min(L, hi)); // 目盛りにそろえる
    this.r.x = d.r.x + ux * (L - d.L) / 2; this.r.y = d.r.y + uy * (L - d.L) / 2; this.ui.set.ruler = { ...S, ...(S.mm ? { mm: L / k } : { px: L, mm: 0 }) }; this.draw(); this.el.querySelector('.rc button').textContent = this.len();
  }
  len() { const n = this.size() / this.unit().k; return (n >= 100 ? Math.round(n) : Math.round(n * 10) / 10).toLocaleString('en-US') + 'mm'; }
  toggle() { const v = this.ui.v; this.on = !this.on; this.el.hidden = !this.on; if (this.on) { this.r = { x: v.W / 2, y: v.H / 2, a: 0 }; this.draw(); } return this.on; }
  unit() { const v = this.ui.v, p = v.pageAt(this.r.x, this.r.y) || this.ui.m.pages[v.current()], f = p?.mmpp || 25.4 / 72; return { k: v.v.z / f, real: !!p?.mmpp }; } // k: 1mmが画面の何pxか
  size() { const v = this.ui.v, S = this.s, { k } = this.unit(), M = Math.max(v.W, v.H); return G.clamp(S.mm ? S.mm * k : S.px || Math.min(560, v.W * .7), 60, M * 3); }
  draw() {
    const { r, el } = this, v = this.ui.v, S = this.s, u = this.unit(), L = this.L = this.size(), H = this.H = S.h; r.x = G.clamp(r.x, 0, v.W); r.y = G.clamp(r.y, 0, v.H); el.style.width = L + 'px'; el.style.height = H + 'px'; el.style.transform = `translate(${r.x - L / 2}px,${r.y - H / 2}px) rotate(${r.a}rad)`;
    const n = parseInt(S.c.slice(1), 16), mix = [n >> 16, (n >> 8) & 255, n & 255].map((c) => c * S.op + 255 * (1 - S.op)), ink = (mix[0] * .299 + mix[1] * .587 + mix[2] * .114) > 125 ? '#1d1a10' : '#fff', up = Math.cos(r.a) < -1e-6, core = el.querySelector('.rc'); el.style.color = ink; el.dataset.thin = H < 56 ? '1' : '';
    core.style.transform = up ? 'rotate(180deg)' : ''; core.children[0].textContent = this.deg() + '°'; core.children[0].setAttribute('aria-label', tr('定規の角度(度)')); core.children[1].setAttribute('aria-label', tr('定規の設定')); core.children[1].title = tr('定規の設定'); core.children[1].lastChild.textContent = L < 210 ? '' : tr('色・透明度'); core.children[1].firstChild.style.background = S.c; core.children[2].textContent = S.tick && L >= 255 ? tr(u.real ? '実寸mm' : '紙のmm') : '';
    const c = el.querySelector('canvas'), q = Math.min(2, devicePixelRatio || 1); c.width = Math.round(L * q); c.height = Math.round(H * q); const x = c.getContext('2d'); x.scale(q, q); x.globalAlpha = S.op; x.fillStyle = S.c; x.fillRect(0, 0, L, H); x.globalAlpha = 1; x.strokeStyle = x.fillStyle = ink; x.lineWidth = 1; x.strokeRect(.5, .5, L - 1, H - 1); this.step = 0; if (!S.tick) return;
    let m = 10 ** Math.floor(Math.log10(5 / u.k)); m = [1, 2, 5, 10].map((z) => z * m).find((z) => z * u.k >= 5 - 1e-9) || m * 10; this.step = m; // 1目盛り(mm)。5px以上あく大きさ
    const both = H >= 56, w = core.offsetWidth / 2 + 6, z = both ? 1 : .8, N = Math.floor(L / (m * u.k) + 1e-6), dec = Math.max(0, -Math.floor(Math.log10(m * 10) + 1e-9)); x.font = `600 ${both ? 11 : 10}px system-ui,sans-serif`; x.textBaseline = 'middle'; x.textAlign = 'center'; x.beginPath(); let end = -99; const T = [];
    for (let i = 0; i <= N; i++) { const X = i * m * u.k, h = (i % 10 ? (i % 5 ? 6 : 10) : 14) * z; x.moveTo(X, 0); x.lineTo(X, h); if (both) { x.moveTo(X, H); x.lineTo(X, H - h); } if (i % 10) continue; const t = (i * m).toLocaleString('en-US', { maximumFractionDigits: dec }), W = x.measureText(t).width, C = G.clamp(X, W / 2 + 3, L - W / 2 - 3); if (C - W / 2 < end + 6 || Math.abs(C - X) > W / 2 + 4) continue; end = C + W / 2; if (H < 100 && Math.abs(C - L / 2) < w + W / 2) continue; T.push([t, C]); }
    x.stroke(); for (const [t, C] of T) for (const y of both ? [20, H - 20] : [H - 11]) { x.save(); x.translate(C, y); if (up) x.rotate(Math.PI); x.fillText(t, 0, 0); x.restore(); } this.labels = T;
  }
  menu(fresh) { if (!$('#pop').hidden && $('#pop .rp')) return this.ui.closePopups(); this.ui.pop({ closest: () => null, getBoundingClientRect: () => this.el.getBoundingClientRect() }, [this.ui.kit.el('h3', { className: 'rh' }, '定規の色・透明度・長さ'), this.panel()]); if (fresh) { const e = this.el.getBoundingClientRect(), P = $('#pop').getBoundingClientRect(), d = e.bottom + 10 - P.top; if (d > 0 && P.bottom > e.top) { this.r.y = Math.max(this.H / 2 + 12, this.r.y - d); this.draw(); } } } // 出した直後だけ、設定に隠れない所まで定規を上げる
  panel() { // 長さ・太さ・透明度・色・目盛り(定規の歯車と、ツールの編集画面で使う)
    const { el } = this.ui.kit, U = this.ui, v = U.v, box = el('div', { className: 'bx rp' }), mm = () => this.len();
    const range = (l, min, max, step, val, txt, set, ask) => { const o = el('button', { type: 'button', className: 'val', title: tr(l) + tr('を数字で入力'), onclick: ask }, raw(txt())), g = el('input', { type: 'range', min, max, step, value: val, 'aria-label': l, oninput: () => { set(+g.value); o.textContent = txt(); } }); return el('span', { className: 'rg', role: 'group', 'aria-label': l }, l, g, o); };
    const num = async (l, now, f) => { U.closePopups(); const t = await U.ask(l, String(now), '', 'text'), n = parseFloat(String(t ?? '').normalize('NFKC').replace(/,/g, '')); if (n > 0) { f(n); fill(); } };
    const fill = () => { const S = this.s, M = Math.max(v.W, v.H), known = RC.some(([c]) => c === S.c), inp = el('input', { type: 'color', value: S.c, 'aria-label': 'ほかの色', oninput: () => this.put({ c: inp.value }), onchange: fill });
      box.replaceChildren(...RC.map(([c, n]) => el('button', { type: 'button', className: 'sw' + (S.c === c ? ' on' : ''), title: n, 'aria-label': tr('色: ') + tr(n), onclick: () => { this.put({ c }); fill(); } }, el('i', { style: `background:${c}` }))), el('span', { className: 'cust sw' + (known ? '' : ' on'), title: 'ほかの色' }, el('i', known ? {} : { style: `background:${S.c}!important` }), inp),
        range('不透明度', 10, 100, 5, S.op * 100, () => Math.round(this.s.op * 100) + '%', (n) => this.put({ op: n / 100 }), () => num('不透明度', Math.round(S.op * 100), (n) => this.put({ op: G.clamp(n, 10, 100) / 100 }))),
        range('長さ', 120, Math.round(M * 1.6), 1, this.size(), mm, (n) => this.put({ px: n, mm: 0 }), () => num(this.unit().real ? '定規の長さ(実寸mm)' : '定規の長さ(紙のmm)', Math.round(this.size() / this.unit().k * 10) / 10, (n) => this.put({ mm: n }))),
        range('太さ', 40, 120, 2, S.h, () => this.s.h + '', (n) => this.put({ h: n }), () => num('太さ', S.h, (n) => this.put({ h: G.clamp(Math.round(n), 40, 120) }))),
        el('label', { className: 'ck' }, el('input', { type: 'checkbox', checked: S.tick, onchange: (e) => this.put({ tick: e.target.checked }) }), '目盛りを出す'), el('p', {}, this.unit().real ? '目盛りは、設定した縮尺の実寸です。長さの数字を押すと、mmで決められます' : '縮尺を設定すると、目盛りが実寸になります。今は紙の上のmmです')); }; fill(); return box;
  }
  edge(s) { // 縁の近くなら、縁へ下ろす関数を返す
    if (!this.on) return null; const { x, y, a } = this.r, h = this.H / 2, c = Math.cos(a), n = Math.sin(a), dx = s[0] - x, dy = s[1] - y, u = dx * c + dy * n, w = -dx * n + dy * c; if (Math.abs(u) > this.L / 2 + 10 || Math.abs(Math.abs(w) - h) > 26) return null; const k = Math.sign(w) * (h + 1);
    return (q) => { const t = (q[0] - x) * c + (q[1] - y) * n; return [x + t * c - k * n, y + t * n + k * c]; };
  }
}
