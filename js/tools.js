// 入力(ペン・指・マウス)とツールの動作
import * as G from './geom.js';
import * as S from './shapes.js';
export const POLY = { line: 2, arrow: 2, callout: 2, polyline: 1e9, polygon: 1e9, cloudpoly: 1e9, 'm-dist': 2, 'm-path': 1e9, 'm-area': 1e9, 'm-angle': 3, calib: 2 };
const CLOSED = ['polygon', 'cloudpoly', 'm-area'], BOX = ['rect', 'ellipse', 'cloud'], HOLD = 560;

export class Tools {
  constructor(model, view, ui, set) {
    Object.assign(this, { m: model, v: view, ui, set }); this.tool = 'hand'; this.ptr = new Map(); this.lastPen = -1e9; this.g = null; this.poly = null; this.penSeen = false; this.clip = [];
    const s = view.stage, on = (t, f, o) => s.addEventListener(t, f, o);
    on('pointerdown', (e) => this.down(e)); on('pointermove', (e) => this.move(e)); on('pointerup', (e) => this.up(e)); on('pointercancel', (e) => this.up(e, true)); on('pointerleave', () => { if (!this.g) { this.hover = null; this.overlay(); } });
    on('contextmenu', (e) => e.preventDefault()); for (const t of ['touchstart', 'touchmove']) on(t, (e) => { if (e.target === view.live) e.preventDefault(); }, { passive: false });
    on('wheel', (e) => this.wheel(e), { passive: false }); on('dblclick', (e) => this.dbl(this.pos(e)));
    model.addEventListener('select', () => this.overlay()); model.addEventListener('change', () => this.overlay()); view.onview.push(() => { this.overlay(); this.placeEditor(); });
  }
  pos(e) { return [e.clientX - this.v.ox, e.clientY - this.v.oy]; }
  st(t = this.tool) { return this.set.styles[t] || this.set.styles.line; }
  use(t) { this.endPoly(true); this.closeEditor(); this.tool = t; if (!['select', 'lasso'].includes(t) && this.m.sel.size) this.m.select([]); this.v.live.style.mixBlendMode = t === 'hl' ? 'multiply' : ''; this.v.stage.dataset.tool = t; this.overlay(); this.ui.toolChanged(); }
  fingerDraws() { const f = this.set.finger; return f === 'on' || (f === 'auto' && !this.penSeen); }
  wheel(e) { e.preventDefault(); if (!this.m.doc) return; this.stopInertia(); const k = e.deltaMode ? 32 : 1, zoom = e.ctrlKey || e.metaKey || this.set.wheelZoom; if (zoom) this.v.zoomAt(Math.exp(-G.clamp(e.deltaY * k, -240, 240) * (e.ctrlKey && Math.abs(e.deltaY) < 30 ? .01 : .0022)), ...this.pos(e)); else if (this.v.single && !e.shiftKey && this.v.rects[this.v.cur].h * this.v.v.z <= this.v.H) { const t = performance.now(); if (t - (this.lw || 0) > 250) { this.lw = t; this.v.go(this.v.cur + Math.sign(e.deltaY)); } } else this.v.pan(-(e.shiftKey ? e.deltaY : e.deltaX) * k, e.shiftKey ? 0 : -e.deltaY * k); }
  // ---- ポインタの振り分け ----
  down(e) {
    if (!this.m.doc || e.target !== this.v.live) return; const s = this.pos(e), pen = e.pointerType === 'pen', touch = e.pointerType === 'touch';
    this.closeEditor(); this.ui.closePopups(); this.stopInertia();
    if (touch && (this.penDown || performance.now() - this.lastPen < 600)) return; // 手のひら
    try { this.v.live.setPointerCapture(e.pointerId); } catch { /* 合成イベント */ }
    if (pen) { if (!this.penSeen) { this.penSeen = true; this.ui.toolChanged(); } this.penDown = true; this.lastPen = performance.now(); if ([...this.ptr.values()].some((p) => p.touch)) this.dropTouches(); }
    this.ptr.set(e.pointerId, { s, s0: s, touch, t: performance.now() });
    if (touch && this.touches().length >= 2) { if (this.g && !['pinch', 'pan'].includes(this.g.k)) this.cancel(); this.startPinch(); return; }
    if (this.g) return;
    let mode = this.tool;
    if (e.button === 1 || this.space) mode = 'hand'; else if (e.button === 2 && !pen) { this.ui.radial(s); return; }
    if (pen && (e.buttons & 32 || e.button === 5)) mode = 'eraser'; else if (pen && (e.buttons & 2 || e.button === 2)) mode = 'lasso';
    if (touch && mode !== 'hand' && !this.fingerDraws() && !(['select', 'lasso'].includes(mode) && this.grab(s))) mode = 'hand';
    this.begin(mode, s, e); if (e.pointerType !== 'mouse') this.armHold(s);
  }
  touches() { return [...this.ptr.values()].filter((p) => p.touch); }
  dropTouches() { if (this.g) { const v = this.g.v0; if (['pan', 'pinch'].includes(this.g.k) && v && performance.now() - this.g.t < 400) { Object.assign(this.v.v, v); this.v.changed(); } this.cancel(); } for (const [k, p] of this.ptr) if (p.touch) this.ptr.delete(k); }
  armHold(s) { clearTimeout(this.ht); if (this.poly) return; this.ht = setTimeout(() => { if (!this.g || this.g.moved || this.g.k === 'pinch') return; const tap = this.g; this.cancel(); if (tap) this.ui.radial(s); }, HOLD); }
  move(e) {
    const p = this.ptr.get(e.pointerId), s = this.pos(e); if (e.pointerType === 'pen') this.lastPen = performance.now();
    if (!p) { this.hover = e.pointerType === 'touch' ? null : s; if (this.poly) this.poly.cur = this.snapPt(this.poly.p, s, e); if (this.poly || ['eraser', 'stamp'].includes(this.tool)) this.overlay(); else this.cursor(s); return; }
    p.s = s; this.hover = p.touch ? null : s; const g = this.g; if (!g) return;
    if (!g.moved && G.dist(s, p.s0) > (p.touch ? 9 : 4)) { g.moved = true; clearTimeout(this.ht); }
    if (g.k === 'pinch') return this.pinch(); if (g.id !== e.pointerId) return;
    const ev = e.getCoalescedEvents ? e.getCoalescedEvents() : []; this.step(s, e, ev.length ? ev : [e]);
  }
  up(e, cancelled) {
    const p = this.ptr.get(e.pointerId); if (e.pointerType === 'pen') { this.penDown = false; this.lastPen = performance.now(); } if (!p) return; this.ptr.delete(e.pointerId); clearTimeout(this.ht); const g = this.g; if (!g) return;
    if (g.k === 'pinch') { const t = this.touches(); if (t.length < 2) { this.g = null; if (t.length === 1) { const id = [...this.ptr].find(([, q]) => q.touch)[0]; this.g = { k: 'pan', id, last: t[0].s, moved: true, vel: [0, 0], t: performance.now() }; } } return; }
    if (g.id !== e.pointerId) return; if (cancelled) return this.cancel(); this.finish(this.pos(e), e);
  }
  cancel() { const g = this.g; this.g = null; clearTimeout(this.ht); clearTimeout(this.st2); if (g?.key && this.m.undoS.at(-1)?.key === g.key) { this.m.undo(); this.m.redoS.pop(); } if (g?.k === 'poly' && this.poly) { if (g.first) this.poly = null; else this.poly.cur = null; } this.overlay(); }
  startPinch() { const t = this.touches(); if (t.length < 2) return; const [a, b] = t; this.g = { k: 'pinch', c: G.mid(a.s, b.s), d: G.dist(a.s, b.s) || 1, v0: { ...this.v.v }, t: performance.now(), moved: true }; }
  pinch() { const [a, b] = this.touches(), g = this.g; if (!b) return; const c = G.mid(a.s, b.s), d = G.dist(a.s, b.s) || 1; this.v.v.x += c[0] - g.c[0]; this.v.v.y += c[1] - g.c[1]; const k = d / g.d; g.c = c; g.d = d; this.v.zoomAt(k, ...c); }
  stopInertia() { cancelAnimationFrame(this.ir); }
  inertia(v) { const f = () => { v = [v[0] * .94, v[1] * .94]; if (Math.hypot(...v) < .4) return; this.v.pan(...v); this.ir = requestAnimationFrame(f); }; if (Math.hypot(...v) > 3) f(); }
  snapPt(p, s, e, from) { let q = this.v.toPage(p, ...s); const a = from || this.poly?.pts.at(-1); if (a && ((e && e.shiftKey) || this.set.snap)) q = G.snap45(a, q); return q; }

  // ---- ツール開始 ----
  begin(mode, s, e) {
    const id = e.pointerId, base = { id, s0: s, t: performance.now(), v0: { ...this.v.v } };
    if (mode === 'hand') { this.g = { ...base, k: 'pan', last: s, vel: [0, 0] }; return; }
    if (mode === 'select' || mode === 'lasso') return this.beginSelect(mode, s, e, base);
    const p = this.poly?.p || this.v.pageAt(...s); if (!p) { this.g = { ...base, k: 'pan', last: s, vel: [0, 0] }; return; }
    const q = this.v.toPage(p, ...s);
    if (mode === 'pen' || mode === 'hl') { const st = this.st(mode), press = mode === 'pen' && st.press && e.pointerType === 'pen'; this.g = { ...base, k: 'ink', p, a: { id: S.uid(), type: 'ink', color: st.color, width: st.width, op: st.op, ...(mode === 'hl' ? { hl: true } : {}), ...(press ? { press } : {}), pts: [press ? [...q, e.pressure || .3] : q] }, press, last: s, sm: s }; this.liveInk(); return; }
    if (mode === 'eraser') { this.g = { ...base, k: 'erase', p, key: 'er' + S.uid(), last: q }; this.erase(p, [q]); return; }
    if (POLY[mode]) { const first = !this.poly; if (first) this.poly = { p, t: mode, pts: [q], cur: q }; else this.poly.cur = this.snapPt(p, s, e); this.g = { ...base, k: 'poly', p, first }; this.overlay(); return; }
    this.g = { ...base, k: BOX.includes(mode) || mode === 'text' ? 'box' : 'tap', mode, p, q0: q, q };
  }
  step(s, e, evs) {
    const g = this.g, p = g.p;
    switch (g.k) {
      case 'pan': { const d = [s[0] - g.last[0], s[1] - g.last[1]]; g.last = s; g.vel = [g.vel[0] * .6 + d[0] * .4, g.vel[1] * .6 + d[1] * .4]; g.lt = performance.now(); if (g.moved) this.v.pan(...d); break; }
      case 'ink': {
        if (g.straight) { g.a = { ...g.a, pts: [g.a.pts[0], [...this.snapPt(p, s, e, g.a.pts[0]), ...(g.press ? [g.avg] : [])]] }; this.liveInk(); break; }
        for (const c of evs) { const t = this.pos(c); g.sm = [g.sm[0] + (t[0] - g.sm[0]) * .72, g.sm[1] + (t[1] - g.sm[1]) * .72]; if (G.dist(g.sm, g.last) < .7) continue; g.last = g.sm; const q = this.v.toPage(p, ...g.sm); if (g.press) { const l = g.a.pts.at(-1)[2]; q.push(l + ((c.pressure || .01) - l) * .45); } g.a.pts.push(q); }
        g.a = { ...g.a }; this.liveInk(e);
        if (!g.still || G.dist(g.still, s) > 5) { g.still = s; clearTimeout(this.st2); this.st2 = setTimeout(() => this.straighten(g), 650); } break;
      }
      case 'erase': { const q = this.v.toPage(p, ...s), n = Math.max(1, Math.ceil(G.dist(q, g.last) / (this.eraseR() * .7))); this.erase(p, Array.from({ length: n }, (_, i) => [0, 1].map((k) => g.last[k] + (q[k] - g.last[k]) * (i + 1) / n))); g.last = q; this.overlay(); break; }
      case 'poly': if (g.moved && this.poly) { this.poly.cur = this.snapPt(p, s, e); this.overlay(); } break;
      case 'box': g.q = this.v.toPage(p, ...s); if (e.shiftKey && BOX.includes(g.mode)) { const w = g.q[0] - g.q0[0], h = g.q[1] - g.q0[1], m = Math.max(Math.abs(w), Math.abs(h)); g.q = [g.q0[0] + m * Math.sign(w || 1), g.q0[1] + m * Math.sign(h || 1)]; } this.overlay(); break;
      case 'marquee': g.pts.push(s); this.overlay(); break;
      case 'move': case 'scale': case 'rot': case 'vert': this.drag(s, e); break;
    }
  }
  straighten(g) { if (this.g !== g || g.straight || !this.set.hold) return; const P = g.a.pts; if (G.polyLen(P) * this.v.v.z < 40) return; g.straight = true; g.avg = g.press ? P.reduce((t, q) => t + q[2], 0) / P.length : 0; g.a = { ...g.a, pts: [P[0], P.at(-1)].map((q) => (g.press ? [q[0], q[1], g.avg] : q)) }; this.liveInk(); }
  liveInk(e) { this.v.clearLive(); let a = this.g.a; if (e?.getPredictedEvents && !this.g.straight) { const n = e.getPredictedEvents().slice(0, 2); if (n.length) a = { ...a, pts: [...a.pts, ...n.map((c) => { const q = this.v.toPage(this.g.p, ...this.pos(c)); return this.g.press ? [...q, a.pts.at(-1)[2]] : q; })] }; } this.v.livePage(this.g.p, S.shape(a, 0).prims); }
  finish(s, e) {
    const g = this.g, p = g.p && (this.m.page(g.p.id) || g.p); this.g = null; clearTimeout(this.st2);
    switch (g.k) {
      case 'pan': if (g.moved) { if (performance.now() - (g.lt || 0) < 60) this.inertia(g.vel); } else this.tap(s); break;
      case 'ink': { const a = g.a, tol = .22 / this.v.v.z; this.m.add(p.id, { ...a, pts: S && G.simplify(a.pts, tol).map((q) => q.map((v) => Math.round(v * 1000) / 1000)) }); this.v.clearLive(); break; }
      case 'poly': this.polyUp(g, s, e); break;
      case 'box': this.boxUp(g, p); break;
      case 'tap': this.place(g.mode, p, g.q0); break;
      case 'marquee': this.marqueeUp(g, s, e); break;
    }
    this.overlay();
  }
  tap(s) { // 移動モードでも付箋と選択はタップで開ける
    const h = this.hitAt(s); if (h?.a.type === 'note') this.ui.editNote(h.a, h.p, s); else if (['select', 'lasso'].includes(this.tool)) this.m.select(h ? [h.a.id] : []); }
  hitAt(s, tol = 8) { const p = this.v.pageAt(...s); if (!p) return null; const q = this.v.toPage(p, ...s), t = tol / this.v.v.z; for (let i = p.annots.length - 1; i >= 0; i--) if (S.hit(p.annots[i], q, t, p.mmpp)) return { a: p.annots[i], p }; return null; }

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
  polyAnnot(P, pts) {
    const t = P.t, s = this.st(t), b = { id: 'live', color: s.color, width: s.width, op: s.op, dash: s.dash, pts };
    if (t === 'line' || t === 'arrow') return { ...b, type: 'line', arrow: t === 'arrow' ? s.arrow || 1 : 0 };
    if (t === 'polyline') return { ...b, type: 'polyline', arrow: s.arrow || 0 }; if (t === 'polygon' || t === 'cloudpoly') return pts.length < 3 ? { ...b, type: 'polyline' } : { ...b, type: 'polygon', fill: s.fill, cloud: t === 'cloudpoly' };
    if (t === 'callout' || t === 'calib') return { ...b, type: 'line', arrow: t === 'callout' ? 2 : 0, width: 1.2 };
    return { ...b, type: 'measure', kind: { 'm-dist': 'dist', 'm-path': 'path', 'm-area': 'area', 'm-angle': 'angle' }[t], size: s.size, unit: s.unit, dec: s.dec, ta: -P.p.rot * Math.PI / 180 };
  }
  endPoly(drop) {
    const P = this.poly; if (!P) return; this.poly = null; this.ui.polyBar(false); const n = P.pts.length;
    if (n >= (CLOSED.includes(P.t) || P.t === 'm-angle' ? 3 : 2) && !(drop && POLY[P.t] === 2)) {
      if (P.t === 'calib') this.ui.calibrated(P.p, G.dist(...P.pts)); else if (P.t === 'callout') this.newText(P.p, P.pts[1], 0, P.pts[0]);
      else { this.m.add(P.p.id, { ...this.polyAnnot(P, P.pts), id: S.uid() }); if (P.t.startsWith('m-')) this.ui.measured(P.p); }
    }
    this.overlay();
  }
  boxUp(g, p) {
    const w = Math.abs(g.q[0] - g.q0[0]), h = Math.abs(g.q[1] - g.q0[1]), x = Math.min(g.q[0], g.q0[0]), y = Math.min(g.q[1], g.q0[1]), big = Math.max(w, h) * this.v.v.z > 8;
    if (g.mode === 'text') { const hit = !big && this.hitAt(g.s0, 2); if (hit?.a.type === 'text') this.editText(hit.p, hit.a); else this.newText(p, big ? [x, y] : g.q0, big && !p.rot ? w : 0); return; }
    if (big) this.m.add(p.id, this.boxAnnot(g));
  }
  boxAnnot(g) { const s = this.st(g.mode), x = Math.min(g.q[0], g.q0[0]), y = Math.min(g.q[1], g.q0[1]); return { id: S.uid(), type: g.mode === 'ellipse' ? 'ellipse' : 'rect', x, y, w: Math.max(1, Math.abs(g.q[0] - g.q0[0])), h: Math.max(1, Math.abs(g.q[1] - g.q0[1])), color: s.color, width: s.width, op: s.op, dash: s.dash, fill: s.fill, cloud: g.mode === 'cloud' || undefined }; }
  up0(p) { return -p.rot * Math.PI / 180; } // 回転ページでも正立させる角度
  place(mode, p, q) {
    if (mode === 'note') { const s = this.st('note'), a = { id: S.uid(), type: 'note', x: q[0] - 10, y: q[1] - 10, color: s.color, width: 1, text: '', t: Date.now() }; this.m.add(p.id, a); const c = G.apply(this.v.mat(p), q); this.ui.editNote(a, p, c, true); }
    else if (mode === 'stamp') { const s = this.set.stamp; if (s) this.m.add(p.id, this.stampAnnot(s, p, q)); }
    else if (mode === 'm-count') { const s = this.st(mode), last = p.annots.find((a) => a.id === this.countId); if (last) this.m.mapAnnots(new Set([last.id]), (a) => ({ ...a, pts: [...a.pts, q] })); else { const a = { id: S.uid(), type: 'measure', kind: 'count', pts: [q], color: s.color, width: 1, size: s.size, op: 1, ta: this.up0(p) }; this.countId = a.id; this.m.add(p.id, a); } this.ui.measured(p); }
  }
  stampAnnot(s, p, q) { const w = s.lines ? 64 : Math.max(60, S.textW(s.text, 20) + 24), h = s.lines ? 64 : 32, k = Math.max(.6, Math.min(p.w, p.h) / 842), d = new Date(), z = (n) => String(n).padStart(2, '0'); return { id: S.uid(), type: 'stamp', x: q[0] - w * k / 2, y: q[1] - h * k / 2, w: w * k, h: h * k, color: s.color, width: 1, op: 1, angle: this.up0(p), ...(s.lines ? { lines: s.lines.map((l) => l.replace('{日付}', `${String(d.getFullYear()).slice(2)}.${z(d.getMonth() + 1)}.${z(d.getDate())}`)) } : { text: s.text }) }; }
  // 登録済みの書き込み・貼り付けをページ上の点(省略時は画面中央)へ置く
  insert(list, at) {
    let p = this.m.pages[this.v.current()], c = [this.v.W / 2, this.v.H / 2]; if (!p || !list.length) return; p = this.v.pageAt(...c) || p; const q = at || this.v.toPage(p, ...c); q[0] = G.clamp(q[0], 0, p.w); q[1] = G.clamp(q[1], 0, p.h);
    const b = list.map((a) => S.shape(a, 0).box).reduce(G.boxUnion), m = G.mul(G.rotAbout(q, this.up0(p)), [1, 0, 0, 1, q[0] - (b[0] + b[2]) / 2, q[1] - (b[1] + b[3]) / 2]), n = this.m.clone(list, (a) => S.moveBy(a, m)); this.m.add(p.id, n); this.use('select'); this.m.select(n.map((a) => a.id)); return n;
  }

  // ---- 選択 ----
  frame() {
    const l = this.m.selected(); if (!l.length) return null; const p = l[0].p; if (l.length === 1 && S.isBox(l[0].a)) { const a = l[0].a; return { p, l, cx: a.x + a.w / 2, cy: a.y + a.h / 2, w: a.w, h: a.h, angle: a.angle || 0, single: true }; }
    const b = l.map(({ a }) => (a.pts && a.type !== 'measure' ? G.bboxOf(a.pts) : S.shape(a, p.mmpp).box)).reduce(G.boxUnion); return { p, l, cx: (b[0] + b[2]) / 2, cy: (b[1] + b[3]) / 2, w: Math.max(b[2] - b[0], .1), h: Math.max(b[3] - b[1], .1), angle: 0, single: l.length === 1 };
  }
  verts(f) { const a = f.l[0].a; return f.single && a.pts && a.type !== 'ink' ? a.pts.map((q, i) => ({ q, i })) : a.leader && f.single ? [{ q: a.leader, i: -1 }] : []; }
  handles(f) { // 画面座標のつまみ
    const M = this.v.mat(f.p), R = G.rotAbout([f.cx, f.cy], f.angle), at = (kx, ky, o = 0) => { const s = G.apply(M, G.apply(R, [f.cx + kx * f.w / 2, f.cy + ky * f.h / 2])), c = G.apply(M, [f.cx, f.cy]); if (!o) return s; const l = G.dist(s, c) || 1; return [s[0] + (s[0] - c[0]) / l * o, s[1] + (s[1] - c[1]) / l * o]; }, H = [], v = this.verts(f).map((h) => ({ k: 'vert', i: h.i, s: G.apply(M, h.q) }));
    const only = f.single && ['note'].includes(f.l[0].a.type); if (only) return { H: [], box: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((q) => at(...q)) };
    if (!(f.single && f.l[0].a.pts && f.l[0].a.type !== 'ink')) { const sw = f.w * this.v.v.z > 44, sh = f.h * this.v.v.z > 44; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1], ...(sw ? [[0, -1], [0, 1]] : []), ...(sh || f.l[0].a.type === 'text' ? [[1, 0], [-1, 0]] : [])]) H.push({ k: 'scale', x, y, s: at(x, y) }); H.push({ k: 'rot', s: at(0, -1, 30), from: at(0, -1) }); }
    return { H: [...v, ...H], box: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((q) => at(...q)) };
  }
  grab(s, r = 16) { const f = this.frame(); if (f) { const h = this.handles(f), c = h.H.map((k) => ({ k, d: G.dist(k.s, s) })).sort((a, b) => a.d - b.d)[0]; if (c && c.d < r) return { h: c.k, f }; if (G.inPoly(s, h.box) && (f.l.length > 1 || S.isBox(f.l[0].a) || this.hitAt(s)?.a.id === f.l[0].a.id)) return { f }; } const a = this.hitAt(s); return a ? { a } : null; }
  beginSelect(mode, s, e, base) {
    const t = this.grab(s, e.pointerType === 'mouse' ? 10 : 20);
    if (t && !(e.shiftKey && t.a)) { let was = true; if (t.a) { was = false; this.m.select([t.a.a.id]); } const f = this.frame(); this.g = { ...base, k: t.h ? t.h.k : 'move', h: t.h, f, p: f.p, orig: new Map(f.l.map(({ a }) => [a.id, a])), key: 'dr' + S.uid(), was }; return; }
    if (t?.a && e.shiftKey) { const id = t.a.a.id; if (this.m.sel.has(id)) { this.m.sel.delete(id); this.m.emit('select'); } else if (!this.m.selected().length || this.m.selected()[0].p.id === t.a.p.id) this.m.select([id], true); this.g = { ...base, k: 'none' }; return; }
    this.g = { ...base, k: 'marquee', lasso: mode === 'lasso', pts: [s], p: this.v.pageAt(...s) };
  }
  drag(s, e) {
    const g = this.g, f = g.f; if (!g.moved) return; const ids = new Set(g.orig.keys()), q = this.v.toPage(g.p, ...s), q0 = this.v.toPage(g.p, ...g.s0); let fn;
    if (g.k === 'move') { let d = [q[0] - q0[0], q[1] - q0[1]]; if (e.shiftKey) d = Math.abs(d[0]) > Math.abs(d[1]) ? [d[0], 0] : [0, d[1]]; fn = (a) => S.moveBy(a, [1, 0, 0, 1, ...d]); }
    else if (g.k === 'rot') { const c = [f.cx, f.cy]; let r = Math.atan2(q[1] - c[1], q[0] - c[0]) - Math.atan2(q0[1] - c[1], q0[0] - c[0]); const T = f.angle + r, st = Math.PI / 12, n = Math.round(T / st) * st; if (e.shiftKey || Math.abs(T - n) < .04) r = n - f.angle; const m = G.rotAbout(c, r); fn = (a) => S.moveBy(a, m); }
    else if (g.k === 'vert') { const i = g.h.i; if (i < 0) fn = (a) => ({ ...a, leader: q }); else fn = (a) => { const o = a.pts[i ? i - 1 : 1], t = a.kind !== 'count' && o && (e.shiftKey || this.set.snap) ? G.snap45(o, q) : q; return { ...a, pts: a.pts.map((x, j) => (j === i ? t : x)) }; }; }
    else { const R = G.rotAbout([f.cx, f.cy], f.angle), I = G.inv(R), l = G.apply(I, q), l0 = G.apply(I, q0), { x, y } = g.h, an = [f.cx - x * f.w / 2, f.cy - y * f.h / 2]; let sx = x ? Math.max(.02, (f.w + (l[0] - l0[0]) * x) / f.w) : 1, sy = y ? Math.max(.02, (f.h + (l[1] - l0[1]) * y) / f.h) : 1; const t = f.l[0].a.type; if (x && y && (e.shiftKey || f.l.length > 1 || ['text', 'image', 'stamp', 'ink'].includes(t))) sx = sy = Math.max(sx, sy); const A = G.apply(R, an); fn = (a) => S.scaleBy(a, A, sx, sy, f.angle, f.single); }
    this.m.mapAnnots(ids, (a) => fn(g.orig.get(a.id)), g.key);
  }
  marqueeUp(g, s, e) {
    if (!g.moved) { this.m.select([]); return; } const p = g.p || this.v.pageAt(...s); if (!p) return this.m.select([]); const P = this.m.page(p.id), S2 = g.lasso ? g.pts : G.corners(G.bboxOf([g.s0, s])), poly = S2.map((q) => this.v.toPage(p, ...q));
    const ids = P.annots.filter((a) => { const o = S.outline(a); return o.filter((q) => G.inPoly(q, poly)).length >= o.length * (g.lasso ? .6 : .999); }).map((a) => a.id); this.m.select(ids, e.shiftKey);
  }
  dbl(s) { if (!['select', 'lasso', 'hand'].includes(this.tool)) return; const h = this.hitAt(s); if (h?.a.type === 'text') this.editText(h.p, h.a); else if (h?.a.type === 'note') this.ui.editNote(h.a, h.p, s); }
  copy() { this.clip = this.m.selected().map(({ a }) => a); this.clipAssets = { ...this.m.doc.assets }; return this.clip.length; }
  paste() { if (!this.clip.length) return; for (const a of this.clip) if (a.asset && !this.m.doc.assets[a.asset]) this.m.doc.assets[a.asset] = this.clipAssets[a.asset]; this.insert(this.clip); }
  duplicate() { const l = this.m.selected(); if (!l.length) return; const d = 14 / Math.max(this.v.v.z, .3), n = this.m.clone(l.map((x) => x.a), (a) => S.moveBy(a, [1, 0, 0, 1, d, d])); this.m.add(l[0].p.id, n); this.m.select(n.map((a) => a.id)); }
  group(on) { const gid = on ? S.uid() : undefined; this.m.mapAnnots(new Set(this.m.sel), (a) => ({ ...a, gid })); this.m.emit('select'); }

  // ---- 文字入力 ----
  newText(p, q, w, leader) { const s = this.st('text'), a = { id: S.uid(), type: 'text', x: q[0], y: q[1] - (w ? 0 : s.size * .7), w: w || 10, h: 10, auto: !w, text: '', size: s.size, color: s.color, fill: s.fill, border: s.border || !!leader, op: 1, angle: 0, leader }; let f = S.fitText(a); if (p.rot) f = S.moveBy(f, G.rotAbout(q, this.up0(p))); this.editText(p, f, true); }
  editText(p, a, isNew) {
    this.closeEditor(); const t = document.createElement('textarea'); t.className = 'inkedit'; t.value = a.text; t.spellcheck = false; t.setAttribute('aria-label', '文字入力'); this.v.stage.append(t); this.ed = { t, p, a, isNew }; if (!isNew) { this.v.hidden = a.id; this.v.draw(); }
    this.m.select([]); t.oninput = () => { this.ed.a = S.fitText({ ...this.ed.a, text: t.value }); this.placeEditor(); }; t.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); this.closeEditor(); } }; this.placeEditor(); t.focus({ preventScroll: true }); this.ui.toolChanged();
  }
  placeEditor() { const E = this.ed; if (!E) return; const { t, a, p } = E; if (!this.v.rectOf(p.id)) return; const m = G.mul(G.mul(this.v.mat(p), G.rotAbout([a.x + a.w / 2, a.y + a.h / 2], a.angle || 0)), [1, 0, 0, 1, a.x, a.y]); Object.assign(t.style, { transform: `matrix(${m.join(',')})`, width: a.w + a.size * .6 + 'px', height: a.h + 'px', fontSize: a.size + 'px', lineHeight: S.LH, padding: S.PAD + 'px', color: a.color, fontFamily: S.FONT, background: a.fill || 'rgba(255,255,255,.85)', whiteSpace: a.auto ? 'pre' : 'pre-wrap' }); const vv = window.visualViewport; if (vv && vv.height < innerHeight - 120 && !E.shift) { const y = m[5]; if (y > vv.height * .55) { E.shift = true; this.v.v.y -= y - vv.height * .4; this.v.changed(); } } }
  closeEditor() { const E = this.ed; if (!E) return; this.ed = null; this.v.hidden = null; const { a, p, isNew, t } = E; t.remove(); window.scrollTo(0, 0); if (!a.text.trim()) { if (!isNew) this.m.remove(new Set([a.id])); } else if (isNew) this.m.add(p.id, a); else this.m.mapAnnots(new Set([a.id]), (o) => (o.text === a.text ? o : a)); this.v.draw(); }

  // ---- 操作中の表示 ----
  cursor(s) { let c = ''; if (['select', 'lasso'].includes(this.tool)) { const t = this.grab(s, 10); c = !t ? '' : t.h ? (t.h.k === 'rot' ? 'grab' : t.h.k === 'vert' ? 'crosshair' : 'nwse-resize') : 'move'; } this.v.live.style.cursor = c; }
  overlay() {
    const v = this.v, c = v.lctx, g = this.g; if (g?.k === 'ink') return this.liveInk(); v.clearLive(); if (!this.m.doc) return;
    const css = () => c.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    if (this.poly && v.rectOf(this.poly.p.id)) { const P = this.poly, pts = P.cur ? [...P.pts, P.cur] : P.pts, pg = this.m.page(P.p.id) || P.p; if (pts.length > 1) v.livePage(pg, S.shape(this.polyAnnot(P, pts), pg.mmpp).prims); css(); const M = v.mat(pg); P.pts.forEach((q, i) => this.dot(c, G.apply(M, q), i ? 3.5 : 5.5)); if (P.cur) this.dot(c, G.apply(M, P.cur), 3.5); }
    if (g?.k === 'box' && g.moved) { v.livePage(g.p, g.mode === 'text' ? [{ d: [['M', ...g.q0], ['L', g.q[0], g.q0[1]], ['L', ...g.q], ['L', g.q0[0], g.q[1]], ['Z']], stroke: '#2f6fed', width: 1 / v.v.z }] : S.shape(this.boxAnnot(g), 0).prims); }
    css();
    if (g?.k === 'marquee' && g.moved) { c.beginPath(); if (g.lasso) g.pts.forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q))); else { const s = g.pts.at(-1); c.rect(g.s0[0], g.s0[1], s[0] - g.s0[0], s[1] - g.s0[1]); } c.fillStyle = 'rgba(47,111,237,.10)'; c.fill(); c.strokeStyle = '#2f6fed'; c.lineWidth = 1.5; c.setLineDash([6, 4]); c.stroke(); c.setLineDash([]); }
    if ((this.tool === 'eraser' || g?.k === 'erase') && this.hover) { c.beginPath(); c.arc(...this.hover, this.st('eraser').width / 2, 0, 7); c.fillStyle = 'rgba(255,255,255,.5)'; c.fill(); c.strokeStyle = '#444'; c.lineWidth = 1; c.stroke(); }
    if (this.tool === 'stamp' && this.hover && this.set.stamp && !g) { const p = v.pageAt(...this.hover); if (p) { c.globalAlpha = .5; const a = this.stampAnnot(this.set.stamp, p, v.toPage(p, ...this.hover)); v.livePage(p, S.shape({ ...a, op: .5 }, 0).prims); c.globalAlpha = 1; css(); } }
    const f = this.frame(); if (f && v.rectOf(f.p.id)?.on) { const { H, box } = this.handles(f); c.strokeStyle = '#2f6fed'; c.lineWidth = 1.4; if (!(f.single && f.l[0].a.pts && f.l[0].a.type !== 'ink')) { c.beginPath(); box.forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q))); c.closePath(); c.setLineDash(f.l.length > 1 ? [5, 3] : []); c.stroke(); c.setLineDash([]); } for (const h of H) { if (h.k === 'rot') { c.beginPath(); c.moveTo(...h.from); c.lineTo(...h.s); c.stroke(); } this.dot(c, h.s, h.k === 'rot' ? 6.5 : 5.5, h.k === 'rot'); } }
  }
  dot(c, s, r, solid) { c.beginPath(); c.arc(s[0], s[1], r, 0, 7); c.fillStyle = solid ? '#2f6fed' : '#fff'; c.fill(); c.strokeStyle = '#2f6fed'; c.lineWidth = 1.6; c.stroke(); }
}
