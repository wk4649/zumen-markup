// 入力(ペン・指・マウス)とツールの動作
import { wordOf } from './prefs.js';
import { stampKey } from './stamplook.js';
import * as CH from './chara.js';
import { pressMenu } from './press.js';
import { Shot } from './shot.js';
import { AudioMark } from './audiomark.js';
import { GroupBar, isGroup } from './groupbar.js';
import { Loupe } from './loupe.js';
import { Fmt } from './fmt.js';
import { CLine } from './cline.js';
import { Lap } from './lap.js';
import { zoomPic } from './zpic.js';
import * as G from './geom.js';
import { tr } from './i18n.js';
import * as S from './shapes.js';
import { nearest } from './snap.js';
export const POLY = { line: 2, arrow: 2, callout: 2, calls: 1e9, polyline: 1e9, curve: 1e9, polygon: 1e9, cloudpoly: 1e9, 'm-dist': 2, 'm-path': 1e9, 'm-area': 1e9, 'm-angle': 3, calib: 2 };
const CLOSED = ['polygon', 'cloudpoly', 'm-area'], SHAPES = ['rect', 'ellipse', 'cloud', ...Object.keys(S.PRESET), 'm-rect'], AREA = ['text', 'link', 'shot', 'lap', 'fmt', 'zpic', 'redact', 't-hl', 't-ul', 't-sq', 't-st', 't-copy'], HOLD = 560;
const LINEK = ['color', 'width', 'op', 'dash', 'ends', 'hs', 'cs', 'fill', 'fop', 'hatch', 'hg'];

const TAPS = ['refer', 'fmt', 'cline'], NOW = ['calib', 'shot', 'refer', 't-copy', 'fmt', 'cline', 'loupe', 'zpic', 'lap']; // 選んだらすぐ1回使うもの。「移動」のままでも働く
export class Tools {
  constructor(model, view, ui, set) {
    Object.assign(this, { m: model, v: view, ui, set }); this.tool = 'hand'; this.mv = true; this.ptr = new Map(); this.lastPen = -1e9; this.g = null; this.poly = null; this.penSeen = false; this.clip = []; this.trail = []; this.shot = new Shot(this); this.aud = new AudioMark(this); this.gbar = new GroupBar(this); this.loupe = new Loupe(this); this.fmt = new Fmt(this); this.cline = new CLine(this); this.lap = new Lap(this);
    const s = view.stage, on = (t, f, o) => s.addEventListener(t, f, o);
    on('pointerdown', (e) => this.down(e)); on('pointermove', (e) => this.move(e)); on('pointerup', (e) => this.up(e)); on('pointercancel', (e) => this.up(e, true)); on('pointerleave', () => { if (!this.g) { this.loupe.hide(); this.lap.leave(); this.hover = null; this.overlay(); } });
    on('contextmenu', (e) => e.preventDefault()); for (const t of ['touchstart', 'touchmove']) on(t, (e) => { if (e.target === view.live) e.preventDefault(); }, { passive: false });
    on('wheel', (e) => this.wheel(e), { passive: false }); on('dblclick', (e) => this.dbl(this.pos(e)));
    model.addEventListener('select', () => this.overlay()); model.addEventListener('change', () => this.overlay()); view.onview.push(() => { this.overlay(); this.placeEditor(); });
  }
  pos(e) { if (!this.g) { const r = this.v.stage.getBoundingClientRect(); this.v.ox = r.left; this.v.oy = r.top; } /* バーを左右に移すと、幅が同じまま場所だけ変わる */ return [e.clientX - this.v.ox, e.clientY - this.v.oy]; }
  get sh() { return this.tool === 'lap' ? this.lap.sel : this.tool === 'fmt' ? this.fmt.bulk.sel : this.shot; } // 範囲を囲む道具
  get picks() { return (TAPS.includes(this.tool) && !(this.tool === 'fmt' && this.fmt.bulk.st === 'area')) || (this.tool === 'lap' && !!this.lap.src && this.lap.st !== 'range'); } // 押した所を選ぶだけで、ドラッグは図面の移動
  st(t = this.tool) { return this.set.styles[t] || this.set.styles.line; }
  use(t) { this.endPoly(true); this.closeEditor(); this.shot.r = this.lap.sel.r = this.aud.r = null; this.v.live.style.cursor = ''; this.tool = t; if (t === 'hand') this.mv = true; this.slide = this.pc() && this.mv && t !== 'hand' && !NOW.includes(t); if (!['hand', 'select', 'lasso', 'calib'].includes(t)) this.lastDraw = t; if (!['select', 'lasso'].includes(t) && this.m.sel.size) this.m.select([]); this.sn = null; this.v.live.style.mixBlendMode = t === 'hl' ? 'multiply' : ''; if (this.set.osnap) this.ui.app.prepSnap(); this.ui.app.refer?.used(t); for (const k of ['fmt', 'cline', 'lap']) if (k !== t) this[k].used(t); if (['fmt', 'cline', 'lap'].includes(t)) this[t].used(t); if (t !== 'loupe') this.loupe.drop(); this.overlay(); this.ui.toolChanged(); this.ui.firstTip(t); }
  pc() { return !this.set.follow && matchMedia('(pointer:fine)').matches; } // パソコン: 「移動」「書く」は押したときだけ切り替わり、ツールを選んでも変わらない(設定で前の動きにもできる)
  write(w) { this.mv = !w; if (w && this.tool === 'hand') return this.ui.app.pick(this.lastDraw || 'pen'); this.slide = !w && this.tool !== 'hand'; this.v.live.style.cursor = ''; this.overlay(); this.ui.toolChanged(); }
  fingerDraws() { if (this.slide) return false; const f = this.set.finger; return f === 'on' || (f === 'auto' && !this.penSeen); }
  wheel(e) { e.preventDefault(); if (!this.m.doc) return; this.stopInertia(); const k = e.deltaMode ? 32 : 1, zoom = e.ctrlKey || e.metaKey || this.set.wheelZoom; if (zoom) this.v.zoomAt(Math.exp(-G.clamp(e.deltaY * k, -240, 240) * (e.ctrlKey && Math.abs(e.deltaY) < 30 ? .01 : .0022)), ...this.pos(e)); else if (this.v.single && !e.shiftKey && this.v.rects[this.v.cur].h * this.v.v.z <= this.v.H) { const t = performance.now(); if (t - (this.lw || 0) > 250) { this.lw = t; this.v.go(this.v.cur + Math.sign(e.deltaY)); } } else this.v.pan(-(e.shiftKey ? e.deltaY : e.deltaX) * k, e.shiftKey ? 0 : -e.deltaY * k); }
  // ---- ポインタの振り分け ----
  down(e) {
    if (!this.m.doc || e.target !== this.v.live) return; const s = this.pos(e), pen = e.pointerType === 'pen', touch = e.pointerType === 'touch';
    this.closeEditor(); this.ui.closePopups(); this.stopInertia(); if (touch && !this.touchSeen) { this.touchSeen = true; this.ui.seg(); }
    if (touch && (this.penDown || performance.now() - this.lastPen < 600)) return; // 手のひら
    try { this.v.live.setPointerCapture(e.pointerId); } catch { /* 合成イベント */ }
    if (pen) { if (!this.penSeen) { this.penSeen = true; this.ui.toolChanged(); } this.penDown = true; this.lastPen = performance.now(); if ([...this.ptr.values()].some((p) => p.touch)) this.dropTouches(); }
    this.ptr.set(e.pointerId, { s, s0: s, touch, t: performance.now() });
    if (touch && this.touches().length >= 2) { if (this.g && !['pinch', 'pan'].includes(this.g.k)) this.cancel(); this.startPinch(); return; }
    if (this.g) return; if (performance.now() - this.ui.pressEnd < 60 && e.button !== 2 && !this.grab(s)) { this.ptr.delete(e.pointerId); return; } // メニューを閉じるだけのタップ
    let mode = this.tool;
    if (e.button === 1 || this.space) mode = 'hand'; else if (e.button === 2 && !pen) { this.ptr.delete(e.pointerId); if (this.sh.inside(s)) this.sh.copy(); else pressMenu(this.ui, s); return; }
    if (pen && (e.buttons & 32 || e.button === 5)) mode = 'eraser'; else if (pen && (e.buttons & 2 || e.button === 2)) mode = 'lasso';
    if (mode !== 'hand' && mode !== 'loupe' && (touch ? !this.fingerDraws() : !pen && this.slide) && !(['select', 'lasso'].includes(mode) && this.grab(s)) && !this.sh.hit(s, 22) && !(mode === 'audio' && this.aud.hit(s, 26)) && !(mode === 'lap' && this.lap.grab(s, 24))) mode = 'hand';
    this.lap.rad = touch ? 22 : 12; this.begin(mode, s, e); if (this.tool === 'lap' && this.lap.aims) { if (touch) this.armEye(s); } else if (!['aud', 'loupe', 'lap'].includes(this.g?.k) && (e.pointerType !== 'mouse' || this.g?.k === 'shot')) this.armHold(s, touch);
  }
  touches() { return [...this.ptr.values()].filter((p) => p.touch); }
  dropTouches() { if (this.g) { const v = this.g.v0; if (['pan', 'pinch'].includes(this.g.k) && v && performance.now() - this.g.t < 400) { Object.assign(this.v.v, v); this.v.changed(); } this.cancel(); } for (const [k, p] of this.ptr) if (p.touch) this.ptr.delete(k); }
  armEye(s) { clearTimeout(this.ht); this.ht = setTimeout(() => { const g = this.g; if (g?.k !== 'pan' || g.moved) return; g.k = 'eye'; this.lap.aim(s, true); }, 220); } // 重ね見の基準: 指は、押したままで拡大鏡
  armHold(s, touch) { clearTimeout(this.ht); if (this.poly && !this.g?.first) return; this.ht = setTimeout(() => { if (!this.g || this.g.moved || this.g.k === 'pinch') return; const tap = this.g, c = this.checkAt(s); this.cancel(); if (this.sh.inside(s)) return this.sh.copy(); if (!this.poly) this.ui.polyBar(false); if (c) this.ui.app.checks.detail(c); else if (tap) pressMenu(this.ui, s, true); }, HOLD); }
  move(e) {
    const p = this.ptr.get(e.pointerId), s = this.pos(e); if (e.pointerType === 'pen') this.lastPen = performance.now();
    if (!p) { this.hover = e.pointerType === 'touch' ? null : s; if (this.tool === 'loupe' && this.hover && !this.space) return this.loupe.at(s, s); if (this.tool === 'lap' && this.picks) return this.lap.hover(this.hover); if (this.poly) this.poly.cur = this.snapPt(this.poly.p, s, e); if (this.slide && !this.poly) this.cursor(s); else if (this.poly || ['eraser', 'stamp'].includes(this.tool)) this.overlay(); else if (this.set.osnap && (POLY[this.tool] || SHAPES.includes(this.tool))) { const pg = this.hover && this.v.pageAt(...s); if (pg) this.osnap(pg, this.v.toPage(pg, ...s)); else this.sn = null; this.overlay(); } else this.cursor(s); return; }
    p.s = s; this.hover = p.touch ? null : s; const g = this.g; if (!g) return;
    if (!g.moved && G.dist(s, p.s0) > (p.touch ? 9 : 4)) { g.moved = true; clearTimeout(this.ht); }
    if (g.k === 'pinch') return this.pinch(); if (g.id !== e.pointerId) return;
    const ev = e.getCoalescedEvents ? e.getCoalescedEvents() : []; this.step(s, e, ev.length ? ev : [e]);
  }
  up(e, cancelled) {
    const p = this.ptr.get(e.pointerId); if (e.pointerType === 'pen') { this.penDown = false; this.lastPen = performance.now(); } if (!p) return; this.ptr.delete(e.pointerId); clearTimeout(this.ht); const g = this.g; if (!g) return;
    if (g.k === 'pinch') { const t = this.touches(); if (t.length < 2) { this.g = null; if (t.length === 1) { const id = [...this.ptr].find(([, q]) => q.touch)[0]; this.g = { k: 'pan', id, last: t[0].s, s0: t[0].s, moved: true, tr: [], t: performance.now() }; } } return; }
    if (g.id !== e.pointerId) return; if (cancelled) return this.cancel(); this.finish(this.pos(e), e);
  }
  cancel() { const g = this.g; this.g = null; if (g?.k === 'loupe') this.loupe.hide(); if (g?.k === 'eye') this.lap.aim(null); clearTimeout(this.ht); clearTimeout(this.st2); if (g?.k === 'shot' && this.sh.r) this.sh.r = { ...this.sh.r, b: g.b0 }; if (g?.k === 'lap') this.lap.drop(false); if (g?.k === 'aud') this.aud.r = g.b0; if (g?.key && this.m.undoS.at(-1)?.key === g.key) { this.m.undo(); this.m.redoS.pop(); } if (g?.k === 'poly' && this.poly) { if (g.first) this.poly = null; else this.poly.cur = null; } this.overlay(); }
  startPinch() { const t = this.touches(); if (t.length < 2) return; const [a, b] = t; this.g = { k: 'pinch', c: G.mid(a.s, b.s), d: G.dist(a.s, b.s) || 1, v0: { ...this.v.v }, t: performance.now(), moved: true }; }
  pinch() { const [a, b] = this.touches(), g = this.g; if (!b) return; const c = G.mid(a.s, b.s), d = G.dist(a.s, b.s) || 1; this.v.v.x += c[0] - g.c[0]; this.v.v.y += c[1] - g.c[1]; const k = d / g.d; g.c = c; g.d = d; this.v.zoomAt(k, ...c); }
  stopInertia() { cancelAnimationFrame(this.ir); }
  inertia(v) { // v: px/ms。画面の更新間隔に関係なく同じ速さで減速する
    let t = performance.now(); if (Math.hypot(...v) < .12) return; const f = () => { const n = performance.now(), d = Math.min(40, n - t); t = n; const x = this.v.v.x, y = this.v.v.y; if (d) { this.v.pan(v[0] * d, v[1] * d); if (this.v.v.x === x && this.v.v.y === y) return; const k = Math.exp(-d / 340); v = [v[0] * k, v[1] * k]; } if (Math.hypot(...v) > .02) this.ir = requestAnimationFrame(f); }; this.ir = requestAnimationFrame(f); }
  glide(fn) { // fnで決めた位置まで滑らかに動かす
    const V = this.v, a = { ...V.v }; fn(); const b = { ...V.v }, t0 = performance.now(), f = () => { const k = Math.min(1, (performance.now() - t0) / 240), e = 1 - (1 - k) ** 3; Object.assign(V.v, { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, z: a.z + (b.z - a.z) * e }); V.changed(); if (k < 1) this.ir = requestAnimationFrame(f); }; f(); }
  panEnd(g, s) { // 指を離したとき: 横に払えばページ送り、それ以外は慣性で滑らせる
    const now = performance.now(), T = g.tr.filter((q) => now - q[0] < 110), n = T.length, dt = n > 1 ? T[n - 1][0] - T[0][0] : 0; let v = dt > 4 && now - T[n - 1][0] < 60 ? [0, 1].map((i) => (T[n - 1][1][i] - T[0][1][i]) / dt) : [0, 0]; if (g.ax != null) v[1 - g.ax] = 0;
    const V = this.v, d = [s[0] - g.s0[0], s[1] - g.s0[1]], i = V.current(), r = V.rects[i], z = V.v.z; if (g.touch && r) {
      const fitW = r.w * z <= V.W + 2, fitH = r.h * z <= V.H + 2, a = fitW && Math.abs(d[0]) > Math.abs(d[1]) * 1.6 ? 0 : V.single && fitH && Math.abs(d[1]) > Math.abs(d[0]) * 1.6 ? 1 : -1;
      if (a >= 0) { const go = Math.abs(d[a]) > V.W * .28 || (Math.abs(v[a]) > .35 && Math.abs(d[a]) > 24), j = i - Math.sign(d[a]), q = go && V.rects[j]; if (q && V.single) V.go(j); else this.glide(() => { if (q) { if (q.w * z > V.W + 2 || q.w * z < V.W * .55) V.fit(j); else V.go(j); } else { V.v.x = V.W / 2 - (r.x + r.w / 2) * z; if (V.single) V.v.y = V.H / 2 - (r.y + r.h / 2) * z; } }); return; } }
    this.inertia(v);
  }
  checkAt(s, box) { const p = this.v.pageAt(...s); if (!p) return null; const q = this.v.toPage(p, ...s); return p.annots.find((a) => a.type === 'check' && a.role === 'item' && G.inPoly(q, S.boxPts(a)) && (!box || this.checkX(a, q) < a.size * 2.8)) || null; }
  checkX(a, q) { return G.apply(G.inv(G.rotAbout([a.x + a.w / 2, a.y + a.h / 2], a.angle || 0)), q)[0] - a.x; }
  checkTap(g, s) { // チェック項目のタップ。書くツールのときは□の上だけ
    if (g.moved || !['pan', 'marquee', 'ink', 'poly', 'box', 'tap'].includes(g.k) || (g.k === 'poly' && !g.first)) return false; const c = this.checkAt(s, !['pan', 'marquee'].includes(g.k)); if (!c) return false; if (g.k === 'poly') { this.poly = null; this.ui.polyBar?.(false); } this.v.clearLive(); const x = this.checkX(c, this.v.toPage(this.v.pageAt(...s), ...s)); if (x > c.w * S.CK.memo && x < c.w * S.CK.date) this.ui.app.checks.detail(c); else this.ui.app.checks.cycle(c); this.overlay(); return true; }
  osnap(p, q, skip) { // 図面の線・書き込みの頂点へ吸着
    this.sn = null; if (!this.set.osnap) return q; const pg = this.m.page(p.id) || p, own = pg.annots.flatMap((a) => (skip?.has(a.id) ? [] : S.hasVerts(a) ? a.pts : ['rect', 'image'].includes(a.type) ? S.boxPts(a) : [])), h = nearest(this.ui.app.snapIndex(pg), own, q, 12 / this.v.v.z); if (h) this.sn = { p: pg, ...h }; return h ? h.q : q; }
  snapPt(p, s, e, from) { let q = this.v.toPage(p, ...s); const o = this.osnap(p, q); if (this.sn) return o; const a = from || this.poly?.pts.at(-1); if (a && ((e && e.shiftKey) || this.set.snap)) q = G.snap45(a, q); return q; }

  // ---- ツール開始 ----
  begin(mode, s, e) {
    const id = e.pointerId, base = { id, s0: s, t: performance.now(), v0: { ...this.v.v } };
    if (mode === 'lap' && this.lap.grab(s, e.pointerType === 'mouse' ? 12 : 24)) { this.g = { ...base, k: 'lap' }; return this.lap.hold(); }
    if (mode === 'lap' && e.pointerType === 'pen' && this.lap.aims) { this.g = { ...base, k: 'eye' }; return this.lap.aim(s, true); }
    if (mode === 'hand' || (mode === this.tool && this.picks)) { this.g = { ...base, k: 'pan', last: s, tr: [[performance.now(), s]] }; return; }
    if (mode === 'select' || mode === 'lasso') return this.beginSelect(mode, s, e, base);
    if (mode === 'loupe') { this.g = { ...base, k: 'loupe' }; return e.pointerType === 'mouse' ? this.loupe.at(s, s) : this.loupe.press(s); }
    const sh = ['shot', 'lap', 'fmt'].includes(mode) && this.sh.hit(s, e.pointerType === 'mouse' ? 10 : 22); if (sh) { const p = this.sh.page(); this.g = { ...base, k: 'shot', p, h: sh.h, b0: this.sh.r.b, q0: this.v.toPage(p, ...s) }; this.overlay(); return; }
    const p = this.poly?.p || this.v.pageAt(...s); if (!p) { this.g = { ...base, k: 'pan', last: s, tr: [[performance.now(), s]] }; return; }
    if (mode === 'laser') { this.g = { ...base, k: 'laser' }; this.trail.push([{ s, t: performance.now() }]); this.glow(); return; }
    if (mode === 'audio') { this.g = { ...base, k: 'aud', ...this.aud.begin(p, s, e.pointerType === 'mouse' ? 12 : 26) }; this.overlay(); return; }
    let q = this.v.toPage(p, ...s);
    if (mode === 'pen' || mode === 'hl') { const st = this.st(mode), press = mode === 'pen' && st.press && e.pointerType === 'pen'; this.g = { ...base, k: 'ink', p, a: { id: S.uid(), type: 'ink', color: st.color, width: st.width, op: st.op, ...(mode === 'hl' ? { hl: true } : {}), ...(press ? { press } : {}), ...(mode === 'pen' && st.nib ? { nib: true } : {}), pts: [press ? [...q, e.pressure || .3] : q] }, press, last: s, sm: s, rule: this.ui.ruler?.edge(s), auto: st.auto };
      if (this.g.rule) { const o = this.v.toPage(p, ...this.g.rule(s)); this.g.a.pts = [press ? [...o, .5] : o, press ? [...o, .5] : o]; this.g.avg = .5; } else if (mode === 'hl' && st.str) { this.g.straight = true; this.g.a.pts = [q, q]; } this.liveInk(); return; }
    if (mode === 'eraser') { this.g = { ...base, k: 'erase', p, key: 'er' + S.uid(), last: q }; this.erase(p, [q]); return; }
    q = SHAPES.includes(mode) || POLY[mode] ? this.osnap(p, q) : q; if (POLY[mode]) { const first = !this.poly; if (first) this.poly = { p, t: mode, pts: [q], cur: q }; else this.poly.cur = this.snapPt(p, s, e); this.g = { ...base, k: 'poly', p, first }; this.overlay(); return; }
    this.g = { ...base, k: SHAPES.includes(mode) || AREA.includes(mode) ? 'box' : 'tap', mode, p, q0: q, q }; if (mode[1] === '-' && mode[0] === 't') this.ui.app.chars(p).then((c) => { this.ch = { id: p.id, c }; }).catch(() => {});
  }
  step(s, e, evs) {
    const g = this.g, p = g.p;
    switch (g.k) {
      case 'pan': {
        const d = [s[0] - g.last[0], s[1] - g.last[1]], o = [s[0] - g.s0[0], s[1] - g.s0[1]].map(Math.abs); g.tr.push([performance.now(), s]); if (g.tr.length > 40) g.tr.shift(); if (!g.moved) break; g.last = s; if (this.lap.eye.on) this.lap.leave();
        if (e.pointerType === 'touch') { g.touch = true; if (g.ax === undefined) g.ax = o[1] > o[0] * 2 ? 1 : o[0] > o[1] * 2 ? 0 : null; else if (g.ax != null && o[1 - g.ax] > 34 && o[1 - g.ax] > o[g.ax] * .35) g.ax = null; if (g.ax != null) d[1 - g.ax] = 0; } // まっすぐ払ったときは横ぶれしない
        this.v.pan(...d); break; }
      case 'loupe': if (e.pointerType === 'mouse') this.loupe.at(s, s); else this.loupe.press(s); break;
      case 'eye': this.lap.aim(s, true); break;
      case 'laser': this.trail.at(-1).push(...evs.map((c) => ({ s: this.pos(c), t: performance.now() }))); break;
      case 'ink': {
        if (g.shape) break; if (g.rule) { const o = this.v.toPage(p, ...g.rule(s)); g.a = { ...g.a, pts: [g.a.pts[0], g.press ? [...o, g.avg] : o] }; this.liveInk(); break; }
        if (g.straight) { g.a = { ...g.a, pts: [g.a.pts[0], [...this.snapPt(p, s, e, g.a.pts[0]), ...(g.press ? [g.avg] : [])]] }; this.liveInk(); break; }
        for (const c of evs) { const t = this.pos(c); g.sm = [g.sm[0] + (t[0] - g.sm[0]) * .72, g.sm[1] + (t[1] - g.sm[1]) * .72]; if (G.dist(g.sm, g.last) < .7) continue; g.last = g.sm; const q = this.v.toPage(p, ...g.sm); if (g.press) { const l = g.a.pts.at(-1)[2]; q.push(l + ((c.pressure || .01) - l) * .45); } g.a.pts.push(q); }
        g.a = { ...g.a }; this.liveInk(e);
        if (!g.still || G.dist(g.still, s) > 5) { g.still = s; clearTimeout(this.st2); this.st2 = setTimeout(() => this.straighten(g), 650); } break;
      }
      case 'erase': { const q = this.v.toPage(p, ...s), n = Math.max(1, Math.ceil(G.dist(q, g.last) / (this.eraseR() * .7))); this.erase(p, Array.from({ length: n }, (_, i) => [0, 1].map((k) => g.last[k] + (q[k] - g.last[k]) * (i + 1) / n))); g.last = q; this.overlay(); break; }
      case 'poly': if (g.moved && this.poly) { this.poly.cur = this.snapPt(p, s, e); this.overlay(); } break;
      case 'box': g.q = this.v.toPage(p, ...s); if (SHAPES.includes(g.mode)) g.q = this.osnap(p, g.q); if (e.shiftKey && SHAPES.includes(g.mode)) { const w = g.q[0] - g.q0[0], h = g.q[1] - g.q0[1], m = Math.max(Math.abs(w), Math.abs(h)); g.q = [g.q0[0] + m * Math.sign(w || 1), g.q0[1] + m * Math.sign(h || 1)]; } this.overlay(); break;
      case 'shot': if (g.moved) this.sh.drag(g, this.v.toPage(p, ...s)); break;
      case 'lap': if (g.moved) this.lap.drag(s); break;
      case 'aud': if (g.moved) this.aud.drag(g, s); break;
      case 'marquee': g.pts.push(s); this.overlay(); break;
      case 'move': case 'scale': case 'rot': case 'vert': this.drag(s, e); break;
    }
  }
  straighten(g) { if (this.g !== g || g.straight || g.rule || !this.set.hold) return; const P = g.a.pts; if (G.polyLen(P) * this.v.v.z < 40) return; const R = !g.a.hl && S.recognize(P); if (R && R.type !== 'line') { g.shape = this.fromInk(g.a, R); this.liveInk(); return; } g.straight = true; g.avg = g.press ? P.reduce((t, q) => t + q[2], 0) / P.length : 0; g.a = { ...g.a, pts: [P[0], P.at(-1)].map((q) => (g.press ? [q[0], q[1], g.avg] : q)) }; this.liveInk(); }
  fromInk(a, R) { return { id: a.id, color: a.color, width: a.width, op: a.op, ...R }; }
  liveInk(e) { this.v.clearLive(); let a = this.g.shape || this.g.a; if (e?.getPredictedEvents && !this.g.straight && !this.g.shape && !this.g.rule) { const n = e.getPredictedEvents().slice(0, 2); if (n.length) a = { ...a, pts: [...a.pts, ...n.map((c) => { const q = this.v.toPage(this.g.p, ...this.pos(c)); return this.g.press ? [...q, a.pts.at(-1)[2]] : q; })] }; } this.v.livePage(this.g.p, S.shape(a, 0).prims); }
  finish(s, e) {
    const g = this.g, p = g.p && (this.m.page(g.p.id) || g.p); this.g = null; clearTimeout(this.st2); if (!this.picks && this.tool !== 'fmt' && this.checkTap(g, s)) return;
    if (!g.moved && (g.k === 'pan' || g.f) && e.pointerType !== 'mouse') { const n = performance.now(), l = this.tp; this.tp = { t: n, s }; if (l && n - l.t < 400 && G.dist(l.s, s) < 26 && this.dbl(s, true)) { this.tp = null; return; } } // 指・ペンはダブルクリックの合図が出ないので、自分で数える
    if (!g.moved && g.f && g.was) { const h = this.textAt(s, 0); if (h && this.m.sel.has(h.a.id)) return this.editText(h.p, h.a); } // 選んである文字をもう一度押すと直せる。小さい文字は、つまみが上に重なっていても同じ
    switch (g.k) {
      case 'pan': if (g.moved) this.panEnd(g, s); else this.tap(s); break;
      case 'ink': { let a = g.a; const R = !g.shape && g.auto && !g.straight && !g.rule && S.recognize(a.pts); if (R) g.shape = this.fromInk(a, R); if (g.shape) { this.m.add(p.id, g.shape); this.v.clearLive(); break; } const tol = .22 / this.v.v.z; this.m.add(p.id, { ...a, pts: S && G.simplify(a.pts, tol).map((q) => q.map((v) => Math.round(v * 1000) / 1000)) }); this.v.clearLive(); break; }
      case 'loupe': if (e.pointerType !== 'mouse') this.loupe.hide(); break;
      case 'eye': this.lap.aimed(s); break;
      case 'lap': this.lap.drop(g.moved); break;
      case 'poly': this.polyUp(g, s, e); break;
      case 'box': this.boxUp(g, p, e); break;
      case 'tap': this.place(g.mode, p, g.q0); break;
      case 'marquee': this.marqueeUp(g, s, e); break;
    }
    this.sn = null; this.overlay();
  }
  tap(s) { // 移動モードでも付箋と選択はタップで開ける
    if (this.tool === 'refer') return this.ui.app.refer.at(s); if (this.tool === 'fmt') return this.fmt.at(s); if (this.tool === 'cline') return this.cline.at(s); if (this.tool === 'lap') return this.lap.at(s);
    const h = this.hitAt(s), hand = this.tool === 'hand'; if (h?.a.type === 'note') this.ui.editNote(h.a, h.p, s); else if (h?.a.type === 'audio' && hand) this.ui.playAudio(h.a); else if (h?.a.type === 'link' && hand) this.ui.app.follow(h.a); else if (h?.a.memo && hand) this.ui.editMemo([h.a]); else if (!h && hand) { const p = this.v.pageAt(...s); if (p) this.ui.app.pdfLink(p, this.v.toPage(p, ...s)); } else if (['select', 'lasso'].includes(this.tool)) this.m.select(h ? [h.a.id] : []); }
  textAt(s, tol = 8) { // 上に蛍光ペンなどが重なっていても、下の文字を見つける
    const p = this.v.pageAt(...s); if (!p) return null; const q = this.v.toPage(p, ...s), L = p.annots.filter((x) => x.type === 'text'), a = L.findLast((x) => S.hit(x, q, tol / this.v.v.z, p.mmpp)) || L.findLast((x) => G.inPoly(q, S.boxPts(x))); return a ? { a, p } : null; }
  hitAt(s, tol = 8) { const p = this.v.pageAt(...s); if (!p) return null; const q = this.v.toPage(p, ...s), t = tol / this.v.v.z; for (let i = p.annots.length - 1; i >= 0; i--) if (S.hit(p.annots[i], q, t, p.mmpp)) return { a: p.annots[i], p }; const w = p.annots.findLast((x) => x.type === 'text' && G.inPoly(q, S.boxPts(x))); return w ? { a: w, p } : null; } // 広い枠に短い文字のときは、枠の中の空いた所でも選べる

  // ---- 消しゴム ----
  eraseR() { return this.st('eraser').width / 2 / this.v.v.z; }
  erase(p, pts) { const cur = this.m.page(p.id), r = this.eraseR(), part = this.st('eraser').part, ids = new Set(cur.annots.map((a) => a.id));
    this.m.mapAnnots(ids, (a) => { if (part && a.type !== 'ink') return a; let list = [a]; for (const q of pts) { if (part) list = list.flatMap((b) => { if (!S.hit(b, q, r, 0)) return [b]; const c = G.cutPath(b.pts, q, r + (b.width || 0) / 2); return c.length === 1 && c[0].length === b.pts.length && c[0].every((v, i) => v === b.pts[i]) ? [b] : c.map((x) => ({ ...b, id: S.uid(), pts: x })); }); else if (S.hit(a, q, r, cur.mmpp)) return null; } return list.length === 1 && list[0] === a ? a : list.length ? list : null; }, this.g?.key); }

  // ---- 点を打つツール ----
  polyUp(g, s, e) {
    const P = this.poly; if (!P) return; const z = this.v.v.z, near = (a, b, px = 12) => G.dist(a, b) * z < px, q = this.snapPt(P.p, s, e), max = POLY[P.t];
    if (g.first && !g.moved) { P.cur = P.pts[0]; return; }
    if (P.pts.length > 2 && CLOSED.includes(P.t) && near(q, P.pts[0])) return this.endPoly();
    if (near(q, P.pts.at(-1), g.moved ? 3 : 10)) { if (P.pts.length >= (CLOSED.includes(P.t) ? 3 : 2)) this.endPoly(); return; }
    P.pts.push(q); P.cur = null; if (P.pts.length >= max) this.endPoly();
    this.ui.polyBar(!!this.poly);
  }
  pickSt(s) { const o = {}; for (const k of LINEK) if (s[k] != null) o[k] = s[k]; return o; }
  meas(s, kind, p) { return { type: 'measure', kind, color: s.color, width: s.width, op: s.op, dash: s.dash, size: s.size, unit: s.unit, au: s.au, dec: s.dec, ta: this.up0(p) }; }
  polyAnnot(P, pts) {
    const t = P.t, s = this.st(t), b = { id: 'live', width: 1, op: 1, ...this.pickSt(s), pts };
    if (t === 'line' || t === 'arrow') return { ...b, type: 'line' };
    if (t === 'polyline' || t === 'curve') return { ...b, type: 'polyline', ...(t === 'curve' ? { curve: true } : {}) }; if (t === 'polygon' || t === 'cloudpoly') return pts.length < 3 ? { ...b, type: 'polyline', ends: undefined } : { ...b, type: 'polygon', cloud: t === 'cloudpoly' };
    if (t === 'calls') { const q = pts.at(-1), z = this.st('text').size; return { id: 'live', type: 'text', text: '', x: q[0], y: q[1] - z / 2, w: 1, h: z, size: z, color: this.st('text').color, op: 1, leader: pts[0], leaders: pts.slice(1, -1) }; }
    if (t === 'callout' || t === 'calib') return { ...b, type: 'line', ends: [t === 'callout' ? 'arrow' : 'none', 'none'], width: 1.2 };
    return { id: 'live', pts, ...this.meas(s, { 'm-dist': 'dist', 'm-path': 'path', 'm-area': 'area', 'm-angle': 'angle' }[t], P.p) };
  }
  endPoly(drop) {
    const P = this.poly; if (!P) return; this.poly = null; this.ui.polyBar(false); const n = P.pts.length;
    if (n >= (CLOSED.includes(P.t) || P.t === 'm-angle' ? 3 : 2) && !(drop && POLY[P.t] === 2)) {
      if (P.t === 'calib') this.ui.calibrated(P.p, G.dist(...P.pts)); else if (P.t === 'callout') this.newText(P.p, P.pts[1], 0, P.pts[0]); else if (P.t === 'calls') this.newText(P.p, P.pts.at(-1), 0, P.pts[0], P.pts.slice(1, -1));
      else { this.m.add(P.p.id, { ...this.polyAnnot(P, P.pts), id: S.uid() }); if (P.t.startsWith('m-')) this.ui.measured(P.p); }
    }
    this.overlay();
  }
  boxUp(g, p, e) {
    const w = Math.abs(g.q[0] - g.q0[0]), h = Math.abs(g.q[1] - g.q0[1]), x = Math.min(g.q[0], g.q0[0]), y = Math.min(g.q[1], g.q0[1]), big = Math.max(w, h) * this.v.v.z > 8;
    if (g.mode === 'text') { const hit = big ? null : this.textAt(g.s0, 2); if (hit) this.editText(hit.p, hit.a); else this.newText(p, big ? [x, y] : g.q0, big && !p.rot ? w : 0); return; }
    if (['shot', 'lap', 'fmt'].includes(g.mode)) return big ? this.sh.set(p, [x, y, x + w, y + h]) : g.mode === 'fmt' ? this.fmt.bulk.press(g.s0) : this.sh.clear(); if (!big) return; const b = [x, y, x + w, y + h];
    if (g.mode === 'zpic') return zoomPic(this, p, b);
    if (g.mode === 'link') return this.ui.newLink(p, b, this.st('link').color);
    if (g.mode.startsWith('t-')) return this.markText(p, b, g.mode.slice(2));
    if (g.mode === 'redact') { this.m.add(p.id, { id: S.uid(), type: 'rect', x, y, w, h, color: '#000000', fill: '#000000', fop: 1, width: 1, redact: true }); this.ui.toast('保存時に、下の図面ごと消去します'); return; }
    this.m.add(p.id, this.boxAnnot(g)); if (g.mode === 'm-rect') this.ui.measured(p);
  }
  // 範囲に触れた文字を、行ごとの帯にまとめる
  textIn(p, b) {
    if (this.ch?.id !== p.id) return []; const o = []; let last = null; b = [b[0] - .5, b[1] - .5, b[2] + .5, b[3] + .5];
    for (const c of this.ch.c) { const x = G.bboxOf(c.q), m = [(x[0] + x[2]) / 2, (x[1] + x[3]) / 2], ok = b[2] - b[0] >= b[3] - b[1] ? m[0] >= b[0] && m[0] <= b[2] && x[1] <= b[3] && x[3] >= b[1] : m[1] >= b[1] && m[1] <= b[3] && x[0] <= b[2] && x[2] >= b[0]; if (!ok) { last = null; continue; } if (last && last.it === c.it) { last.q = [last.q[0], c.q[1], c.q[2], last.q[3]]; last.s += c.c; } else o.push(last = { it: c.it, q: c.q, s: c.c }); }
    return o.filter((l) => l.s.trim());
  }
  async markText(p, b, k) {
    const c = await this.ui.app.chars(p).catch(() => []); this.ch = { id: p.id, c }; const l = this.textIn(p, b); if (!l.length) return this.ui.toast(c.length ? '文字の上をなぞってください' : 'このページには文字情報がありません(スキャン画像など)');
    if (k === 'copy') { const t = l.map((x) => x.s).join('\n'); try { await navigator.clipboard.writeText(t); this.ui.toast('文字をコピーしました: ' + t.slice(0, 30)); } catch { this.ui.dialog('文字', t, [['閉じる', true, 'primary']]); } return; }
    const s = this.st('t-' + k); this.m.add(p.id, { id: S.uid(), type: 'tmark', mk: k, color: s.color, op: s.op, width: 1, pts: l.flatMap((x) => x.q) });
  }
  boxAnnot(g) {
    const s = this.st(g.mode), x = Math.min(g.q[0], g.q0[0]), y = Math.min(g.q[1], g.q0[1]), w = Math.max(1, Math.abs(g.q[0] - g.q0[0])), h = Math.max(1, Math.abs(g.q[1] - g.q0[1])), b = { id: S.uid(), ...this.pickSt(s) };
    if (g.mode === 'm-rect') return { id: b.id, ...this.meas(s, 'area', g.p), pts: G.corners([x, y, x + w, y + h]) };
    if (S.PRESET[g.mode]) { const R = G.rotAbout([x + w / 2, y + h / 2], this.up0(g.p)), t = g.p.rot % 180, W = t ? h : w, H = t ? w : h; return { ...b, type: 'polygon', pts: S.PRESET[g.mode].map(([u, v]) => G.apply(R, [x + w / 2 + (u - .5) * W, y + h / 2 + (v - .5) * H])) }; }
    return { ...b, type: g.mode === 'ellipse' ? 'ellipse' : 'rect', x, y, w, h, ...(g.mode === 'cloud' ? { cloud: true } : {}) };
  }
  up0(p) { return -p.rot * Math.PI / 180; } // 回転ページでも正立させる角度
  place(mode, p, q) { if (mode === 'word') { const s = this.st('word'), w = wordOf(this.set, this.set.word); if (!w) return this.ui.toast('言葉を選んでください'); this.putWord(p, q, w); return; }
    if (mode === 'ck') { const st = this.st('ck'), z = st.size; this.m.add(p.id, { id: S.uid(), type: 'polyline', color: st.color, op: st.op, width: Math.max(1, z * .14), pts: [[-.45, -.05], [-.1, .4], [.6, -.6]].map(([a, b]) => { const r = -p.rot * Math.PI / 180, c = Math.cos(r), n = Math.sin(r); return [q[0] + z * (a * c - b * n), q[1] + z * (a * n + b * c)]; }) }); return; }
    if (mode === 'note') { const s = this.st('note'), a = { id: S.uid(), type: 'note', x: q[0] - 10, y: q[1] - 10, color: s.color, width: 1, text: '', t: Date.now() }; this.m.add(p.id, a); const c = G.apply(this.v.mat(p), q); this.ui.editNote(a, p, c, true); }
    else if (mode === 'stamp') { const s = this.set.stamp; if (s?.ch) this.putChara(p, q, s); else if (s) this.m.add(p.id, this.stampAnnot(s, p, q)); }
    else if (mode === 'm-count') { const s = this.st(mode), last = p.annots.find((a) => a.id === this.countId); if (last) this.m.mapAnnots(new Set([last.id]), (a) => ({ ...a, pts: [...a.pts, q] })); else { const a = { id: S.uid(), type: 'measure', kind: 'count', pts: [q], color: s.color, width: 1, size: s.size, op: 1, ta: this.up0(p) }; this.countId = a.id; this.m.add(p.id, a); } this.ui.measured(p); }
  }
  async putChara(p, q, s) { const d = this.m.doc, look = { ...this.set.stst?.[stampKey(s)] }, m = CH.ready(s) || await CH.make(s).catch((e) => (s.st ? console.warn : console.error)(e)); if (!m) return this.ui.toast(s.st ? CH.NOPIC : '絵を用意できませんでした。もう一度押してください'); if (this.m.doc !== d || !this.m.page(p.id)) return; d.assets[m.id] ||= m.url; this.m.add(p.id, CH.annot(s, m, p, q, look, this.up0(p))); }
  putWord(p, q, text) { const s = this.st('word'), a = S.fitText({ id: S.uid(), type: 'text', x: 0, y: 0, w: 10, h: 10, auto: true, text, size: s.size, color: s.color, op: 1, angle: 0 }); this.m.add(p.id, S.moveBy({ ...a, x: q[0] - a.w / 2, y: q[1] - a.h / 2 }, G.rotAbout(q, this.up0(p)))); }
  putCloud(p, q, text) { // 押した所を囲む雲マークと、引き出し線つきの指摘文。textがなければ続けて入力
    const c = this.st('cloud'), w = G.clamp(90 / this.v.v.z, 20, Math.max(20, Math.min(p.w, p.h) * .12)), h = w * .55, R = G.rotAbout(q, this.up0(p)), g = Math.max(8, w * .16), size = this.st('word').size, col = { color: c.color, op: c.op ?? 1 };
    const box = S.moveBy({ id: S.uid(), type: 'rect', cloud: true, x: q[0] - w / 2, y: q[1] - h / 2, w, h, width: c.width, angle: 0, ...col }, R), t0 = S.fitText({ id: S.uid(), type: 'text', x: 0, y: 0, w: 10, h: 10, auto: true, text: text || '', size, border: true, angle: 0, ...col }), tw = text ? t0.w : size * 5;
    const put = ([sx, sy]) => { const x = q[0] + sx * (w / 2 + g) - (sx < 0 ? tw : 0), y = q[1] + sy * (h / 2 + g) - (sy < 0 ? t0.h : 0); return { a: S.moveBy({ ...t0, x, y, leader: [q[0] + sx * w * .36, q[1] + sy * h / 2] }, R), out: G.corners([x, y, x + tw, y + t0.h]).map((k) => G.apply(R, k)).reduce((n, k) => n + Math.max(0, -k[0], k[0] - p.w) + Math.max(0, -k[1], k[1] - p.h), 0) }; };
    const a = [[1, -1], [-1, -1], [1, 1], [-1, 1]].map(put).reduce((m, k) => (k.out < m.out - .01 ? k : m)).a; this.use('select'); this.m.add(p.id, text ? [box, a] : box); if (text) this.m.select([box.id]); else this.editText(p, a, true);
  }
  stampAnnot(s, p, q, look) { const k = Math.max(.6, Math.min(p.w, p.h) / 842), d = new Date(), z = (n) => String(n).padStart(2, '0'), L = look || this.set.stst?.[stampKey(s)] || {}; return S.fitStamp({ type: 'stamp', color: s.color, op: 1, ...JSON.parse(JSON.stringify(L)), id: S.uid(), x: q[0], y: q[1], w: 0, h: 0, width: 1, size: L.size || k * (s.lines ? 12.8 : 20), angle: this.up0(p), ...(s.lines ? { lines: s.lines.map((l) => l.replace('{日付}', `${String(d.getFullYear()).slice(2)}.${z(d.getMonth() + 1)}.${z(d.getDate())}`)) } : { text: s.text }) }); }
  // 登録済みの書き込み・貼り付けをページ上の点(省略時は画面中央)へ置く
  insert(list, at, page) {
    let p = this.m.pages[this.v.current()], c = [this.v.W / 2, this.v.H / 2]; if (!p || !list.length) return; p = page || this.v.pageAt(...c) || p; const q = at || this.v.toPage(p, ...c); q[0] = G.clamp(q[0], 0, p.w); q[1] = G.clamp(q[1], 0, p.h);
    const b = list.map((a) => S.shape(a, 0).box).reduce(G.boxUnion), m = G.mul(G.rotAbout(q, this.up0(p)), [1, 0, 0, 1, q[0] - (b[0] + b[2]) / 2, q[1] - (b[1] + b[3]) / 2]), n = this.m.clone(list, (a) => ({ ...S.moveBy(a, m), t: Date.now() })); this.m.add(p.id, n); this.use('select'); this.m.select(n.map((a) => a.id)); return n;
  }

  // ---- 選択 ----
  frame() {
    const l = this.m.selected(); if (!l.length) return null; const p = l[0].p; if (l.length === 1 && S.isBox(l[0].a)) { const a = l[0].a; return { p, l, cx: a.x + a.w / 2, cy: a.y + a.h / 2, w: a.w, h: a.h, angle: a.angle || 0, single: true }; }
    const b = l.map(({ a }) => (a.pts && a.type !== 'measure' && !a.curve ? G.bboxOf(a.pts) : S.shape(a, p.mmpp).box)).reduce(G.boxUnion); return { p, l, cx: (b[0] + b[2]) / 2, cy: (b[1] + b[3]) / 2, w: Math.max(b[2] - b[0], .1), h: Math.max(b[3] - b[1], .1), angle: 0, single: l.length === 1 };
  }
  verts(f) { const a = f.l[0].a; return f.single && S.hasVerts(a) ? a.pts.map((q, i) => ({ q, i })) : f.single ? S.tips(a).map((q, i) => ({ q, i: -1 - i })) : []; }
  handles(f) { // 画面座標のつまみ
    const M = this.v.mat(f.p), R = G.rotAbout([f.cx, f.cy], f.angle), at = (kx, ky, o = 0) => { const s = G.apply(M, G.apply(R, [f.cx + kx * f.w / 2, f.cy + ky * f.h / 2])), c = G.apply(M, [f.cx, f.cy]); if (!o) return s; const l = G.dist(s, c) || 1; return [s[0] + (s[0] - c[0]) / l * o, s[1] + (s[1] - c[1]) / l * o]; }, H = [], v = this.verts(f).map((h) => ({ k: 'vert', i: h.i, s: G.apply(M, h.q) }));
    const only = f.single && S.isPin(f.l[0].a); if (only) { const k = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; return { H: f.l[0].a.type === 'audio' && f.w * this.v.v.z > 44 ? k.map(([x, y]) => ({ k: 'scale', x, y, s: at(x, y) })) : [], box: k.map((q) => at(...q)) }; } // 小さく見えるときは、動かすのを優先してつまみを出さない
    if (!(f.single && S.hasVerts(f.l[0].a))) { const tx = f.single && f.l[0].a.type === 'text', sw = !tx && f.w * this.v.v.z > 44, sh = f.h * this.v.v.z > 44; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1], ...(sw ? [[0, -1], [0, 1]] : []), ...(sh || f.l[0].a.type === 'text' ? [[1, 0], [-1, 0]] : [])]) H.push({ k: 'scale', x, y, s: at(x, y) }); /* 文字の上下のつまみは出さない: 動かすつもりでつかんでしまう */ H.push({ k: 'rot', s: at(0, -1, 30), from: at(0, -1) }); }
    return { H: [...v, ...H], box: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((q) => at(...q)) };
  }
  grab(s, r = 16) { const f = this.frame(); if (f) { const h = this.handles(f), c = h.H.map((k) => ({ k, d: G.dist(k.s, s) })).sort((a, b) => a.d - b.d)[0]; if (c && c.d < r) return { h: c.k, f }; if (f.single && f.l[0].a.type === 'audio' && G.dist(G.apply(this.v.mat(f.p), [f.cx, f.cy]), s) < r + 8) return { f }; if (G.inPoly(s, h.box) && (f.l.length > 1 || S.isBox(f.l[0].a) || this.hitAt(s)?.a.id === f.l[0].a.id)) return { f }; } const a = this.hitAt(s); return a ? { a } : null; }
  beginSelect(mode, s, e, base) {
    const t = this.grab(s, e.pointerType === 'mouse' ? 10 : 20);
    if (t && !(e.shiftKey && t.a)) { let was = true; if (t.a) { was = false; this.m.select([t.a.a.id]); } const f = this.frame(); this.g = { ...base, k: t.h ? t.h.k : 'move', h: t.h, f, p: f.p, orig: new Map(f.l.map(({ a }) => [a.id, a])), key: 'dr' + S.uid(), was }; return; }
    if (t?.a && e.shiftKey) { const id = t.a.a.id; if (this.m.sel.has(id)) { this.m.sel.delete(id); this.m.emit('select'); } else if (!this.m.selected().length || this.m.selected()[0].p.id === t.a.p.id) this.m.select([id], true); this.g = { ...base, k: 'none' }; return; }
    this.g = { ...base, k: 'marquee', lasso: mode === 'lasso', pts: [s], p: this.v.pageAt(...s) };
  }
  drag(s, e) {
    const g = this.g, f = g.f; if (!g.moved) return; const ids = new Set(g.orig.keys()), q = this.v.toPage(g.p, ...s), q0 = this.v.toPage(g.p, ...g.s0); let fn;
    if (g.k === 'move') { let d = [q[0] - q0[0], q[1] - q0[1]]; if (e.shiftKey) d = Math.abs(d[0]) > Math.abs(d[1]) ? [d[0], 0] : [0, d[1]]; fn = (a) => { const o = S.moveBy(a, [1, 0, 0, 1, ...d]); if (f.single) { if (a.zb) o.zb = a.zb; if (a.leaders) { o.leader = a.leader; o.leaders = a.leaders; } } return o; }; } // 指している所は動かさない
    else if (g.k === 'rot') { const c = [f.cx, f.cy]; let r = Math.atan2(q[1] - c[1], q[0] - c[0]) - Math.atan2(q0[1] - c[1], q0[0] - c[0]); const T = f.angle + r, st = Math.PI / 12, n = Math.round(T / st) * st; if (e.shiftKey || Math.abs(T - n) < .04) r = n - f.angle; const m = G.rotAbout(c, r); fn = (a) => S.moveBy(a, m); }
    else if (g.k === 'vert') { const i = g.h.i, on = this.osnap(g.p, q, g.orig), sn = this.sn; if (i === -1) fn = (a) => ({ ...a, leader: q }); else if (i < 0) fn = (a) => ({ ...a, leaders: a.leaders.map((x, j) => (j === -2 - i ? q : x)) }); else fn = (a) => { const o = a.pts[i ? i - 1 : 1], t = sn ? on : a.kind !== 'count' && o && (e.shiftKey || this.set.snap) ? G.snap45(o, q) : q; return { ...a, pts: a.pts.map((x, j) => (j === i ? t : x)) }; }; }
    else { const R = G.rotAbout([f.cx, f.cy], f.angle), I = G.inv(R), l = G.apply(I, q), l0 = G.apply(I, q0), { x, y } = g.h, an = [f.cx - x * f.w / 2, f.cy - y * f.h / 2]; let sx = x ? Math.max(.02, (f.w + (l[0] - l0[0]) * x) / f.w) : 1, sy = y ? Math.max(.02, (f.h + (l[1] - l0[1]) * y) / f.h) : 1; const t = f.l[0].a.type; if (x && y && (e.shiftKey || f.l.length > 1 || ['text', 'image', 'stamp', 'ink', 'tmark', 'audio'].includes(t))) sx = sy = Math.max(sx, sy); const A = G.apply(R, an); fn = (a) => S.scaleBy(a, A, sx, sy, f.angle, f.single); }
    this.m.mapAnnots(ids, (a) => fn(g.orig.get(a.id)), g.key);
  }
  marqueeUp(g, s, e) {
    if (!g.moved) { this.m.select([]); const p = this.v.pageAt(...s); if (p) this.ui.app.tapForeign(p, this.v.toPage(p, ...s)); return; } const p = g.p || this.v.pageAt(...s); if (!p) return this.m.select([]); const P = this.m.page(p.id), S2 = g.lasso ? g.pts : G.corners(G.bboxOf([g.s0, s])), poly = S2.map((q) => this.v.toPage(p, ...q));
    const ids = P.annots.filter((a) => { const o = S.outline(a); return o.filter((q) => G.inPoly(q, poly)).length >= o.length * (g.lasso ? .6 : .999); }).map((a) => a.id); this.m.select(ids, e.shiftKey);
  }
  dbl(s, touch) { if (this.ed || (!touch && !this.slide && !['select', 'lasso', 'hand'].includes(this.tool)) || [...TAPS, 'loupe', 'lap'].includes(this.tool)) return false; let h = this.hitAt(s); if (!['stamp', 'link', 'audio', 'note'].includes(h?.a.type)) h = this.textAt(s) || h; if (h?.a.type === 'text') { this.editText(h.p, h.a); return true; } if (touch) { if (h?.a.type !== 'stamp' || h.a.lines) return false; this.ui.stampText(h.a); return true; } if (h?.a.type === 'stamp' && !h.a.lines) this.ui.stampText(h.a); else if (h?.a.type === 'link') this.ui.editLink(h.a); else if (h?.a.type === 'audio') this.ui.playAudio(h.a); else if (h?.a.type === 'note') this.ui.editNote(h.a, h.p, s); }
  copy() { this.clip = this.m.selected().map(({ a }) => a); this.clipAssets = { ...this.m.doc.assets }; return this.clip.length; }
  paste(p, q) { if (!this.clip.length) return; for (const a of this.clip) if (a.asset && !this.m.doc.assets[a.asset]) this.m.doc.assets[a.asset] = this.clipAssets[a.asset]; if (q && this.clip.length === 1 && this.clip[0].type === 'image') { const a = this.clip[0], t = p.rot % 180, k = [t ? a.h : a.w, t ? a.w : a.h], m = [p.w, p.h]; q = q.map((v, i) => (k[i] < m[i] ? G.clamp(v, k[i] / 2, m[i] - k[i] / 2) : m[i] / 2)); } return this.insert(this.clip, q, p); }
  duplicate() { const l = this.m.selected(); if (!l.length) return; const d = 14 / Math.max(this.v.v.z, .3), n = this.m.clone(l.map((x) => x.a), (a) => ({ ...S.moveBy(a, [1, 0, 0, 1, d, d]), t: Date.now() })); this.m.add(l[0].p.id, n); this.m.select(n.map((a) => a.id)); }
  // 画面の向きを基準に、反転・整列
  units() { const g = new Map(); for (const { a, p } of this.m.selected()) { const k = a.gid || a.id, b = S.shape(a, p.mmpp).box, u = g.get(k); g.set(k, u ? { ids: [...u.ids, a.id], b: G.boxUnion(u.b, b), p } : { ids: [a.id], b, p }); } return [...g.values()]; }
  flip(h) { const f = this.frame(); if (!f) return; const x = f.p.rot % 180 ? !h : h; this.m.mapAnnots(new Set(this.m.sel), (a) => S.flip(a, x, [f.cx, f.cy])); }
  align(k) {
    const U = this.units(); if (U.length < 2) return; const p = U[0].p, R = G.rotMat(p.rot, p.w, p.h), I = G.inv(R); for (const u of U) u.d = G.bboxOf(G.corners(u.b).map((q) => G.apply(R, q))); const all = U.map((u) => u.d).reduce(G.boxUnion), mv = new Map();
    if (k === 'dh' || k === 'dv') { const i = k === 'dh' ? 0 : 1; if (U.length < 3) return this.ui.toast('等間隔にするには3つ以上選んでください'); U.sort((a, b) => a.d[i] - b.d[i]); const gap = (all[i + 2] - all[i] - U.reduce((t, u) => t + u.d[i + 2] - u.d[i], 0)) / (U.length - 1); let c = all[i]; for (const u of U) { u.v = [0, 0]; u.v[i] = c - u.d[i]; c += u.d[i + 2] - u.d[i] + gap; } }
    else for (const u of U) u.v = { l: [all[0] - u.d[0], 0], r: [all[2] - u.d[2], 0], t: [0, all[1] - u.d[1]], b: [0, all[3] - u.d[3]], c: [(all[0] + all[2] - u.d[0] - u.d[2]) / 2, 0], m: [0, (all[1] + all[3] - u.d[1] - u.d[3]) / 2] }[k];
    for (const u of U) for (const i of u.ids) mv.set(i, [I[0] * u.v[0] + I[2] * u.v[1], I[1] * u.v[0] + I[3] * u.v[1]]); this.m.mapAnnots(new Set(mv.keys()), (a) => S.moveBy(a, [1, 0, 0, 1, ...mv.get(a.id)]));
  }
  pasteTo(pages) { const l = this.m.selected(), src = l[0]?.p.id, set = new Set(pages.map((p) => p.id)); if (!l.length) return 0; let n = 0; this.m.commit(this.m.pages.map((p) => { if (!set.has(p.id) || p.id === src) return p; n++; return { ...p, annots: [...p.annots, ...this.m.clone(l.map((x) => x.a), (a) => ({ ...a, t: Date.now() }))] }; })); return n; }
  // レーザーポインター(残らない線)
  glow() { if (this.gl) return; const f = () => { const now = performance.now(); this.trail = this.trail.map((l) => l.filter((q) => now - q.t < 900)).filter((l) => l.length); this.gl = this.trail.length || this.g?.k === 'laser' ? requestAnimationFrame(f) : 0; this.overlay(); }; this.gl = requestAnimationFrame(f); }
  group(on) { const l = this.m.selected().map(({ a }) => a); if (on ? l.length < 2 || isGroup(l) : !l.some((a) => a.gid)) return; const gid = on ? S.uid() : undefined; this.m.mapAnnots(new Set(this.m.sel), (a) => ({ ...a, gid })); this.m.emit('select'); this.ui.toast(on ? 'グループにしました。次からは、どれか1つを押すとまとめて選べます' : 'グループを解除しました', '元に戻す', () => this.ui.app.undo()); }

  // ---- 文字入力 ----
  newText(p, q, w, leader, more) { const s = this.st('text'), a = { id: S.uid(), type: 'text', x: q[0], y: q[1] - (w ? 0 : s.size * .7), w: w || 10, h: 10, auto: !w, text: '', size: s.size, color: s.color, fill: s.fill, border: s.border || !!leader, op: s.op ?? 1, angle: 0, leader }; if (more?.length) a.leaders = more; for (const k of ['fop', 'font', 'bold', 'italic', 'ul', 'strike', 'align']) if (s[k]) a[k] = s[k]; let f = S.fitText(a); if (p.rot) f = S.moveBy(f, G.rotAbout(q, this.up0(p))); this.editText(p, f, true); }
  editText(p, a, isNew) {
    this.closeEditor(); const t = document.createElement('textarea'); t.className = 'inkedit'; t.value = a.text; t.spellcheck = false; t.setAttribute('aria-label', tr('文字入力')); this.v.stage.append(t); this.ed = { t, p, a, isNew }; if (!isNew) { this.v.hidden = a.id; this.v.draw(); }
    this.m.select([]); t.oninput = () => { this.ed.a = S.fitText({ ...this.ed.a, text: t.value }); this.placeEditor(); }; t.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); this.closeEditor(); } }; this.placeEditor(); t.focus({ preventScroll: true }); this.ui.toolChanged();
  }
  placeEditor() { const E = this.ed; if (!E) return; const { t, a, p } = E; if (!this.v.rectOf(p.id)) return; const m = G.mul(G.mul(this.v.mat(p), G.rotAbout([a.x + a.w / 2, a.y + a.h / 2], a.angle || 0)), [1, 0, 0, 1, a.x, a.y]); Object.assign(t.style, { transform: `matrix(${m.join(',')})`, width: a.w + a.size * .6 + 'px', height: a.h + 'px', fontSize: a.size + 'px', lineHeight: S.LH, padding: S.PAD + 'px', color: a.color, fontFamily: a.font === 'mincho' ? S.MINCHO : S.FONT, fontWeight: a.bold ? 700 : 400, fontStyle: a.italic ? 'italic' : 'normal', textAlign: a.align || 'left', textDecoration: [a.ul && 'underline', a.strike && 'line-through'].filter(Boolean).join(' ') || 'none', background: a.fill || 'rgba(255,255,255,.85)', whiteSpace: a.auto ? 'pre' : 'pre-wrap' }); const vv = window.visualViewport; if (vv && vv.height < innerHeight - 120 && !E.shift) { const y = m[5]; if (y > vv.height * .55) { E.shift = true; this.v.v.y -= y - vv.height * .4; this.v.changed(); } } }
  closeEditor() { const E = this.ed; if (!E) return; this.ed = null; this.v.hidden = null; const { a, p, isNew, t } = E; t.remove(); window.scrollTo(0, 0); if (!a.text.trim()) { if (!isNew) this.m.remove(new Set([a.id])); } else if (isNew) this.m.add(p.id, a); else this.m.mapAnnots(new Set([a.id]), (o) => (o.text === a.text ? o : a)); this.v.draw(); }

  // ---- 操作中の表示 ----
  cursor(s) { let c = ''; if (['select', 'lasso'].includes(this.tool)) { const t = this.grab(s, 10); c = !t ? '' : t.h ? (t.h.k === 'rot' ? 'grab' : t.h.k === 'vert' ? 'crosshair' : 'nwse-resize') : 'move'; } else if (this.sh === this.lap.sel || this.tool === 'shot' || this.fmt.bulk.st === 'area') c = this.sh.cursor(s); this.v.live.style.cursor = c; }
  overlay() {
    const v = this.v, c = v.lctx, g = this.g; if (g?.k === 'ink') return this.liveInk(); v.clearLive(); if (!this.m.doc) return;
    const css = () => c.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    if (this.poly && v.rectOf(this.poly.p.id)) { const P = this.poly, pts = P.cur ? [...P.pts, P.cur] : P.pts, pg = this.m.page(P.p.id) || P.p; if (pts.length > 1) v.livePage(pg, S.shape(this.polyAnnot(P, pts), pg.mmpp).prims); css(); const M = v.mat(pg); P.pts.forEach((q, i) => this.dot(c, G.apply(M, q), i ? 3.5 : 5.5)); if (P.cur) this.dot(c, G.apply(M, P.cur), 3.5); }
    if (g?.k === 'box' && g.moved) { v.livePage(g.p, AREA.includes(g.mode) ? [{ d: [['M', ...g.q0], ['L', g.q[0], g.q0[1]], ['L', ...g.q], ['L', g.q0[0], g.q[1]], ['Z']], stroke: g.mode === 'redact' ? '#e02020' : '#2f6fed', width: 1 / v.v.z, fill: g.mode === 'redact' ? '#000000' : '#2f6fed', fop: g.mode === 'redact' ? .5 : .06 }] : S.shape(this.boxAnnot(g), g.p.mmpp).prims); if (/^t-/.test(g.mode)) { const l = this.textIn(g.p, G.bboxOf([g.q0, g.q])); if (l.length) v.livePage(g.p, l.map((x) => ({ d: [...x.q.map((q, i) => [i ? 'L' : 'M', ...q]), ['Z']], fill: '#2f6fed', op: .3 }))); } }
    css();
    if (g?.k === 'marquee' && g.moved) { c.beginPath(); if (g.lasso) g.pts.forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q))); else { const s = g.pts.at(-1); c.rect(g.s0[0], g.s0[1], s[0] - g.s0[0], s[1] - g.s0[1]); } c.fillStyle = 'rgba(47,111,237,.10)'; c.fill(); c.strokeStyle = '#2f6fed'; c.lineWidth = 1.5; c.setLineDash([6, 4]); c.stroke(); c.setLineDash([]); }
    if (((this.tool === 'eraser' && !this.slide) || g?.k === 'erase') && this.hover) { c.beginPath(); c.arc(...this.hover, this.st('eraser').width / 2, 0, 7); c.fillStyle = 'rgba(255,255,255,.5)'; c.fill(); c.strokeStyle = '#444'; c.lineWidth = 1; c.stroke(); }
    if (this.tool === 'stamp' && this.hover && this.set.stamp && !g) { const p = v.pageAt(...this.hover); if (p && this.set.stamp.ch) { const s = this.set.stamp, m = CH.ready(s); if (m) v.livePage(p, S.shape({ ...CH.annot(s, m, p, v.toPage(p, ...this.hover), this.set.stst?.[stampKey(s)] || {}, this.up0(p)), op: .5 }, 0).prims, () => m.im); else CH.make(s).then(() => this.overlay(), () => {}); css(); } else if (p) { c.globalAlpha = .5; const a = this.stampAnnot(this.set.stamp, p, v.toPage(p, ...this.hover)); v.livePage(p, S.shape({ ...a, op: .5 }, 0).prims); c.globalAlpha = 1; css(); } }
    if (this.tool === 'refer') this.ui.app.refer.paint(c); this.cline.paint(c); this.fmt.paint(c);
    if (this.sn && v.rectOf(this.sn.p.id)) { const [x, y] = G.apply(v.mat(this.sn.p), this.sn.q); c.strokeStyle = '#0a9a3a'; c.lineWidth = 2; c.beginPath(); if (this.sn.k === 'point') c.rect(x - 6, y - 6, 12, 12); else { c.moveTo(x - 6, y - 6); c.lineTo(x + 6, y + 6); c.moveTo(x + 6, y - 6); c.lineTo(x - 6, y + 6); } c.stroke(); }
    for (const l of this.trail) { const now = performance.now(); c.lineCap = 'round'; c.strokeStyle = this.st('laser').color; for (let i = 0; i < l.length; i++) { const a = l[Math.max(0, i - 1)].s, b = l[i].s; c.globalAlpha = Math.max(0, 1 - (now - l[i].t) / 900); c.lineWidth = 5; c.beginPath(); c.moveTo(...a); c.lineTo(b[0] + .01, b[1]); c.stroke(); } if (this.g?.k === 'laser' && l === this.trail.at(-1)) { c.globalAlpha = 1; this.dot(c, l.at(-1).s, 6); } c.globalAlpha = 1; }
    this.lap.paint(c); this.sh.paint(c, g); this.aud.paint(c, g); this.gbar.paint(g);
    const f = this.frame(); if (f && v.rectOf(f.p.id)?.on) { const { H, box } = this.handles(f); c.strokeStyle = '#2f6fed'; c.lineWidth = 1.4; if (!(f.single && S.hasVerts(f.l[0].a))) { c.beginPath(); box.forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q))); c.closePath(); c.setLineDash(f.l.length > 1 ? [5, 3] : []); c.stroke(); c.setLineDash([]); } for (const h of H) { if (h.k === 'rot') { c.beginPath(); c.moveTo(...h.from); c.lineTo(...h.s); c.stroke(); } this.dot(c, h.s, h.k === 'rot' ? 6.5 : 5.5, h.k === 'rot'); } }
    this.loupe.paint(c); this.lap.eye.paint(c);
  }
  dot(c, s, r, solid) { c.beginPath(); c.arc(s[0], s[1], r, 0, 7); c.fillStyle = solid ? '#2f6fed' : '#fff'; c.fill(); c.strokeStyle = '#2f6fed'; c.lineWidth = 1.6; c.stroke(); }
}
