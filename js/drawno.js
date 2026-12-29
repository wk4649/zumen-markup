// 図面番号: 図面の表題欄(「図面番号」の近く、なければ右下)から読み取る。手で直した番号は p.dn に入る
import * as G from './geom.js';
import { readPage } from './inspect.js';
import { pageMatrix, dispSize } from './model.js';
const LAB = /^(図面番号|図面No\.?|図番|図面№|DWG\.?No\.?|DRAWINGNo\.?|SHEETNo\.?)[::]?/i, NO = /^(?=.*\d)[A-Z0-9]{1,6}(?:[-_.][A-Z0-9]{1,6}){1,3}$|^[A-Z]{1,3}\d{1,4}[A-Z]?$/i, norm = (s) => s.normalize('NFKC').replace(/[‐‑‒–—―−ー]/g, '-').replace(/\s+/g, '');
const bad = (s) => /^\d{2,4}[-.]\d{1,2}([-.]\d{1,2})?$/.test(s) || /^\d+\.\d+$/.test(s) || /^\d+(-\d+){2,}$/.test(s) || /^(A[0-4]|M\d\d|No\.?\d+|(SS|SN|SM|STK|STKR|BCR|BCP|SSC)\d+[A-Z]?)$/i.test(s); // 日付・数値・電話・用紙・材質
export function pickNo(L, W, H) { // L: [{s, b:表示座標の囲み, h}]
  const T = L.map((t) => ({ ...t, s: norm(t.s), c: [(t.b[0] + t.b[2]) / 2, (t.b[1] + t.b[3]) / 2] })), D = Math.hypot(W, H), C = T.filter((t) => NO.test(t.s) && !bad(t.s)); let best = null;
  for (const l of T) { const m = LAB.exec(l.s); if (!m) continue; const own = l.s.slice(m[0].length); if (own && NO.test(own) && !bad(own)) return own; for (const c of C) { const d = G.dist(l.c, c.c) / D; if (d > .09 || c.c[0] < l.b[0] - D * .01 || c.c[1] < l.b[1] - D * .01) continue; const v = c.h / H * 20 - d * 4; if (!best || v > best.v) best = { v, s: c.s }; } }
  if (best) return best.s; const Z = C.filter((c) => c.c[0] > W * .82 && c.c[1] > H * .88 && /[A-Z]/i.test(c.s)).sort((a, b) => b.h - a.h || b.c[1] - a.c[1]); return Z.length && Z[0].h > (T.map((t) => t.h).sort((a, b) => a - b)[T.length >> 1] || 0) * 1.2 ? Z[0].s : '';
}
const memo = new Map();
export async function drawNo(app, p) { // → 図面番号。分からなければ ''
  if (p.dn != null) return p.dn; if (!p.src) return ''; const k = p.src + ':' + p.idx + ':' + p.rot; if (memo.has(k)) return memo.get(k);
  let r = ''; try { const pg = await app.v.docs[p.src].getPage(p.idx + 1), R = await readPage(pg, G.inv(pageMatrix(p)), p.w, p.h), M = G.rotMat(p.rot, p.w, p.h); pg.cleanup?.(); r = pickNo(R.texts.map((t) => ({ s: t.s, h: t.h, b: G.bboxOf(t.q.map((q) => G.apply(M, q))) })), ...dispSize(p)); } catch (e) { console.warn(e); } memo.set(k, r); return r;
}
