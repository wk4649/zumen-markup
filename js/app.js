// 起動・ファイルの開閉・保存・ページ操作
import { Model, blankPage, dispSize, pageMatrix } from './model.js';
import { Viewer } from './viewer.js';
import { Tools } from './tools.js';
import { UI } from './ui.js';
import * as S from './shapes.js';
import * as G from './geom.js';
import * as DB from './store.js';
import * as IO from './pdfio.js';
const $ = (s) => document.querySelector(s);
const DEF = {
  styles: { pen: { color: '#e02020', width: 1.6, op: 1, press: true }, hl: { color: '#ffe600', width: 14, op: .8 }, eraser: { width: 26, part: false }, text: { color: '#e02020', size: 14, border: false }, callout: { color: '#e02020', size: 14 }, note: { color: '#ffd54a', width: 1 },
    ...Object.fromEntries(['line', 'arrow', 'polyline', 'rect', 'ellipse', 'polygon', 'cloud', 'cloudpoly'].map((t) => [t, { color: '#e02020', width: 1.5, op: 1, ...(t === 'arrow' ? { arrow: 1 } : {}) }])), ...Object.fromEntries(['m-dist', 'm-path', 'm-area', 'm-angle', 'm-count', 'calib'].map((t) => [t, { color: '#1557d6', width: 1, size: 11, op: 1, unit: 'mm' }])) },
  presets: [{ t: 'pen', s: { color: '#e02020', width: 1.6, op: 1, press: true } }, { t: 'pen', s: { color: '#1557d6', width: 1.6, op: 1, press: true } }, { t: 'hl', s: { color: '#ffe600', width: 14, op: .8 } }],
  finger: 'auto', wheelZoom: false, snap: false, hold: true, side: 'left', single: false, author: '', stamps: [], dateStamp: ['確認', '{日付}', ''], stamp: { text: '確認済', color: '#d01818' }, tool: 'hand' };

class App {
  async start() {
    this.canPick = 'showSaveFilePicker' in window; const saved = await DB.kvGet('settings').catch(() => null); this.set = { ...structuredClone(DEF), ...saved }; this.set.styles = { ...structuredClone(DEF.styles), ...saved?.styles }; this.set.styles.callout = this.set.styles.text; this.lib = (await DB.kvGet('library').catch(() => null)) || [];
    $('#editor').hidden = false; $('#editor').style.visibility = 'hidden';
    this.m = new Model(); this.v = new Viewer(this.m, $('#stage')); this.ui = new UI(this); this.t = new Tools(this.m, this.v, this.ui, this.set); this.ui.init(); this.applySet(); $('#editor').hidden = true; $('#editor').style.visibility = '';
    this.m.addEventListener('change', () => { this.m.doc.updated = Date.now(); this.autosave(); });
    $('#open').onclick = () => this.pickPdf(); $('#blank').onclick = () => this.newBlank();
    for (const t of ['pagehide', 'visibilitychange']) addEventListener(t, () => { if (t === 'pagehide' || document.visibilityState === 'hidden') { this.t.closeEditor(); this.flush(); } }, true);
    addEventListener('keydown', (e) => this.key(e)); addEventListener('keyup', (e) => { if (e.key === ' ') this.t.space = false; }); addEventListener('paste', (e) => this.onPaste(e)); addEventListener('blur', () => { this.t.space = false; });
    addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); this.drop(e); });
    window.launchQueue?.setConsumer(async (p) => { const h = p.files?.[0]; if (h) this.openFile(await h.getFile(), h); });
    navigator.storage?.persist?.().catch(() => {}); await this.recent();
    if ('serviceWorker' in navigator && !new URLSearchParams(location.search).has('nosw')) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('オフライン準備に失敗', e));
    document.documentElement.dataset.ready = 1;
  }
  applySet() { $('#editor').classList.toggle('right', this.set.side === 'right'); this.v.single = this.set.single; this.v.resize(); }
  saveSet() { clearTimeout(this.sst); this.sst = setTimeout(() => DB.kvSet('settings', structuredClone(this.set)).catch(() => {}), 300); }
  async recent() { try { this.ui.recent(await DB.listDocs()); } catch (e) { console.error(e); this.ui.toast('この端末への保存が使えません(プライベートブラウズの可能性)'); this.ui.recent([]); } }
  // ---- 開く ----
  choose(input) { return new Promise((ok) => { input.value = ''; input.onchange = () => ok(input.files[0]); input.click(); }); }
  async getPdf() { if (window.showOpenFilePicker) { try { const [h] = await showOpenFilePicker({ types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }] }); return [await h.getFile(), h]; } catch (e) { if (e.name === 'AbortError') return null; } } const f = await this.choose($('#file')); return f ? [f] : null; }
  async pickPdf() { const r = await this.getPdf(); if (r) this.openFile(...r); }
  fail(e) { console.error(e); this.ui.busy(''); const t = e.code === 'encrypted' ? 'このPDFはパスワードや編集制限で保護されています。発行元で保護を外したPDFを開いてください。' : e.name === 'QuotaExceededError' ? '端末の空き容量が足りません。不要な図面を一覧から削除してください。' : e.code === 'broken' ? 'PDFとして読み取れませんでした。ファイルが壊れているか、PDFではない可能性があります。' : 'エラー: ' + (e.message || e); return this.ui.dialog('開けませんでした', t, [['閉じる', true, 'primary']]); }
  async openFile(file, handle) {
    try {
      await this.ui.busy('図面を読み込んでいます'); const bytes = new Uint8Array(await file.arrayBuffer()), src = S.uid(), r = await IO.importPdf(bytes, src); await DB.putFile(src, r.bytes);
      const doc = { id: S.uid(), name: file.name.replace(/\.pdf$/i, ''), sources: [src], pages: r.pages, assets: r.assets, foreign: r.foreign, handle: handle || null, stamp: file.lastModified, updated: Date.now(), exported: Date.now(), clean: true };
      await this.show(doc, { [src]: r.bytes }); await this.flush(true);
    } catch (e) { await this.leave(); this.fail(e); }
  }
  async newBlank() { const doc = { id: S.uid(), name: '白紙 ' + new Date().toLocaleDateString('ja-JP').replace(/\//g, '-'), sources: [], pages: [blankPage(1190.55, 841.89)], assets: {}, foreign: 0, handle: null, updated: Date.now(), exported: 0 }; await this.show(doc, {}); await this.flush(true); }
  async openStored(id) { try { await this.ui.busy('図面を開いています'); const doc = await DB.getDoc(id), b = {}; for (const s of new Set(doc.pages.map((p) => p.src).filter(Boolean))) { b[s] = await DB.getFile(s); if (!b[s]) throw new Error('保存データが見つかりません'); } await this.show(doc, b); } catch (e) { await this.leave(); this.fail(e); } }
  async show(doc, bytes) {
    this.v.reset(); for (const s in bytes) await this.v.load(s, bytes[s]); this.texts = new Map(); $('#home').hidden = true; $('#editor').hidden = false; this.v.resize(); this.m.open(doc); this.v.layout(); this.ui.closePanel(); this.ui.q = ''; this.ui.psel.clear(); this.t.countId = null; this.t.use('hand'); this.v.fit(0); if (doc.view) { Object.assign(this.v.v, { z: doc.view.z }); this.v.cur = Math.min(doc.view.p, doc.pages.length - 1); if (this.v.single) { this.v.layout(); this.v.fit(this.v.cur); } else this.v.fit(this.v.cur); }
    this.ui.status(); this.ui.busy('');
  }
  async leave() { this.t.closeEditor(); if (this.m.doc) await this.flush(true); this.m.clear(); this.v.reset(); $('#editor').hidden = true; $('#home').hidden = false; this.ui.busy(''); await this.recent(); }
  home() { return this.leave(); }
  async removeDoc(d) { if (await this.ui.confirm('一覧から削除', `「${d.name}」の、この端末内の書き込みデータを削除します。元に戻せません。\n元のPDFファイルや、書き出したPDFは消えません。`, '削除する', true)) { await DB.delDoc(d); this.recent(); } }
  async rename() { const n = await this.ui.ask('図面の名前', this.m.doc.name); if (n?.trim()) { this.m.doc.name = n.trim().replace(/[\\/:*?"<>|]/g, '_'); this.autosave(); this.ui.status(); } }
  edited() { const d = this.m.doc; return !d.clean || this.m.undoS.length > 0; }
  // ---- 自動保存 ----
  autosave() { this.m.doc.clean = false; this.pending = true; clearTimeout(this.as); this.as = setTimeout(() => this.flush(), 700); }
  flush(force) { clearTimeout(this.as); const d = this.m.doc; if (!d || (!this.pending && !force)) return Promise.resolve(); this.pending = false; const rec = { ...d, view: { z: this.v.v.z, p: this.v.current() } }; return (this.saving = (this.saving || Promise.resolve()).then(async () => { try { await DB.putDoc(rec); } catch (e) { if (e.name === 'DataCloneError') { rec.handle = null; await DB.putDoc(rec); } else throw e; } if (this.m.doc === d && (force || !d.thumb)) { const c = await this.v.thumb(d.pages[0], 320).catch(() => null); if (c && this.m.doc === d) { d.thumb = c.toDataURL('image/jpeg', .7); await DB.putDoc({ ...rec, thumb: d.thumb }); } } }).catch((e) => { console.error(e); this.pending = true; this.ui.toast('端末内に保存できません。PDFとして保存してください', '保存', () => this.save()); })); }
  // ---- 書き出し ----
  async build() { this.t.endPoly(); this.t.closeEditor(); await this.ui.busy('PDFを作成しています'); try { return await IO.exportPdf(this.m.doc, (s) => DB.getFile(s), this.set.author); } finally { this.ui.busy(''); } }
  done(at) { const d = this.m.doc; d.exported = at; d.clean = true; this.flush(true); this.ui.status(); this.ui.toast('PDFを保存しました'); }
  async save(as) {
    const d = this.m.doc; if (!this.canPick) return this.shareDialog(); try {
      let h = as ? null : d.handle; if (h) {
        if ((await h.queryPermission?.({ mode: 'readwrite' })) !== 'granted' && (await h.requestPermission({ mode: 'readwrite' })) !== 'granted') h = null; else {
          const f = await h.getFile().catch(() => null); if (!f) h = null; else if (d.stamp && f.lastModified !== d.stamp) { const r = await this.ui.dialog('元のファイルが変わっています', '開いた後に、別の端末やソフトで更新された可能性があります。上書きすると、その内容は失われます。', [['別名で保存', 'as', 'primary'], ['上書きする', 'ow', 'danger'], ['やめる', null]]); if (!r) return; if (r === 'as') h = null; } else if (!d.owOk) { const r = await this.ui.dialog('保存方法', `書き込みを「${f.name}」に保存します。`, [['元のファイルに上書き', 'ow', 'primary'], ['別名で保存', 'as']], true); if (!r) return; if (r === 'as') h = null; } } }
      if (!h) h = await showSaveFilePicker({ suggestedName: d.name + (d.handle ? '_書込' : '') + '.pdf', types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }] });
      const at = Date.now(), b = await this.build(), w = await h.createWritable(); await w.write(b); await w.close(); d.handle = h; d.stamp = (await h.getFile()).lastModified; d.owOk = true; this.done(at);
    } catch (e) { if (e.name === 'AbortError') return; console.error(e); this.ui.dialog('保存できませんでした', (e.message || String(e)) + '\nファイルを他のソフトで開いている場合は閉じてください。書き込みはこの端末内に残っています。', [['閉じる', true, 'primary']]); }
  }
  async shareDialog() {
    try { const at = Date.now(), b = await this.build(), name = this.m.doc.name + '.pdf', f = new File([b], name, { type: 'application/pdf' }), can = navigator.canShare?.({ files: [f] }), dl = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return 'ok'; };
      const r = await this.ui.dialog('PDFができました', `${name}(${(b.length / 1048576).toFixed(1)}MB)`, [...(can ? [['共有・ファイルに保存', async () => { try { await navigator.share({ files: [f] }); return 'ok'; } catch (e) { if (e.name === 'AbortError') return false; return dl(); } }, 'primary']] : []), ['ダウンロード', dl, can ? '' : 'primary'], ['閉じる', null]], true); if (r === 'ok') this.done(at);
    } catch (e) { console.error(e); this.ui.dialog('書き出せませんでした', e.message || String(e), [['閉じる', true, 'primary']]); }
  }
  async convert() {
    if (!await this.ui.confirm('他ソフトの注釈を編集可能にする', '線・図形・手書き・文字の注釈を、このアプリの書き込みに変換します。見た目が少し変わることがあります。変換後は「元に戻す」で戻せません(元のPDFファイルは変わりません)。', '変換する')) return;
    try { await this.ui.busy('変換しています'); const d = this.m.doc, map = {}, by = {}; let n = 0, fo = 0; const used = [...new Set(d.pages.map((p) => p.src).filter(Boolean))]; for (const s of used) { const id = S.uid(), r = await IO.importPdf(await DB.getFile(s), id, true); map[s] = { id, pages: r.pages }; by[id] = r.bytes; n += r.converted; fo += r.foreign; await DB.putFile(id, r.bytes); Object.assign(d.assets, r.assets); }
      const pages = d.pages.map((p) => { if (!p.src) return p; const q = map[p.src]; return { ...p, src: q.id, annots: [...S && this.m.clone(q.pages[p.idx].annots), ...p.annots] }; }), old = d.sources, doc = { ...d, pages, sources: Object.values(map).map((x) => x.id), foreign: fo, clean: false, updated: Date.now() }; await this.show(doc, by); await this.flush(true); for (const s of old) await DB.delFile(s); this.ui.toast(`${n}件を編集可能にしました` + (fo ? `(${fo}件は表示のみ)` : ''));
    } catch (e) { this.fail(e); }
  }
  // ---- 操作 ----
  undo() { this.t.closeEditor(); if (this.t.poly) { this.t.poly.pts.pop(); if (!this.t.poly.pts.length) { this.t.poly = null; this.ui.polyBar(false); } this.t.overlay(); return; } this.m.undo(); this.ui.status(); }
  redo() { this.m.redo(); this.ui.status(); }
  pick(t) { if (t === 'stamp' && this.t.tool === 'stamp') return this.ui.openPanel('lib'); if (t === 'm-count') this.t.countId = null; this.t.use(t); if (['m-dist', 'm-path', 'm-area'].includes(t)) { const p = this.m.pages[this.v.current()]; if (!p.mmpp) this.ui.toast('縮尺が未設定です', '縮尺を設定', () => this.ui.scale()); } }
  setScale(p, mmpp, all) { this.m.commit(this.m.pages.map((q) => (all || q.id === p.id ? { ...q, mmpp } : q))); this.ui.toast(`縮尺を ${this.ui.ratio(mmpp)} にしました`); this.ui.bar(); }
  async pickImage() { const f = await this.choose($('#img')); if (f) this.addImage(f); }
  async addImage(file) {
    try { const u = URL.createObjectURL(file), im = new Image(); im.src = u; await im.decode(); const k = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); const x = c.getContext('2d'); const png = /png|svg|gif|webp/.test(file.type); if (!png) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); const id = S.uid(); this.m.doc.assets[id] = c.toDataURL(png ? 'image/png' : 'image/jpeg', .88);
      const p = this.m.pages[this.v.current()], z = this.v.v.z, s = Math.min(this.v.W * .45 / z / c.width, this.v.H * .45 / z / c.height, p.w * .8 / c.width); this.t.insert([{ type: 'image', id: 'x', x: 0, y: 0, w: c.width * s, h: c.height * s, width: 1, op: 1, angle: 0, asset: id }]);
    } catch { this.ui.toast('この画像は読み込めませんでした'); }
  }
  async addLib(list) { const name = await this.ui.ask('登録する名前', list[0].text?.slice(0, 20) || S.LABEL[list[0].type]); if (name == null) return; const assets = {}; for (const a of list) if (a.asset) assets[a.asset] = this.m.doc.assets[a.asset]; await this.pushLib({ kind: 'item', name: name || '書き込み', annots: list, assets }); this.ui.toast('登録しました', '開く', () => this.ui.openPanel('lib')); }
  async pushLib(x) { this.lib.push({ id: S.uid(), ...x }); await DB.kvSet('library', this.lib); this.ui.panel(); }
  async delLib(x) { if (!await this.ui.confirm('登録から削除', `「${x.name}」を登録から削除します。図面に置いた分は残ります。`, '削除する', true)) return; this.lib = this.lib.filter((y) => y !== x); await DB.kvSet('library', this.lib); this.ui.panel(true); }
  useLib(x) { const map = {}; for (const i in x.assets) { map[i] = S.uid(); this.m.doc.assets[map[i]] = x.assets[i]; } this.t.insert(x.annots.map((a) => (a.asset ? { ...a, asset: map[a.asset] } : a))); }
  // ---- ページ操作 ----
  rotatePages(l) { const s = new Set(l.map((p) => p.id)); this.m.commit(this.m.pages.map((p) => (s.has(p.id) ? { ...p, rot: (p.rot + 90) % 360 } : p))); this.v.fit(); }
  async deletePages(l) { const s = new Set(l.map((p) => p.id)); if (s.size >= this.m.pages.length) return this.ui.toast('すべてのページは削除できません'); this.m.commit(this.m.pages.filter((p) => !s.has(p.id))); this.v.clampView(); this.v.changed(); this.ui.toast(`${s.size}ページを削除しました`, '元に戻す', () => this.undo()); }
  shiftPages(l, d) { const s = new Set(l.map((p) => p.id)), a = [...this.m.pages], idx = a.map((p, i) => i).filter((i) => s.has(a[i].id)); if (d > 0) idx.reverse(); for (const i of idx) { const j = i + d; if (a[j] && !s.has(a[j].id)) [a[i], a[j]] = [a[j], a[i]]; } if (a.some((p, i) => p !== this.m.pages[i])) this.m.commit(a); }
  movePages(l, before) { const s = new Set(l.map((p) => p.id)); if (s.has(before.id)) return; const r = this.m.pages.filter((p) => !s.has(p.id)); const from = this.m.pages.indexOf(l[0]), to = this.m.pages.indexOf(before), i = r.indexOf(before) + (from < to ? 1 : 0); r.splice(i, 0, ...l); this.m.commit(r); }
  insertAfter(p, add) { const a = [...this.m.pages], i = a.findIndex((q) => q.id === p.id) + 1; a.splice(i, 0, ...add); this.m.commit(a); this.v.go(i); }
  insertBlank(p) { const [w, h] = dispSize(p); this.insertAfter(p, [{ ...blankPage(w, h), mmpp: p.mmpp }]); }
  async mergeInto(p) { const r = await this.getPdf(); if (r) this.merge(r[0], p); }
  async merge(file, p) { try { await this.ui.busy('結合しています'); const src = S.uid(), r = await IO.importPdf(new Uint8Array(await file.arrayBuffer()), src); await DB.putFile(src, r.bytes); await this.v.load(src, r.bytes); const d = this.m.doc; d.sources.push(src); Object.assign(d.assets, r.assets); d.foreign += r.foreign; this.insertAfter(p, r.pages); this.ui.busy(''); this.ui.toast(`${r.pages.length}ページを追加しました`); } catch (e) { this.fail(e); } }
  // ---- 検索 ----
  async find(p, q) {
    if (!p.src) return { hits: [], chars: 0 }; const k = p.src + '/' + p.idx; let T = this.texts.get(k);
    if (!T) { const pg = await this.v.docs[p.src].getPage(p.idx + 1), tc = await pg.getTextContent(); let s = ''; const map = []; for (const it of tc.items) { if (it.str == null) continue; const cs = [...it.str]; cs.forEach((c, i) => { for (const n of c.normalize('NFKC').toLowerCase()) { if (/\s/.test(n)) continue; s += n; for (let u = 0; u < n.length; u++) map.push([it, i, cs.length]); } }); } T = { s, map }; this.texts.set(k, T); pg.cleanup?.(); }
    const n = q.normalize('NFKC').toLowerCase().replace(/\s/g, ''), I = G.inv(pageMatrix(p)), hits = []; if (!n) return { hits, chars: T.s.length };
    for (let i = T.s.indexOf(n); i >= 0 && hits.length < 500; i = T.s.indexOf(n, i + n.length)) { const [a, ai, al] = T.map[i], [b, bi, bl] = T.map[i + n.length - 1], tr = a.transform, h = Math.hypot(tr[2], tr[3]) || a.height, ux = [tr[0], tr[1]], l = Math.hypot(...ux) || 1, u = [ux[0] / l, ux[1] / l], vv = [tr[2] / h, tr[3] / h], x0 = a.width * ai / al, x1 = a === b ? a.width * (bi + 1) / bl : a.width, at = (x, y) => G.apply(I, [tr[4] + u[0] * x + vv[0] * y, tr[5] + u[1] * x + vv[1] * y]); const e = a === b ? null : [b.transform[4] + b.width * (bi + 1) / bl * u[0], b.transform[5] + b.width * (bi + 1) / bl * u[1]], w = e ? Math.max(x1, (e[0] - tr[4]) * u[0] + (e[1] - tr[5]) * u[1]) : x1; hits.push({ quad: [at(x0, -h * .2), at(w, -h * .2), at(w, h * .95), at(x0, h * .95)], pre: T.s.slice(Math.max(0, i - 8), i), hit: T.s.slice(i, i + n.length), post: T.s.slice(i + n.length, i + n.length + 14) }); }
    return { hits, chars: T.s.length };
  }
  // ---- キーボード・貼り付け・ドロップ ----
  key(e) {
    if (!this.m.doc || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || document.querySelector('dialog[open]') || e.isComposing) return; const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), T = this.t, V = this.v; let ok = true;
    if (c) { if (k === 'z') e.shiftKey ? this.redo() : this.undo(); else if (k === 'y') this.redo(); else if (k === 's') this.save(e.shiftKey); else if (k === 'o') this.pickPdf(); else if (k === 'f') this.ui.openPanel('search'); else if (k === 'c') { if (T.copy()) this.ui.toast('コピーしました'); } else if (k === 'x') { if (T.copy()) this.m.remove(this.m.sel); } else if (k === 'd') T.duplicate(); else if (k === 'g') T.group(!e.shiftKey); else if (k === 'a') { const p = this.m.pages[V.current()]; T.use('select'); this.m.select(p.annots.map((a) => a.id)); } else if (k === '0') V.fit(); else if (k === '=' || k === '+' || k === ';') V.zoomAt(1.25); else if (k === '-') V.zoomAt(.8); else ok = false; }
    else if (k === ' ') { if (e.target.tagName === 'BUTTON') e.target.blur(); T.space = true; } else if (k === 'delete' || k === 'backspace') this.m.remove(this.m.sel); else if (k === 'escape') { this.ui.closePopups(); if (T.poly) { T.poly = null; this.ui.polyBar(false); T.overlay(); } else if (this.m.sel.size) this.m.select([]); else T.use('hand'); } else if (k === 'enter' && T.poly) T.endPoly(); else if (k === 'pagedown') V.go(V.current() + 1); else if (k === 'pageup') V.go(V.current() - 1); else if (k === 'home') V.go(0); else if (k === 'end') V.go(1e9);
    else if (k.startsWith('arrow')) { const d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k], s = this.m.selected(); if (s.length) { const n = (e.shiftKey ? 10 : 1), r = -s[0].p.rot * Math.PI / 180, q = [Math.round(Math.cos(r)), Math.round(Math.sin(r))]; this.m.mapAnnots(new Set(this.m.sel), (a) => S.moveBy(a, [1, 0, 0, 1, (d[0] * q[0] - d[1] * q[1]) * n, (d[0] * q[1] + d[1] * q[0]) * n]), 'nudge'); } else V.pan(-d[0] * 80, -d[1] * 80); }
    else { const t = { v: 'select', l: 'lasso', p: 'pen', h: 'hl', e: 'eraser', t: 'text', m: 'm-dist', a: 'arrow', r: 'rect', c: 'cloud', n: 'note' }[k]; if (t && !e.altKey) this.pick(t); else ok = false; } if (ok) e.preventDefault();
  }
  onPaste(e) { if (!this.m.doc || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/')); e.preventDefault(); if (f) this.addImage(f); else this.t.paste(); }
  async drop(e) { const it = [...(e.dataTransfer?.items || [])].find((x) => x.kind === 'file'); if (!it) return; const f = it.getAsFile(), hp = it.getAsFileSystemHandle?.(); if (!f) return; if (this.m.doc && f.type.startsWith('image/')) return this.addImage(f); if (!/\.pdf$/i.test(f.name)) return this.ui.toast('PDFファイルを入れてください'); const h = hp ? await hp.catch(() => null) : null; if (this.m.doc) { const r = await this.ui.dialog(f.name, 'このPDFをどうしますか？', [['新しく開く', 'open', 'primary'], ['今の図面に結合', 'merge'], ['やめる', null]], true); if (r === 'merge') return this.merge(f, this.m.pages.at(-1)); if (r !== 'open') return; await this.leave(); } this.openFile(f, h); }
}
const app = new App(); if (location.hostname === 'localhost') window.app = app; app.start();
