// PDFの読込(自アプリの書き込みを復元)と書き出し(標準注釈として保存)。pdf-lib使用。
import * as G from './geom.js';
import { isVn, vnGlyph } from './vn.js';
import { baseW, shape, sanitize, moveBy, runs, charW, isBox, boxPts, measureText, uid, endsOf, CKST, gridPrims, ITAL, BOLD } from './shapes.js';
import { mkPage, pageMatrix } from './model.js';
const L = () => globalThis.PDFLib;
const N = (s) => L().PDFName.of(s);
const DATA = 'ZMKData', SCALE = 'ZMKScale', MARK = 'ZMKBookmark', DNO = 'ZMKDrawingNo', LEG = 'ZMKLegend'; // LEG: 「色の意味」を入れたページ(page=足したページ, burn=焼き込み済み)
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
const rectOf = (d) => { const r = d.lookupMaybe(N('Rect'), L().PDFArray); if (!r) return null; try { return r.asRectangle && [0, 1, 2, 3].map((i) => r.lookup(i, L().PDFNumber).asNumber()); } catch { return null; } };
const nums = (d, k) => { const a = d.lookupMaybe(N(k), L().PDFArray); if (!a) return null; const o = []; for (let i = 0; i < a.size(); i++) { const v = a.lookup(i); if (!(v instanceof L().PDFNumber)) return null; o.push(v.asNumber()); } return o; };
const strOf = (d, k) => { const v = d.lookup(N(k)); return v && v.decodeText ? v.decodeText() : ''; };

// 戻り値 {bytes, pages, assets, foreign}。自アプリの注釈は取り除いて書き込みデータへ戻す
export async function importPdf(bytes, srcId, convert = false) {
  const pdf = await parse(bytes), { PDFArray, PDFDict, PDFRawStream, PDFNumber, PDFRef } = L(), assets = {}, pages = []; let removed = 0, foreign = 0;
  const assetKeys = new Map(); let touched = dropOutline(pdf);
  const orig = pdf.getPages(), added = orig.filter((g) => strOf(g.node, LEG) === 'page'); if (added.length && added.length < orig.length) { for (let i = orig.length - 1; i >= 0; i--) if (added.includes(orig[i])) pdf.removePage(i); pdf.pageCache.invalidate(); touched = true; } // 足したページは外す(保存のたびに増えないように)
  const now = pdf.getPages(); now.forEach((pg, idx) => {
    const view = viewOf(pg), R = normR(pg.getRotation().angle), wh = [view[2] - view[0], view[3] - view[1]]; if (R % 180) wh.reverse();
    const page = mkPage({ src: srcId, idx, view, R, w: wh[0], h: wh[1] }), toBase = G.inv(pageMatrix(page));
    const sc = pg.node.lookup(N(SCALE)); if (sc instanceof PDFNumber && sc.asNumber() > 0) page.mmpp = sc.asNumber(); const mk = strOf(pg.node, MARK); if (mk) page.mark = mk; if (strOf(pg.node, LEG) === 'burn') page.lg = 'burn'; if (pg.node.has(N(DNO))) page.dn = strOf(pg.node, DNO).slice(0, 60);
    let arr; try { arr = pg.node.lookupMaybe(N('Annots'), PDFArray); } catch { arr = null; }
    if (arr) {
      const keep = [], drop = new Set(), gone = [];
      for (let i = 0; i < arr.size(); i++) {
        const ref = arr.get(i); let d = null; try { d = arr.lookup(i); } catch { /* 壊れた注釈は残す */ }
        if (!(d instanceof PDFDict)) { keep.push(ref); continue; }
        const own = readOwn(d, page, toBase, assets, assetKeys, pdf); if (own === LEG) { drop.add(String(ref)); gone.push(ref); touched = true; continue; } const conv = own || (convert ? readForeign(d, toBase) : null);
        if (conv && conv.length) { page.annots.push(...conv); drop.add(String(ref)); gone.push(ref); removed++; } else { const st = d.lookup(N('Subtype')); if (st && !['/Link', '/Widget', '/Popup'].includes(String(st))) foreign++; keep.push(ref); }
      }
      if (gone.length) {
        const a = pdf.context.obj([]); for (const k of keep) { const d = k instanceof PDFRef ? pdf.context.lookup(k) : k, par = d instanceof PDFDict && d.get(N('Parent')); if (par && String(d.get(N('Subtype'))) === '/Popup' && drop.has(String(par))) continue; a.push(k); }
        pg.node.set(N('Annots'), a);
      }
    }
    pages.push(page);
  });
  if (!pages.length) throw new Error('ページがありません');
  for (const p of pages) for (const a of p.annots) if (a.type === 'link' && /^#\d+$/.test(a.to || '')) a.to = pages[now.indexOf(orig[+a.to.slice(1)])]?.id; // ページ番号→ページ
  touched ||= removed > 0; if (touched) sweep(pdf.context);
  return { bytes: touched ? await pdf.save({ updateFieldAppearances: false }) : bytes, pages, assets, foreign, converted: removed };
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
    if (o.a?.lg) return LEG; let a = sanitize(o.a); if (!a) return null;
    if (a.type === 'image' || a.type === 'audio') {
      const ref = String(d.get(N('ZMKImage'))); if (!keys.has(ref)) { const im = d.lookup(N('ZMKImage')); if (!(im instanceof L().PDFRawStream)) return null; const u = utf8d.decode(L().decodePDFRawStream(im).decode()); if (!(a.type === 'audio' ? /^data:audio\/[\w.+-]+(;[\w=.,"+-]+)*;base64,/ : /^data:image\/(png|jpeg);base64,/).test(u)) return null; const id = uid(); assets[id] = u; keys.set(ref, id); }
      a.asset = keys.get(ref);
    }
    if (o.R !== page.R || o.view.some((v, i) => Math.abs(v - page.view[i]) > .01)) a = moveBy(a, G.mul(toBase, G.baseToPdf(o.view, o.R)));
    return [a];
  } catch { return null; }
}
const pairs = (v, m) => { const o = []; for (let i = 0; i + 1 < v.length; i += 2) o.push(G.apply(m, [v[i], v[i + 1]])); return o; };
const toHex = (c) => { if (!c || !c.length) return null; const k = c.length === 1 ? [c[0], c[0], c[0]] : c.length === 4 ? [0, 1, 2].map((i) => (1 - c[i]) * (1 - c[3])) : c; return '#' + k.map((v) => Math.round(G.clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join(''); };
const when = (d) => { for (const k of ['CreationDate', 'M']) { const v = /^D:(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?(\d\d)?(?:(Z)|([+-])(\d\d)'?(\d\d)?)?/.exec(strOf(d, k) || ''); if (!v) continue; const n = v.slice(1, 7).map((x) => (x ? +x : 0)), q = [n[0], (n[1] || 1) - 1, n[2] || 1, n[3], n[4], n[5]], t = v[7] || v[8] ? Date.UTC(...q) - (v[8] ? (v[8] === '-' ? -1 : 1) * (+v[9] * 60 + +(v[10] || 0)) * 6e4 : 0) : new Date(...q).getTime(); if (t > 0) return t; } }; // 書いた日時
function readForeign(d, m) { // 他ソフトの注釈 → 編集可能な書き込み
  try {
    const st = String(d.lookup(N('Subtype'))), { PDFDict, PDFNumber, PDFArray } = L(), color = toHex(nums(d, 'C')) || '#000000', fo = ['FillOpacity', 'ca'].map((k) => d.lookup(N(k))).find((v) => v instanceof PDFNumber)?.asNumber(), fill = fo === 0 ? undefined : toHex(nums(d, 'IC')) || undefined;
    const bs = d.lookup(N('BS')), bw = bs instanceof PDFDict && bs.lookup(N('W')), bd = nums(d, 'Border'), width = bw instanceof PDFNumber ? bw.asNumber() : bd ? bd[2] : 1, dash = bs instanceof PDFDict && String(bs.lookup(N('S'))) === '/D' ? 'dash' : undefined;
    const ca = d.lookup(N('CA')), op = ca instanceof PDFNumber ? ca.asNumber() : 1, base = { color, width, op, dash, t: when(d) }, r = rectOf(d), be = d.lookup(N('BE')), cl = be instanceof PDFDict && String(be.lookup(N('S'))) === '/C';
    const out = (a) => { const x = sanitize({ ...base, ...a }); return x ? [x] : null; }, box = () => { const b = G.bboxOf(pairs(r, m)), rd = nums(d, 'RD'), i = rd ? (rd[0] + rd[1] + rd[2] + rd[3]) / 4 : width / 2; return { x: b[0] + i, y: b[1] + i, w: Math.max(1, b[2] - b[0] - 2 * i), h: Math.max(1, b[3] - b[1] - 2 * i) }; };
    if (d.get(N('IT')) && st !== '/FreeText') return null; // 寸法など特殊なものは元の見た目を維持
    if (st === '/Ink') { const l = d.lookup(N('InkList'), PDFArray), gid = l.size() > 1 ? uid() : undefined, o = []; for (let i = 0; i < l.size(); i++) { const q = l.lookup(i, PDFArray), v = []; for (let j = 0; j < q.size(); j++) v.push(q.lookup(j, PDFNumber).asNumber()); const a = sanitize({ ...base, type: 'ink', pts: pairs(v, m), gid }); if (a) o.push(a); } return o.length ? o : null; }
    if (st === '/Square') return out({ type: 'rect', ...box(), fill, cloud: cl });
    if (st === '/Circle') return out({ type: 'ellipse', ...box(), fill });
    if (st === '/Line') { const le = d.lookup(N('LE')), e = le instanceof PDFArray ? [String(le.get(0)), String(le.get(1))] : [], ar = (s) => /Arrow/.test(s || ''); if (String(d.get(N('Cap'))) === 'true') return null; return out({ type: 'line', pts: pairs(nums(d, 'L'), m), arrow: (ar(e[1]) ? 1 : 0) | (ar(e[0]) ? 2 : 0) }); }
    if (st === '/PolyLine') return out({ type: 'polyline', pts: pairs(nums(d, 'Vertices'), m) });
    if (st === '/Polygon') return out({ type: 'polygon', pts: pairs(nums(d, 'Vertices'), m), fill, cloud: cl });
    if (st === '/FreeText') { const da = strOf(d, 'DA'), z = /([\d.]+)\s+Tf/.exec(da), c = /([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg/.exec(da), g = /([\d.]+)\s+g\b/.exec(da), cl2 = String(d.get(N('IT'))) === '/FreeTextCallout' ? nums(d, 'CL') : null, b = G.bboxOf(pairs(r, m)); return out({ type: 'text', x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1], text: strOf(d, 'Contents'), size: z && +z[1] > 0 ? +z[1] : 12, color: c ? toHex([+c[1], +c[2], +c[3]]) : g ? toHex([+g[1]]) : '#000000', leader: cl2 ? pairs(cl2, m)[0] : undefined, fill: toHex(nums(d, 'C')) || undefined, border: width > 0 && !!bs }); }
  } catch { /* 読めないものは元のまま残す */ }
  return null;
}

// 他ソフトの注釈を、見た目のまま図面に焼き込む(印刷では注釈が出ない端末があるため)
function burnAnnots(pg, ctx) {
  const { PDFArray, PDFDict, PDFStream, PDFNumber } = L(), l = pg.node.lookupMaybe(N('Annots'), PDFArray); if (!l) return; const keep = []; for (const r of l.asArray()) {
    try {
      const d = ctx.lookup(r), t = String(d.lookup(N('Subtype'))), fl = d.lookup(N('F')), hide = fl instanceof PDFNumber && fl.asNumber() & 2, box = rectOf(d); if (['/Link', '/Popup'].includes(t) || hide || !box) { if (t !== '/Popup') keep.push(r); continue; }
      let ref = d.lookup(N('AP'))?.get(N('N')), f = ctx.lookup(ref); if (f instanceof PDFDict && !(f instanceof PDFStream)) { ref = f.get(d.get(N('AS')) || N('Off')); f = ctx.lookup(ref); } if (!(f instanceof PDFStream) || ref === f) { keep.push(r); continue; }
      const b = nums(f.dict, 'BBox'), m = nums(f.dict, 'Matrix') || [1, 0, 0, 1, 0, 0]; if (!b) { keep.push(r); continue; } const q = G.bboxOf(G.corners([Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])]).map((c) => G.apply(m, c))), R = [Math.min(box[0], box[2]), Math.min(box[1], box[3]), Math.max(box[0], box[2]), Math.max(box[1], box[3])], sx = q[2] - q[0] > 1e-6 ? (R[2] - R[0]) / (q[2] - q[0]) : 1, sy = q[3] - q[1] > 1e-6 ? (R[3] - R[1]) / (q[3] - q[1]) : 1;
      f.dict.set(N('Type'), N('XObject')); f.dict.set(N('Subtype'), N('Form')); const n = pg.node.newXObject('Zf', ref); pg.pushOperators(L().pushGraphicsState(), L().concatTransformationMatrix(sx, 0, 0, sy, R[0] - q[0] * sx, R[1] - q[1] * sy), L().drawObject(n), L().popGraphicsState());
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
    if (flat) { for (const a of p.annots) if (a.type !== 'link' && a.type !== 'audio') { const { prims, box } = shape(a, p.mmpp); burn(pg, form(prims, M, G.bboxOf(G.corners(box).map((c) => G.apply(M, c)), 1))); } if (!p.annots.some((a) => a.type === 'link')) return; }
    let arr = pg.node.lookupMaybe(N('Annots'), PDFArray); arr = arr ? ctx.obj(arr.asArray().slice()) : ctx.obj([]); pg.node.set(N('Annots'), arr);
    for (const a of p.annots) {
      if (flat && a.type !== 'link') continue;
      const { prims, box } = shape(a, p.mmpp), rect = G.bboxOf(G.corners(box).map((c) => G.apply(M, c)), 1), ap = form(prims, M, rect);
      const std = standard(a, p, M, rect), contents = std.contents || a.memo || '', { asset, ...save } = a; if (a.type === 'link' && a.to) { const n = doc.pages.findIndex((q) => q.id === a.to); if (n < 0) continue; save.to = '#' + n; std.dict.Dest = [targets[n].ref, 'Fit']; }
      const data = ctx.register(ctx.flateStream(utf8.encode(JSON.stringify({ v: 1, R: p.R, view: p.view, rect, contents, a: save }, (k, v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v)))));
      const d = ctx.obj({ Type: 'Annot', Rect: rect, F: 4, P: pg.ref, CA: a.op ?? 1, AP: { N: ap }, ...std.dict }); if (a.type === 'link') { if (a.plain) d.set(N('Border'), ctx.obj([0, 0, 0])); d.delete(N('AP')); d.delete(N('CA')); if (a.url) d.set(N('A'), ctx.obj({ S: 'URI', URI: L().PDFString.of(encodeURI(a.url).replace(/%25/g, '%').replace(/[()\\]/g, (c) => '%' + c.charCodeAt(0).toString(16))) })); } if (a.type === 'audio' && audio[a.asset]) d.set(N('FS'), audio[a.asset]);
      d.set(N('NM'), text(a.id)); d.set(N('M'), now); if (a.t) d.set(N('CreationDate'), L().PDFString.fromDate(new Date(a.t))); if (a.author || author) d.set(N('T'), text(a.author || author)); if (contents) d.set(N('Contents'), text(contents)); if (std.da) d.set(N('DA'), L().PDFString.of(std.da));
      d.set(N(DATA), data); if (imgData[a.asset]) d.set(N('ZMKImage'), imgData[a.asset]);
      arr.push(ctx.register(d));
    }
  });
  const marks = doc.pages.flatMap((p, i) => (p.mark ? [{ title: p.mark, ref: targets[i].ref }] : [])); if (marks.length) addOutline(pdf, marks); if (dropForeign) sweep(ctx);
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
    case 'audio': return { dict: { Subtype: 'FileAttachment', C, Name: 'Paperclip' }, contents: a.text || '音声メモ' };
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
