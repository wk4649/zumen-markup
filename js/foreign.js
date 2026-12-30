// ほかのPDFアプリの書き込み(注釈)を、このアプリの書き込みに読み替える。読み替えられない物は、見た目のままの絵にする
import * as G from './geom.js';
import { sanitize, uid, wrap, PAD, LH } from './shapes.js';
const L = () => globalThis.PDFLib, N = (s) => L().PDFName.of(s);
export const nums = (d, k) => { const a = d.lookupMaybe(N(k), L().PDFArray); if (!a) return null; const o = []; for (let i = 0; i < a.size(); i++) { const v = a.lookup(i); if (!(v instanceof L().PDFNumber)) return null; o.push(v.asNumber()); } return o; };
export const strOf = (d, k) => { const v = d.lookup(N(k)); return v && v.decodeText ? v.decodeText() : ''; };
export const rectOf = (d) => { const r = d.lookupMaybe(N('Rect'), L().PDFArray); if (!r) return null; try { return r.asRectangle && [0, 1, 2, 3].map((i) => r.lookup(i, L().PDFNumber).asNumber()); } catch { return null; } };
const name = (d, k) => { const v = d.lookup(N(k)); return v ? String(v) : ''; }, num = (d, k) => { const v = d?.lookup?.(N(k)); return v instanceof L().PDFNumber ? v.asNumber() : null; };
const pairs = (v, m) => { const o = []; for (let i = 0; i + 1 < v.length; i += 2) o.push(G.apply(m, [v[i], v[i + 1]])); return o; };
const toHex = (c) => { if (!c || !c.length) return null; const k = c.length === 1 ? [c[0], c[0], c[0]] : c.length === 4 ? [0, 1, 2].map((i) => (1 - c[i]) * (1 - c[3])) : c; return '#' + k.map((v) => Math.round(G.clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join(''); };
const when = (d) => { for (const k of ['CreationDate', 'M']) { const v = /^D:(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?(\d\d)?(?:(Z)|([+-])(\d\d)'?(\d\d)?)?/.exec(strOf(d, k) || ''); if (!v) continue; const n = v.slice(1, 7).map((x) => (x ? +x : 0)), q = [n[0], (n[1] || 1) - 1, n[2] || 1, n[3], n[4], n[5]], t = v[7] || v[8] ? Date.UTC(...q) - (v[8] ? (v[8] === '-' ? -1 : 1) * (+v[9] * 60 + +(v[10] || 0)) * 6e4 : 0) : new Date(...q).getTime(); if (t > 0) return t; } }; // 書いた日時
const ENDS = { ClosedArrow: 'arrow', RClosedArrow: 'arrow', OpenArrow: 'open', ROpenArrow: 'open', Circle: 'circle', Square: 'square', Diamond: 'diamond', Slash: 'slash', Butt: 'bar' }, PLAIN = ['', '/LineArrow', '/PolygonCloud', '/InkHighlight', '/SquareCloud', '/FreeTextTypewriter', '/FreeText', '/FreeTextTypeWriter', '/FreeTextCallout'];
const MK = { '/Highlight': 'hl', '/Underline': 'ul', '/Squiggly': 'sq', '/StrikeOut': 'st' };
const plainText = (s) => s.replace(/<\/(p|div)>\s*(?=<)|<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;|&#160;/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();
const multiply = (d) => { if (name(d, 'BM') === '/Multiply') return true; try { const g = d.lookup(N('AP')).lookup(N('N')).dict.lookup(N('Resources')).lookup(N('ExtGState')); return g.keys().some((k) => String(g.lookup(k).lookup(N('BM'))) === '/Multiply'); } catch { return false; } };
export function readForeign(d, m) { // m: PDFの座標 → ページの座標。読み替えられないときは null
  try {
    const st = name(d, 'Subtype'), { PDFDict, PDFArray, PDFNumber } = L(), it = name(d, 'IT'), text = strOf(d, 'Contents'), color = toHex(nums(d, 'C')) || '#000000', fo = num(d, 'FillOpacity') ?? num(d, 'ca'), fill = fo === 0 ? undefined : toHex(nums(d, 'IC')) || undefined;
    if (!PLAIN.includes(it) || (num(d, 'Rotation') && st !== '/Ink' && st !== '/Line') || !['', '(None)', '/None'].includes(name(d, 'HatchPatternName'))) return null; // 寸法・回した図形・模様つきは、見た目を保つ
    const bs = d.lookup(N('BS')), bd = nums(d, 'Border'), width = (bs instanceof PDFDict ? num(bs, 'W') : bd?.[2]) ?? 1, D = bs instanceof PDFDict && name(bs, 'S') === '/D' ? nums(bs, 'D') || [3] : null, dash = D ? (D[0] <= width * 1.2 ? 'dot' : 'dash') : undefined;
    const op = num(d, 'CA') ?? 1, author = strOf(d, 'T') || undefined, base = { color, width, op, dash, t: when(d), author, memo: text || undefined }, r = rectOf(d), be = d.lookup(N('BE')), cloud = it.endsWith('Cloud') || (be instanceof PDFDict && name(be, 'S') === '/C');
    const out = (a) => { const x = sanitize({ ...base, ...a }); return x ? [x] : null; }, box = () => { const b = G.bboxOf(pairs(r, m)), rd = nums(d, 'RD'), i = rd ? (rd[0] + rd[1] + rd[2] + rd[3]) / 4 : width / 2; return { x: b[0] + i, y: b[1] + i, w: Math.max(1, b[2] - b[0] - 2 * i), h: Math.max(1, b[3] - b[1] - 2 * i) }; };
    const hs = G.clamp(width * 9 / Math.max(7, width * 4), 1, 3); // ほかのアプリの矢じりは、線の太さの約9倍
    const ends = () => { const l = d.lookup(N('LE')); if (!(l instanceof PDFArray)) return; const e = [0, 1].map((i) => { const k = ENDS[String(l.get(i)).slice(1)] || 'none'; return k === 'circle' && fill ? 'dot' : k; }); return e.some((k) => k !== 'none') ? e : undefined; };
    if (st === '/Ink') { const l = d.lookup(N('InkList'), PDFArray), gid = l.size() > 1 ? uid() : undefined, o = [], hl = multiply(d) || undefined; for (let i = 0; i < l.size(); i++) { const q = l.lookup(i, PDFArray), v = []; for (let j = 0; j < q.size(); j++) v.push(q.lookup(j, PDFNumber).asNumber()); const a = sanitize({ ...base, type: 'ink', pts: pairs(v, m), gid, hl }); if (a) o.push(a); } return o.length ? o : null; }
    if (st === '/Square') return out({ type: 'rect', ...box(), fill, fop: fo ?? 1, cloud });
    if (st === '/Circle') return out({ type: 'ellipse', ...box(), fill, fop: fo ?? 1 });
    if (st === '/Line') return name(d, 'Cap') === 'true' ? null : out({ type: 'line', pts: pairs(nums(d, 'L'), m), ends: ends(), hs: ends() && hs });
    if (st === '/PolyLine') return out({ type: 'polyline', pts: pairs(nums(d, 'Vertices'), m), ends: ends(), hs: ends() && hs });
    if (st === '/Polygon') return out({ type: 'polygon', pts: pairs(nums(d, 'Vertices'), m), fill, fop: fo ?? 1, cloud });
    if (st === '/Text') { const b = G.bboxOf(pairs(r, m)); return out({ type: 'note', x: b[0], y: b[1], text, memo: undefined, color: toHex(nums(d, 'C')) || '#ffd54a' }); }
    if (MK[st]) { const q = pairs(nums(d, 'QuadPoints'), m), pts = []; for (let i = 0; i + 3 < q.length; i += 4) { const [a, b, c, e] = q.slice(i, i + 4), z = (b[0] - a[0]) * (e[0] - c[0]) + (b[1] - a[1]) * (e[1] - c[1]) > 0; pts.push(...(z ? [c, e, b, a] : [a, b, c, e])); } return out({ type: 'tmark', mk: MK[st], pts }); } // 角の順は、左上・右上・左下・右下で書くアプリが多い
    if (st === '/FreeText') {
      const da = strOf(d, 'DA'), ds = strOf(d, 'DS') + ';' + (/<(?:body|p|span)[^>]*style="([^"]*)"/i.exec(strOf(d, 'RC'))?.[1] || ''), z = /([\d.]+)\s+Tf/.exec(da), z2 = /font(?:-size)?:[^;]*?([\d.]+)pt/i.exec(ds), c = /([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg/i.exec(da), g = /([\d.]+)\s+g\b/i.exec(da), c2 = /(?:^|[;\s])color:\s*(#[0-9a-f]{6})/i.exec(ds), cl = it === '/FreeTextCallout' ? nums(d, 'CL') : null, rd = nums(d, 'RD'), R = rd && cl ? [Math.min(r[0], r[2]) + rd[0], Math.min(r[1], r[3]) + rd[1], Math.max(r[0], r[2]) - rd[2], Math.max(r[1], r[3]) - rd[3]] : r, b = G.bboxOf(pairs(R, m)), t = text || plainText(strOf(d, 'RC'));
      const a0 = (num(d, 'Rotate') || 0) * Math.PI / 180, o = G.apply(m, [0, 0]), u = G.apply(m, [Math.cos(a0), Math.sin(a0)]); let angle = Math.atan2(u[1] - o[1], u[0] - o[0]); if (Math.abs(angle) < .01) angle = 0; const side = Math.abs(Math.sin(angle)) > .7, W = b[2] - b[0], H = b[3] - b[1], w = side ? H : W, h = side ? W : H; if (!t.trim()) return null;
      let size = +z?.[1] > 0 ? +z[1] : +z2?.[1] > 0 ? +z2[1] : 12; const n0 = t.split(/\r\n?|\n/).length, fits = () => wrap(t, size, Math.max(w - PAD * 2, size)).length * size * LH <= Math.max(h, n0 * size * LH) + size * .4, s0 = size; while (!fits() && size > s0 * .7) size *= .96; // 書体の幅の差で行が増えたら、少し小さくする
      const bg = toHex(nums(d, 'C')) || undefined, border = width > 0 && !!(bs || bd), e = bg || border ? 0 : PAD; // 枠がないときは、内側の余白の分だけ外へ広げて字の位置を合わせる
      return out({ type: 'text', x: b[0] + W / 2 - w / 2 - e, y: b[1] + H / 2 - h / 2 - e, w: w + e * 2, h: h + e * 2, angle, memo: undefined, dash: undefined, text: t.replace(/\r\n?/g, '\n'), size, align: ['', 'center', 'right'][num(d, 'Q') || 0], color: c ? toHex([+c[1], +c[2], +c[3]]) : g ? toHex([+g[1]]) : c2 ? c2[1].toLowerCase() : '#000000', leader: cl ? pairs(cl, m)[0] : undefined, fill: bg, border });
    }
  } catch { /* 読めないものは絵にする */ }
  return null;
}
// 注釈の見た目(AP)と、ページに置くときの拡大・位置
export function look(d, ctx) {
  const { PDFDict, PDFStream } = L(), box = rectOf(d); if (!box) return null; let ref = d.lookup(N('AP'))?.get(N('N')), f = ctx.lookup(ref); if (f instanceof PDFDict && !(f instanceof PDFStream)) { ref = f.get(d.get(N('AS')) || N('Off')); f = ctx.lookup(ref); } if (!(f instanceof PDFStream) || ref === f) return null;
  const b = nums(f.dict, 'BBox'), m = nums(f.dict, 'Matrix') || [1, 0, 0, 1, 0, 0]; if (!b) return null; const q = G.bboxOf(G.corners([Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])]).map((c) => G.apply(m, c))), R = [Math.min(box[0], box[2]), Math.min(box[1], box[3]), Math.max(box[0], box[2]), Math.max(box[1], box[3])], sx = q[2] - q[0] > 1e-6 ? (R[2] - R[0]) / (q[2] - q[0]) : 1, sy = q[3] - q[1] > 1e-6 ? (R[3] - R[1]) / (q[3] - q[1]) : 1;
  f.dict.set(N('Type'), N('XObject')); f.dict.set(N('Subtype'), N('Form')); return { ref, f, R, cm: [sx, 0, 0, sy, R[0] - q[0] * sx, R[1] - q[1] * sy] };
}
const PIC = ['/Stamp', '/Caret', '/FreeText', '/Line', '/Square', '/Circle', '/Polygon', '/PolyLine', '/Ink', '/Highlight', '/Underline', '/Squiggly', '/StrikeOut'];
export const canPic = (d) => PIC.includes(name(d, 'Subtype')) && !((num(d, 'F') || 0) & 34);
// l: [{key, d, R(向き)}] → 絵(PNG)を key ごとに返す。draw(pdf) は1ページずつ描いて data URL を返す
export async function pictures(pdf, l, draw) {
  const got = new Map(), use = []; if (!l.length) return got; const { PDFDocument, PDFObjectCopier, degrees } = L(), q = await PDFDocument.create(), cp = PDFObjectCopier.for(pdf.context, q.context);
  for (const x of l) try { const k = look(x.d, pdf.context); if (!k || k.R[2] - k.R[0] < .5 || k.R[3] - k.R[1] < .5) continue; const pg = q.addPage([10, 10]); pg.setMediaBox(k.R[0], k.R[1], k.R[2] - k.R[0], k.R[3] - k.R[1]); pg.setRotation(degrees(x.R)); const n = pg.node.newXObject('Zf', q.context.register(cp.copy(k.f))); pg.pushOperators(L().pushGraphicsState(), L().concatTransformationMatrix(...k.cm), L().drawObject(n), L().popGraphicsState()); use.push({ key: x.key, R: k.R }); } catch (e) { console.warn(e); }
  if (!use.length) return got; const im = await draw(await q.save()); use.forEach((x, i) => { if (im[i]) got.set(x.key, { u: im[i], R: x.R }); }); return got;
}
export const picAnnot = (d, m, R, asset) => { const b = G.bboxOf(pairs(R, m)); return sanitize({ type: 'image', asset, x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1], op: 1, t: when(d), author: strOf(d, 'T') || undefined, memo: strOf(d, 'Contents') || undefined }); };
// まとめて書かれた物(グループ)と、返信
export function links(ds) { // ds: [[参照の文字列, 注釈]] → {gid, reply}
  const up = new Map(), gid = new Map(), reply = new Map(); for (const [k, d] of ds) { const p = d.get(N('IRT')); if (!p) continue; if (name(d, 'RT') === '/Group') up.set(k, String(p)); else reply.set(k, String(p)); }
  for (const k of up.keys()) { let r = k, n = 0; while (up.has(r) && n++ < 50) r = up.get(r); if (!gid.has(r)) gid.set(r, uid()); gid.set(k, gid.get(r)); } return { gid, reply };
}
export const sayOf = (d) => { const t = strOf(d, 'Contents').trim(), a = strOf(d, 'T'); return !t || d.has(N('StateModel')) ? '' : (a ? a + ': ' : '') + t; };
