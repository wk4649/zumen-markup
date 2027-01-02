// 資料のタブ: 開いている図面を上に並べ、押して切り替える。読み込むのは表示中の1つだけで、
// ほかは「元に戻す」の履歴・見ていた場所だけを覚えておく(端末のメモリを使いすぎないため)
import * as DB from './store.js';
import { sortGrid } from './sortgrid.js';
import { popAt } from './pagemenu.js';
import { raw, tr } from './i18n.js';
const $ = (s) => document.querySelector(s), MAX = 20, unsaved = (d) => !d.clean && (d.updated || 0) > (d.exported || 0);
export class Tabs {
  constructor(app) { this.app = app; this.L = []; this.kept = new Map(); this.th = new Map(); this.build(); }
  async init() { try { this.L = ((await DB.kvGet('tabs')) || []).filter((x) => x?.id); } catch { /* 保存が使えない環境 */ } this.paint(true); }
  find(id) { return this.L.find((x) => x.id === id); }
  save() { DB.kvSet('tabs', this.L.map((x) => ({ ...x }))).catch(() => {}); this.paint(true); }
  // ---- 部品 ----
  build() {
    const { el, btn } = this.app.ui.kit, pill = () => { const b = el('button', { type: 'button', className: 'tbn', title: '開いている資料の一覧', 'aria-label': '開いている資料の一覧', onclick: (e) => this.list(e.currentTarget) }, el('b'), el('i', { 'aria-hidden': 'true' }, raw('▼'))); b.dataset.pop = 1; return b; };
    this.off?.(); this.tl = el('div', { className: 'tabl', role: 'tablist', 'aria-label': '開いている資料' }); const p = btn('plus', '別の資料を開く', (e) => this.plus(e.currentTarget), { className: 'tp' }); p.dataset.pop = 1; this.pills = [pill(), pill()];
    $('#tabs').replaceChildren(this.tl, this.pills[0], p); $('#top').firstChild.after(this.pills[1]);
    this.tl.addEventListener('wheel', (e) => { if (!e.deltaX && this.tl.scrollWidth > this.tl.clientWidth) { this.tl.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    this.off = sortGrid(this.app.ui, this.tl, (l) => this.order(l), { item: '.tb1', scroll: '.tabl', skip: '.tx', menu: (t, x, y) => this.menu(t.dataset.id, x, y) }); this.paint(true);
  }
  order(l) { this.L = l.map((e) => this.find(e.dataset.id)).filter(Boolean); this.tl.classList.remove('moving'); this.save(); }
  paint(force) { // 画面が動くたびに呼ばれるので、変わったときだけ描き直す
    const d = this.app.m.doc, e = d && this.find(d.id), un = d && unsaved(d); if (!force && (!e || (e.name === d.name && e.un === un && this.on === d.id))) return; if (this.tl.classList.contains('moving')) return;
    if (e) { e.name = d.name; e.un = un; e.n = d.pages.length; } const moved = this.on !== d?.id; this.on = d?.id; const { el, btn } = this.app.ui.kit;
    this.tl.replaceChildren(...this.L.map((x) => { const on = x.id === this.on; return el('div', { className: 'tb1' + (on ? ' on' : ''), 'data-id': x.id, onauxclick: (v) => { if (v.button === 1) { v.preventDefault(); this.close(x.id); } } }, el('button', { type: 'button', role: 'tab', 'aria-selected': String(on), title: raw(x.name + (x.un ? '\n' + tr('PDFにまだ保存していません') : '')), onclick: () => this.go(x.id) }, x.un ? el('u', { 'aria-hidden': 'true' }) : null, el('span', {}, raw(x.name))), btn('x', 'タブを閉じる', () => this.close(x.id), { className: 'tx' })); }));
    for (const b of this.pills) b.firstChild.textContent = String(this.L.length); if (moved || force) this.tl.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const H = $('#ont'); H.hidden = !this.L.length; H.replaceChildren(el('b', {}, '開いている資料'), el('div', {}, ...this.L.map((x) => el('button', { type: 'button', title: raw(x.name), onclick: () => this.go(x.id) }, el('span', {}, raw(x.name))))));
  }
  // ---- 開く・覚える ----
  add(doc) {
    let e = this.find(doc.id); if (!e) this.L.push(e = { id: doc.id }); Object.assign(e, { name: doc.name, n: doc.pages.length, un: unsaved(doc), at: Date.now() }); if (doc.thumb) this.th.set(doc.id, doc.thumb);
    if (this.L.length > MAX) { const o = this.L.filter((x) => x.id !== doc.id && x.id !== this.app.m.doc?.id).sort((a, b) => a.at - b.at)[0]; this.drop(o.id); this.app.ui.toast(`タブは${MAX}個までのため、「${o.name}」を閉じました。「最近の図面」に残っています`); } this.save();
  }
  drop(id) { const o = this.app.t.lap; if (o.on?.doc === id) o.clean(); this.L = this.L.filter((x) => x.id !== id); this.kept.delete(id); this.th.delete(id); }
  check(ids) { const n = this.L.length; for (const x of [...this.L]) if (!ids.has(x.id)) this.drop(x.id); if (n !== this.L.length) this.save(); }
  view() { const v = this.app.v; return { z: v.v.z, c: v.toWorld(v.W / 2, v.H / 2), cur: v.cur }; }
  keep(at, home) { // home: 図面を閉じたときは、次に開いて書き始めた時点を「途中の状態」に残す
    const A = this.app, m = A.m, d = m.doc; if (d?.thumb) this.th.set(d.id, d.thumb); A.touched = false; if (d && this.find(d.id)) this.kept.set(d.id, { ...at, pages: d.pages, undoS: m.undoS, redoS: m.redoS, updated: d.updated, doc: A.pending ? { ...d } : null, last: home ? null : A.last, snapAt: A.snapAt, later: A.later }); }
  take(doc) { const k = this.kept.get(doc.id); if (!k || (k.updated || 0) < (doc.updated || 0)) return null; if (k.doc) Object.assign(doc, k.doc); doc.pages = k.pages; return k; } // ほかの窓で新しくなっていたら使わない
  back(k) { const m = this.app.m; m.undoS = k.undoS; m.redoS = k.redoS; this.see(k); }
  see(k) { const v = this.app.v; if (!isFinite(k.c[0])) return; if (v.single) { v.cur = k.cur; v.layout(); } v.v.z = k.z; v.v.x = v.W / 2 - k.c[0] * k.z; v.v.y = v.H / 2 - k.c[1] * k.z; v.clampView(); v.changed(); }
  async same(file, h) { if (h?.isSameEntry) for (const x of this.L) { const d = this.app.m.doc?.id === x.id ? this.app.m.doc : await DB.getDoc(x.id).catch(() => null); if (d?.handle?.isSameEntry && d.stamp === file.lastModified && await h.isSameEntry(d.handle).catch(() => false)) return x.id; } return null; }
  async go(id) { // 切り替える。使っていたツールと開いていた一覧はそのまま
    const A = this.app, t = A.t, ui = A.ui; ui.closePopups(); if (this.ing || A.m.doc?.id === id) return; const had = !!A.m.doc, tool = t.tool, mv = t.mv, q = ui.q, p = had && !$('#panel').hidden && innerWidth > 640 ? ui.tab : null;
    this.ing = true; try { await A.openStored(id, null, true); } finally { this.ing = false; } if (!had || A.m.doc?.id !== id) return; if (!['calib', 'shot', 'image'].includes(tool) && !(tool === 'lap' && t.lap.on)) { t.mv = mv; t.use(tool); } if (p) { if (p === 'search') ui.q = q; ui.openPanel(p); }
  }
  async close(id) {
    const A = this.app, i = this.L.findIndex((x) => x.id === id), x = this.L[i]; if (!x || this.ing) return; const cur = A.m.doc?.id === id, nx = this.L[i + 1] || this.L[i - 1]; this.drop(id);
    if (!cur) this.save(); else if (nx) await this.go(nx.id); else await A.leave(); this.save();
    A.ui.toast(x.un ? '閉じました。書き込みは「最近の図面」に残っています(PDFにはまだ保存していません)' : '閉じました。書き込みは「最近の図面」に残っています', '開き直す', async () => { if (!this.find(id)) { this.L.splice(i, 0, x); this.save(); } await this.go(id); });
  }
  async closeAll(but) {
    const A = this.app; if (this.ing) return; A.ui.closePopups(); if (but) { if (A.m.doc?.id !== but) await this.go(but); for (const x of [...this.L]) if (x.id !== but) this.drop(x.id); } else { for (const x of [...this.L]) this.drop(x.id); if (A.m.doc) await A.leave(); }
    this.save(); A.ui.toast(but ? 'ほかのタブを閉じました。書き込みは「最近の図面」に残っています' : 'すべて閉じました。書き込みは「最近の図面」に残っています');
  }
  // ---- メニュー ----
  menu(id, x, y) {
    const A = this.app, ui = A.ui, { btnT } = ui.kit, e = this.find(id), b = (i, l, f, o) => btnT(i, l, () => { ui.closePopups(); f(); }, o); if (!e) return;
    popAt(ui, x, y, raw(e.name), [...(id === A.m.doc?.id ? [b('edit', '名前を変更', () => A.rename())] : [b('split', '今の図面と並べて見る', () => A.side.stored(id, null))]), b('x', 'タブを閉じる', () => this.close(id)), ...(this.L.length > 1 ? [b('x', 'ほかのタブをすべて閉じる', () => this.closeAll(id))] : [])]);
  }
  async plus(a) {
    const A = this.app, ui = A.ui, { el, btnT } = ui.kit, b = (i, l, f) => btnT(i, l, () => { ui.closePopups(); f(); }); if (!$('#pop').hidden && $('#pop').classList.contains('tpl2')) return ui.closePopups();
    const R = (await DB.listDocs().catch(() => [])).filter((d) => !d.ref && !this.find(d.id)).slice(0, 8);
    ui.pop(Object.assign(a, { cls: 'tpl2' }), [b('pages', 'PDFを開く(いくつでも選べます)', () => A.pickPdf()), b('plus', '白紙を作る', () => A.newBlank()), b('books', '工事の資料', () => A.refs()), ...(R.length ? [el('hr'), el('b', { className: 'tmn' }, '最近の図面'), ...R.map((d) => b('history', raw(d.name), () => this.go(d.id)))] : [])]);
  }
  async list(a) {
    const A = this.app, ui = A.ui, { el, btn, btnT } = ui.kit, P = $('#pop'); if (!P.hidden && P.classList.contains('tbl')) return ui.closePopups();
    for (const x of this.L) if (!this.th.has(x.id)) { const d = await DB.getDoc(x.id).catch(() => null); if (d) { x.n = d.pages.length; if (d.thumb) this.th.set(x.id, d.thumb); } } if (A.m.doc?.thumb) this.th.set(A.m.doc.id, A.m.doc.thumb);
    const draw = () => {
      const g = A.set.tabv === 'grid', way = (v, i, l) => btn(i, l, () => { A.set.tabv = v; A.saveSet(); show(); }, { className: g === (v === 'grid') ? 'on' : '', 'aria-pressed': String(g === (v === 'grid')) }), box = el('div', { className: 'tls' + (g ? ' g' : '') });
      box.append(...this.L.map((x) => { const on = x.id === A.m.doc?.id, im = this.th.get(x.id); return el('div', { className: 'tr1' + (on ? ' on' : ''), 'data-id': x.id }, el('button', { type: 'button', className: 'tg', 'aria-current': String(on), title: raw(x.name), onclick: () => this.go(x.id) }, el('i', { className: 'gr', 'aria-hidden': 'true' }), im ? el('img', { src: im, alt: '', draggable: false }) : el('s'), el('span', {}, raw(x.name), el('small', {}, raw(tr(`全${x.n || 1}ページ`) + (x.un ? '・' + tr('PDF未保存') : ''))))), btn('x', 'タブを閉じる', async () => { await this.close(x.id); if (this.L.length && A.m.doc) show(); }, { className: 'tx' })); }));
      P.replaceChildren(el('div', { className: 'tlh' }, way('list', 'list', '名前で並べる'), way('grid', 'grid', '絵で並べる'), el('b', {}, `${this.L.length}個の資料を開いています`), el('button', { type: 'button', className: 'all', onclick: () => this.closeAll() }, 'すべて閉じる')), box, btnT('plus', '別の資料を開く', () => { ui.closePopups(); this.plus(a); }, { className: 'tadd' }));
      this.off2?.(); this.off2 = sortGrid(ui, box, (l) => this.order(l), { item: '.tr1', scroll: '#pop', skip: '.tx' });
    }, show = () => { draw(); ui.pop(Object.assign(a, { cls: 'tbl' }), [...P.children]); }; show();
  }
}
