// 起動・ファイルの開閉・保存・ページ操作
import * as H from './history.js';
import { Side } from './split.js';
import { refsDialog } from './refs.js';
import { Co, coDialog } from './co.js';
import { replaceDialog } from './replace.js';
import { room } from './room.js';
import { dueOf, remind, startRemind } from './remind.js';
import { withMeans } from './meanpdf.js';
import { Model, blankPage, dispSize, pageMatrix } from './model.js';
import { Viewer } from './viewer.js';
import { Tools } from './tools.js';
import { UI } from './ui.js';
import * as S from './shapes.js';
import * as G from './geom.js';
import * as DB from './store.js';
import * as IO from './pdfio.js';
import { UIDEF, defLayout } from './bars.js';
import { safeUrl, COLOR_NAMES } from './ui.js';
import { issueDialog, makeIssue } from './issue.js';
import { memoDialog } from './memolist.js';
import { printDialog } from './print.js';
import { inspectDialog } from './inspectui.js';
import { vectorIndex } from './snap.js';
import { Checks, SAMPLE } from './checks.js';
import { tr, raw, use, locale } from './i18n.js';
import { NEWS } from './help.js';
import { PDEF, fileName, layout } from './prefs.js';
import { Refer } from './refer.js';
import { LOOK, apply, lookDialog, loadPhoto } from './look.js';
import { gate, relock } from './lock.js';
const $ = (s) => document.querySelector(s);
const DEF = {
  styles: { pen: { color: '#e02020', width: 1.6, op: 1, press: true }, hl: { color: '#ffe600', width: 14, op: .8 }, eraser: { width: 26, part: false }, text: { color: '#e02020', size: 14, border: false }, callout: { color: '#e02020', size: 14 }, note: { color: '#ffd54a', width: 1 },
    ...Object.fromEntries(['line', 'arrow', 'polyline', 'curve', 'rect', 'ellipse', 'polygon', 'cloud', 'cloudpoly', ...Object.keys(S.PRESET)].map((t) => [t, { color: '#e02020', width: 1.5, op: 1, ...(t === 'arrow' ? { ends: ['none', 'arrow'] } : {}) }])), ...Object.fromEntries([['t-hl', '#ffe600', .6], ['t-ul', '#e02020', 1], ['t-sq', '#e02020', 1], ['t-st', '#e02020', 1], ['link', '#1557d6', 1], ['laser', '#ff2020', 1], ['audio', '#9fd0ff', 1]].map(([t, color, op]) => [t, { color, op, width: 1 }])), stamp: { op: 1 }, word: { color: '#e02020', size: 14 }, ck: { color: '#d01818', size: 16, op: 1 }, ...Object.fromEntries(['m-dist', 'm-path', 'm-rect', 'm-area', 'm-angle', 'm-count', 'calib'].map((t) => [t, { color: '#1557d6', width: 1, size: 11, op: 1, unit: 'mm' }])) },
  presets: [{ t: 'pen', s: { color: '#e02020', width: 1.6, op: 1, press: true } }, { t: 'pen', s: { color: '#1557d6', width: 1.6, op: 1, press: true } }, { t: 'hl', s: { color: '#ffe600', width: 14, op: .8 } }],
  ...PDEF, look: LOOK, lang: '', seen: '', finger: 'auto', cutName: true, wheelZoom: false, snap: false, hold: true, side: 'left', single: false, author: '', stamps: [], dateStamp: ['確認', '{日付}', ''], stamp: { text: '確認済', color: '#d01818' }, tool: 'hand',
  checks: SAMPLE, pal: [], ui: UIDEF, size: 'm', barMin: false, osnap: false, grid: '', keys: { v: 'select', l: 'lasso', p: 'pen', h: 'hl', e: 'eraser', t: 'text', m: 'm-dist', a: 'arrow', r: 'rect', c: 'cloud', n: 'note' } };

class App {
  async start() {
    this.canPick = 'showSaveFilePicker' in window; const saved = await DB.kvGet('settings').catch(() => null); this.set = { ...structuredClone(DEF), ...saved }; this.set.styles = { ...structuredClone(DEF.styles), ...saved?.styles }; this.set.styles.callout = this.set.styles.text; this.migrate(saved); this.set.lang ||= /^vi/i.test(navigator.language) ? 'vi' : 'ja'; use(this.set.lang); this.paint(); await gate((l) => { this.set.lang = l; this.saveSet(); }); loadPhoto(this.set.look); this.lib = (await DB.kvGet('library').catch(() => null)) || [];
    $('#editor').hidden = false; $('#editor').style.visibility = 'hidden';
    this.m = new Model(); this.v = new Viewer(this.m, $('#stage')); this.checks = new Checks(this); this.refer = new Refer(this); this.ui = new UI(this); this.t = new Tools(this.m, this.v, this.ui, this.set); this.ui.init(); this.ui.langSet(); this.applySet(); $('#editor').hidden = true; $('#editor').style.visibility = '';
    this.side = new Side(this); this.co = new Co(this); this.m.addEventListener('change', () => { H.track(this); this.m.doc.updated = Date.now(); this.autosave(); });
    $('#open').onclick = () => this.pickPdf(); $('#blank').onclick = () => this.newBlank(); $('#refsb').onclick = () => this.refs(); $('#cob').onclick = () => coDialog(this); $('#lists').onclick = () => this.checks.managerDialog(); $('#howto').onclick = () => this.ui.guide('help'); $('#diffb').onclick = () => this.ui.guide('diff'); $('#relock').onclick = relock; $('#design').onclick = () => lookDialog(this); $('#news').onclick = () => this.ui.guide('news');
    for (const t of ['pagehide', 'visibilitychange']) addEventListener(t, () => { if (t === 'pagehide' || document.visibilityState === 'hidden') { this.t.closeEditor(); this.flush(); } }, true);
    addEventListener('keydown', (e) => this.key(e)); addEventListener('keyup', (e) => { if (e.key === ' ') this.t.space = false; }); addEventListener('paste', (e) => this.onPaste(e)); addEventListener('blur', () => { this.t.space = false; });
    addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); this.drop(e); });
    window.launchQueue?.setConsumer(async (p) => { const h = p.files?.[0]; if (h) this.openFile(await h.getFile(), h); });
    startRemind(this); const net = () => { $('#net').hidden = navigator.onLine; }; net(); addEventListener('online', net); addEventListener('offline', net);
    navigator.storage?.persist?.().catch(() => {}); await this.recent();
    if (this.set.seen !== NEWS[0].v) { if (saved) this.ui.toast(`アプリが新しくなりました(版 ${NEWS[0].v})`, '更新内容を見る', () => this.ui.guide('news')); this.set.seen = NEWS[0].v; this.saveSet(); }
    if ('serviceWorker' in navigator && !new URLSearchParams(location.search).has('nosw')) { if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => this.ui.toast('アプリの新しい版が届きました', '今すぐ切り替える', async () => { if (this.m.doc) await this.leave(); location.reload(); }), { once: true }); navigator.serviceWorker.register('sw.js').then((r) => { let t = Date.now(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - t > 36e5) { t = Date.now(); r.update().catch(() => {}); } }); }).catch((e) => console.warn('オフライン準備に失敗', e)); }
    document.documentElement.dataset.ready = 1;
  }
  migrate(saved) { // 以前の版の設定を引き継ぐ
    const s = this.set; for (const p of s.presets) p.id ||= S.uid(); if (saved && !saved.ui) { s.ui = structuredClone(UIDEF); if (saved.side === 'right') s.ui.d.rail = 'right'; } for (const st of Object.values(s.styles)) if (st.arrow) { st.ends = S.endsOf(st); delete st.arrow; } s.layout ||= defLayout(s.presets);
    if (!s.adds) { s.adds = 1; if (saved && !s.layout.includes('refer')) { const i = s.layout.indexOf('g:measure'); s.layout.splice(i < 0 ? s.layout.length : i, 0, 'refer'); } }
  }
  design() { return lookDialog(this); }
  paint(l = this.set.look) { apply(l); }
  file(tail = '') { return fileName(this.set, this.m.doc.name, tail) + '.pdf'; }
  applySet() { layout(this.set); this.ui.bars.apply(); this.v.grid = this.set.grid; this.v.single = this.set.single; this.v.resize(); }
  saveSet() { clearTimeout(this.sst); this.sst = setTimeout(() => DB.kvSet('settings', structuredClone(this.set)).catch(() => {}), 300); }
  async recent() { room(); try { this.ui.recent((await DB.listDocs()).filter((d) => !d.ref)); } catch (e) { console.error(e); this.ui.toast('この端末への保存が使えません(プライベートブラウズの可能性)'); this.ui.recent([]); } }
  // ---- 開く ----
  choose(input) { return new Promise((ok) => { input.value = ''; input.onchange = () => ok(input.files[0]); input.click(); }); }
  async getPdf() { if (window.showOpenFilePicker) { try { const [h] = await showOpenFilePicker({ types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }] }); return [await h.getFile(), h]; } catch (e) { if (e.name === 'AbortError') return null; } } const f = await this.choose($('#file')); return f ? [f] : null; }
  async pickPdf() { const r = await this.getPdf(); if (r) this.openFile(...r); }
  fail(e) { console.error(e); this.ui.busy(''); const t = e.code === 'encrypted' ? 'このPDFはパスワードや編集制限で保護されています。発行元で保護を外したPDFを開いてください。' : e.name === 'QuotaExceededError' ? '端末の空き容量が足りません。不要な図面を一覧から削除してください。' : e.code === 'broken' ? 'PDFとして読み取れませんでした。ファイルが壊れているか、PDFではない可能性があります。' : 'エラー: ' + (e.message || e); return this.ui.dialog('開けませんでした', t, [['閉じる', true, 'primary']]); }
  async openFile(file, handle) {
    try { await this.ui.busy('図面を読み込んでいます'); const { doc, by } = await this.makeDoc(file, handle); await this.show(doc, by); await this.flush(true); } catch (e) { await this.leave(); this.fail(e); }
  }
  async makeDoc(file, handle, ref) { // PDF → この端末の中の図面
      const bytes = new Uint8Array(await file.arrayBuffer()), src = S.uid(), r = await IO.importPdf(bytes, src); await DB.putFile(src, r.bytes);
      const doc = { id: S.uid(), name: file.name.replace(/\.pdf$/i, ''), sources: [src], pages: r.pages, assets: r.assets, foreign: r.foreign, handle: handle || null, stamp: file.lastModified, updated: Date.now(), exported: Date.now(), clean: true }, by = { [src]: r.bytes }; if (!ref) await this.checks.auto(doc, by); return { doc, by };
  }
  async newBlank() { const doc = { id: S.uid(), name: tr('白紙') + ' ' + new Date().toLocaleDateString('ja-JP').replace(/\//g, '-'), sources: [], pages: [blankPage(1190.55, 841.89)], assets: {}, foreign: 0, handle: null, updated: Date.now(), exported: 0 }; await this.show(doc, {}); await this.flush(true); }
  async openStored(id, page) { try { await this.ui.busy('図面を開いています'); const doc = await DB.getDoc(id), b = {}; for (const s of new Set(doc.pages.map((p) => p.src).filter(Boolean))) { b[s] = await DB.getFile(s); if (!b[s]) throw new Error('保存データが見つかりません'); } await this.show(doc, b); if (page) { const i = doc.pages.findIndex((p) => p.id === page); if (i >= 0) { this.v.go(i); this.v.fit(i); } } } catch (e) { await this.leave(); this.fail(e); } }
  async show(doc, bytes) {
    this.side.close();
    this.v.reset(); for (const s in bytes) await this.v.load(s, bytes[s]); this.texts = new Map(); this.snaps = new Map(); this.links = new Map(); this.olc = null; $('#home').hidden = true; $('#editor').hidden = false; this.v.resize(); this.m.open(doc); this.v.layout(); this.ui.closePanel(); this.ui.q = ''; this.ui.psel.clear(); this.t.countId = null; this.ui.bars.apply(); this.t.use('hand'); this.v.fit(0); if (doc.view) { Object.assign(this.v.v, { z: doc.view.z }); this.v.cur = Math.min(doc.view.p, doc.pages.length - 1); if (this.v.single) { this.v.layout(); this.v.fit(this.v.cur); } else this.v.fit(this.v.cur); }
    this.ui.status(); this.ui.busy(''); this.later = 0; remind(this); H.start(this); this.co.open();
  }
  async leave() { this.t.closeEditor(); this.side.close(); if (this.m.doc) await this.flush(true); await this.co.close(); this.m.clear(); remind(this); this.v.reset(); $('#editor').hidden = true; $('#home').hidden = false; this.ui.busy(''); await this.recent(); }
  home() { return this.leave(); }
  async removeDoc(d) { if (await this.ui.confirm('一覧から削除', `「${d.name}」の、この端末内の書き込みデータを削除します。元に戻せません。\n元のPDFファイルや、書き出したPDFは消えません。`, '削除する', true)) { await DB.delDoc(d); this.recent(); } }
  async rename() { const n = await this.ui.ask('図面の名前', this.m.doc.name); if (n?.trim()) { this.m.doc.name = n.trim().replace(/[\\/:*?"<>|]/g, '_'); this.autosave(); this.ui.status(); } }
  edited() { const d = this.m.doc; return !d.clean || this.m.undoS.length > 0; }
  // ---- 自動保存 ----
  autosave() { const d = this.m.doc; d.due = dueOf(d) || Date.now(); d.clean = false; this.pending = true; clearTimeout(this.as); this.as = setTimeout(() => this.flush(), 700); }
  flush(force) { clearTimeout(this.as); const d = this.m.doc; if (!d || (!this.pending && !force)) return Promise.resolve(); this.pending = false; const rec = { ...d, view: { z: this.v.v.z, p: this.v.current() } }; return (this.saving = (this.saving || Promise.resolve()).then(async () => { try { await DB.putDoc(rec); } catch (e) { if (e.name === 'DataCloneError') { rec.handle = null; await DB.putDoc(rec); } else throw e; } if (this.m.doc === d && (force || !d.thumb)) { const c = await this.v.thumb(d.pages.find((p) => p.src && !p.annots.some((a) => a.type === 'check')) || d.pages[0], 320).catch(() => null); if (c && this.m.doc === d) { d.thumb = c.toDataURL('image/jpeg', .7); await DB.putDoc({ ...rec, thumb: d.thumb }); } } }).catch((e) => { console.error(e); this.pending = true; this.ui.toast('端末内に保存できません。PDFとして保存してください', '保存', () => this.save()); })); }
  // ---- 書き出し ----
  async build({ pages, flat, issue, print, all } = {}) {
    this.t.endPoly(); this.t.closeEditor(); const has = (l) => l.some((p) => p.annots.some((a) => a.redact)), ids = pages?.map((p) => p.id);
    if (has(pages || this.m.pages)) { if (!await this.ui.confirm('墨消しを確定します', '黒く塗った範囲の下にある図面・文字を完全に消します。該当ページは画像に置き換わるため、そのページの文字検索はできなくなります。\nこの端末の中には元の図面が残ります。渡すときは、ここで作るPDFを使ってください。', '確定して作成', true)) { const e = new Error('中止しました'); e.name = 'AbortError'; throw e; } await this.redact(); }
    await this.ui.busy('PDFを作成しています'); try { const d = issue ? await makeIssue(this, issue) : all ? this.co.merged() : this.m.doc; const fl = issue ? issue.flat : flat, D = await withMeans(this, ids ? { ...d, pages: d.pages.filter((p) => ids.includes(p.id)) } : d, fl); return await IO.exportPdf(D, (s) => DB.getFile(s), this.set.author, issue ? issue.flat : flat, { ...(issue ? { dim: issue.dim, dropForeign: !issue.foreign } : {}), burnForeign: print }); } finally { this.ui.busy(''); } }
  // 墨消し: ページを画像化し、黒塗りの下を実際に消す
  async redact() {
    try {
      const P = this.m.pages.filter((p) => p.annots.some((a) => a.redact)), L = globalThis.PDFLib, pdf = await L.PDFDocument.create(), map = new Map(), src = S.uid(), DPI = 220 / 72, T = 2000;
      for (const p of P) { const boxes = p.annots.filter((a) => a.redact), rest = p.annots.filter((a) => !a.redact && !boxes.some((b) => { const q = S.boxPts(b); return S.outline(a).every((x) => G.inPoly(x, q)); })); if (!p.src) { map.set(p.id, { ...p, annots: [...rest, ...boxes.map(({ redact, ...b }) => b)] }); continue; }
        await this.ui.busy('墨消しを確定しています'); const pg = pdf.addPage([p.w, p.h]), flat = { ...p, rot: 0 }, st = T / DPI; for (let y = 0; y < p.h; y += st) for (let x = 0; x < p.w; x += st) { const w = Math.min(st, p.w - x), h = Math.min(st, p.h - y), c = await this.v.renderTo(flat, DPI, x, y, w, h), k = c.getContext('2d'); k.setTransform(DPI, 0, 0, DPI, -x * DPI, -y * DPI); k.fillStyle = '#000'; for (const b of boxes) { k.beginPath(); S.boxPts(b).forEach((q, i) => (i ? k.lineTo(...q) : k.moveTo(...q))); k.fill(); } const im = await pdf.embedJpg(c.toDataURL('image/jpeg', .9)); pg.drawImage(im, { x, y: p.h - y - c.height / DPI, width: c.width / DPI, height: c.height / DPI }); c.width = c.height = 0; }
        map.set(p.id, { ...p, src, idx: pdf.getPageCount() - 1, R: 0, view: [0, 0, p.w, p.h], annots: rest }); }
      if (pdf.getPageCount()) { const b = await pdf.save(); await DB.putFile(src, b); await this.v.load(src, b); this.m.doc.sources.push(src); } this.m.commit(this.m.pages.map((p) => map.get(p.id) || p)); this.v.changed();
    } finally { this.ui.busy(''); }
  }
  async csv() {
    const D = (t) => (t ? new Date(t).toLocaleString(locale()) : ''), q = (v) => { v = String(v ?? ''); if (/^[=+\-@\t]/.test(v) && !/^-?[\d.]+$/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }, R = [['ページ', '種類', '内容', '名称', '値', '単位', '色', 'メモ', '日時', '済'].map(tr)];
    this.m.pages.forEach((p, i) => p.annots.forEach((a) => { if (a.type === 'check') { if (a.role === 'item') R.push([i + 1, tr(S.LABEL.check), a.text, a.by || '', tr(S.CKST[a.st || 0]), '', '', a.memo || '', D(a.ct), '']); return; } const m = a.type === 'measure', t = m ? S.measureText(a, p.mmpp) : '', v = m && (a.kind === 'count' ? [String(a.pts.length), tr('個')] : /^([\d,.]+)\s*(.*)$/.exec(t)?.slice(1)); R.push([i + 1, tr(m ? S.MLABEL[a.kind] : a.hl ? '蛍光ペン' : a.redact ? '墨消し' : S.LABEL[a.type]), m ? tr(t) : a.text || a.url || a.lines?.join(' ') || '', a.name || '', v ? v[0].replace(/,/g, '') : '', v ? v[1] : '', a.color || '', a.memo || '', D(a.t), a.done ? tr('済') : '']); }));
    if (R.length < 2) return this.ui.toast('書き込みがありません'); await this.give(new File(['\ufeff' + R.map((l) => l.map(q).join(',')).join('\r\n')], this.m.doc.name + tr('_書き込み一覧.csv'), { type: 'text/csv' }), 'CSVができました', `${R.length - 1}件の書き込みを出力しました。Excelで開けます。`);
  }
  async give(f, title, text, more = []) { const can = navigator.canShare?.({ files: [f] }), dl = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return 'ok'; }; return this.ui.dialog(title, text, [...(can ? [['共有・ファイルに保存', async () => { try { await navigator.share({ files: [f] }); return 'ok'; } catch (e) { return e.name === 'AbortError' ? false : dl(); } }, 'primary']] : []), ['ダウンロード', dl, can ? '' : 'primary'], ...more, ['閉じる', null]], true); }
  async print(o = {}) { return printDialog(this, o); }
  // ---- 図面の線・文字・リンク ----
  snapIndex(p) { if (!p.src) return null; const k = p.src + '/' + p.idx, x = this.snaps.get(k); if (x) return x.segs ? x : null; this.prepSnap(p); return null; }
  async prepSnap(p = this.m.pages?.[this.v.current()]) { if (!p?.src) return; const k = p.src + '/' + p.idx, S1 = this.snaps; if (S1.has(k)) return; S1.set(k, {}); try { S1.set(k, await vectorIndex(await this.v.docs[p.src].getPage(p.idx + 1), G.inv(pageMatrix(p)))); } catch (e) { console.warn('吸着の準備に失敗', e); } }
  async chars(p) {
    if (!p.src) return []; const k = 'c' + p.src + '/' + p.idx; if (this.texts.has(k)) return this.texts.get(k); const pg = await this.v.docs[p.src].getPage(p.idx + 1), tc = await pg.getTextContent(), I = G.inv(pageMatrix(p)), o = [];
    tc.items.forEach((it, n) => { if (!it.str?.trim()) return; const t = it.transform, h = Math.hypot(t[2], t[3]) || it.height, l = Math.hypot(t[0], t[1]) || 1, u = [t[0] / l, t[1] / l], v = [t[2] / h, t[3] / h], c = [...it.str], W = c.map((x) => S.charW(x)), sum = W.reduce((a, b) => a + b, 0) || 1; let x = 0; const at = (a, b) => G.apply(I, [t[4] + u[0] * a + v[0] * b, t[5] + u[1] * a + v[1] * b]); c.forEach((ch, i) => { const w = it.width * W[i] / sum; o.push({ it: n, c: ch, q: [at(x, -h * .18), at(x + w, -h * .18), at(x + w, h * .88), at(x, h * .88)] }); x += w; }); }); this.texts.set(k, o); return o;
  }
  async openUrl(u) { if (!safeUrl(u)) return this.ui.toast('このリンクは開けません'); if (await this.ui.confirm('リンクを開く', u, '開く')) window.open(u, '_blank', 'noopener,noreferrer'); }
  follow(a) { if (a.to) { const i = this.m.pages.findIndex((p) => p.id === a.to); if (i < 0) this.ui.toast('リンク先のページがありません'); else this.v.go(i); } else this.openUrl(a.url); }
  async dest(src, d) { const D = this.v.docs[src]; if (typeof d === 'string') d = await D.getDestination(d); if (!Array.isArray(d)) return -1; const n = typeof d[0] === 'number' ? d[0] : await D.getPageIndex(d[0]); return this.m.pages.findIndex((p) => p.src === src && p.idx === n); }
  async pdfLink(p, q) { if (!p.src) return; try { const k = p.src + '/' + p.idx; let l = this.links.get(k); if (!l) { l = (await (await this.v.docs[p.src].getPage(p.idx + 1)).getAnnotations()).filter((a) => a.subtype === 'Link'); this.links.set(k, l); } const [x, y] = G.apply(pageMatrix(p), q), a = l.find((z) => x >= z.rect[0] && x <= z.rect[2] && y >= z.rect[1] && y <= z.rect[3]); if (!a) return; if (a.url) return this.openUrl(a.url); const i = await this.dest(p.src, a.dest); if (i >= 0) this.v.go(i); } catch (e) { console.warn(e); } }
  async outline() { if (this.olc) return this.olc; const o = []; for (const s of new Set(this.m.pages.map((p) => p.src).filter(Boolean))) { const walk = async (l, d) => { for (const x of l || []) { if (o.length > 1000) return; const i = x.dest ? await this.dest(s, x.dest).catch(() => -1) : -1; if (i >= 0) o.push({ t: x.title, i, d }); await walk(x.items, Math.min(5, d + 1)); } }; await walk(await this.v.docs[s].getOutline(), 0); } return o; }
  async snapshot(p, b) {
    try { await this.ui.busy('画像を作っています'); const R = G.rotMat(p.rot, p.w, p.h), d = G.bboxOf(G.corners(b).map((q) => G.apply(R, q))), w = d[2] - d[0], h = d[3] - d[1], s = Math.min(6, Math.sqrt(9e6 / (w * h))), c = await this.crop(p, s, d[0], d[1], w, h), bl = await new Promise((r) => c.toBlob(r, 'image/png')); this.ui.busy('');
      const r = await this.ui.dialog('範囲を画像にしました', '使い方を選んでください。', [['図面に貼り付ける', 'put', 'primary'], ...(window.ClipboardItem ? [['クリップボードへコピー', async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': bl })]); this.ui.toast('コピーしました'); return 'ok'; } catch { this.ui.toast('コピーできませんでした'); return false; } }]] : []), ['画像ファイルにする', 'file'], ['やめる', null]], true), f = new File([bl], this.m.doc.name + tr('_切り抜き.png'), { type: 'image/png' }); if (r === 'put') this.addImage(f); else if (r === 'file') this.give(f, '画像ファイル', raw(f.name));
    } catch (e) { this.ui.busy(''); console.error(e); this.ui.toast('画像にできませんでした'); }
  }
  done(at) { const d = this.m.doc; d.exported = at; d.clean = true; d.due = 0; this.later = 0; remind(this); this.flush(true); this.ui.status(); this.ui.toast('PDFを保存しました', '印刷する', () => this.print()); }
  async save(as) {
    const d = this.m.doc; if (!this.canPick) return this.shareDialog(); try {
      let h = as ? null : d.handle; if (h) {
        if ((await h.queryPermission?.({ mode: 'readwrite' })) !== 'granted' && (await h.requestPermission({ mode: 'readwrite' })) !== 'granted') h = null; else {
          const f = await h.getFile().catch(() => null); if (!f) h = null; else if (d.stamp && f.lastModified !== d.stamp) { const r = await this.ui.dialog('元のファイルが変わっています', '開いた後に、別の端末やソフトで更新された可能性があります。上書きすると、その内容は失われます。', [['別名で保存', 'as', 'primary'], ['上書きする', 'ow', 'danger'], ['やめる', null]]); if (!r) return; if (r === 'as') h = null; } else if (!d.owOk) { const r = await this.ui.dialog('保存方法', `書き込みを「${f.name}」に保存します。`, [['元のファイルに上書き', 'ow', 'primary'], ['別名で保存', 'as']], true); if (!r) return; if (r === 'as') h = null; } } }
      if (!h) h = await showSaveFilePicker({ suggestedName: this.file(d.handle && !this.set.fname ? tr('_書込') : ''), types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }] });
      const at = Date.now(), b = await this.build(), w = await h.createWritable(); await w.write(b); await w.close(); d.handle = h; d.stamp = (await h.getFile()).lastModified; d.owOk = true; this.done(at);
    } catch (e) { if (e.name === 'AbortError') return; console.error(e); this.ui.dialog('保存できませんでした', (e.message || String(e)) + '\nファイルを他のソフトで開いている場合は閉じてください。書き込みはこの端末内に残っています。', [['閉じる', true, 'primary']]); }
  }
  collab() { return coDialog(this); }
  refs() { return refsDialog(this); }
  history() { return H.historyDialog(this); }
  async replace() { if (this.m.doc.co) return this.ui.dialog('共同作業中は差し替えられません', '図面が新しい版になったら、全員分を1つのPDFにしてから共同作業をやめ、新しい版で始めてください。', [['閉じる', null, 'primary']]); const r = await this.getPdf(); if (r) await replaceDialog(this, ...r); }
  inspect() { return inspectDialog(this); }
  async issue() { const o = await issueDialog(this, COLOR_NAMES); if (o) await this.shareDialog({ issue: o }); }
  async memoList() { const o = await memoDialog(this, COLOR_NAMES); if (o) await this.shareDialog({ issue: o }); }
  async crop(p, s, x0, y0, w, h, V = this.v) { // ページの一部(表示座標)を書き込みごと画像にする
    let c; if (p.src) c = await V.renderTo(p, s, x0, y0, w, h); else { c = document.createElement('canvas'); c.width = w * s; c.height = h * s; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
    const x = c.getContext('2d'); x.setTransform(...G.mul([s, 0, 0, s, -x0 * s, -y0 * s], G.rotMat(p.rot, p.w, p.h))); if (!p.src && p.bg) S.paint(x, S.gridPrims(p.bg, p.w, p.h)); for (const a of p.annots) S.paint(x, S.shape(a, p.mmpp).prims, (i) => V.image(i)); return c;
  }
  async shareDialog(o = {}) {
    try { const at = Date.now(), b = await this.build(o), sub = o.pages || o.flat || o.issue || o.all, f = new File([b], this.file(o.issue ? tr('_出図') : o.all ? tr('_全員分') : o.pages ? tr('_抜粋') : o.flat ? tr('_焼込') : ''), { type: 'application/pdf' }), r = await this.give(f, 'PDFができました', raw(`${f.name}(${(b.length / 1048576).toFixed(1)}MB)`), [['印刷する', 'print']]); if (r === 'print') return this.print(o); if (r === 'ok' && !sub) this.done(at);
    } catch (e) { if (e.name === 'AbortError') return; console.error(e); this.ui.dialog('書き出せませんでした', e.message || String(e), [['閉じる', true, 'primary']]); }
  }
  async convert(ok) { // ok: 確認済み。変換できたら true
    if (!ok && !await this.ui.confirm('他ソフトの注釈を編集可能にする', '線・図形・手書き・文字の注釈を、このアプリの書き込みに変換します。見た目が少し変わることがあります。変換後は「元に戻す」で戻せません(元のPDFファイルは変わりません)。', '変換する')) return;
    try { await this.ui.busy('変換しています'); const d = this.m.doc, map = {}, by = {}; let n = 0, fo = 0; const used = [...new Set(d.pages.map((p) => p.src).filter(Boolean))]; for (const s of used) { const id = S.uid(), r = await IO.importPdf(await DB.getFile(s), id, true); map[s] = { id, pages: r.pages }; by[id] = r.bytes; n += r.converted; fo += r.foreign; await DB.putFile(id, r.bytes); Object.assign(d.assets, r.assets); }
      const pages = d.pages.map((p) => { if (!p.src) return p; const q = map[p.src]; return { ...p, src: q.id, annots: [...S && this.m.clone(q.pages[p.idx].annots), ...p.annots] }; }), old = d.sources, doc = { ...d, pages, sources: Object.values(map).map((x) => x.id), foreign: fo, clean: false, updated: Date.now() }; await H.snap(this, 'before', { label: tr('変換する前') }); doc.sources = [...doc.sources, ...old]; await this.show(doc, by); await this.flush(true); this.ui.toast(`${n}件を編集可能にしました` + (fo ? `(${fo}件は表示のみ)` : '')); return true;
    } catch (e) { this.fail(e); }
  }
  // ---- 操作 ----
  undo() { this.t.closeEditor(); if (this.t.poly) { this.t.poly.pts.pop(); if (!this.t.poly.pts.length) { this.t.poly = null; this.ui.polyBar(false); } this.t.overlay(); return; } this.m.undo(); this.ui.status(); }
  redo() { this.m.redo(); this.ui.status(); }
  pick(t) { if (t === 'stamp' && this.t.tool === 'stamp') return this.ui.openPanel('lib'); if (t === 'm-count') this.t.countId = null; this.t.use(t); if (['m-dist', 'm-path', 'm-area', 'm-rect'].includes(t)) { const p = this.m.pages[this.v.current()]; if (!p.mmpp) this.ui.toast('縮尺が未設定です', '縮尺を設定', () => this.ui.scale()); } }
  setScale(p, mmpp, all) { this.m.commit(this.m.pages.map((q) => (all || q.id === p.id ? { ...q, mmpp } : q))); this.ui.toast(`縮尺を ${this.ui.ratio(mmpp)} にしました`); this.ui.bar(); }
  async pickImage() { const f = await this.choose($('#img')); if (f) this.addImage(f); }
  async addImage(file) {
    try { const u = URL.createObjectURL(file), im = new Image(); im.src = u; await im.decode(); const k = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); const x = c.getContext('2d'); const png = /png|svg|gif|webp/.test(file.type); if (!png) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); const id = S.uid(); this.m.doc.assets[id] = c.toDataURL(png ? 'image/png' : 'image/jpeg', .88);
      const p = this.m.pages[this.v.current()], z = this.v.v.z, s = Math.min(this.v.W * .45 / z / c.width, this.v.H * .45 / z / c.height, p.w * .8 / c.width); this.t.insert([{ type: 'image', id: 'x', x: 0, y: 0, w: c.width * s, h: c.height * s, width: 1, op: 1, angle: 0, asset: id }]);
    } catch { this.ui.toast('この画像は読み込めませんでした'); }
  }
  async addLib(list) { const name = await this.ui.ask('登録する名前', list[0].text?.slice(0, 20) || tr(S.LABEL[list[0].type])); if (name == null) return; const assets = {}; for (const a of list) if (a.asset) assets[a.asset] = this.m.doc.assets[a.asset]; await this.pushLib({ kind: 'item', name: name || tr('書き込み'), annots: list, assets }); this.ui.toast('登録しました', '開く', () => this.ui.openPanel('lib')); }
  async pushLib(x) { this.lib.push({ id: S.uid(), ...x }); await DB.kvSet('library', this.lib); this.ui.panel(); }
  async delLib(x) { if (!await this.ui.confirm('登録から削除', `「${x.name}」を登録から削除します。図面に置いた分は残ります。`, '削除する', true)) return; this.lib = this.lib.filter((y) => y !== x); await DB.kvSet('library', this.lib); this.ui.panel(true); }
  useLib(x) { const map = {}; for (const i in x.assets) { map[i] = S.uid(); this.m.doc.assets[map[i]] = x.assets[i]; } this.t.insert(x.annots.map((a) => (a.asset ? { ...a, asset: map[a.asset] } : a))); }
  // ---- ページ操作 ----
  rotatePages(l, d = 90) { const s = new Set(l.map((p) => p.id)); this.m.commit(this.m.pages.map((p) => (s.has(p.id) ? { ...p, rot: (p.rot + d) % 360 } : p))); this.v.fit(); if (s.size > 1) this.ui.toast(`${s.size}ページを回転しました`, '元に戻す', () => this.undo()); }
  async deletePages(l) { const s = new Set(l.map((p) => p.id)); if (s.size >= this.m.pages.length) return this.ui.toast('すべてのページは削除できません'); this.m.commit(this.m.pages.filter((p) => !s.has(p.id))); this.v.clampView(); this.v.changed(); this.ui.toast(`${s.size}ページを削除しました`, '元に戻す', () => this.undo()); }
  shiftPages(l, d) { const s = new Set(l.map((p) => p.id)), a = [...this.m.pages], idx = a.map((p, i) => i).filter((i) => s.has(a[i].id)); if (d > 0) idx.reverse(); for (const i of idx) { const j = i + d; if (a[j] && !s.has(a[j].id)) [a[i], a[j]] = [a[j], a[i]]; } if (a.some((p, i) => p !== this.m.pages[i])) this.m.commit(a); }
  movePages(l, before) { const s = new Set(l.map((p) => p.id)); if (s.has(before.id)) return; const r = this.m.pages.filter((p) => !s.has(p.id)); const from = this.m.pages.indexOf(l[0]), to = this.m.pages.indexOf(before), i = r.indexOf(before) + (from < to ? 1 : 0); r.splice(i, 0, ...l); this.m.commit(r); }
  insertAfter(p, add) { const a = [...this.m.pages], i = a.findIndex((q) => q.id === p.id) + 1; a.splice(i, 0, ...add); this.m.commit(a); this.v.go(i); }
  insertBlank(p, bg) { const [w, h] = dispSize(p); this.insertAfter(p, [{ ...blankPage(w, h), mmpp: p.mmpp, ...(bg ? { bg } : {}) }]); }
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
  async textAt(p, q) { // 押した所の図面の文字(空白で区切った1語)。なければ ''
    if (!p.src) return ''; await this.find(p, ''); const L = [...new Set(this.texts.get(p.src + '/' + p.idx).map.map((x) => x[0]))].filter((i) => i.width > 0), P = G.apply(pageMatrix(p), q), geo = (i) => { const t = i.transform, h = Math.hypot(t[2], t[3]) || i.height || 1, l = Math.hypot(t[0], t[1]) || 1, u = [t[0] / l, t[1] / l], v = [t[2] / h, t[3] / h], d = (z) => [z[0] - t[4], z[1] - t[5]]; return { h, u, x: (z) => d(z)[0] * u[0] + d(z)[1] * u[1], y: (z) => d(z)[0] * v[0] + d(z)[1] * v[1], o: [t[4], t[5]] }; };
    let k = -1, g; for (let i = L.length - 1; i >= 0 && k < 0; i--) { g = geo(L[i]); const x = g.x(P), y = g.y(P), e = g.h * .35; if (x > -e && x < L[i].width + e && y > -g.h * .3 - e * .5 && y < g.h + e * .5) k = i; } if (k < 0) return '';
    let s = L[k].str, c = G.clamp(Math.floor(g.x(P) / L[k].width * s.length), 0, s.length - 1); const next = (a, b) => { const A = geo(L[a]), B = geo(L[b]), gap = A.x(B.o) - L[a].width; return A.u[0] * B.u[0] + A.u[1] * B.u[1] > .999 && Math.abs(A.y(B.o)) < A.h * .1 && Math.abs(A.h - B.h) < A.h * .1 && Math.abs(gap) < A.h * .25; }; // 1文字ずつ分かれたPDFはつなぐ
    for (let i = k; i > 0 && next(i - 1, i) && s.length < 80; i--) { s = L[i - 1].str + s; c += L[i - 1].str.length; } for (let i = k; i < L.length - 1 && next(i, i + 1) && s.length < 80; i++) s += L[i + 1].str;
    if (/\s/.test(s[c])) return ''; let a = c, b = c; while (a > 0 && !/\s/.test(s[a - 1])) a--; while (b < s.length - 1 && !/\s/.test(s[b + 1])) b++; return s.slice(a, b + 1).slice(0, 60);
  }
  // ---- キーボード・貼り付け・ドロップ ----
  key(e) {
    if (!this.m.doc || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || document.querySelector('dialog[open]') || e.isComposing) return; const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), T = this.t, V = this.v; let ok = true; if (c && k === 'p') { e.preventDefault(); this.print(); return; }
    if (c) { if (k === 'z') e.shiftKey ? this.redo() : this.undo(); else if (k === 'y') this.redo(); else if (k === 's') this.save(e.shiftKey); else if (k === 'o') this.pickPdf(); else if (k === 'f') this.ui.openPanel('search'); else if (k === 'c') { if (T.copy()) this.ui.toast('コピーしました'); } else if (k === 'x') { if (T.copy()) this.m.remove(this.m.sel); } else if (k === 'd') T.duplicate(); else if (k === 'g') T.group(!e.shiftKey); else if (k === 'a') { const p = this.m.pages[V.current()]; T.use('select'); this.m.select(p.annots.map((a) => a.id)); } else if (k === '0') V.fit(); else if (k === '=' || k === '+' || k === ';') V.zoomAt(1.25); else if (k === '-') V.zoomAt(.8); else ok = false; }
    else if (k === ' ') { if (e.target.tagName === 'BUTTON') e.target.blur(); T.space = true; } else if (k === 'delete' || k === 'backspace') this.m.remove(this.m.sel); else if (k === 'escape') { this.ui.closePopups(); $('#cust').hidden = true; if (T.poly) { T.poly = null; this.ui.polyBar(false); T.overlay(); } else if (this.m.sel.size) this.m.select([]); else T.use('hand'); } else if (k === 'enter' && T.poly) T.endPoly(); else if (k === 'pagedown') V.go(V.current() + 1); else if (k === 'pageup') V.go(V.current() - 1); else if (k === 'home') V.go(0); else if (k === 'end') V.go(1e9);
    else if (k.startsWith('arrow')) { const d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k], s = this.m.selected(); if (s.length) { const n = (e.shiftKey ? 10 : 1), r = -s[0].p.rot * Math.PI / 180, q = [Math.round(Math.cos(r)), Math.round(Math.sin(r))]; this.m.mapAnnots(new Set(this.m.sel), (a) => S.moveBy(a, [1, 0, 0, 1, (d[0] * q[0] - d[1] * q[1]) * n, (d[0] * q[1] + d[1] * q[0]) * n]), 'nudge'); } else V.pan(-d[0] * 80, -d[1] * 80); }
    else { const t = this.set.keys[k]; if (t && !e.altKey) this.pick(t); else ok = false; } if (ok) e.preventDefault();
  }
  onPaste(e) { if (!this.m.doc || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/')); e.preventDefault(); if (f) this.addImage(f); else this.t.paste(); }
  async drop(e) { const it = [...(e.dataTransfer?.items || [])].find((x) => x.kind === 'file'); if (!it) return; const f = it.getAsFile(), hp = it.getAsFileSystemHandle?.(); if (!f) return; if (this.m.doc && f.type.startsWith('image/')) return this.addImage(f); if (!/\.pdf$/i.test(f.name)) return this.ui.toast('PDFファイルを入れてください'); const h = hp ? await hp.catch(() => null) : null; if (this.m.doc) { const r = await this.ui.dialog(raw(f.name), 'このPDFをどうしますか？', [['新しく開く', 'open', 'primary'], ['今の図面に結合', 'merge'], ['やめる', null]], true); if (r === 'merge') return this.merge(f, this.m.pages.at(-1)); if (r !== 'open') return; await this.leave(); } this.openFile(f, h); }
}
const app = new App(); if (location.hostname === 'localhost') window.app = app; app.start();
