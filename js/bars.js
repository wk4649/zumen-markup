// バーの位置(移動・固定・浮かせる)、ツールの並べ替え、定規
import { tr } from './i18n.js';
import * as G from './geom.js';
import { icon } from './icons.js';
const $ = (s) => document.querySelector(s);
export const phone = () => innerWidth <= 640;
export const UIDEF = { d: { rail: 'left', rf: [.02, .1], rv: true, bar: null, wrap: false }, m: { rail: 'bottom', rf: [.02, .1], rv: true, bar: null, wrap: false } };
export const defLayout = (presets) => ['hand', 'g:select', 'sep', ...presets.map((p) => 'fav:' + p.id), 'sep', 'pen', 'hl', 'eraser', 'line', 'g:text', 'g:shape', 'g:mark', 'refer', 'g:measure', 'stamp', 'image', 'sign', 'g:other', 'sep', 'osnap', 'ruler', 'finger', 'custom'];

export class Bars {
  constructor(ui) { this.ui = ui; }
  get cfg() { return this.ui.set.ui[phone() ? 'm' : 'd']; }
  init() {
    this.grips(); this.ruler = new Ruler(this.ui); this.float('seg'); this.float('hist'); this.float('mean'); new ResizeObserver(() => this.place()).observe($('#stage')); addEventListener('resize', () => { this.apply(); this.ui.toolChanged(); });
    $('#rail').addEventListener('contextmenu', (e) => { if (e.target.closest('.fav')) return; e.preventDefault(); this.customize(); });
  }
  grips() { this.gripR?.remove(); this.gripB?.remove(); this.gripR = this.grip('ツールバーを移動', 'rail'); this.gripB = this.grip('設定バーを移動', 'bar'); }
  apply() { // 設定 → 画面配置
    const E = $('#editor'), c = this.cfg, R = $('#rail'); E.dataset.rail = c.rail; R.classList.toggle('hz', c.rail === 'top' || c.rail === 'bottom' || (c.rail === 'float' && !c.rv)); E.dataset.size = this.ui.set.size; E.classList.toggle('wrap', !!c.wrap); E.classList.toggle('min', !!this.ui.set.barMin); this.place();
  }
  place() {
    const s = $('#stage').getBoundingClientRect(), c = this.cfg, put = (el, f) => { if (!f) { el.style.left = el.style.top = el.style.maxWidth = ''; el.classList.remove('free'); return; } el.classList.add('free'); el.style.maxWidth = s.width - 12 + 'px'; const w = el.offsetWidth, h = el.offsetHeight; el.style.left = s.left + 6 + f[0] * Math.max(0, s.width - w - 12) + 'px'; el.style.top = s.top + 6 + f[1] * Math.max(0, s.height - h - 12) + 'px'; };
    if (this.drag) return; const B = $('#bar'); put($('#rail'), c.rail === 'float' ? c.rf : null); put(B, c.bar); const g = $('#seg'), b = !c.bar && B.childElementCount ? Math.max(12, s.bottom - B.getBoundingClientRect().top + 8) : 12;
    const flt = (e, f, bottom) => { e.classList.toggle('moved', !!f); const x = e.style; if (f) { x.left = 6 + f[0] * Math.max(0, s.width - e.offsetWidth - 12) + 'px'; x.top = 6 + f[1] * Math.max(0, s.height - e.offsetHeight - 12) + 'px'; x.bottom = 'auto'; } else { x.left = x.top = ''; x.bottom = bottom + 'px'; } }; flt(g, c.seg, b); const mn = $('#mean'); flt(mn, c.mean, 0); if (!c.mean) mn.style.bottom = 'auto'; flt($('#hist'), c.hist, b + (g.hidden || c.seg ? 0 : g.offsetHeight + 8));
  }
  float(k) { // 「移動/書く」「戻る/進む」: どこをつかんでもドラッグで動かせる。動かさなければ普通のタップ
    const e = $('#' + k); let d = null; const mv = (v) => { if (!d || v.pointerId !== d.id) return; if (!d.on) { if (Math.hypot(v.clientX - d.x, v.clientY - d.y) < 8) return; d.on = this.drag = true; e.classList.add('drag', 'moved'); } const s = $('#stage').getBoundingClientRect(); e.style.bottom = 'auto'; e.style.left = Math.max(6, Math.min(s.width - e.offsetWidth - 6, v.clientX - d.dx - s.left)) + 'px'; e.style.top = Math.max(6, Math.min(s.height - e.offsetHeight - 6, v.clientY - d.dy - s.top)) + 'px'; };
    const up = (v) => { if (!d || v.pointerId !== d.id) return; const on = d.on; d = null; removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); if (!on) return; this.drag = false; e.classList.remove('drag'); this.skip = performance.now(); if (v.type === 'pointerup') { const s = $('#stage').getBoundingClientRect(), r = e.getBoundingClientRect(); this.cfg[k] = [G.clamp((r.left - s.left - 6) / Math.max(1, s.width - r.width - 12), 0, 1), G.clamp((r.top - s.top - 6) / Math.max(1, s.height - r.height - 12), 0, 1)]; this.ui.app.saveSet(); } this.place(); };
    e.addEventListener('pointerdown', (v) => { if (v.button || d) return; const r = e.getBoundingClientRect(); d = { id: v.pointerId, x: v.clientX, y: v.clientY, dx: v.clientX - r.left, dy: v.clientY - r.top, on: false }; addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up); });
    e.addEventListener('click', (v) => { if (performance.now() - (this.skip ?? -1e9) < 80) { v.stopPropagation(); v.preventDefault(); } }, true); e.addEventListener('contextmenu', (v) => v.preventDefault());
  }
  grip(label, k) {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'grip', title: tr(label) + tr('(ドラッグ) / メニュー(タップ)'), innerHTML: icon('grip') }); b.setAttribute('aria-label', tr(label)); b.dataset.pop = 1; let d = null; const el = () => $('#' + k), dock = $('#dock');
    b.onpointerdown = (e) => { if (e.button) return; b.setPointerCapture(e.pointerId); const r = el().getBoundingClientRect(); d = { x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, on: false }; };
    b.onpointermove = (e) => {
      if (!d) return; if (!d.on) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return; d.on = this.drag = true; this.ui.closePopups(); el().classList.add('free', 'drag'); if (k === 'rail') { $('#editor').dataset.rail = 'float'; } const w = el().offsetWidth, h = el().offsetHeight; d.dx = Math.min(d.dx, w - 10); d.dy = Math.min(d.dy, h - 10); }
      el().style.left = e.clientX - d.dx + 'px'; el().style.top = e.clientY - d.dy + 'px'; d.to = k === 'rail' ? this.edge(e.clientX, e.clientY) : null; dock.hidden = !d.to; dock.dataset.to = d.to || '';
    };
    const end = (e, ok) => {
      const was = d; d = null; dock.hidden = true; if (!was?.on) return; this.drag = false; const s = $('#stage').getBoundingClientRect(), r = el().getBoundingClientRect(), c = this.cfg, f = [G.clamp((r.left - s.left - 6) / Math.max(1, s.width - r.width - 12), 0, 1), G.clamp((r.top - s.top - 6) / Math.max(1, s.height - r.height - 12), 0, 1)]; el().classList.remove('drag');
      if (ok) { if (k === 'bar') c.bar = f; else if (was.to) c.rail = was.to; else { c.rail = 'float'; c.rf = f; } this.ui.app.saveSet(); } this.moved = true; setTimeout(() => { this.moved = false; }, 50); this.apply(); this.ui.toolChanged();
    };
    b.onpointerup = (e) => end(e, true); b.onpointercancel = (e) => end(e, false); b.onclick = () => { if (!this.moved) this.menu(k, b); }; return b;
  }
  edge(x, y) { const t = $('#top').getBoundingClientRect().bottom, m = 54; return x < m ? 'left' : x > innerWidth - m ? 'right' : y < t + m ? 'top' : y > innerHeight - m ? 'bottom' : null; }
  menu(k, b) {
    const { btnT, el } = this.ui.kit, c = this.cfg, set = (f) => () => { f(); this.ui.app.saveSet(); this.ui.closePopups(); this.apply(); this.ui.toolChanged(); }, on = (x) => ({ className: x ? 'on' : '' });
    if (k === 'rail') this.ui.pop(b, [...[['left', '左に固定'], ['right', '右に固定'], ['top', '上に固定'], ['bottom', '下に固定']].map(([v, t]) => btnT('dock-' + v, t, set(() => { c.rail = v; }), on(c.rail === v))), btnT('grip', '浮かせる(縦)', set(() => { c.rail = 'float'; c.rv = true; }), on(c.rail === 'float' && c.rv)), btnT('grip', '浮かせる(横)', set(() => { c.rail = 'float'; c.rv = false; }), on(c.rail === 'float' && !c.rv)), el('hr'), btnT('settings', 'ツールの並び替え、編集', () => { this.ui.closePopups(); this.customize(); })]);
    else this.ui.pop(b, [btnT('dock-bottom', '下の中央に戻す', set(() => { c.bar = null; }), on(!c.bar)), btnT('dock-top', '上の中央へ', set(() => { c.bar = [.5, 0]; })), el('hr'), btnT('rect', '横長に表示', set(() => { c.wrap = false; }), on(!c.wrap)), btnT('pages', '縦長パネルで表示', set(() => { c.wrap = true; }), on(c.wrap)), el('hr'), btnT('minus', this.ui.set.barMin ? '設定バーを広げる' : '設定バーを小さくする', set(() => { this.ui.set.barMin = !this.ui.set.barMin; }))]);
  }
  // ---- 並び替え・編集の画面 ----
  customize() {
    const C = $('#cust'), { el, btn, btnT } = this.ui.kit, U = this.ui, S = U.set; U.closePopups(); C.hidden = false; let cur = null, sub = {};
    const tile = (id) => { const i = U.item(id), t = el('button', { type: 'button', className: 'tile' + (id === 'sep' ? ' sep' : ''), 'data-id': id, title: i.label, 'aria-label': i.label, html: (id === 'sep' ? '<i></i>' : icon(i.icon)) + '<small></small>' }); t.lastChild.textContent = tr(i.label); if (i.color) { const c = el('u'); c.style.background = i.color; t.append(c); } return t; };
    const A = el('div', { className: 'tiles', 'data-area': 'on' }), B = el('div', { className: 'tiles off', 'data-area': 'off' }), box = el('div', { className: 'cs' }), at = () => (cur ? (cur.on ? A : B).children[cur.i] : null), ids = (L) => [...L.children].map((t) => t.dataset.id);
    const fill = (all) => { const has = new Set(S.layout), off = ['sep', ...U.allItems().filter((x) => !has.has(x))]; if (all || ids(A).join() !== S.layout.join()) A.replaceChildren(...S.layout.map(tile)); if (all || ids(B).join() !== off.join()) B.replaceChildren(...off.map(tile)); }; // 変わらない側は作り直さない(動きが途切れないように)
    const pick = (on, i, see) => { const L = on ? A : B; cur = i >= 0 && L.children[i] ? { on, i, id: L.children[i].dataset.id } : null; for (const t of [...A.children, ...B.children]) { t.classList.remove('sel', 'set'); t.setAttribute('aria-pressed', 'false'); } const t = at(); t?.classList.add('sel'); t?.setAttribute('aria-pressed', 'true'); if (see) t?.scrollIntoView({ block: 'nearest' }); edit(); };
    const save = (t) => { // t: いま動かしたもの。続けて選んだ状態にする
      const l = ids(A), id = t?.dataset.id, on = t?.parentElement === A, i = on ? [...A.children].indexOf(t) : -1; if (l.join() !== S.layout.join()) { S.layout = l; U.app.saveSet(); this.redraw = null; U.toolChanged(); this.redraw = redraw; } fill(); if (id) { pick(on, on ? i : ids(B).indexOf(id), true); at()?.classList.add('set'); } };
    const step = (d) => { const t = at(), n = cur.i + d; if (!cur.on || !A.children[n]) return; this.slide([A, B], () => A.insertBefore(t, d < 0 ? A.children[n] : A.children[n].nextSibling)); save(t); };
    const swap = () => { const t = at(); if (!t) return; if (cur.on) { if (cur.id === 'sep') { t.remove(); cur = null; save(); pick(true, -1); return; } B.append(t); } else A.append(cur.id === 'sep' ? t.cloneNode(true) : t); save(cur.on ? t : A.lastChild); };
    const edit = () => { // 選んだツールの設定
      if (!cur) { box.replaceChildren(el('p', {}, 'ツールを選ぶと、ここで色や太さなどを設定できます')); return; } const { id, on } = cur, I = U.item(id), P = S.presets.find((p) => 'fav:' + p.id === id), body = el('div', { className: 'bx' }), kids = [];
      const chips = (l, now, f) => el('div', { className: 'chips' }, l.map(([v, t]) => el('button', { type: 'button', className: v === now ? 'on' : '', onclick: () => f(v) }, t)));
      const head = el('div', { className: 'csh' }, el('i', { html: id === 'sep' ? '' : icon(I.icon) }), el('b', {}, I.label), ...(on ? [btn('left', '前へ移動', () => step(-1), { disabled: cur.i === 0 }), btn('right', '後へ移動', () => step(1), { disabled: cur.i === A.children.length - 1 })] : []), el('button', { type: 'button', className: on ? '' : 'primary', onclick: swap }, on ? 'しまう' : 'バーに出す'));
      if (id.startsWith('g:')) { const l = U.groupTools(id.slice(2)), t = l.includes(sub[id]) ? sub[id] : l.includes(U.t.tool) ? U.t.tool : I.icon; kids.push(chips(l.map((x) => [x, U.toolName(x)]), t, (v) => { sub[id] = v; edit(); })); U.bar({ t, box: body }); }
      else if (P) { kids.push(el('div', { className: 'chips' }, btnT('edit', '名前を付ける', async () => { const n = await U.ask('お気に入りの名前', P.name || '', '例: 赤の細線'); if (n != null) { P.name = n.trim(); done(); } }), btnT('trash', 'お気に入りから外す', () => { S.presets = S.presets.filter((p) => p !== P); S.layout = S.layout.filter((x) => x !== id); cur = null; done(); }))); U.bar({ t: P.t, st: P.s, box: body }); }
      else if (id === 'finger') kids.push(chips([['auto', '自動(ペン検出で移動)'], ['on', '常に書く'], ['off', '常に移動']], S.finger, (v) => { S.finger = v; U.t.slide = false; done(); })); else if (id === 'osnap') kids.push(chips([[true, '入'], [false, '切']], !!S.osnap, (v) => { if (!!S.osnap !== v) U.snapToggle(); }));
      else if (id === 'sep') body.append(el('p', {}, 'ツールの間に入れる線です')); else if (S.styles[id]) U.bar({ t: id, box: body }); else body.append(el('p', {}, 'このツールに、色や太さの設定はありません'));
      const y = box.scrollTop; box.replaceChildren(head, ...kids, body); box.scrollTop = y;
    };
    const done = () => { U.app.saveSet(); U.toolChanged(); }, redraw = () => { if (C.hidden || C.querySelector('.ghost')) return; const c = cur; fill(true); if (c) { const L = c.on ? A : B; pick(c.on, L.children[c.i]?.dataset.id === c.id ? c.i : ids(L).indexOf(c.id)); } else pick(true, -1); }; this.redraw = redraw;
    this.sortable(C, A, B, save, (t) => { const on = t.parentElement === A; pick(on, [...t.parentElement.children].indexOf(t)); }); fill();
    const size = el('div', { className: 'chips' }), sz = () => size.replaceChildren(...[['s', '小'], ['m', '標準'], ['l', '大']].map(([v, t]) => el('button', { type: 'button', className: S.size === v ? 'on' : '', onclick: () => { S.size = v; U.app.saveSet(); this.apply(); U.toolChanged(); sz(); } }, t))); sz();
    const close = () => { C.hidden = true; this.redraw = null; }; this.closeCust = close;
    C.replaceChildren(el('div', { className: 'ch' }, el('h2', {}, 'ツールの並び替え、編集'), el('button', { type: 'button', className: 'primary', onclick: close }, '完了')), el('div', { className: 'cb' },
      el('p', {}, '選ぶと、下で設定を変えられます。ドラッグで並べ替えます(指は少し押してから)。'), el('h3', {}, 'バーに出すツール'), A, el('h3', {}, 'しまってあるツール'), B, el('h3', {}, 'ボタンの大きさ'), size,
      el('div', { className: 'chips', style: 'margin-top:18px' }, el('button', { type: 'button', onclick: () => U.keyDialog() }, 'ショートカットキー'), el('button', { type: 'button', className: 'danger', onclick: async () => { if (await U.confirm('初期の並びに戻す', 'ツールの並びとバーの位置を最初の状態に戻します。お気に入りと色の設定は残ります。', '戻す')) { S.layout = defLayout(S.presets); S.ui = structuredClone(UIDEF); S.size = 'm'; S.barMin = false; cur = null; U.app.saveSet(); this.apply(); U.toolChanged(); sz(); } } }, '初期の並びに戻す'))), box);
    const t = U.t.tool, i = S.layout.findIndex((x) => x === t || (x.startsWith('g:') && U.groupTools(x.slice(2)).includes(t))); pick(true, S.layout.includes(t) ? S.layout.indexOf(t) : i, true);
  }
  slide(Ls, f) { // 並びが変わったとき、ほかのツールを今の場所からすべらせる
    const T = Ls.flatMap((L) => [...L.children]), b = new Map(T.map((t) => [t, t.getBoundingClientRect()])); f(); if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; for (const t of T) { const p = b.get(t); if (!t.isConnected) continue; for (const a of t.getAnimations()) if (a.id === 'slide') a.cancel(); const q = t.getBoundingClientRect(), x = p.left - q.left, y = p.top - q.top; if (Math.abs(x) + Math.abs(y) > 1) t.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 170, easing: 'ease-out', id: 'slide' }); }
  }
  sortable(root, A, B, save, tap) {
    let d = null; const still = () => { this.dragged = true; setTimeout(() => { this.dragged = false; }, 50); };
    const start = () => { d.on = true; const r = d.t.getBoundingClientRect(); d.g = d.t.cloneNode(true); d.g.className += ' ghost'; d.g.style.width = r.width + 'px'; d.g.style.height = r.height + 'px'; d.dx = d.x - r.left; d.dy = d.y - r.top; d.t.classList.add('lift'); root.append(d.g); root.classList.add('moving'); pos(d.x, d.y); mark(); }, pos = (x, y) => { d.g.style.left = x - d.dx + 'px'; d.g.style.top = y - d.dy + 'px'; }, mark = () => { for (const L of [A, B]) L.classList.toggle('over', !!d?.on && d.t.parentElement === L); };
    const down = (e) => { const t = e.target.closest('.tile'); if (!t || e.button || d) return; d = { t, x: e.clientX, y: e.clientY, id: e.pointerId, on: false, touch: e.pointerType === 'touch', wait: 0 }; if (d.touch) d.tm = setTimeout(() => { if (d) start(); }, 170); };
    const seat = () => { // 指の下へ入れる。すべっている間は待つ(行ったり来たりを防ぐ)
      if (!d?.on) return; clearTimeout(d.tw); const now = performance.now(), [x, y] = d.p; if (now < d.wait) { d.tw = setTimeout(seat, d.wait - now + 5); return; }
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

// 画面上の定規。縁の近くから書き始めると、縁に沿った直線になる
class Ruler {
  constructor(ui) {
    this.ui = ui; this.r = { x: 0, y: 0, a: 0 }; const e = (this.el = $('#ruler')); e.innerHTML = '<b></b><i data-e="-1"></i><i data-e="1"></i>'; let d = null;
    e.onpointerdown = (v) => { v.stopPropagation(); e.setPointerCapture(v.pointerId); const s = this.at(v); d = { s, r: { ...this.r }, e: +v.target.dataset?.e || 0, num: v.target.tagName === 'B', m: false }; };
    e.onpointermove = (v) => { if (!d) return; const s = this.at(v); if (G.dist(s, d.s) > 4) d.m = true; if (!d.m) return; if (d.e) { let a = Math.atan2((s[1] - d.r.y) * d.e, (s[0] - d.r.x) * d.e); const g = Math.PI / 12, n = Math.round(a / g) * g; if (Math.abs(a - n) < .03) a = n; this.r.a = a; } else { this.r.x = d.r.x + s[0] - d.s[0]; this.r.y = d.r.y + s[1] - d.s[1]; } this.draw(); };
    e.onpointerup = e.onpointercancel = async () => { const q = d; d = null; if (q && !q.m && q.num) { const t = await ui.ask('定規の角度(度)', String(this.deg()), '', 'text'), n = parseFloat(String(t ?? '').normalize('NFKC')); if (isFinite(n)) { this.r.a = -n * Math.PI / 180; this.draw(); } } };
  }
  at(v) { return [v.clientX - this.ui.v.ox, v.clientY - this.ui.v.oy]; }
  deg() { let d = -this.r.a * 180 / Math.PI; d = ((d % 180) + 180) % 180; return Math.round(d * 10) / 10 % 180; }
  toggle() { const v = this.ui.v; this.on = !this.on; this.el.hidden = !this.on; if (this.on) { this.r = { x: v.W / 2, y: v.H / 2, a: 0 }; this.draw(); } return this.on; }
  draw() { const { r, el } = this; this.L = Math.min(560, Math.max(this.ui.v.W, this.ui.v.H) * .75); this.r.x = G.clamp(r.x, 0, this.ui.v.W); this.r.y = G.clamp(r.y, 0, this.ui.v.H); el.style.width = this.L + 'px'; el.style.transform = `translate(${r.x - this.L / 2}px,${r.y - 32}px) rotate(${r.a}rad)`; const b = el.firstChild; b.textContent = this.deg() + '°'; b.style.transform = `rotate(${-r.a}rad)`; }
  edge(s) { // 縁の近くなら、縁へ下ろす関数を返す
    if (!this.on) return null; const { x, y, a } = this.r, c = Math.cos(a), n = Math.sin(a), dx = s[0] - x, dy = s[1] - y, u = dx * c + dy * n, w = -dx * n + dy * c; if (Math.abs(u) > this.L / 2 + 10 || Math.abs(Math.abs(w) - 32) > 26) return null; const k = Math.sign(w) * 33;
    return (q) => { const t = (q[0] - x) * c + (q[1] - y) * n; return [x + t * c - k * n, y + t * n + k * c]; };
  }
}
