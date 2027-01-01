// 拡大図の吹き出し: 囲んだ所を拡大した絵にして、ページの空いた所へ置く。元の所の枠と線でつなぐ
import * as G from './geom.js';
import * as S from './shapes.js';
import { dispSize } from './model.js';
export async function space(app, p, b, w, h) { // 空いている所をさがす(表示座標の左上)。b: 囲んだ所
  const [W, H] = dispSize(p), s = 200 / Math.max(W, H), c = await app.crop(p, s, 0, 0, W, H), n = c.width, m = c.height, D = c.getContext('2d').getImageData(0, 0, n, m).data, I = new Float64Array((n + 1) * (m + 1)); c.width = c.height = 0;
  for (let y = 0; y < m; y++) { let r = 0; for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; r += Math.min(1, (255 - Math.min(D[i], D[i + 1], D[i + 2])) / 90); I[(y + 1) * (n + 1) + x + 1] = I[y * (n + 1) + x + 1] + r; } }
  const sum = (x0, y0, x1, y1) => { const q = (v, k) => G.clamp(Math.round(v * s), 0, k), a = q(x0, n), z = q(x1, n), d = q(y0, m), e = q(y1, m), g = (x, y) => I[y * (n + 1) + x]; return (g(z, e) - g(a, e) - g(z, d) + g(a, d)) / Math.max(1, (z - a) * (e - d)); };
  const e = Math.min(W, H) * .02, st = Math.max(W, H) / 70, cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; let best = [G.clamp(b[2] + e, 0, Math.max(0, W - w)), G.clamp(b[1] - h - e, 0, Math.max(0, H - h))], min = 1e9;
  for (let y = e; y + h <= H - e; y += st) for (let x = e; x + w <= W - e; x += st) { if (x < b[2] + e && x + w > b[0] - e && y < b[3] + e && y + h > b[1] - e) continue; const k = sum(x - e / 2, y - e / 2, x + w + e / 2, y + h + e / 2) * 6 + Math.hypot(x + w / 2 - cx, y + h / 2 - cy) / Math.hypot(W, H); if (k < min) { min = k; best = [x, y]; } }
  return best;
}
export async function zoomPic(T, p, b) { // b: ページ座標の範囲
  const ui = T.ui, app = ui.app, st = T.st('zpic'), R = G.rotMat(p.rot, p.w, p.h), I = G.inv(R), [W, H] = dispSize(p); b = [G.clamp(b[0], 0, p.w), G.clamp(b[1], 0, p.h), G.clamp(b[2], 0, p.w), G.clamp(b[3], 0, p.h)]; const d = G.bboxOf(G.corners(b).map((q) => G.apply(R, q))), w = d[2] - d[0], h = d[3] - d[1]; if (!(w > 1 && h > 1)) return null;
  const k = Math.min(st.mag, W * .7 / w, H * .7 / h), less = k < st.mag - .05;
  try {
    await ui.busy('拡大図を作っています'); const s = Math.min(k * 3.4, 2600 / Math.max(w, h), Math.sqrt(4e6 / (w * h))), c0 = await app.crop(p, s, d[0], d[1], w, h), id = S.uid(); let c = c0; if (st.round) { c = document.createElement('canvas'); c.width = c0.width; c.height = c0.height; const x = c.getContext('2d'); x.ellipse(c.width / 2, c.height / 2, c.width / 2, c.height / 2, 0, 0, 7); x.clip(); x.drawImage(c0, 0, 0); c0.width = c0.height = 0; } // 丸のときは外側を透明に
    const url = c.toDataURL('image/png'); c.width = c.height = 0; const at = await space(app, p, d, w * k, h * k), o = G.apply(I, [at[0] + w * k / 2, at[1] + h * k / 2]); if (!T.m.page(p.id)) return null; T.m.doc.assets[id] = url;
    const a = { id: S.uid(), type: 'image', x: o[0] - w * k / 2, y: o[1] - h * k / 2, w: w * k, h: h * k, angle: T.up0(p), asset: id, op: st.op ?? 1, color: st.color, width: st.width, zb: G.corners(d).map((q) => G.apply(I, q)), ...(st.round ? { zr: true } : {}), t: Date.now() };
    T.m.add(p.id, a); T.use('select'); T.m.select([a.id]); ui.toast(less ? `ページに入るよう、${Math.round(k * 10) / 10}倍にしました。ドラッグで動かせます` : '空いた所に置きました。ドラッグで動かせます'); return a;
  } catch (e) { console.error(e); ui.toast('拡大図を作れませんでした'); return null; } finally { ui.busy(''); }
}
