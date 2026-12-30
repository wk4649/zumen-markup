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
// 製品符号: 「製品符号・部材符号・断面・台数」が1行に並ぶ見出しから、台数を目印にして左端の符号を読む
const CNT = /^\d{1,4}(台|本|ヶ|個|セット)$/, MK = /^(?=.*\d)(?=.*[A-Z])[A-Z0-9]+(-[A-Z0-9]+)*$/i, SEC = /^\d?[A-Z]{1,4}-?\d+X\d+(?!.*Y)/i;
export const shown = (R, p) => { const M = G.rotMat(p.rot, p.w, p.h); return R.texts.map((t) => ({ s: t.s, h: t.h, b: G.bboxOf(t.q.map((q) => G.apply(M, q))) })); };
export function upright(R, p) { // 文字がまっすぐ読める向き(横倒しに表示しているページでも読むため)
  const n = new Map(); for (const t of R.texts) { const a = ((Math.round(-Math.atan2(t.u[1], t.u[0]) * 2 / Math.PI) * 90) % 360 + 360) % 360; n.set(a, (n.get(a) || 0) + t.s.length); } const best = [...n].sort((a, b) => b[1] - a[1])[0]; return !best || best[1] <= (n.get(p.rot) || 0) * 1.5 ? p.rot : best[0];
}
export function pickMarks(L) { // → [{s, x, y}] 見出しの中心
  const T = L.map((t) => ({ ...t, s: norm(t.s), y: (t.b[1] + t.b[3]) / 2 })), out = []; for (const c of T) {
    if (!CNT.test(c.s)) continue; const h = Math.max(c.h, 2), row = T.filter((t) => t !== c && Math.abs(t.y - c.y) < h * .8 && t.b[2] <= c.b[0] + h).sort((a, b) => b.b[2] - a.b[2]), run = []; let x = c.b[0]; for (const t of row) { if (x - t.b[2] > h * 8) break; run.push(t); x = Math.min(x, t.b[0]); }
    const M = run.reverse().filter((t) => MK.test(t.s) && !SEC.test(t.s) && !/^(SS|SN|SM|STK|STKR|BCR|BCP|SSC)\d+[A-Z]?$/i.test(t.s)), m = M.find((t) => t.s.length > 3) || M[0]; if (m && !out.some((o) => o.s === m.s && Math.abs(o.y - c.y) < h)) out.push({ s: m.s, x: (m.b[0] + c.b[2]) / 2, y: c.y });
  } return out;
}
export function markAt(K, x, y, H) { // その場所の製品符号。見出しは絵の下にあるものとし、どちらとも言えない所は両方出す
  if (K.length < 2) return K[0]?.s || ''; const e = H * .03, dn = K.filter((k) => k.y > y - e), y0 = dn.length ? Math.min(...dn.map((k) => k.y)) : Math.max(...K.map((k) => k.y)), R = K.filter((k) => Math.abs(k.y - y0) < e).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x)); if (R.length < 2) return R[0].s;
  const a = Math.abs(R[0].x - x), b = Math.abs(R[1].x - x); return b - a < Math.abs(R[0].x - R[1].x) * .16 ? [R[0], R[1]].sort((p, q) => p.x - q.x).map((k) => k.s).join(' / ') : R[0].s;
}
const memo = new Map();
export async function drawNo(app, p) { // → 図面番号。分からなければ ''
  if (p.dn != null) return p.dn; if (!p.src) return ''; const k = p.src + ':' + p.idx + ':' + p.rot; if (memo.has(k)) return memo.get(k);
  let r = ''; try { const pg = await app.v.docs[p.src].getPage(p.idx + 1), R = await readPage(pg, G.inv(pageMatrix(p)), p.w, p.h); pg.cleanup?.(); r = pickNo(shown(R, p), ...dispSize(p)); } catch (e) { console.warn(e); } memo.set(k, r); return r;
}
