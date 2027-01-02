// 文書の状態。pages は不変オブジェクトとして差し替えるため、undo は参照を戻すだけでよい。
import { uid } from './shapes.js';
import { baseToPdf } from './geom.js';

export class Model extends EventTarget {
  constructor() { super(); this.clear(); }
  clear() { this.doc = null; this.undoS = []; this.redoS = []; this.sel = new Set(); this.dirty = false; }
  open(doc) { this.clear(); this.doc = doc; this.emit('open'); }
  emit(t, detail) { this.dispatchEvent(new CustomEvent(t, { detail })); }
  get pages() { return this.doc ? this.doc.pages : []; }
  // すべての変更はここを通る。key が同じ連続操作(ドラッグ等)は1回のundoにまとめる
  commit(pages, key) {
    if (pages === this.doc.pages) return; pages = this.sign(pages);
    if (!(key && this.undoS.length && this.undoS[this.undoS.length - 1].key === key)) { this.undoS.push({ pages: this.doc.pages, key }); if (this.undoS.length > 300) this.undoS.shift(); }
    this.redoS = []; this.set(pages);
  }
  sign(pages) { // 新しく増えた書き込みに、いま使っている人の名前を付ける。前からある分は変えない
    if (!this.who) return pages; const old = new Map(this.doc.pages.map((p) => [p.id, p]));
    return pages.map((p) => { const o = old.get(p.id); if (!o || o === p || !p.annots.some((a) => a.author === undefined)) return p; const had = new Set(o.annots.map((a) => a.id)); let c = false; const l = p.annots.map((a) => (a.author !== undefined || had.has(a.id) ? a : (c = true, { ...a, author: this.who }))); return c ? { ...p, annots: l } : p; });
  }
  set(pages) {
    const structural = pages.length !== this.doc.pages.length || pages.some((p, i) => p.id !== this.doc.pages[i].id || p.rot !== this.doc.pages[i].rot);
    this.doc.pages = pages; this.dirty = true; this.prune(); this.emit('change', { structural });
  }
  prune() { if (!this.sel.size) return; const ids = new Set(this.pages.flatMap((p) => p.annots.map((a) => a.id))); for (const i of this.sel) if (!ids.has(i)) this.sel.delete(i); }
  undo() { const u = this.undoS.pop(); if (!u) return false; this.redoS.push({ pages: this.doc.pages, key: u.key }); this.set(u.pages); return true; }
  redo() { const u = this.redoS.pop(); if (!u) return false; this.undoS.push({ pages: this.doc.pages }); this.set(u.pages); return true; }
  page(id) { return this.pages.find((p) => p.id === id); }
  editPage(id, fn, key) { this.commit(this.pages.map((p) => (p.id === id ? fn(p) : p)), key); }
  add(pid, annots, key) { const l = [].concat(annots).map((a) => (a.t && a.author != null ? a : { ...a, t: a.t || Date.now(), author: a.author ?? this.who })); this.editPage(pid, (p) => ({ ...p, annots: [...p.annots, ...l] }), key); return l; }
  // fn(annot, page) → 新annot / 同じもの / null(削除) / 配列(分割)
  mapAnnots(ids, fn, key) {
    let ch = false;
    const pages = this.pages.map((p) => {
      let c = false; const n = [];
      for (const a of p.annots) { if (!ids.has(a.id)) { n.push(a); continue; } const r = fn(a, p); if (r !== a) c = true; if (r) n.push(...[].concat(r)); }
      if (c) ch = true; return c ? { ...p, annots: n } : p;
    });
    if (ch) this.commit(pages, key);
  }
  remove(ids) { this.mapAnnots(ids, () => null); }
  selected() { return this.pages.flatMap((p) => p.annots.filter((a) => this.sel.has(a.id)).map((a) => ({ a, p }))); }
  select(ids, add) { const all = this.pages.flatMap((p) => p.annots), ck = new Set(all.filter((a) => a.type === 'check').map((a) => a.id)); ids = ids.filter((i) => !ck.has(i)); const g = new Set(all.filter((a) => ids.includes(a.id) && a.gid).map((a) => a.gid)); if (!add) this.sel = new Set(); for (const i of ids) this.sel.add(i); for (const a of all) if (a.gid && g.has(a.gid)) this.sel.add(a.id); this.emit('select'); }
  order(front) { const pages = this.pages.map((p) => { const s = p.annots.filter((a) => this.sel.has(a.id)); if (!s.length) return p; const r = p.annots.filter((a) => !this.sel.has(a.id)); return { ...p, annots: front ? [...r, ...s] : [...s, ...r] }; }); this.commit(pages); }
  // 1段だけ前後へ
  step(front) { const pages = this.pages.map((p) => { if (!p.annots.some((a) => this.sel.has(a.id))) return p; const l = [...p.annots]; if (front) l.reverse(); for (let i = 1; i < l.length; i++) if (this.sel.has(l[i].id) && !this.sel.has(l[i - 1].id)) [l[i - 1], l[i]] = [l[i], l[i - 1]]; if (front) l.reverse(); return { ...p, annots: l }; }); this.commit(pages); }
  clone(list, m = (a) => a) { const g = {}; return list.map((a) => { const n = m(a); return { ...n, id: uid(), gid: a.gid ? (g[a.gid] ||= uid()) : undefined, author: n.t === a.t ? n.author : undefined }; }); } // 時刻を付け直した写しは、写した人の物になる
}
export const mkPage = (o) => ({ id: uid(), src: null, idx: 0, R: 0, rot: 0, mmpp: 0, annots: [], ...o });
export const blankPage = (w, h) => mkPage({ w, h, view: [0, 0, w, h] });
export const pageMatrix = (p) => baseToPdf(p.view, p.R);
export const dispSize = (p) => (p.rot % 180 ? [p.h, p.w] : [p.w, p.h]);
