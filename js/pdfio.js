// PDFの読込(自アプリの書き込みを復元)と書き出し(標準注釈として保存)。pdf-lib使用。
import * as G from './geom.js';
import { isVn, vnGlyph } from './vn.js';
import { baseW, shape, sanitize, moveBy, runs, charW, isBox, boxPts, measureText, uid, endsOf, CKST, gridPrims, ITAL, BOLD } from './shapes.js';
import { mkPage, pageMatrix } from './model.js';
import { nums, strOf, rectOf, readForeign, look, canPic, pictures, picAnnot, links, sayOf } from './foreign.js';
const L = () => globalThis.PDFLib;
const N = (s) => L().PDFName.of(s);
const DATA = 'ZMKData', SCALE = 'ZMKScale', MARK = 'ZMKBookmark', DNO = 'ZMKDrawingNo', LEG = 'ZMKLegend', CHK = 'ZMKCheck'; // CHK: だれのチェックか(checkto.js) / LEG: 「色の意味」を入れたページ(page=足したページ, burn=焼き込み済み)
const LEN = { none: 'None', arrow: 'ClosedArrow', open: 'OpenArrow', dot: 'Circle', circle: 'Circle', square: 'Square', diamond: 'Diamond', slash: 'Slash', bar: 'Butt' };
const f = (v) => { const s = (Math.abs(v) < 1e-6 ? 0 : v).toFixed(3); return s.includes('.') ? s.replace(/\.?0+$/, '') : s; };
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const hex = (h) => rgb(h).map(f).join(' ');
const utf8 = new TextEncoder(), utf8d = new TextDecoder();

export async function parse(bytes) {
  try { return await L().PDFDocument.load(bytes, { updateMetadata: false, parseSpeed: 1500 }); }
  catch (e) { const enc = e instanceof L().EncryptedPDFError || /encrypt/i.test(e.message || ''); const x = new Error(enc ? '保護(暗号化)されたPDFです' : 'PDFの構造を読み取れません'); x.code = enc ? 'encrypted' : 'broken'; throw x; }
}
const normR = (d) => ((Math.round(d / 90) * 90) % 360 + 360) % 360;
function viewOf(page) { // CropBox ∩ MediaBox (pdf.jsと同じ規則)
  const n = (b) => [Math.min(b.x, b.x + b.width), Math.min(b.y, b.y + b.height), Math.max(b.x, b.x + b.width), Math.max(b.y, b.y + b.height)];
  const m = n(page.getMediaBox()); let c; try { c = n(page.getCropBox()); } catch { return m; }
  const r = [Math.max(m[0], c[0]), Math.max(m[1], c[1]), Math.min(m[2], c[2]), Math.min(m[3], c[3])];
  return r[2] > r[0] && r[3] > r[1] ? r : m;
}
function chkOf(pdf) { // だれのチェックかの控え。形の合わない物は捨てる
  try { const s = (x) => (typeof x === 'string' ? x.slice(0, 40) : ''), v = JSON.parse(strOf(pdf.catalog, CHK) || '[]'); return Array.isArray(v) ? v.filter((x) => x && typeof x.b === 'string' && Array.isArray(x.t)).slice(-60).map((x) => ({ b: s(x.b), t: x.t.map(s).filter(Boolean).slice(0, 60), at: +x.at || 0, ...(x.s === 0 || x.s === 1 ? { s: x.s } : {}) })) : []; } catch { return []; }
}
// 戻り値 {bytes, pages, assets, foreign, chk}。自アプリの注釈は取り除いて書き込みデータへ戻す
export async function importPdf(bytes, srcId, convert = false) { // convert: ほかのアプリの書き込みも読み替える。関数なら、読み替えられない物を絵にするときに使う
  const pdf = await parse(bytes), { PDFArray, PDFDict, PDFRawStream, PDFNumber, PDFRef } = L(), assets = {}, pages = []; let removed = 0, foreign = 0; const pics = [];
  const assetKeys = new Map(); let touched = dropOutline(pdf);
  const orig = pdf.getPages(), added = orig.filter((g) => strOf(g.node, LEG) === 'page'); if (added.length && added.length < orig.length) { for (let i = orig.length - 1; i >= 0; i--) if (added.includes(orig[i])) pdf.removePage(i); pdf.pageCache.invalidate(); touched = true; } // 足したページは外す(保存のたびに増えないように)
  const now = pdf.getPages(); now.forEach((pg, idx) => {
    const view = viewOf(pg), R = normR(pg.getRotation().angle), wh = [view[2] - view[0], view[3] - view[1]]; if (R % 180) wh.reverse();
    const page = mkPage({ src: srcId, idx, view, R, w: wh[0], h: wh[1] }), toBase = G.inv(pageMatrix(page));
    const sc = pg.node.lookup(N(SCALE)); if (sc instanceof PDFNumber && sc.asNumber() > 0) page.mmpp = sc.asNumber(); const mk = strOf(pg.node, MARK); if (mk) page.mark = mk; if (strOf(pg.node, LEG) === 'burn') page.lg = 'burn'; if (pg.node.has(N(DNO))) page.dn = strOf(pg.node, DNO).slice(0, 60);
    let arr; try { arr = pg.node.lookupMaybe(N('Annots'), PDFArray); } catch { arr = null; }
    if (arr) {
      const keep = [], drop = new Set(), gone = [], all = []; for (let i = 0; i < arr.size(); i++) { let d = null; try { d = arr.lookup(i); } catch { /* 壊れた注釈は残す */ } all.push([arr.get(i), d instanceof PDFDict ? d : null]); }
      const K = convert ? links(all.filter((x) => x[1]).map(([ref, d]) => [String(ref), d])) : null, first = new Map();
      for (const [ref, d] of all) {
        if (!d) { keep.push(ref); continue; } const key = String(ref);
        const own = readOwn(d, page, toBase, assets, assetKeys, pdf); if (own === LEG) { drop.add(key); gone.push(ref); touched = true; continue; }
        let conv = own; if (!own && convert && !K.reply.has(key)) { conv = readForeign(d, toBase); if (!conv && typeof convert === 'function' && canPic(d)) { const x = { id: uid(), wait: true }; pics.push({ key, d, R, page, x, toBase, ref }); conv = [x]; } const g = conv && K.gid.get(key); if (g) for (const a of conv) a.gid = g; }
        if (conv && conv.length) { page.annots.push(...conv); first.set(key, conv[0]); drop.add(key); gone.push(ref); removed++; } else { const st = d.lookup(N('Subtype')); if (st && !['/Link', '/Widget', '/Popup'].includes(String(st))) foreign++; keep.push(ref); }
      }
      if (K) for (const [ref, d] of all) { const key = String(ref); let up = K.reply.get(key), n = 0; if (!up || drop.has(key)) continue; while (K.reply.has(up) && n++ < 50) up = K.reply.get(up); const a = first.get(up); if (!a) continue; const t = sayOf(d), k = a.type === 'note' ? 'text' : 'memo'; if (t) a[k] = (a[k] ? a[k] + '\n' : '') + t; drop.add(key); gone.push(ref); keep.splice(keep.indexOf(ref), 1); foreign--; } // 返信は、元の書き込みのメモに足す
      if (gone.length) {
        const a = pdf.context.obj([]); for (const k of keep) { const d = k instanceof PDFRef ? pdf.context.lookup(k) : k, par = d instanceof PDFDict && d.get(N('Parent')); if (par && String(d.get(N('Subtype'))) === '/Popup' && drop.has(String(par))) continue; a.push(k); }
        pg.node.set(N('Annots'), a);
      }
    }
    pages.push(page);
  });
  if (!pages.length) throw new Error('ページがありません');
  if (pics.length) { // 読み替えられない物は絵に。描けなければ元のまま残す
    const got = await pictures(pdf, pics, convert).catch((e) => { console.warn(e); return new Map(); }); for (const { key, d, page, x, toBase, ref } of pics) { const g = got.get(key), id = uid(), a = g && picAnnot(d, toBase, g.R, id), i = page.annots.indexOf(x); if (a) { assets[id] = g.u; if (x.gid) a.gid = x.gid; if (x.memo) a.memo = (a.memo ? a.memo + '\n' : '') + x.memo; page.annots[i] = a; continue; } page.annots.splice(i, 1); removed--; foreign++; const pn = now[pages.indexOf(page)].node, l = pn.lookupMaybe(N('Annots'), PDFArray); if (l) l.push(ref); }
  }
  for (const p of pages) for (const a of p.annots) if (a.type === 'link' && /^#\d+$/.test(a.to || '')) a.to = pages[now.indexOf(orig[+a.to.slice(1)])]?.id; // ページ番号→ページ
  touched ||= removed > 0; if (touched) sweep(pdf.context);
  return { bytes: touched ? await pdf.save({ updateFieldAppearances: false }) : bytes, pages, assets, foreign, chk: chkOf(pdf), converted: removed };
}
// 自アプリが足したしおりを外す(書き出し時に作り直すため)
function dropOutline(pdf) {
  const { PDFDict } = L(); try {
    const root = pdf.catalog.lookup(N('Outlines')); if (!(root instanceof PDFDict)) return false; let r = root.get(N('First')), n = 0; const keep = [];
    while (r && n++ < 5000) { const d = pdf.context.lookup(r); if (!(d instanceof PDFDict)) return false; if (!d.has(N('ZMKOwn'))) keep.push([r, d]); r = d.get(N('Next')); }
    if (keep.length === n) return false; if (!keep.length) { pdf.catalog.delete(N('Outlines')); return true; }
    keep.forEach(([, d], i) => { i ? d.set(N('Prev'), keep[i - 1][0]) : d.delete(N('Prev')); i < keep.length - 1 ? d.set(N('Next'), keep[i + 1][0]) : d.delete(N('Next')); }); root.set(N('First'), keep[0][0]); root.set(N('Last'), keep.at(-1)[0]); root.set(N('Count'), pdf.context.obj(keep.length)); return true;
  } catch { return false; }
}
function addOutline(pdf, marks) { // marks: [{title, ref}]
  const { PDFDict, PDFHexString } = L(), ctx = pdf.context; let root = pdf.catalog.lookup(N('Outlines')), rr = pdf.catalog.get(N('Outlines')); if (!(root instanceof PDFDict)) { root = ctx.obj({ Type: 'Outlines' }); rr = ctx.register(root); pdf.catalog.set(N('Outlines'), rr); }
  let prev = root.get(N('Last')); for (const m of marks) { const d = ctx.obj({ Parent: rr, Dest: [m.ref, 'Fit'], ZMKOwn: true }), r = ctx.register(d); d.set(N('Title'), PDFHexString.fromText(m.title)); if (prev) { d.set(N('Prev'), prev); ctx.lookup(prev).set(N('Next'), r); } else root.set(N('First'), r); root.set(N('Last'), r); prev = r; }
  const c = root.lookup(N('Count')); root.set(N('Count'), ctx.obj(Math.max(0, c?.asNumber?.() || 0) + marks.length));
}
// どこからも参照されない実体を消し、保存のたびに肥大化しないようにする
function sweep(ctx) {
  const { PDFRef, PDFDict, PDFArray, PDFStream } = L(), t = ctx.trailerInfo, seen = new Set(), st = [t.Root, t.Info, t.Encrypt, t.ID].filter(Boolean);
  while (st.length) {
    const o = st.pop();
    if (o instanceof PDFRef) { if (!seen.has(o)) { seen.add(o); const v = ctx.lookup(o); if (v) st.push(v); } }
    else if (o instanceof PDFDict) st.push(...o.values()); else if (o instanceof PDFStream) st.push(...o.dict.values()); else if (o instanceof PDFArray) for (const v of o.asArray()) st.push(v);
  }
  for (const [r] of ctx.enumerateIndirectObjects()) if (!seen.has(r)) ctx.delete(r);
}
function readOwn(d, page, toBase, assets, keys, pdf) {
  const s = d.lookup(N(DATA)); if (!(s instanceof L().PDFRawStream)) return null;
  try {
    const o = JSON.parse(utf8d.decode(L().decodePDFRawStream(s).decode())), r = rectOf(d);
    if (!r || o.rect.some((v, i) => Math.abs(v - r[i]) > .6) || (o.contents || '') !== strOf(d, 'Contents')) return null; // 他ソフトで変更済み
    if (o.a?.lg) return LEG; let a = sanitize(o.a); if (!a) return null; if (a.author === undefined) a.author = strOf(d, 'T') || ''; // 名前のない分は、ないままにする(次に保存する人の物にしない)
    if (a.type === 'image' || a.type === 'audio') {
      const ref = String(d.get(N('ZMKImage'))); if (!keys.has(ref)) { const im = d.lookup(N('ZMKImage')); if (!(im instanceof L().PDFRawStream)) return null; const u = utf8d.decode(L().decodePDFRawStream(im).decode()); if (!(a.type === 'audio' ? /^data:audio\/[\w.+-]+(;[\w=.,"+-]+)*;base64,/ : /^data:image\/(png|jpeg);base64,/).test(u)) return null; const id = uid(); assets[id] = u; keys.set(ref, id); }
      a.asset = keys.get(ref);
    }
    if (o.R !== page.R || o.view.some((v, i) => Math.abs(v - page.view[i]) > .01)) a = moveBy(a, G.mul(toBase, G.baseToPdf(o.view, o.R)));
    return [a];
  } catch { return null; }
}
// 他ソフトの注釈を、見た目のまま図面に焼き込む(印刷では注釈が出ない端末があるため)
function burnAnnots(pg, ctx) {
  const { PDFArray, PDFDict, PDFStream, PDFNumber } = L(), l = pg.node.lookupMaybe(N('Annots'), PDFArray); if (!l) return; const keep = []; for (const r of l.asArray()) {
    try {
      const d = ctx.lookup(r), t = String(d.lookup(N('Subtype'))), fl = d.lookup(N('F')), hide = fl instanceof PDFNumber && fl.asNumber() & 2, box = rectOf(d); if (['/Link', '/Popup'].includes(t) || hide || !box) { if (t !== '/Popup') keep.push(r); continue; }
      const k = look(d, ctx); if (!k) { keep.push(r); continue; } const n = pg.node.newXObject('Zf', k.ref); pg.pushOperators(L().pushGraphicsState(), L().concatTransformationMatrix(...k.cm), L().drawObject(n), L().popGraphicsState());
    } catch { keep.push(r); }
  }
  if (keep.length) pg.node.set(N('Annots'), ctx.obj(keep)); else pg.node.delete(N('Annots'));
}
// ---- 書き出し ----
// doc: {pages, sources, assets}, getBytes(srcId) → Uint8Array
// flat: 書き込みを図面に焼き込む(注釈として残さない)
export async function exportPdf(doc, getBytes, author = '', allFlat = false, { dim, dropForeign, burnForeign } = {}) { // dim: 図面を薄く / dropForeign: 他ソフトの注釈を外す / page.burn: そのページだけ焼き込む
  const { PDFDocument, PDFName, degrees, PDFArray } = L(), loaded = {};
  for (const s of new Set(doc.pages.map((p) => p.src).filter(Boolean))) loaded[s] = await parse(await getBytes(s));
  const srcs = Object.keys(loaded); let pdf, targets;
  if (srcs.length === 1 && loaded[srcs[0]].getPageCount() === doc.pages.length && doc.pages.every((p, i) => p.src && p.idx === i)) { pdf = loaded[srcs[0]]; targets = pdf.getPages(); } // 構成が元のまま → しおり等も保持
  else if (srcs.length === 1 && ((l) => l.length === loaded[srcs[0]].getPageCount() && l.every((p, i) => p.idx === i))(doc.pages.filter((p) => p.src))) { pdf = loaded[srcs[0]]; targets = doc.pages.map((p, i) => (p.src ? pdf.getPage(i) : pdf.insertPage(i, [p.w, p.h]))); } // 白紙・チェックリストを足しただけ
  else {
    pdf = await PDFDocument.create(); const got = {};
    for (const s of srcs) { const use = doc.pages.filter((p) => p.src === s), c = await pdf.copyPages(loaded[s], use.map((p) => p.idx)); use.forEach((p, i) => { got[p.id] = c[i]; }); }
    targets = doc.pages.map((p) => (p.src ? pdf.addPage(got[p.id]) : pdf.addPage([p.w, p.h])));
  }
  const ctx = pdf.context, R = {}; // 共有リソース
  const font = (k) => (R[k] ||= k === 'Hv' || k === 'Tm' ? ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: k === 'Tm' ? 'Times-Roman' : 'Helvetica', Encoding: 'WinAnsiEncoding' })) : ctx.register(ctx.obj({
    Type: 'Font', Subtype: 'Type0', BaseFont: (k === 'Mn' ? 'HeiseiMin-W3' : 'HeiseiKakuGo-W5') + '-UniJIS-UCS2-H', Encoding: 'UniJIS-UCS2-H',
    DescendantFonts: [ctx.register(ctx.obj({ Type: 'Font', Subtype: 'CIDFontType0', BaseFont: k === 'Mn' ? 'HeiseiMin-W3' : 'HeiseiKakuGo-W5', CIDSystemInfo: { Registry: L().PDFString.of('Adobe'), Ordering: L().PDFString.of('Japan1'), Supplement: 2 }, DW: 1000, W: [231, 632, 500],
      FontDescriptor: ctx.register(ctx.obj({ Type: 'FontDescriptor', FontName: k === 'Mn' ? 'HeiseiMin-W3' : 'HeiseiKakuGo-W5', Flags: k === 'Mn' ? 6 : 4, FontBBox: [-92, -250, 1010, 922], ItalicAngle: 0, Ascent: 752, Descent: -221, CapHeight: 737, StemV: 114 })) }))] })));
  const gs = (op, mul) => { const k = `G${Math.round(op * 100)}${mul ? 'm' : ''}`; R[k] ||= ctx.register(ctx.obj({ Type: 'ExtGState', ca: op, CA: op, BM: mul ? 'Multiply' : 'Normal' })); return k; };
  const imgs = {}, imgData = {}, audio = {};
  for (const id of new Set(doc.pages.flatMap((p) => p.annots.filter((a) => a.type === 'image' || a.type === 'audio').map((a) => a.asset)))) { const u = doc.assets[id]; if (!u) continue; if (u.startsWith('data:audio')) { imgData[id] = ctx.register(ctx.flateStream(utf8.encode(u))); const b = Uint8Array.from(atob(u.slice(u.indexOf(',') + 1)), (c) => c.charCodeAt(0)), mime = /^data:([\w/.+-]+)/.exec(u)[1], ext = /mp4|m4a|aac/.test(mime) ? 'm4a' : /ogg/.test(mime) ? 'ogg' : /wav/.test(mime) ? 'wav' : 'webm'; audio[id] = ctx.register(ctx.obj({ Type: 'Filespec', F: L().PDFString.of('voice.' + ext), EF: { F: ctx.register(ctx.stream(b, { Type: 'EmbeddedFile', Subtype: mime })) } })); continue; } imgs[id] = (u.startsWith('data:image/png') ? await pdf.embedPng(u) : await pdf.embedJpg(u)).ref; imgData[id] = ctx.register(ctx.flateStream(utf8.encode(u))); }
  const text = (s) => L().PDFHexString.fromText(s), now = L().PDFString.fromDate(new Date());
  const form = (prims, M, rect) => { const used = { Font: {}, ExtGState: {}, XObject: {} }, stream = prims.map((q) => content(q, M, used, font, gs, imgs)).join('\n'), res = {}; for (const k in used) if (Object.keys(used[k]).length) { res[k] = {}; for (const n in used[k]) res[k][n] = used[k][n] === true ? R[n] : used[k][n]; } return ctx.register(ctx.flateStream(stream, { Type: 'XObject', Subtype: 'Form', FormType: 1, BBox: rect, Resources: res, Group: { S: 'Transparency', Type: 'Group' } })); };
  const burn = (pg, ref) => { const n = pg.node.newXObject('Zm', ref); pg.pushOperators(L().pushGraphicsState(), L().drawObject(n), L().popGraphicsState()); };
  doc.pages.forEach((p, i) => {
    const pg = targets[i], M = pageMatrix(p); if (p.rot || p.src) pg.setRotation(degrees((p.R + p.rot) % 360));
    if (p.mmpp) pg.node.set(N(SCALE), ctx.obj(p.mmpp)); else pg.node.delete(N(SCALE)); if (p.mark) pg.node.set(N(MARK), text(p.mark)); else pg.node.delete(N(MARK)); if (p.dn != null) pg.node.set(N(DNO), text(p.dn)); else pg.node.delete(N(DNO)); if (p.lg) pg.node.set(N(LEG), text(p.lg)); else pg.node.delete(N(LEG));
    if (p.bg && !p.src) burn(pg, form(gridPrims(p.bg, p.w, p.h), M, [0, 0, p.w, p.h]));
    if (dropForeign && p.src) { const l = pg.node.lookupMaybe(N('Annots'), PDFArray); if (l) { const keep = l.asArray().filter((r) => ['/Link', '/Widget'].includes(String(ctx.lookup(r)?.get?.(N('Subtype'))))); if (keep.length) pg.node.set(N('Annots'), ctx.obj(keep)); else pg.node.delete(N('Annots')); } }
    if (dim && p.src) burn(pg, form([{ d: [['M', 0, 0], ['L', p.w, 0], ['L', p.w, p.h], ['L', 0, p.h], ['Z']], fill: '#ffffff', op: .6 }], M, G.bboxOf(G.corners([0, 0, p.w, p.h]).map((c) => G.apply(M, c)), 1)));
    if (burnForeign && p.src) burnAnnots(pg, ctx);
    if (!p.annots.length) return; const flat = allFlat || p.burn;
    if (flat) { for (const a of p.annots) if (a.type !== 'link' && (a.type !== 'audio' || a.cap)) { // 音は入れられないので、コメントのない音声メモは出さない
      const { prims, box } = shape(a, p.mmpp); burn(pg, form(prims, M, G.bboxOf(G.corners(box).map((c) => G.apply(M, c)), 1))); } if (!p.annots.some((a) => a.type === 'link')) return; }
    let arr = pg.node.lookupMaybe(N('Annots'), PDFArray); arr = arr ? ctx.obj(arr.asArray().slice()) : ctx.obj([]); pg.node.set(N('Annots'), arr);
    for (const a of p.annots) {
      if (flat && a.type !== 'link') continue;
      const { prims, box } = shape(a, p.mmpp), rect = G.bboxOf(G.corners(box).map((c) => G.apply(M, c)), 1), ap = form(prims, M, rect);
      const std = standard(a, p, M, rect), contents = std.contents || a.memo || '', { asset, ...save } = a; if (a.type === 'link' && a.to) { const n = doc.pages.findIndex((q) => q.id === a.to); if (n < 0) continue; save.to = '#' + n; std.dict.Dest = [targets[n].ref, 'Fit']; }
      const data = ctx.register(ctx.flateStream(utf8.encode(JSON.stringify({ v: 1, R: p.R, view: p.view, rect, contents, a: save }, (k, v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v)))));
      const d = ctx.obj({ Type: 'Annot', Rect: rect, F: 4, P: pg.ref, CA: a.op ?? 1, AP: { N: ap }, ...std.dict }); if (a.type === 'link') { if (a.plain) d.set(N('Border'), ctx.obj([0, 0, 0])); d.delete(N('AP')); d.delete(N('CA')); if (a.url) d.set(N('A'), ctx.obj({ S: 'URI', URI: L().PDFString.of(encodeURI(a.url).replace(/%25/g, '%').replace(/[()\\]/g, (c) => '%' + c.charCodeAt(0).toString(16))) })); } if (a.type === 'audio' && audio[a.asset]) d.set(N('FS'), audio[a.asset]);
      // 名前は書いた人の物。色の意味の表(lg)は、だれの書き込みでもない
      d.set(N('NM'), text(a.id)); d.set(N('M'), now); if (a.t) d.set(N('CreationDate'), L().PDFString.fromDate(new Date(a.t))); if (a.lg) d.set(N(LEG), N('mark')); else if (a.author ?? author) d.set(N('T'), text(a.author ?? author)); if (contents) d.set(N('Contents'), text(contents)); if (std.da) d.set(N('DA'), L().PDFString.of(std.da));
      d.set(N(DATA), data); if (imgData[a.asset]) d.set(N('ZMKImage'), imgData[a.asset]);
      arr.push(ctx.register(d));
    }
  });
  const marks = doc.pages.flatMap((p, i) => (p.mark ? [{ title: p.mark, ref: targets[i].ref }] : [])); if (marks.length) addOutline(pdf, marks); if (dropForeign) sweep(ctx); if (doc.chk?.length) pdf.catalog.set(N(CHK), text(JSON.stringify(doc.chk))); else pdf.catalog.delete(N(CHK));
  return pdf.save({ updateFieldAppearances: false });
}
function content(q, M, used, font, gs, imgs) {
  const o = ['q'], g = (op, m) => { const k = gs(op, m); used.ExtGState[k] = true; o.push(`/${k} gs`); }, P = (x, y) => G.apply(M, [x, y]).map(f).join(' ');
  const D = (l) => l.map((s) => (s[0] === 'Z' ? 'h' : s[0] === 'C' ? `${P(s[1], s[2])} ${P(s[3], s[4])} ${P(s[5], s[6])} c` : `${P(s[1], s[2])} ${s[0] === 'M' ? 'm' : 'l'}`)).join('\n');
  if (q.clip) o.push(D(q.clip), 'W n');
  if (q.d) {
    const d = D(q.d);
    if (q.fill) { g((q.op ?? 1) * (q.fop ?? 1), q.mul); o.push(`${hex(q.fill)} rg`, d, 'f'); }
    if (q.stroke) { g(q.op ?? 1, q.mul); o.push(`${hex(q.stroke)} RG ${f(q.width)} w 1 j ${q.cap ? 1 : 0} J [${(q.dash || []).map(f).join(' ')}] 0 d`, d, 'S'); }
  } else if (q.text != null) {
    const c = Math.cos(q.angle || 0), s = Math.sin(q.angle || 0); g(q.op ?? 1); o.push(`${hex(q.color)} rg`, ...(q.bold ? [`${hex(q.color)} RG ${f(BOLD * q.size)} w 1 j [] 0 d`] : []), 'BT', ...(q.bold ? ['2 Tr'] : [])); let x = 0; const marks = [];
    for (const r of runs(q.text)) {
      const mi = q.font === 'mincho', k = r.latin ? (mi ? 'Tm' : 'Hv') : mi ? 'Mn' : 'Jp', m = G.mul(M, G.mul([c, s, -s, c, q.x, q.y], G.mul([1, 0, q.italic ? -ITAL : 0, 1, 0, 0], [1, 0, 0, -1, x, 0]))); font(k); used.Font[k] = true;
      if (r.latin && [...r.s].some(isVn)) { // ベトナム語: 標準書体の字+線で描く記号。コピー・検索用に元の文字も入れる
        const z = q.size / 1000; for (const ch of r.s) { const g0 = isVn(ch) ? vnGlyph(ch, mi, baseW(mi)) : { c: ch.charCodeAt(0), m: [] }, at = G.mul(M, G.mul([c, s, -s, c, q.x, q.y], G.mul([1, 0, q.italic ? -ITAL : 0, 1, 0, 0], [1, 0, 0, -1, x, 0]))), t = `/${k} ${f(q.size)} Tf ${at.map(f).join(' ')} Tm <${g0.c.toString(16).padStart(2, '0')}> Tj`;
          o.push(g0.m.length ? `/Span <</ActualText <FEFF${ch.charCodeAt(0).toString(16).padStart(4, '0')}>>> BDC ${g0.hide ? '3 Tr ' : ''}${t}${g0.hide ? ` ${q.bold ? 2 : 0} Tr` : ''} EMC` : t); for (const l of g0.m) marks.push(`${f(l.w * z + (q.bold ? BOLD * q.size : 0))} w ${l.r ? 1 : 0} J ` + l.p.map((v, i) => `${G.apply(at, [v[0] * z, v[1] * z]).map(f).join(' ')} ${i ? 'l' : 'm'}`).join(' ') + ' S'); x += charW(ch, q.font) * q.size; }
        continue;
      }
      let h = ''; for (let i = 0; i < r.s.length; i++) h += r.s.charCodeAt(i).toString(16).padStart(r.latin ? 2 : 4, '0');
      o.push(`/${k} ${f(q.size)} Tf ${m.map(f).join(' ')} Tm <${h}> Tj`); for (const ch of r.s) x += charW(ch, q.font) * q.size;
    }
    o.push('ET'); if (marks.length) o.push(`${hex(q.color)} RG 1 j [] 0 d`, ...marks);
  } else if (imgs[q.img]) { g(q.op ?? 1); const k = 'Im'; used.XObject[k] = imgs[q.img]; o.push(`${G.mul(M, G.mul(q.m, [1, 0, 0, -1, 0, 1])).map(f).join(' ')} cm /${k} Do`); }
  o.push('Q'); return o.join('\n');
}
function standard(a, p, M, rect) { // PDF標準の注釈種別と属性
  const at = (q) => G.apply(M, q), flat = (l) => l.flatMap((q) => at(q)).map((v) => Math.round(v * 1000) / 1000), C = rgb(a.color || '#000000'), BS = { W: a.width || 1, S: a.dash ? 'D' : 'S' }, IC = a.fill ? { IC: rgb(a.fill) } : {}, BE = a.cloud ? { BE: { S: 'C', I: 1 } } : {}, st = (Subtype, o, x) => ({ dict: { Subtype, C, BS, ...o }, ...x });
  switch (a.type) {
    case 'ink': return st('Ink', { InkList: [flat(a.pts)] });
    case 'line': return st('Line', { L: flat(a.pts), LE: endsOf(a).map((e) => LEN[e]) });
    case 'polyline': return st('PolyLine', { Vertices: flat(a.pts), LE: endsOf(a).map((e) => LEN[e]) });
    case 'tmark': { const q = []; for (let i = 0; i + 3 < a.pts.length; i += 4) { const [bl, br, tr, tl] = a.pts.slice(i, i + 4); q.push(tl, tr, bl, br); } return { dict: { Subtype: { hl: 'Highlight', ul: 'Underline', sq: 'Squiggly', st: 'StrikeOut' }[a.mk], C, QuadPoints: flat(q) } }; }
    case 'check': return { dict: { Subtype: 'Stamp', C, F: 196 }, contents: a.role === 'item' ? `[${CKST[a.st || 0]}] ${a.text}${a.memo ? ' / ' + a.memo : ''}` : a.text }; // 他ソフトで動かないよう固定
    case 'link': return { dict: { Subtype: 'Link', C, Border: [0, 0, 1], H: 'I' } };
    case 'audio': return { dict: { Subtype: 'FileAttachment', C, Name: 'Paperclip' }, contents: [a.cap?.t, a.text || '音声メモ'].filter(Boolean).join('\n') };
    case 'polygon': return st('Polygon', { Vertices: flat(a.pts), ...IC, ...BE });
    case 'rect': return a.angle ? st('Polygon', { Vertices: flat(boxPts(a)), ...IC, ...BE }) : st('Square', { ...IC, ...BE });
    case 'ellipse': return st('Circle', IC);
    case 'text': { const deg = normR(-(a.angle || 0) * 180 / Math.PI + p.R); return { dict: { Subtype: 'FreeText', Rotate: deg, ...(a.fill ? { C: rgb(a.fill) } : {}), BS: { W: a.border ? 1.2 : 0 }, ...(a.leader ? { IT: 'FreeTextCallout', CL: flat([a.leader, [a.x + a.w / 2, a.y + a.h / 2]]) } : {}) }, da: `${hex(a.color)} rg /Helv ${f(a.size)} Tf`, contents: a.text }; }
    case 'note': return { dict: (p.R + p.rot) % 360 ? { Subtype: 'Stamp', C } : { Subtype: 'Text', C, Name: 'Comment' }, contents: a.text || '' };
    case 'image': return { dict: { Subtype: 'Stamp', C } };
    case 'stamp': return { dict: { Subtype: 'Stamp', C }, contents: a.lines ? a.lines.join(' ') : a.text };
    case 'measure': { const contents = measureText(a, p.mmpp); if (a.kind === 'count' || a.pts.length < 2) return { dict: { Subtype: 'Stamp', C }, contents }; if (a.kind === 'dist') return st('Line', { L: flat(a.pts), IT: 'LineDimension' }, { contents }); if (a.kind === 'area') return st('Polygon', { Vertices: flat(a.pts), IT: 'PolygonDimension' }, { contents }); return st('PolyLine', { Vertices: flat(a.pts), IT: 'PolyLineDimension' }, { contents }); }
  }
}
