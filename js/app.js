// 起動・ファイルの開閉・保存・ページ操作
import { charsOf } from './chars.js';
import { linkStamp } from './stampface.js';
import { Desk } from './desk.js';
import * as H from './history.js';
import { Side } from './split.js';
import { Tabs } from './tabs.js';
import { scrollBar } from './scrollbar.js';
import { refsDialog } from './refs.js';
import { pickHome, pickDialog } from './pick.js';
import { indexer, match, around, norm, touching } from './search.js';
import { voiceDialog } from './voice.js';
import { Co, coDialog } from './co.js';
import { replaceDialog } from './replace.js';
import { room } from './room.js';
import { Tips } from './tips.js';
import { dueOf, pdfOf, remind, startRemind } from './remind.js';
import { withMeans } from './meanpdf.js';
import { plan as warnPlan, withWarn, warnDialog } from './warn.js';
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
import { serialDialog } from './serial.js';
import { memoDialog } from './memolist.js';
import { printDialog, touch as isTouch } from './print.js';
import { inspectDialog } from './inspectui.js';
import { vectorIndex } from './snap.js';
import { Checks, SAMPLE } from './checks.js';
import { tr, raw, use, locale } from './i18n.js';
import { NEWS } from './help.js';
import { PDEF, fileName, layout, ownWords } from './prefs.js';
import { Refer } from './refer.js';
import { LOOK, apply, lookDialog, loadPhoto } from './look.js';
import { gate, relock, letIn } from './lock.js';
import { enter } from './who.js';
import * as Extra from './extra.js';
import { askTo, now as chkNow } from './checkto.js';
const $ = (s) => document.querySelector(s);
const DEF = {
  styles: { pen: { color: '#e02020', width: 1.6, op: 1, press: true }, hl: { color: '#ffe600', width: 14, op: .8 }, eraser: { width: 26, part: false }, text: { color: '#e02020', size: 14, border: false }, callout: { color: '#e02020', size: 14 }, note: { color: '#ffd54a', width: 1 },
    ...Object.fromEntries(['line', 'arrow', 'polyline', 'curve', 'rect', 'ellipse', 'polygon', 'cloud', 'cloudpoly', ...Object.keys(S.PRESET)].map((t) => [t, { color: '#e02020', width: 1.5, op: 1, ...(t === 'arrow' ? { ends: ['none', 'arrow'] } : {}) }])), ...Object.fromEntries([['t-hl', '#ffe600', .6], ['t-ul', '#e02020', 1], ['t-sq', '#e02020', 1], ['t-st', '#e02020', 1], ['link', '#1557d6', 1], ['laser', '#ff2020', 1], ['audio', '#9fd0ff', 1]].map(([t, color, op]) => [t, { color, op, width: 1 }])), stamp: { op: 1 }, cline: { color: '#e02020', width: .7, op: 1, dash: 'dashdot', cen: 'both', over: 3 }, zpic: { color: '#e02020', width: 1.2, op: 1, mag: 3, round: false }, loupe: { mag: 3, dia: 240 }, lap: { mode: 'diff', c1: '#e02020', c2: '#1557d6', op: 1, same: .4, low: .6, tol: .1, step: .5, frame: true, notes: false }, calls: { color: '#e02020', size: 14 }, word: { color: '#e02020', size: 14 }, ck: { color: '#d01818', size: 16, op: 1 }, ...Object.fromEntries(['m-dist', 'm-path', 'm-rect', 'm-area', 'm-angle', 'm-count', 'calib'].map((t) => [t, { color: '#1557d6', width: 1, size: 11, op: 1, unit: 'mm' }])) },
  presets: [{ t: 'pen', s: { color: '#e02020', width: 1.6, op: 1, press: true } }, { t: 'pen', s: { color: '#1557d6', width: 1.6, op: 1, press: true } }, { t: 'hl', s: { color: '#ffe600', width: 14, op: .8 } }],
  ...PDEF, look: LOOK, lang: '', seen: '', finger: 'auto', follow: false, mvTip: 0, rulerTip: 0, cutName: true, wheelZoom: false, snap: false, hold: true, side: 'left', single: false, author: '', stamps: [], dateStamp: ['確認', '{日付}', ''], stamp: { text: '確認済', color: '#d01818' }, tool: 'hand',
  checks: SAMPLE, pal: [], ui: UIDEF, size: 'm', barMin: false, osnap: false, grid: '', keys: { v: 'select', l: 'lasso', p: 'pen', h: 'hl', e: 'eraser', t: 'text', m: 'm-dist', a: 'arrow', r: 'rect', c: 'cloud', n: 'note' } };

import { renew, comeBack } from './renew.js';
import { Updates } from './updates.js';
import { shareDialog as setShare, receive } from './setshare.js';
class App {
  async start() {
    this.canPick = 'showSaveFilePicker' in window; const saved = await DB.kvGet('settings').catch(() => null); this.set = { ...structuredClone(DEF), ...saved }; this.set.styles = { ...structuredClone(DEF.styles), ...saved?.styles }; Object.assign(this.set.styles, this.set.base); this.set.base = {}; this.set.styles.callout = this.set.styles.calls = this.set.styles.text; this.migrate(saved); this.set.lang ||= /^vi/i.test(navigator.language) ? 'vi' : 'ja'; use(this.set.lang); if (saved?.lang) ownWords(this.set); this.paint(); const sl = (l) => { this.set.lang = l; this.saveSet(); }; await enter(this, await gate(sl), sl); letIn(); loadPhoto(this.set.look); this.lib = (await DB.kvGet('library').catch(() => null)) || [];
    $('#editor').hidden = false; $('#editor').style.visibility = 'hidden';
    this.m = new Model(); this.m.who = this.set.author; this.v = new Viewer(this.m, $('#stage')); this.checks = new Checks(this); this.refer = new Refer(this); this.desk = new Desk(this); this.ui = new UI(this); this.t = new Tools(this.m, this.v, this.ui, this.set); this.news = new Updates(this, saved); this.tips = new Tips(this); this.ui.init(); this.ui.langSet(); this.applySet(); $('#editor').hidden = true; $('#editor').style.visibility = '';
    this.side = new Side(this); this.co = new Co(this); scrollBar(this.ui, this.v, $('#stage'), () => this.t.stopInertia()); this.tabs = new Tabs(this); await this.tabs.init(); this.m.addEventListener('change', () => { this.touched = true; H.track(this); this.m.doc.updated = Date.now(); this.autosave(); });
    $('#moreb').onclick = (e) => { const o = $('#home').classList.toggle('more'); e.currentTarget.setAttribute('aria-expanded', String(o)); }; $('#allb').onclick = () => { $('#home').classList.add('all'); };
    $('#renew').onclick = () => renew(this); $('#open').onclick = () => this.pickPdf(); $('#blank').onclick = () => this.newBlank(); $('#refsb').onclick = () => this.refs(); $('#cob').onclick = () => coDialog(this); $('#pickb').onclick = () => pickHome(this); $('#voiceb').onclick = () => voiceDialog(this); $('#lists').onclick = () => this.checks.managerDialog(); $('#howto').onclick = () => this.ui.guide('help'); $('#diffb').onclick = () => this.ui.guide('diff'); $('#relock').onclick = relock; $('#design').onclick = () => lookDialog(this); $('#syncb').onclick = () => setShare(this);
    for (const t of ['pagehide', 'visibilitychange']) addEventListener(t, () => { if (t === 'pagehide' || document.visibilityState === 'hidden') { this.t.closeEditor(); this.flush(); } }, true);
    addEventListener('keydown', (e) => this.key(e)); addEventListener('keyup', (e) => { if (e.key === ' ') this.t.space = false; }); addEventListener('paste', (e) => this.onPaste(e)); addEventListener('blur', () => { this.t.space = false; });
    addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); this.drop(e); });
    window.launchQueue?.setConsumer(async (p) => { const l = []; for (const h of p.files || []) l.push([await h.getFile(), h]); if (l.length) this.openFiles(l); });
    startRemind(this); const net = () => { $('#net').hidden = navigator.onLine; }; net(); addEventListener('online', () => { net(); this.news.check(); }); addEventListener('offline', net); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.news.check(); });
    navigator.storage?.persist?.().catch(() => {}); await this.recent();
    if (this.news.moved) { if (saved) this.ui.toast(`アプリが新しくなりました(版 ${NEWS[0].v})`, '更新内容を見る', () => this.news.open()); this.saveSet(); }
    if ('serviceWorker' in navigator && !new URLSearchParams(location.search).has('nosw')) { if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => this.ui.toast('アプリの新しい版が届きました', '今すぐ切り替える', async () => { if (this.m.doc) await this.leave(); location.reload(); }), { once: true }); navigator.serviceWorker.register('sw.js').then((r) => { let t = Date.now(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - t > 36e5) { t = Date.now(); r.update().catch(() => {}); } }); }).catch((e) => console.warn('オフライン準備に失敗', e)); }
    Extra.show(this); await this.desk.init(); await comeBack(this);
    document.documentElement.dataset.ready = 1;
  }
  migrate(saved) { // 以前の版の設定を引き継ぐ
    const s = this.set; linkStamp(s); for (const p of s.presets) p.id ||= S.uid(); if (saved && !saved.ui) { s.ui = structuredClone(UIDEF); if (saved.side === 'right') s.ui.d.rail = 'right'; } for (const st of Object.values(s.styles)) if (st.arrow) { st.ends = S.endsOf(st); delete st.arrow; } s.layout ||= defLayout(s.presets);
    if (!s.adds) { s.adds = 1; if (saved && !s.layout.includes('refer')) { const i = s.layout.indexOf('g:measure'); s.layout.splice(i < 0 ? s.layout.length : i, 0, 'refer'); } }
    if (s.adds < 3) { s.adds = 3; const i = s.layout.indexOf('chara'); if (i >= 0) s.layout.splice(i, 1, ...(s.layout.includes('stamp') ? [] : ['stamp'])); } // キャラクターは「スタンプ」の中へ
  }
  design() { return lookDialog(this); }
  shareSet() { return setShare(this); }
  paint(l = this.set.look) { apply(l); }
  file(tail = '') { return fileName(this.set, this.m.doc.name, tail) + '.pdf'; }
  applySet() { layout(this.set); this.ui.bars.apply(); this.v.grid = this.set.grid; this.v.single = this.set.single; this.v.resize(); }
  saveSet() { clearTimeout(this.sst); this.sst = setTimeout(() => DB.kvSet('settings', structuredClone(this.set)).catch(() => {}), 300); }
  async recent() { room().then(() => this.tips.size()); this.news.check(); try { const l = await DB.listDocs(); this.tabs.check(new Set(l.map((d) => d.id))); this.ui.recent(l.filter((d) => !d.ref)); } catch (e) { console.error(e); this.ui.toast('この端末への保存が使えません(プライベートブラウズの可能性)'); this.ui.recent([]); } }
  // ---- 開く ----
  choose(input) { const own = !input.isConnected; if (own) { input.hidden = true; document.body.append(input); } return new Promise((ok) => { input.value = ''; const end = () => { if (own) input.remove(); ok(input.files[0]); }; input.onchange = end; input.oncancel = end; input.click(); }); } // 画面に無いままだと、選んでも知らせが来ない端末がある
  async getPdf() { if (window.showOpenFilePicker) { try { const [h] = await showOpenFilePicker({ types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }] }); return [await h.getFile(), h]; } catch (e) { if (e.name === 'AbortError') return null; } } const f = await this.choose($('#file')); return f ? [f] : null; }
  async getPdfs() { // いくつでも選べる
    if (window.showOpenFilePicker) { try { const l = []; for (const h of await showOpenFilePicker({ multiple: true, types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }] })) l.push([await h.getFile(), h]); return l; } catch (e) { if (e.name === 'AbortError') return []; } }
    const i = $('#file'); i.multiple = true; try { await this.choose(i); return [...i.files].map((f) => [f]); } finally { i.multiple = false; }
  }
  async pickPdf() { const l = await this.getPdfs(); if (l.length) await this.openFiles(l); }
  async openFiles(l) { // 2つ以上はまとめて読み込み、タブに並べてから最初の1つを開く
    if (l.length === 1) return this.openFile(...l[0]); let first = null, n = 0, old = 0; const bad = [];
    for (const [f, h] of l) { let src = null; try {
      await this.ui.busy(`図面を読み込んでいます ${++n} / ${l.length}`); const s = await this.tabs.same(f, h); if (s) { first ||= s; continue; } const o = await this.again(f); if (o) { if (!this.tabs.find(o.d.id)) { this.tabs.add(o.d); old++; } first ||= o.d.id; continue; } const { doc, by } = await this.makeDoc(f, h); src = doc.sources[0]; await this.v.load(src, by[src]); const c = await this.v.thumb(doc.pages[0], 320, false).catch(() => null); if (c) { doc.thumb = c.toDataURL('image/jpeg', .7); c.width = c.height = 0; }
      try { await DB.putDoc(doc); } catch (e) { if (e.name !== 'DataCloneError') throw e; doc.handle = null; await DB.putDoc(doc); } this.tabs.add(doc); first ||= doc.id; } catch (e) { console.error(e); bad.push(f.name); }
      if (src) { this.v.docs[src]?.loadingTask?.destroy(); delete this.v.docs[src]; } }
    this.ui.busy(''); if (first) await this.tabs.go(first); if (!this.m.doc) await this.recent(); if (old) this.ui.toast(`前に開いた図面は、続きから開きました(${old}件)`); if (bad.length) await this.ui.dialog('開けなかったPDFがあります', [raw(bad.join('\n')), '1つだけ選んで開くと、理由が出ます。'], [['閉じる', true, 'primary']]);
  }
  fail(e) { console.error(e); this.ui.busy(''); const t = e.code === 'encrypted' ? 'このPDFはパスワードや編集制限で保護されています。発行元で保護を外したPDFを開いてください。' : e.name === 'QuotaExceededError' ? '端末の空き容量が足りません。不要な図面を一覧から削除してください。' : e.code === 'broken' ? 'PDFとして読み取れませんでした。ファイルが壊れているか、PDFではない可能性があります。' : 'エラー: ' + (e.message || e); return this.ui.dialog('開けませんでした', t, [['閉じる', true, 'primary']]); }
  async openFile(file, handle) {
    try { const s = await this.tabs.same(file, handle); if (s) { await this.tabs.go(s); return this.ui.toast('すでに開いているので、そのタブに切り替えました'); }
      const o = await this.again(file); if (o) { const r = o.same ? 'go' : await this.ui.dialog('この図面の続きがあります', [`前に開いた「${o.d.name}」が、この端末に残っています。`, '「続きから開く」を押すと、前の書き込みの続きから始められます。「新しく開く」を押すと、同じ図面がもう1つ増えます。'], [['やめる', null], ['新しく開く', 'new'], ['続きから開く', 'go', 'primary']]); if (!r) return; if (r === 'go') { await this.tabs.go(o.d.id); if (o.same) this.ui.toast('「最近の図面」にある同じ図面を開きました'); return; } }
      await this.ui.busy('図面を読み込んでいます'); const { doc, by } = await this.makeDoc(file, handle); await this.show(doc, by); await this.flush(true); } catch (e) { await this.giveUp(e); }
  }
  async again(f) { // 同じPDFを前に開いていれば、その図面。same: PDFと同じ中身のまま(書き足していない)なので、聞かずに開いてよい
    const n = f.name.replace(/\.pdf$/i, ''), d = (await DB.listDocs().catch(() => [])).find((x) => !x.ref && x.stamp && x.stamp === f.lastModified && (x.file || x.name) === n && (x.bytes == null || x.bytes === f.size)); return d ? { d, same: (d.updated || 0) <= (d.sv || 0) } : null;
  }
  async makeDoc(file, handle, ref) { // PDF → この端末の中の図面
      const bytes = new Uint8Array(await file.arrayBuffer()), src = S.uid(), r = await IO.importPdf(bytes, src); await DB.putFile(src, r.bytes);
      const at = Date.now(), name = file.name.replace(/\.pdf$/i, ''), doc = { id: S.uid(), name, sources: [src], pages: r.pages, assets: r.assets, foreign: r.foreign, chk: r.chk, handle: handle || null, stamp: file.lastModified, file: name, bytes: file.size, sv: at, updated: at, exported: at, clean: true }, by = { [src]: r.bytes }; if (!ref) await this.checks.auto(doc, by); return { doc, by };
  }
  async newBlank() { const doc = { id: S.uid(), name: tr('白紙') + ' ' + new Date().toLocaleDateString('ja-JP').replace(/\//g, '-'), sources: [], pages: [blankPage(1190.55, 841.89)], assets: {}, foreign: 0, handle: null, updated: Date.now(), exported: 0 }; await this.show(doc, {}); await this.flush(true); }
  async giveUp(e) { if (!this.m.doc || this.half) await this.leave(); return this.fail(e); } // 開けなかったとき: 前の図面が無事ならそのまま残す
  async openStored(id, page, soft) { try { await this.flush(); await this.ui.busy('図面を開いています', soft); const doc = await DB.getDoc(id), b = {}; if (!doc) { this.tabs.drop(id); this.tabs.save(); throw new Error('保存データが見つかりません'); } const k = this.m.doc?.id === id ? null : this.tabs.take(doc); for (const s of new Set(doc.pages.map((p) => p.src).filter(Boolean))) { b[s] = await DB.getFile(s); if (!b[s]) throw new Error('保存データが見つかりません'); } if (k) for (const s of new Set([...k.undoS, ...k.redoS].flatMap((u) => u.pages.map((p) => p.src)))) if (s && !b[s] && !(b[s] = await DB.getFile(s))) { delete b[s]; k.undoS = []; k.redoS = []; break; } await this.show(doc, b, k); if (page) { const i = doc.pages.findIndex((p) => p.id === page); if (i >= 0) { this.v.go(i); this.v.fit(i); } } } catch (e) { await this.giveUp(e); } }
  async park() { // 表示中の図面を保存して、履歴と見ていた場所をタブに預ける
    this.t.closeEditor(); const at = this.tabs.view(), d = this.m.doc; this.side.close(); this.pending = true; await this.flush(this.touched || !d.thumb); await this.co.close(); this.tabs.keep(at); this.t.shot.clear(); this.t.fmt.bulk.rest(); this.t.aud.clear(); this.t.lap.park(); this.m.clear();
  }
  async show(doc, bytes, k) { // k: 預けてあった履歴と場所
    if (this.m.doc && this.m.doc.id !== doc.id) await this.park(); this.half = true; this.side.close();
    this.v.reset(); for (const s in bytes) await this.v.load(s, bytes[s]); this.texts = new Map(); this.snaps = new Map(); this.links = new Map(); this.olc = null; $('#home').hidden = true; this.tips.shut(true); $('#editor').hidden = false; this.v.resize(); this.m.open(doc); this.v.layout(); this.ui.closePanel(); this.ui.q = ''; this.ui.psel.clear(); this.t.countId = null; this.ui.bars.apply(); this.t.use('hand'); this.v.fit(0); if (doc.view) { Object.assign(this.v.v, { z: doc.view.z }); this.v.cur = Math.min(doc.view.p, doc.pages.length - 1); if (this.v.single) { this.v.layout(); this.v.fit(this.v.cur); } else this.v.fit(this.v.cur); }
    this.half = false; if (k) this.tabs.back(k); this.tabs.kept.delete(doc.id); this.tabs.add(doc);
    this.ui.status(); this.ui.busy(''); this.later = k?.later || 0; remind(this); H.start(this); if (k?.last) { this.last = { ...k.last, pages: doc.pages }; this.snapAt = k.snapAt; } if (k?.doc) { this.pending = true; this.flush(); } this.co.open(); this.t.lap.resume(!!k); this.offer();
  }
  async leave() { this.t.closeEditor(); const at = this.tabs.view(); this.side.close(); if (this.m.doc) await this.flush(true); await this.co.close(); if (!this.half) this.tabs.keep(at, true); this.half = false; this.t.shot.clear(); this.t.fmt.bulk.rest(); this.t.aud.clear(); this.t.lap.park(true); this.m.clear(); remind(this); this.v.reset(); $('#editor').hidden = true; $('#home').hidden = false; this.ui.busy(''); await this.recent(); }
  home() { return this.leave(); }
  async removeDoc(d) { // まだPDFに無い書き込みがあるときは、先に知らせて、保存へ進めるようにする
    const s = pdfOf(d), r = s === 'no' ? await this.ui.dialog('まだPDFに保存していません', `「${d.name}」には、まだPDFに保存していない内容があります。このまま削除すると、元に戻せません。`, [['やめる', null], ['保存せずに削除', 'del', 'danger'], ['開いて保存する', 'save', 'primary']]) : await this.ui.confirm('一覧から削除', [`「${d.name}」の、この端末内の書き込みデータを削除します。元に戻せません。\n元のPDFファイルや、書き出したPDFは消えません。`, ...(s === 'sent' ? ['PDFは「共有」で渡しました。届いたPDFが開けるか、先に確かめてください。'] : [])], '削除する', true) ? 'del' : null;
    if (r === 'del') { await DB.delDoc(d); await this.recent(); } else if (r === 'save') { await this.openStored(d.id); if (this.m.doc?.id === d.id) this.ui.toast('「保存」を押すと、PDFに残ります', '保存', () => this.save()); }
  }
  async rename() { const n = await this.ui.ask('図面の名前', this.m.doc.name); if (n?.trim()) { this.m.doc.name = n.trim().replace(/[\\/:*?"<>|]/g, '_'); this.autosave(); this.ui.status(); } }
  edited() { const d = this.m.doc; return !d.clean || this.m.undoS.length > 0; }
  // ---- 自動保存 ----
  autosave() { const d = this.m.doc; d.due = dueOf(d) || Date.now(); d.clean = false; this.pending = true; clearTimeout(this.as); this.as = setTimeout(() => this.flush(), 700); }
  flush(force) { clearTimeout(this.as); const d = this.m.doc; if (!d || (!this.pending && !force)) return Promise.resolve(); this.pending = false; const rec = { ...d, view: { z: this.v.v.z, p: this.v.current() } }; return (this.saving = (this.saving || Promise.resolve()).then(async () => { try { await DB.putDoc(rec); } catch (e) { if (e.name === 'DataCloneError') { rec.handle = null; await DB.putDoc(rec); } else throw e; } if (this.m.doc === d && (force || !d.thumb)) { const c = await this.v.thumb(d.pages.find((p) => p.src && !p.annots.some((a) => a.type === 'check')) || d.pages[0], 320).catch(() => null); if (c && this.m.doc === d) { d.thumb = c.toDataURL('image/jpeg', .7); await DB.putDoc({ ...rec, thumb: d.thumb }); } } }).catch((e) => { console.error(e); this.pending = true; this.ui.toast('端末内に保存できません。PDFとして保存してください', '保存', () => this.save()); })); }
  // ---- 書き出し ----
  async build({ pages, flat, issue, print, all, warn } = {}) {
    this.t.endPoly(); this.t.closeEditor(); const has = (l) => l.some((p) => p.annots.some((a) => a.redact)), ids = pages?.map((p) => p.id);
    if (has(pages || this.m.pages)) { if (!await this.ui.confirm('墨消しを確定します', '黒く塗った範囲の下にある図面・文字を完全に消します。該当ページは画像に置き換わるため、そのページの文字検索はできなくなります。\nこの端末の中には元の図面が残ります。渡すときは、ここで作るPDFを使ってください。', '確定して作成', true)) { const e = new Error('中止しました'); e.name = 'AbortError'; throw e; } await this.redact(); }
    await this.ui.busy('PDFを作成しています'); try { const cut = (d) => (ids ? { ...d, pages: d.pages.filter((p) => ids.includes(p.id)) } : d), M = all ? this.co.merged() : this.m.doc, W = warnPlan(this, { issue, warn }, cut(M).pages), d = issue ? await makeIssue(this, issue, W?.n) : M, fl = issue ? issue.flat : flat, D = await withWarn(this, await withMeans(this, cut(d), fl), W, !fl && !issue); return await IO.exportPdf(D, (s) => DB.getFile(s), this.set.author, issue ? issue.flat : flat, { ...(issue ? { dim: issue.dim, dropForeign: !issue.foreign } : {}), burnForeign: print }); } finally { this.ui.busy(''); } }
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
  async give(f, title, text, more = []) { const can = navigator.canShare?.({ files: [f] }), dl = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return 'ok'; }, touch = isTouch();
    const put = async () => { // 保存する場所(OneDriveなどのフォルダ)を選んで直接書く。書けたことを確かめてから知らせる
      const ext = f.name.slice(f.name.lastIndexOf('.')); let h; try { h = await showSaveFilePicker({ suggestedName: f.name, types: [{ description: ext.slice(1).toUpperCase(), accept: { [f.type || 'application/octet-stream']: [ext] } }] }); } catch (e) { if (e.name === 'AbortError') return false; console.warn(e); return dl(); }
      try { const w = await h.createWritable(); await w.write(f); await w.close(); if ((await h.getFile()).size !== f.size) throw new Error('size'); setTimeout(() => this.ui.toast(`「${h.name}」を保存しました`)); return 'ok'; } catch (e) { console.error(e); await this.ui.dialog('保存できませんでした', 'この場所には書き込めませんでした。別のフォルダを選ぶか、「ダウンロード」で保存してから、OneDriveのフォルダへ移してください。', [['閉じる', true, 'primary']]); return false; }
    };
    const pick = this.canPick && !touch, tip = pick ? 'OneDriveやBoxに入れるときは「保存する場所を選ぶ」を押し、左の一覧からOneDriveなどのフォルダを選びます。' : can && touch ? 'OneDriveを選んでも入らないときは、「ファイルに保存」で「このiPhone内」か「このiPad内」に保存し、OneDriveのアプリの「＋」→「アップロード」で入れてください。' : '';
    return this.ui.dialog(title, [text, ...(tip ? [this.ui.kit.el('p', { className: 'hint' }, tip)] : [])], [...(pick ? [['保存する場所を選ぶ', put, 'primary']] : []), ...(can && !pick ? [['共有・ファイルに保存', async () => { try { await navigator.share({ files: [f] }); return 'sent'; } catch (e) { return e.name === 'AbortError' ? false : dl(); } }, 'primary']] : []), ['LINE WORKSに送る', () => this.lineWorks(f, dl, can && touch)], ['ダウンロード', dl, can || pick ? '' : 'primary'], ...more, ['閉じる', null]], true); }
  async lineWorks(f, dl, sheet) { // トークへ直接ファイルを入れる窓口は無いので、送る所まで案内する。共有の画面は、失敗しても知らせが来ない
    const { el } = this.ui.kit, steps = (l) => el('ol', { className: 'lws' }, ...l.map((t) => el('li', {}, t)));
    if (sheet) { try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== 'AbortError') console.warn(e); }
      return await this.ui.dialog('LINE WORKSに届きましたか', ['共有の画面にLINE WORKSが出ないとき、選んでも消えてしまうときは、この順で送れます。', steps(['「戻る」を押し、「共有・ファイルに保存」→「ファイルに保存」で、この端末の中に保存する', 'LINE WORKSのトークを開き、入力欄の横の絵を押して「ファイル」を選ぶ', '保存したファイルを選び、「送信」を押す'])], [['戻る', null], ['届きました', 'ok', 'primary']]) === 'ok' ? 'sent' : false; }
    dl(); return await this.ui.dialog('LINE WORKSに送る', [raw(f.name), steps(['ファイルをダウンロードしました', 'LINE WORKSで、送りたいトークを開く', 'ダウンロードしたファイルを、トークの上へドラッグする(クリップの絵→「ローカルPC」でも選べます)'])], [['戻る', null], ['ブラウザでLINE WORKSを開く', () => { window.open('https://talk.worksmobile.com/', '_blank', 'noopener,noreferrer'); return false; }], ['送りました', 'ok', 'primary']], true) === 'ok' ? 'sent' : false;
  }
  async print(o = {}) { return printDialog(this, o); }
  // ---- 図面の線・文字・リンク ----
  snapIndex(p) { if (!p.src) return null; const k = p.src + '/' + p.idx, x = this.snaps.get(k); if (x) return x.segs ? x : null; this.prepSnap(p); return null; }
  async prepSnap(p = this.m.pages?.[this.v.current()]) { if (!p?.src) return; const k = p.src + '/' + p.idx, S1 = this.snaps; if (S1.has(k)) return; S1.set(k, {}); try { S1.set(k, await vectorIndex(await this.v.docs[p.src].getPage(p.idx + 1), G.inv(pageMatrix(p)))); } catch (e) { console.warn('吸着の準備に失敗', e); } }
  async chars(p) {
    if (!p.src) return []; const k = 'c' + p.src + '/' + p.idx; if (this.texts.has(k)) return this.texts.get(k); const o = await charsOf(await this.v.docs[p.src].getPage(p.idx + 1), G.inv(pageMatrix(p))); this.texts.set(k, o); return o;
  }
  async openUrl(u) { if (!safeUrl(u)) return this.ui.toast('このリンクは開けません'); if (await this.ui.confirm('リンクを開く', u, '開く')) window.open(u, '_blank', 'noopener,noreferrer'); }
  follow(a) { if (a.to) { const i = this.m.pages.findIndex((p) => p.id === a.to); if (i < 0) this.ui.toast('リンク先のページがありません'); else this.v.go(i); } else this.openUrl(a.url); }
  async dest(src, d) { const D = this.v.docs[src]; if (typeof d === 'string') d = await D.getDestination(d); if (!Array.isArray(d)) return -1; const n = typeof d[0] === 'number' ? d[0] : await D.getPageIndex(d[0]); return this.m.pages.findIndex((p) => p.src === src && p.idx === n); }
  async pdfLink(p, q) { if (!p.src) return; try { const k = p.src + '/' + p.idx; let l = this.links.get(k); if (!l) { l = (await (await this.v.docs[p.src].getPage(p.idx + 1)).getAnnotations()).filter((a) => a.subtype === 'Link'); this.links.set(k, l); } const [x, y] = G.apply(pageMatrix(p), q), a = l.find((z) => x >= z.rect[0] && x <= z.rect[2] && y >= z.rect[1] && y <= z.rect[3]); if (!a) return; if (a.url) return this.openUrl(a.url); const i = await this.dest(p.src, a.dest); if (i >= 0) this.v.go(i); } catch (e) { console.warn(e); } }
  async outline() { if (this.olc) return this.olc; const o = []; for (const s of new Set(this.m.pages.map((p) => p.src).filter(Boolean))) { const walk = async (l, d) => { for (const x of l || []) { if (o.length > 1000) return; const i = x.dest ? await this.dest(s, x.dest).catch(() => -1) : -1; if (i >= 0) o.push({ t: x.title, i, d }); await walk(x.items, Math.min(5, d + 1)); } }; await walk(await this.v.docs[s].getOutline(), 0); } return o; }
  done(at, sent) { const d = this.m.doc; d.exported = at; d.clean = true; d.due = 0; d.sent = !!sent; this.later = 0; remind(this); this.flush(true); this.ui.status(); this.ui.toast(sent ? 'PDFを渡しました。届いたか、送り先で確かめてください' : 'PDFを保存しました', '印刷する', () => this.print(), [chkNow(this), '変える', () => this.checkTo()]); }
  async checkTo() { if (await askTo(this, true)) return this.save(false, true); } // だれのチェックか・状態を選び直して、保存し直す
  async save(as, asked) { // asked: だれのチェックかを、もう選んである
    const d = this.m.doc; if (!this.canPick) return this.shareDialog({ asked }); if (!asked && !await askTo(this)) return; try {
      let h = as ? null : d.handle; if (h) {
        if ((await h.queryPermission?.({ mode: 'readwrite' })) !== 'granted' && (await h.requestPermission({ mode: 'readwrite' })) !== 'granted') h = null; else {
          const f = await h.getFile().catch(() => null); if (!f) h = null; else if (d.stamp && f.lastModified !== d.stamp) { const r = await this.ui.dialog('元のファイルが変わっています', '開いた後に、別の端末やソフトで更新された可能性があります。上書きすると、その内容は失われます。', [['別名で保存', 'as', 'primary'], ['上書きする', 'ow', 'danger'], ['やめる', null]]); if (!r) return; if (r === 'as') h = null; } else if (!d.owOk) { const r = await this.ui.dialog('保存方法', `書き込みを「${f.name}」に保存します。`, [['元のファイルに上書き', 'ow', 'primary'], ['別名で保存', 'as']], true); if (!r) return; if (r === 'as') h = null; } } }
      if (!h) h = await showSaveFilePicker({ suggestedName: this.file(d.handle && !this.set.fname ? tr('_書込') : ''), types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }] });
      const at = Date.now(), b = await this.build(), w = await h.createWritable(); await w.write(b); await w.close(); const g = await h.getFile(); Object.assign(d, { handle: h, stamp: g.lastModified, file: g.name.replace(/\.pdf$/i, ''), bytes: g.size, sv: at, owOk: true }); this.done(at);
    } catch (e) { if (e.name === 'AbortError') return; console.error(e); this.ui.dialog('保存できませんでした', (e.message || String(e)) + '\nファイルを他のソフトで開いている場合は閉じてください。書き込みはこの端末内に残っています。', [['閉じる', true, 'primary']]); }
  }
  collab() { return coDialog(this); }
  refs() { return refsDialog(this); }
  history() { return H.historyDialog(this); }
  async replace() { if (this.m.doc.co && !this.co.hold) return this.ui.dialog('共同作業中は差し替えられません', '図面が新しい版になったら、全員分を1つのPDFにしてから共同作業をやめ、新しい版で始めてください。', [['閉じる', null, 'primary']]); const r = await this.getPdf(); if (r) await replaceDialog(this, ...r); }
  inspect() { return inspectDialog(this); }
  pickup() { return pickDialog(this); }
  serial(nums) { return serialDialog(this, nums); }
  async issue(nums) { const o = await issueDialog(this, COLOR_NAMES, nums); if (o) await this.shareDialog({ issue: o }); }
  async warn() { if (await warnDialog(this, COLOR_NAMES) === 'make') await this.shareDialog({ warn: true, flat: true, tail: tr('_注意書き付き') }); }
  async memoList() { const o = await memoDialog(this, COLOR_NAMES); if (o) await this.shareDialog({ issue: o }); }
  async crop(p, s, x0, y0, w, h, V = this.v) { // ページの一部(表示座標)を書き込みごと画像にする
    let c; if (p.src) c = await V.renderTo(p, s, x0, y0, w, h); else { c = document.createElement('canvas'); c.width = w * s; c.height = h * s; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
    const x = c.getContext('2d'); x.setTransform(...G.mul([s, 0, 0, s, -x0 * s, -y0 * s], G.rotMat(p.rot, p.w, p.h))); if (!p.src && p.bg) S.paint(x, S.gridPrims(p.bg, p.w, p.h)); for (const a of p.annots) S.paint(x, S.shape(a, p.mmpp).prims, (i) => V.image(i)); return c;
  }
  async shareDialog(o = {}) {
    const sub = o.pages || o.flat || o.issue || o.all; if (!sub && !o.asked && !await askTo(this)) return;
    try { const at = Date.now(), b = await this.build(o), f = new File([b], this.file(o.tail ? o.tail : o.issue ? tr('_出図') : o.all ? tr('_全員分') : o.pages ? tr('_抜粋') : o.flat ? tr('_焼込') : ''), { type: 'application/pdf' }), r = await this.give(f, 'PDFができました', raw(`${f.name}(${(b.length / 1048576).toFixed(1)}MB)`), [['印刷する', 'print']]); if (r === 'print') return this.print(o); if ((r === 'ok' || r === 'sent') && !sub) this.done(at, r === 'sent');
    } catch (e) { if (e.name === 'AbortError') return; console.error(e); this.ui.dialog('書き出せませんでした', e.message || String(e), [['閉じる', true, 'primary']]); }
  }
  async convert(ok) { // ok: 確認済み。変換できたら true
    if (!ok && !await this.ui.confirm('ほかのアプリの書き込みを直せるようにする', '線・図形・手書き・文字を、このアプリの書き込みに読み替えます。読み替えられない物は、動かせる絵になります。見た目が少し変わることがあります。元のPDFファイルは変わりません。前の状態には「途中の状態」から戻せます。', '直せるようにする')) return;
    try { await this.ui.busy('変換しています'); const d = this.m.doc, map = {}, by = {}; let n = 0, fo = 0; const used = [...new Set(d.pages.map((p) => p.src).filter(Boolean))]; for (const s of used) { const id = S.uid(), r = await IO.importPdf(await DB.getFile(s), id, (b) => this.v.pictures(b)); map[s] = { id, pages: r.pages }; by[id] = r.bytes; n += r.converted; fo += r.foreign; await DB.putFile(id, r.bytes); Object.assign(d.assets, r.assets); }
      const pages = d.pages.map((p) => { if (!p.src) return p; const q = map[p.src]; return { ...p, src: q.id, annots: [...S && this.m.clone(q.pages[p.idx].annots), ...p.annots] }; }), old = d.sources, doc = { ...d, pages, sources: Object.values(map).map((x) => x.id), foreign: fo, fask: true, clean: false, updated: Date.now() }; await H.snap(this, 'before', { label: tr('変換する前') }); doc.sources = [...doc.sources, ...old]; await this.show(doc, by); await this.flush(true); this.ui.toast(fo ? `${n}件を直せるようにしました(${fo}件は表示のみ)` : `${n}件を直せるようにしました`, '選んで直す', () => this.t.use('select')); return true;
    } catch (e) { this.fail(e); }
  }
  async offer() { // 開いたとき: ほかのアプリの書き込みがあれば、直せるようにするか聞く
    const d = this.m.doc, k = this.set.conv; if (!d?.foreign || d.fask || d.co || k === 'no') return; if (k === 'auto') return this.convert(true); const { el } = this.ui.kit, ck = el('input', { type: 'checkbox' });
    const r = await this.ui.dialog('ほかのアプリの書き込みがあります', [`ほかのPDFアプリで書いた物が${d.foreign}件あります。このアプリで選んで、動かす・消す・色を変えるなどができるようにしますか?`, '元のPDFファイルは変わりません。見た目が少し変わることがあります。', el('label', { className: 'ck' }, ck, '次からは聞かずに直せるようにする')], [['今はそのまま', null], ['直せるようにする', 'ok', 'primary']]); if (this.m.doc !== d) return;
    if (r !== 'ok') { d.fask = true; this.pending = true; this.flush(); return; } if (ck.checked) { this.set.conv = 'auto'; this.saveSet(); } return this.convert(true);
  }
  async foreignAt(p, q) { // 押した所に、ほかのアプリの書き込みがあるか(紙いっぱいの枠は除く)
    if (!p?.src || !this.m.doc?.foreign) return false; const k = 'f' + p.src + '/' + p.idx; let l = this.links.get(k); if (!l) { const no = ['Link', 'Widget', 'Popup']; l = (await (await this.v.docs[p.src].getPage(p.idx + 1)).getAnnotations()).filter((a) => !no.includes(a.subtype)).map((a) => a.rect).filter((r) => (r[2] - r[0]) * (r[3] - r[1]) < p.w * p.h * .5); this.links.set(k, l); }
    const [x, y] = G.apply(pageMatrix(p), q); return l.some((r) => x >= r[0] - 3 && x <= r[2] + 3 && y >= r[1] - 3 && y <= r[3] + 3);
  }
  tapForeign(p, q) { this.foreignAt(p, q).then((y) => { if (y) this.ui.toast('ほかのアプリの書き込みです', '直せるようにする', () => this.convert(true)); }).catch(() => {}); }
  // ---- 操作 ----
  undo() { this.t.closeEditor(); if (this.t.poly) { this.t.poly.pts.pop(); if (!this.t.poly.pts.length) { this.t.poly = null; this.ui.polyBar(false); } this.t.overlay(); return; } this.m.undo(); this.ui.status(); }
  redo() { this.m.redo(); this.ui.status(); }
  pick(t) { if (t === 'stamp' && this.t.tool === 'stamp') return this.ui.tset.toggle(); if (t === 'fmt') return this.t.fmt.start(); if (t === 'lap') return this.t.lap.start(); if (t === 'm-count') this.t.countId = null; this.t.use(t); if (this.t.slide && this.set.mvTip < 5) { this.set.mvTip++; this.saveSet(); this.ui.toast('今は「移動」です。書くときは「書く」を押します', '書く', () => this.t.write(true)); this.ui.hint = t; } if (['m-dist', 'm-path', 'm-area', 'm-rect'].includes(t)) { const p = this.m.pages[this.v.current()]; if (!p.mmpp) this.ui.toast('縮尺が未設定です', '縮尺を設定', () => this.ui.scale()); this.ui.hint = t; } }
  setScale(p, mmpp, all) { this.m.commit(this.m.pages.map((q) => (all || q.id === p.id ? { ...q, mmpp } : q))); this.ui.toast(`縮尺を ${this.ui.ratio(mmpp)} にしました`); this.ui.bar(); }
  async pickImage() { const f = await this.choose($('#img')); if (f) this.addImage(f); }
  async addImage(file) {
    try { const u = URL.createObjectURL(file), im = new Image(); im.src = u; await im.decode(); const k = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); const x = c.getContext('2d'); const png = /png|svg|gif|webp/.test(file.type); if (!png) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); const id = S.uid(); this.m.doc.assets[id] = c.toDataURL(png ? 'image/png' : 'image/jpeg', .88);
      const p = this.m.pages[this.v.current()], z = this.v.v.z, s = Math.min(this.v.W * .45 / z / c.width, this.v.H * .45 / z / c.height, p.w * .8 / c.width); this.t.insert([{ type: 'image', id: 'x', x: 0, y: 0, w: c.width * s, h: c.height * s, width: 1, op: 1, angle: 0, asset: id }]);
    } catch { this.ui.toast('この画像は読み込めませんでした'); }
  }
  async addLib(list) { const name = await this.ui.ask('登録する名前', list[0].text?.slice(0, 20) || tr(S.LABEL[list[0].type])); if (name == null) return; const assets = {}; for (const a of list) if (a.asset) assets[a.asset] = this.m.doc.assets[a.asset]; await this.pushLib({ kind: 'item', name: name || tr('書き込み'), annots: list, assets }); this.ui.toast('登録しました', '開く', () => this.ui.libPanel('sign')); }
  async pushLib(x) { this.lib.push({ id: S.uid(), ...x }); await DB.kvSet('library', this.lib); this.ui.panel(); }
  async delLib(x) { if (!await this.ui.confirm('登録から削除', `「${x.name}」を登録から削除します。図面に置いた分は残ります。`, '削除する', true)) return; this.lib = this.lib.filter((y) => y !== x); await DB.kvSet('library', this.lib); this.ui.panel(true); }
  useLib(x) { const map = {}; for (const i in x.assets) { map[i] = S.uid(); this.m.doc.assets[map[i]] = x.assets[i]; } this.t.insert(x.annots.map((a) => (a.asset ? { ...a, asset: map[a.asset] } : a))); }
  // ---- ページ操作 ----
  rotatePages(l, d = 90) { const s = new Set(l.map((p) => p.id)); this.m.commit(this.m.pages.map((p) => (s.has(p.id) ? { ...p, rot: (p.rot + d) % 360 } : p))); this.v.fit(); if (s.size > 1) this.ui.toast(`${s.size}ページを回転しました`, '元に戻す', () => this.undo()); }
  async deletePages(l) { const s = new Set(l.map((p) => p.id)); if (s.size >= this.m.pages.length) return this.ui.toast('すべてのページは削除できません'); this.m.commit(this.m.pages.filter((p) => !s.has(p.id))); this.v.clampView(); this.v.changed(); this.ui.toast(`${s.size}ページを削除しました`, '元に戻す', () => this.undo()); }
  shiftPages(l, d) { const s = new Set(l.map((p) => p.id)), a = [...this.m.pages], idx = a.map((p, i) => i).filter((i) => s.has(a[i].id)); if (d > 0) idx.reverse(); for (const i of idx) { const j = i + d; if (a[j] && !s.has(a[j].id)) [a[i], a[j]] = [a[j], a[i]]; } if (a.some((p, i) => p !== this.m.pages[i])) this.m.commit(a); }
  movePages(l, before) { const s = new Set(l.map((p) => p.id)); if (s.has(before.id)) return; const r = this.m.pages.filter((p) => !s.has(p.id)); const from = this.m.pages.indexOf(l[0]), to = this.m.pages.indexOf(before), i = r.indexOf(before) + (from < to ? 1 : 0); r.splice(i, 0, ...l); this.m.commit(r); }
  insertAt(i, add) { const a = [...this.m.pages]; a.splice(i, 0, ...add); this.m.commit(a); this.v.go(i); }
  insertAfter(p, add) { this.insertAt(this.m.pages.findIndex((q) => q.id === p.id) + 1, add); }
  insertBlank(p, bg) { const [w, h] = dispSize(p); this.insertAfter(p, [{ ...blankPage(w, h), mmpp: p.mmpp, ...(bg ? { bg } : {}) }]); }
  async merge(file, p) { try { await this.ui.busy('結合しています'); const src = S.uid(), r = await IO.importPdf(new Uint8Array(await file.arrayBuffer()), src); await DB.putFile(src, r.bytes); await this.v.load(src, r.bytes); const d = this.m.doc; d.sources.push(src); Object.assign(d.assets, r.assets); d.foreign += r.foreign; this.insertAfter(p, r.pages); this.ui.busy(''); this.ui.toast(`${r.pages.length}ページを追加しました`); } catch (e) { this.fail(e); } }
  // ---- 検索 ----
  async find(p, q, mode = 'part') { // mode: part 部分 / whole 完全 / head 前方 / tail 後方
    if (!p.src) return { hits: [], chars: 0 }; const k = p.src + '/' + p.idx; let T = this.texts.get(k);
    if (!T) { const pg = await this.v.docs[p.src].getPage(p.idx + 1), tc = await pg.getTextContent(), X = indexer(); let last = null; for (const it of tc.items) { if (it.str == null) continue; if (!it.str.trim()) { X.brk(); continue; } if (last && !touching(last, it)) X.brk(); last = it; const cs = [...it.str]; cs.forEach((c, i) => X.add(c, [it, i, cs.length])); } T = X.T; this.texts.set(k, T); pg.cleanup?.(); }
    const n = norm(q), I = G.inv(pageMatrix(p)), hits = []; if (!n) return { hits, chars: T.s.length };
    for (const i of match(T, q, mode)) { const [a, ai, al] = T.map[i], [b, bi, bl] = T.map[i + n.length - 1], tr = a.transform, h = Math.hypot(tr[2], tr[3]) || a.height, ux = [tr[0], tr[1]], l = Math.hypot(...ux) || 1, u = [ux[0] / l, ux[1] / l], vv = [tr[2] / h, tr[3] / h], x0 = a.width * ai / al, x1 = a === b ? a.width * (bi + 1) / bl : a.width, at = (x, y) => G.apply(I, [tr[4] + u[0] * x + vv[0] * y, tr[5] + u[1] * x + vv[1] * y]); const e = a === b ? null : [b.transform[4] + b.width * (bi + 1) / bl * u[0], b.transform[5] + b.width * (bi + 1) / bl * u[1]], w = e ? Math.max(x1, (e[0] - tr[4]) * u[0] + (e[1] - tr[5]) * u[1]) : x1; hits.push({ quad: [at(x0, -h * .2), at(w, -h * .2), at(w, h * .95), at(x0, h * .95)], ...around(T, i, n.length) }); }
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
    if (c) { if (k === 'z') e.shiftKey ? this.redo() : this.undo(); else if (k === 'y') this.redo(); else if (k === 's') this.save(e.shiftKey); else if (k === 'o') this.pickPdf(); else if (k === 'f') this.ui.openPanel('search'); else if (k === 'c') { if (T.tool !== 'fmt' && T.sh.shown()) T.sh.copy(); else if (T.copy()) this.ui.toast('コピーしました'); } else if (k === 'x') { if (T.copy()) this.m.remove(this.m.sel); } else if (k === 'd') T.duplicate(); else if (k === 'g') T.group(!e.shiftKey); else if (k === 'a') { const p = this.m.pages[V.current()]; T.use('select'); this.m.select(p.annots.map((a) => a.id)); } else if (k === '0') V.fit(); else if (k === '=' || k === '+' || k === ';') V.zoomAt(1.25); else if (k === '-') V.zoomAt(.8); else ok = false; }
    else if (k === ' ') { if (e.target.tagName === 'BUTTON') e.target.blur(); T.space = true; } else if (k === 'delete' || k === 'backspace') this.m.remove(this.m.sel); else if (k === 'escape') { this.ui.closePopups(); if (!$('#cust').hidden) return this.ui.bars.closeCust(); if (T.poly) { T.poly = null; this.ui.polyBar(false); T.overlay(); } else if (T.sh.r) T.sh.clear(); else if (T.tool === 'lap' && T.lap.back()) ; else if (T.tool === 'fmt' && T.fmt.bulk.back()) ; else if (T.aud.r) T.aud.clear(); else if (T.cline.clear()) T.overlay(); else if (this.m.sel.size) this.m.select([]); else T.use('hand'); } else if (k === 'enter' && T.poly) T.endPoly(); else if (k === 'enter' && T.sh.shown() && e.target.tagName !== 'BUTTON') T.sh.copy(); else if (k === 'pagedown') V.go(V.current() + 1); else if (k === 'pageup') V.go(V.current() - 1); else if (k === 'home') V.go(0); else if (k === 'end') V.go(1e9);
    else if (k.startsWith('arrow')) { const d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k], s = this.m.selected(); if (s.length) { const n = (e.shiftKey ? 10 : 1), r = -s[0].p.rot * Math.PI / 180, q = [Math.round(Math.cos(r)), Math.round(Math.sin(r))]; this.m.mapAnnots(new Set(this.m.sel), (a) => S.moveBy(a, [1, 0, 0, 1, (d[0] * q[0] - d[1] * q[1]) * n, (d[0] * q[1] + d[1] * q[0]) * n]), 'nudge'); } else if (T.tool === 'lap' && T.lap.st === 'on' && T.lap.page()) T.lap.nudge(d[0], d[1], e.shiftKey ? 10 : 1); else V.pan(-d[0] * 80, -d[1] * 80); }
    else { const t = this.set.keys[k]; if (t && !e.altKey) { this.ui.toBase(t); this.pick(t); } else ok = false; } if (ok) e.preventDefault();
  }
  onPaste(e) { if (!this.m.doc || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/')); e.preventDefault(); if (!f) return this.t.paste(); this.t.shot.own(f).then((o) => (o ? this.t.paste() : this.addImage(f))); }
  async drop(e) { const its = [...(e.dataTransfer?.items || [])].filter((x) => x.kind === 'file'), it = its[0]; if (!it) return; if (its.length > 1) { const l = its.map((x) => [x.getAsFile(), x.getAsFileSystemHandle?.()]).filter(([f]) => /\.pdf$/i.test(f?.name)); for (const x of l) x[1] = await x[1]?.catch(() => null); if (l.length) return this.openFiles(l); } const f = it.getAsFile(), hp = it.getAsFileSystemHandle?.(); if (!f) return; if (this.m.doc && f.type.startsWith('image/')) return this.addImage(f); if (/\.(txt|json)$/i.test(f.name)) return receive(this, f); if (!/\.pdf$/i.test(f.name)) return this.ui.toast('PDFファイルを入れてください'); const h = hp ? await hp.catch(() => null) : null; if (this.m.doc) { const r = await this.ui.dialog(raw(f.name), 'このPDFをどうしますか？', [['新しく開く', 'open', 'primary'], ['今の図面に結合', 'merge'], ['やめる', null]], true); if (r === 'merge') return this.merge(f, this.m.pages.at(-1)); if (r !== 'open') return; } this.openFile(f, h); }
}
const app = new App(); if (location.hostname === 'localhost') window.app = app; app.start();
