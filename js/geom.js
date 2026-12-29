// 座標計算(すべて純粋関数)。座標は左上原点・y下向き・pt単位。
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const polyLen = (p) => p.reduce((s, q, i) => (i ? s + dist(p[i - 1], q) : 0), 0);
export const signedArea = (p) => p.reduce((s, q, i) => { const n = p[(i + 1) % p.length]; return s + q[0] * n[1] - n[0] * q[1]; }, 0) / 2;
export const polyArea = (p) => Math.abs(signedArea(p));
// p[1] を頂点とする角度(0〜180度)
export function angleDeg(p) {
  const a = Math.atan2(p[0][1] - p[1][1], p[0][0] - p[1][0]), b = Math.atan2(p[2][1] - p[1][1], p[2][0] - p[1][0]);
  const d = Math.abs(a - b) * 180 / Math.PI;
  return d > 180 ? 360 - d : d;
}
export function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const t = l ? clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l, 0, 1) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
export function pathDist(p, pts, closed) {
  if (pts.length === 1) return dist(p, pts[0]);
  let m = Infinity;
  for (let i = 1; i < pts.length; i++) m = Math.min(m, segDist(p, pts[i - 1], pts[i]));
  if (closed) m = Math.min(m, segDist(p, pts[pts.length - 1], pts[0]));
  return m;
}
export function inPoly(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
// 行列 [a,b,c,d,e,f]: x'=ax+cy+e, y'=bx+dy+f
export const apply = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
export const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]; // m∘n
export function inv(m) {
  const d = m[0] * m[3] - m[1] * m[2];
  return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d];
}
export function rotAbout(c, rad) {
  const s = Math.sin(rad), k = Math.cos(rad);
  return [k, s, -s, k, c[0] - k * c[0] + s * c[1], c[1] - s * c[0] - k * c[1]];
}
// ページ表示座標(もとの/Rotate適用後)→ PDF座標
export function baseToPdf(view, R) {
  const [x0, y0, x1, y1] = view;
  return R === 90 ? [0, 1, 1, 0, x0, y0] : R === 180 ? [-1, 0, 0, 1, x1, y0] : R === 270 ? [0, -1, -1, 0, x1, y1] : [1, 0, 0, -1, x0, y1];
}
// ページ表示座標 → 追加回転後の表示座標
export function rotMat(rot, w, h) {
  return rot === 90 ? [0, 1, -1, 0, h, 0] : rot === 180 ? [-1, 0, 0, -1, w, h] : rot === 270 ? [0, -1, 1, 0, 0, w] : [1, 0, 0, 1, 0, 0];
}
export function bboxOf(pts, pad = 0) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const p of pts) { if (p[0] < a) a = p[0]; if (p[1] < b) b = p[1]; if (p[0] > c) c = p[0]; if (p[1] > d) d = p[1]; }
  return [a - pad, b - pad, c + pad, d + pad];
}
export const boxUnion = (p, q) => [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])];
export const boxHit = (p, q) => p[0] <= q[2] && p[2] >= q[0] && p[1] <= q[3] && p[3] >= q[1];
export const corners = (b) => [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
// 線の間引き(Ramer–Douglas–Peucker)。3番目以降の値(筆圧)は保持
export function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [i, j] = st.pop(); let m = 0, k = -1;
    for (let n = i + 1; n < j; n++) {
      const t = (n - i) / (j - i), pr = Math.abs((pts[n][2] ?? .5) - ((pts[i][2] ?? .5) * (1 - t) + (pts[j][2] ?? .5) * t));
      const d = Math.max(segDist(pts[n], pts[i], pts[j]), pr * tol * 5);
      if (d > m) { m = d; k = n; }
    }
    if (m > tol) { keep[k] = 1; st.push([i, k], [k, j]); }
  }
  return pts.filter((_, i) => keep[i]);
}
// 水平・垂直・45度に吸着
export function snap45(a, b) {
  const an = Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) / (Math.PI / 4)) * Math.PI / 4;
  const l = (b[0] - a[0]) * Math.cos(an) + (b[1] - a[1]) * Math.sin(an);
  return [a[0] + l * Math.cos(an), a[1] + l * Math.sin(an)];
}
// 円(中心c, 半径r)で線を切り、残った部分の配列を返す(部分消し)
export function cutPath(pts, c, r) {
  const out = []; let cur = [];
  const lerp = (a, b, t) => a.map((v, i) => v + ((b[i] ?? v) - v) * t);
  const flush = () => { if (cur.length > 1) out.push(cur); cur = []; };
  if (pts.length === 1) return dist(pts[0], c) <= r ? [] : [pts];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], fx = a[0] - c[0], fy = a[1] - c[1];
    const A = dx * dx + dy * dy, B = 2 * (fx * dx + fy * dy), C = fx * fx + fy * fy - r * r, D = B * B - 4 * A * C;
    if (!cur.length && C > 0) cur.push(a);
    if (A === 0 || D <= 0) { if (C > 0) cur.push(b); continue; }
    const s = Math.sqrt(D), t1 = (-B - s) / (2 * A), t2 = (-B + s) / (2 * A);
    if (t2 <= 0 || t1 >= 1) { cur.push(b); continue; }
    if (t1 > 0) { cur.push(lerp(a, b, t1)); flush(); } else cur = [];
    if (t2 < 1) cur = [lerp(a, b, t2), b];
  }
  flush();
  return out;
}
