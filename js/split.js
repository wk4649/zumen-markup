// 2画面表示: もう1つの図面(同じ図面の別のページ・最近の図面・途中の状態)を並べて見る。書き込むのは元の画面だけ
import * as G from './geom.js';
import * as DB from './store.js';
import { Model } from './model.js';
import { Viewer } from './viewer.js';
import { drawNo } from './drawno.js';
import { cut } from './refs.js';
import { scrollBar } from './scrollbar.js';
import { raw, tr } from './i18n.js';
const $ = (s) => document.querySelector(s);
export class Side {
  constructor(app) {
    this.app = app; this.E = $('#side'); this.mode = ''; app.m.addEventListener('change', (e) => { if (this.mode !== 'same') return; this.m.doc.pages = app.m.pages; if (e.detail.structural) { this.v.layout(); this.v.clampView(); } this.v.draw(); this.v.schedule(); clearTimeout(this.bt); this.bt = setTimeout(() => this.bar(), 300); });
    addEventListener('resize', () => this.dir()); this.divider();
  }
  init() { if (this.v) return; this.m = new Model(); this.v = new Viewer(this.m, $('#stage2')); this.v.onview.push(() => this.status()); scrollBar(this.app.ui, this.v, $('#stage2')); this.input($('#stage2 .live')); }
  dir() { if (this.mode) $('#editor').dataset.split = innerWidth > innerHeight ? 'h' : 'v'; }
  size(v = this.app.set.sp || 50) { this.app.set.sp = G.clamp(v, 25, 75); $('#editor').style.setProperty('--sp', this.app.set.sp + '%'); }
  release() { if (!this.v) return; this.cutOff(); if (this.ref && this.m.doc) { const r = this.ref, p = this.v.current(); this.ref = null; if (r.view?.p !== p) DB.getDoc(r.id).then((d) => d && DB.putDoc({ ...d, view: { ...d.view, z: d.view?.z || 1, p } })).catch(() => {}); } if (this.shared) this.v.docs = {}; this.v.reset(); this.m.clear(); }
  async show(mode, doc, docs, page = 0) {
    const first = !this.mode; this.init(); this.release(); this.mode = mode; this.id = doc.id; this.shared = !!docs; this.E.hidden = false; this.size(); this.dir(); this.v.docs = docs || {}; if (!docs) for (const s of new Set(doc.pages.map((p) => p.src).filter(Boolean))) { const b = await DB.getFile(s); if (!b) throw new Error(tr('保存データが見つかりません')); await this.v.load(s, b); }
    this.m.open(doc); this.v.resize(); this.v.layout(); this.v.fit(Math.min(page, doc.pages.length - 1)); this.bar(); if (first) { this.app.v.resize(); this.app.v.fit(); this.app.ui.bars.place(); }
  }
  same(page) { const d = this.app.m.doc, i = this.app.v.current(); return this.show('same', { id: d.id, name: d.name, pages: d.pages, assets: d.assets }, this.app.v.docs, page ?? (i + 1 < d.pages.length ? i + 1 : Math.max(0, i - 1))); }
  showPages(name, pages) { const d = this.app.m.doc; return this.show('hist', { id: d.id, name, pages, assets: d.assets }, this.app.v.docs, Math.min(this.app.v.current(), pages.length - 1)); }
  cutOff() { this.cr = null; this.cutting = false; this.E.classList.remove('cutting'); this.v?.clearLive(); this.cb?.classList.remove('on'); this.cb?.setAttribute('aria-pressed', 'false'); }
  cutMode() { if (this.cutting) return this.cutOff(); this.cutting = true; this.E.classList.add('cutting'); this.cb.classList.add('on'); this.cb.setAttribute('aria-pressed', 'true'); this.app.ui.toast('貼りたい範囲をドラッグで囲んでください'); }
  async stored(id, page = 0, mode = 'doc') { await this.app.ui.busy('図面を開いています'); try { const d = await DB.getDoc(id); if (!d) throw new Error('no doc'); await this.show(mode, d, null, page ?? d.view?.p ?? 0); if (mode === 'ref') this.ref = d; } catch (e) { console.error(e); this.close(); this.app.ui.toast('この図面は開けませんでした'); } finally { this.app.ui.busy(''); } }
  close() { if (!this.mode) return; this.mode = ''; this.release(); this.E.hidden = true; delete $('#editor').dataset.split; this.app.v.resize(); if (this.app.m.doc) this.app.v.fit(); this.app.ui.bars.place(); }
  toggle() { return this.mode ? this.close() : this.same(); }
  async choose() { // 並べる図面を選ぶ
    const A = this.app, ui = A.ui, { el } = ui.kit, L = (await DB.listDocs()).filter((d) => d.id !== A.m.doc.id && !d.ref); let v = null; const end = (x) => (e) => { v = x; e.currentTarget.closest('dialog').querySelector('.bt button').click(); };
    await ui.dialog('並べて見る図面', [el('div', { className: 'sp' }, el('button', { type: 'button', className: 'row', onclick: end(['same']) }, el('span', {}, 'この図面の別のページ')), el('button', { type: 'button', className: 'row', onclick: end(['refs']) }, el('span', {}, '工事の資料')), el('button', { type: 'button', className: 'row', onclick: end(['file']) }, el('span', {}, 'ほかのPDFを開く')), el('h3', {}, '最近の図面'), ...(L.length ? L.map((d) => el('button', { type: 'button', className: 'row', onclick: end(['doc', d.id]) }, d.thumb ? el('img', { src: d.thumb, alt: '' }) : null, el('span', {}, raw(d.name)), el('small', {}, `${d.pages.length}ページ`))) : [el('p', { className: 'empty' }, 'まだありません')]))], [['やめる', null]]);
    if (!v) return; if (v[0] === 'same') return this.same(); if (v[0] === 'refs') return A.refs(); if (v[0] === 'doc') return this.stored(v[1]); const r = await A.getPdf(); if (!r) return; try { await ui.busy('図面を読み込んでいます'); const { doc } = await A.makeDoc(...r); await DB.putDoc(doc); await this.stored(doc.id); } catch (e) { A.fail(e); }
  }
  async swap() { // 書く画面と見る画面を入れ替える
    const A = this.app, i = A.v.current(), j = this.v.current(); if (this.mode === 'same') { A.v.go(j); this.v.go(i); return; } const a = A.m.doc.id, b = this.id; await A.flush(true); this.close(); await A.openStored(b); A.v.go(j); await this.stored(a, i);
  }
  bar() {
    if (!this.mode) return; const { el, btn, btnT } = this.app.ui.kit, P = this.m.pages, tk = (this.tk = {}), S = this.sel = el('select', { 'aria-label': '見るページ', onchange: () => this.v.go(+S.value) }, ...P.map((p, i) => el('option', { value: String(i) }, raw(`${i + 1} / ${P.length}`))));
    $('#sbar').replaceChildren(el('button', { type: 'button', className: 'nm', title: '並べる図面を選ぶ', onclick: () => (this.mode === 'ref' ? this.app.refs() : this.choose()) }, el('span', {}, raw(this.m.doc.name)), el('i', { 'aria-hidden': 'true' }, raw('▾'))), btn('left', '前のページ', () => this.v.go(this.v.current() - 1)), S, btn('right', '次のページ', () => this.v.go(this.v.current() + 1)), btn('rect', '全体を表示', () => this.v.fit()), this.cb = btnT('cut', 'くり抜いて貼る', () => this.cutMode(), { className: 'cb' }), ...(['hist', 'ref'].includes(this.mode) ? [] : [btn('swap', '書く画面と入れ替える', () => this.swap())]), btn('x', '2画面をやめる', () => this.close())); this.status();
    (async () => { for (const [i, p] of P.entries()) { const n = await drawNo({ v: this.v }, p).catch(() => ''); if (tk !== this.tk || !this.mode) return; if (n) S.options[i].textContent = `${i + 1} / ${P.length}  ${n}`; } })();
  }
  box(e, s) { // くり抜く範囲(画面の点 → 同じページの中)
    const g = this.cr, V = this.v, q = V.toPage(g.p, ...s); g.b = [G.clamp(q[0], 0, g.p.w), G.clamp(q[1], 0, g.p.h)]; const M = V.mat(g.p), a = G.apply(M, g.a), b = G.apply(M, g.b), c = V.lctx, k = V.dpr; V.clearLive(); c.setTransform(k, 0, 0, k, 0, 0); c.fillStyle = 'rgba(31,95,208,.14)'; c.strokeStyle = '#1f5fd0'; c.lineWidth = 2; c.setLineDash([7, 5]); c.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); c.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); c.setLineDash([]); g.px = [Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])];
  }
  status() { if (this.sel && this.mode) this.sel.value = String(this.v.current()); }
  input(c) { // 移動・拡大だけ
    const P = new Map(), at = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, two = () => { const [a, b] = [...P.values()]; return { d: G.dist(a, b), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; }; let tap = 0;
    c.addEventListener('pointerdown', (e) => { try { c.setPointerCapture(e.pointerId); } catch { /* 試験用のイベント */ } P.set(e.pointerId, at(e)); if (this.cutting) { if (P.size > 1) { this.cr = null; this.v.clearLive(); } else { const s = at(e), p = this.v.pageAt(...s); if (p) this.cr = { p, a: this.v.toPage(p, ...s), px: [0, 0] }; } return; } if (P.size === 1) { const t = performance.now(); if (t - tap < 300) { const z = this.v.fitZ(this.v.current()); if (this.v.v.z > z * 1.3) this.v.fit(); else this.v.zoomAt(2.5, ...at(e)); tap = 0; } else tap = t; } });
    c.addEventListener('pointermove', (e) => { const o = P.get(e.pointerId); if (!o) return; const q = at(e); if (this.cutting && P.size === 1) { P.set(e.pointerId, q); if (this.cr) this.box(e, q); return; } if (Math.hypot(q[0] - o[0], q[1] - o[1]) > 3) tap = 0; if (P.size === 1) { this.v.pan(q[0] - o[0], q[1] - o[1]); P.set(e.pointerId, q); return; } const a = two(); P.set(e.pointerId, q); const b = two(); if (a.d > 5) this.v.zoomAt(b.d / a.d, ...b.c); this.v.pan(b.c[0] - a.c[0], b.c[1] - a.c[1]); });
    for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, (e) => { P.delete(e.pointerId); const g = this.cr; this.cr = null; if (!g) return; this.v.clearLive(); if (t !== 'pointerup' || Math.min(...g.px) < 8) return; const n = this.m.doc.name; this.cutOff(); cut(this.app, this.v, n, g.p, g.a, g.b); }); c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('wheel', (e) => { e.preventDefault(); const k = e.deltaMode ? 32 : 1; if (e.ctrlKey || e.metaKey || this.app.set.wheelZoom) this.v.zoomAt(Math.exp(-G.clamp(e.deltaY * k, -240, 240) * (e.ctrlKey && Math.abs(e.deltaY) < 30 ? .01 : .0022)), ...at(e)); else this.v.pan(-(e.shiftKey ? e.deltaY : e.deltaX) * k, e.shiftKey ? 0 : -e.deltaY * k); }, { passive: false });
  }
  divider() { const d = $('#sdiv'); d.addEventListener('pointerdown', (e) => { e.preventDefault(); try { d.setPointerCapture(e.pointerId); } catch { /* 試験用 */ } const s = $('#stage').getBoundingClientRect(), t = this.E.getBoundingClientRect(), h = $('#editor').dataset.split === 'h', mv = (v) => { this.size(h ? (t.right - v.clientX) / (t.right - s.left) * 100 : (v.clientY - t.top) / (s.bottom - t.top) * 100); }, up = () => { d.removeEventListener('pointermove', mv); this.app.saveSet(); this.app.ui.bars.place(); }; d.addEventListener('pointermove', mv); d.addEventListener('pointerup', up, { once: true }); d.addEventListener('pointercancel', up, { once: true }); }); }
}
