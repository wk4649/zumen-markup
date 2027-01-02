// 重ね見の計算: 2つの絵の線の濃さを比べて、片方だけにある線と、その場所を見つける。画面には触れないので、別の処理(lapwork.js)でも動く
const KEEP = .4; // 相手のいちばん濃い所が、自分の濃さのこの割合より薄ければ「無い」とみなす
export function darkness(D, n) { // いちばん暗い成分で見る。黄色などの薄い色の線も拾う
  const o = new Uint8Array(n); for (let i = 0, j = 0; i < n; i++, j += 4) { const r = D[j], g = D[j + 1], b = D[j + 2]; o[i] = 255 - (r < g ? (r < b ? r : b) : g < b ? g : b); } return o;
}
export function grow(S, w, h, r) { // 縦横 r ドット以内で、いちばん濃い値。r が大きくても速さは同じ
  if (r < 1) return S; const k = 2 * r + 1, A = new Uint8Array(w * h), L = w + 2 * r, q = new Uint8Array(L), g = new Uint8Array(L), b = new Uint8Array(L);
  for (let y = 0, p = 0; y < h; y++, p += w) {
    q.set(S.subarray(p, p + w), r); for (let i = 0, m = 0; i < L; i++) { const v = q[i]; m = i % k && m > v ? m : v; g[i] = m; } for (let i = L - 1, m = 0; i >= 0; i--) { const v = q[i]; m = (i + 1) % k && m > v ? m : v; b[i] = m; }
    for (let x = 0; x < w; x++) { const u = b[x], v = g[x + 2 * r]; A[p + x] = u > v ? u : v; }
  }
  const H = h + 2 * r, F = new Uint8Array(H * w), B = new Uint8Array(H * w), O = new Uint8Array(w * h), zero = new Uint8Array(w), row = (y) => (y < r || y >= h + r ? zero : A.subarray((y - r) * w, (y - r + 1) * w));
  for (let y = 0; y < H; y++) { const s = row(y), p = y * w; if (y % k) for (let x = 0; x < w; x++) { const v = s[x], u = F[p - w + x]; F[p + x] = u > v ? u : v; } else F.set(s, p); }
  for (let y = H - 1; y >= 0; y--) { const s = row(y), p = y * w; if ((y + 1) % k && y < H - 1) for (let x = 0; x < w; x++) { const v = s[x], u = B[p + w + x]; B[p + x] = u > v ? u : v; } else B.set(s, p); }
  for (let y = 0; y < h; y++) { const p = y * w, f = (y + 2 * r) * w; for (let x = 0; x < w; x++) { const u = B[p + x], v = F[f + x]; O[p + x] = u > v ? u : v; } } return O;
}
export function span(Q, w, h, ins = 0) { // 四角形(傾いていてもよい)の中を、行ごとの左右の端にする。縁から ins ドットは除く
  const lo = new Int32Array(h), hi = new Int32Array(h), c = [0, 1].map((i) => Q.reduce((t, q) => t + q[i], 0) / Q.length), E = Q.map((p, i) => { const q = Q[(i + 1) % Q.length], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; let n = [-dy / l, dx / l]; if (n[0] * (c[0] - p[0]) + n[1] * (c[1] - p[1]) < 0) n = [-n[0], -n[1]]; return [n[0], n[1], n[0] * p[0] + n[1] * p[1] + ins]; });
  for (let y = 0; y < h; y++) { let a = ins, b = w - ins; if (y < ins || y >= h - ins) b = a; for (const [nx, ny, k] of E) { const v = k - ny * (y + .5); if (Math.abs(nx) < 1e-9) { if (v > 0) b = a; } else if (nx > 0) a = Math.max(a, Math.ceil(v / nx - .5)); else b = Math.min(b, Math.floor(v / nx - .5) + 1); } lo[y] = a; hi[y] = Math.max(a, b); } return [lo, hi];
}
function base(S, w, [lo, hi]) { // 地の濃さから、線とみなす濃さを決める。スキャンした図面は地が少し濃い
  const H = new Int32Array(256); let n = 0; for (let y = 0; y < lo.length; y++) for (let i = y * w + lo[y], e = y * w + hi[y]; i < e; i++) { H[S[i]]++; n++; } let m = 0, t = 0; while (m < 255 && (t += H[m]) < n / 2) m++; return Math.min(130, 30 + m * 2);
}
export function regions(U, w, h, cell, min, tot) { // 違う所を、近いものどうしで1か所にまとめる
  const gw = Math.ceil(w / cell), gh = Math.ceil(h / cell), N = gw * gh, n = new Int32Array(N), x0 = new Int32Array(N).fill(1e9), y0 = new Int32Array(N).fill(1e9), x1 = new Int32Array(N).fill(-1), y1 = new Int32Array(N).fill(-1), L = new Int32Array(N), list = [];
  for (let y = 0, i = 0; y < h; y++) { const g0 = Math.floor(y / cell) * gw; for (let x = 0; x < w; x++, i++) if (U[i]) { const g = g0 + Math.floor(x / cell); n[g]++; if (x < x0[g]) x0[g] = x; if (x > x1[g]) x1[g] = x; if (y < y0[g]) y0[g] = y; if (y > y1[g]) y1[g] = y; } }
  for (let s = 0; s < N; s++) {
    if (L[s] || n[s] < min) continue; const id = list.length + 1, st = [s], R = { b: [1e9, 1e9, -1, -1], n: 0 }; L[s] = id; const put = (g) => { R.n += n[g]; R.b = [Math.min(R.b[0], x0[g]), Math.min(R.b[1], y0[g]), Math.max(R.b[2], x1[g] + 1), Math.max(R.b[3], y1[g] + 1)]; }; put(s);
    while (st.length) { const g = st.pop(), cx = g % gw, cy = (g - cx) / gw; for (let y = Math.max(0, cy - 2); y <= Math.min(gh - 1, cy + 2); y++) for (let x = Math.max(0, cx - 2); x <= Math.min(gw - 1, cx + 2); x++) { const q = y * gw + x; if (L[q] || !n[q] || (n[q] < min && Math.max(Math.abs(x - cx), Math.abs(y - cy)) > 1)) continue; L[q] = id; put(q); if (n[q] >= min) st.push(q); } } list.push(R);
  }
  const ok = list.map((r) => r.n >= tot); for (let y = 0, i = 0; y < h; y++) { const g0 = Math.floor(y / cell) * gw; for (let x = 0; x < w; x++, i++) if (U[i]) { const l = L[g0 + Math.floor(x / cell)]; if (!l || !ok[l - 1]) U[i] = 0; } } // 小さなごみは、違いに数えず色も付けない
  return list.filter((r, i) => ok[i]).map((r) => r.b);
}
const un = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], gap = (a, b) => Math.max(a[0] - b[2], b[0] - a[2], a[1] - b[3], b[1] - a[3]);
export function join(L, d, ok = () => true) { // 近い枠どうしを1つに。ok(i, j): まとめてよい組み合わせ
  const B = L.map((b, i) => ({ b, i: [i] })); for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) if (gap(B[i].b, B[j].b) <= d && B[i].i.some((x) => B[j].i.some((y) => ok(x, y)))) { B[i] = { b: un(B[i].b, B[j].b), i: [...B[i].i, ...B[j].i] }; B.splice(j, 1); j = i; } return B.map((x) => x.b);
}
export function order(L, h) { const d = Math.max(1, h / 9), k = (b) => Math.floor((b[1] + b[3]) / 2 / d) * 1e6 + (b[0] + b[2]) / 2; return [...L].sort((a, b) => k(a) - k(b)); } // 上の段から、左から右へ
function half(S, w, h) { const W = w >> 1, H = h >> 1, o = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0, i = y * W, p = 2 * y * w; x < W; x++, i++, p += 2) o[i] = (S[p] + S[p + 1] + S[p + w] + S[p + w + 1] + 2) >> 2; return [o, W, H]; }
export function best(a, b, w, h, R) { // a をどれだけずらすと b にいちばん重なるか。粗い絵で見込みのある所をいくつか選び、細かくしながら確かめて、いちばん重なる所を答える
  const P = [[a, b, w, h]]; while (R / 2 ** (P.length - 1) > 34 || (P.length < 4 && P.at(-1)[2] > 260)) { const [s, t, x, y] = P.at(-1); if (x < 40 || y < 40) break; const A = half(s, x, y), B = half(t, x, y); P.push([A[0], B[0], A[1], A[2]]); } let C = [[0, 0]], out = null;
  for (let l = P.length - 1; l >= 0; l--) {
    const [s, t, x, y] = P[l], top = l === P.length - 1, r = top ? Math.ceil(R / 2 ** l) + 1 : 2, m = r + Math.max(...C.flat().map(Math.abs)) + 2, W = x + 2 * m, T = new Uint8Array(W * (y + 2 * m)); for (let j = 0; j < y; j++) T.set(t.subarray(j * x, (j + 1) * x), (j + m) * W + m);
    const I = [], lim = top ? 50000 : 160000, thr = Math.max(4, 26 >> l); let n = 0; for (let i = 0; i < s.length; i++) if (s[i] > thr) n++; const st = Math.max(1, n / lim); let c = 0, nx = 0; for (let i = 0; i < s.length; i++) if (s[i] > thr && c++ >= nx) { nx += st; I.push(i); } if (!I.length) return null;
    const K = new Int32Array(I.length), V = new Uint8Array(I.length); I.forEach((i, j) => { const q = i % x; K[j] = (((i - q) / x) + m) * W + q + m; V[j] = s[i]; }); const score = (dx, dy) => { const o = dy * W + dx; let z = 0; for (let j = 0; j < K.length; j++) z += V[j] * T[K[j] + o]; return z; };
    const see = (at, r) => { const L = []; for (let dy = at[1] - r; dy <= at[1] + r; dy++) for (let dx = at[0] - r; dx <= at[0] + r; dx++) L.push([dx, dy, score(dx, dy)]); return L; }, near = ([dx, dy, z]) => z * (1 - .12 * Math.min(1, (dx * dx + dy * dy) * 4 ** l / (R * R || 1))), hi = (L) => L.sort((p, q) => near(q) - near(p)); // 同じ形が並ぶ図面で、となりへ飛ばないよう、近い方を少しひいきする
    const L = []; for (const q of hi(top ? see(C[0], r) : C.flatMap((at) => hi(see(at, r)).slice(0, 1)))) { if (L.length === (top ? 6 : l ? 4 : 2)) break; if (!L.some((o) => Math.max(Math.abs(o[0] - q[0]), Math.abs(o[1] - q[1])) < (top ? 3 : 2))) L.push(q); }
    if (l) C = L.map((q) => [q[0] * 2, q[1] * 2]); else { const [dx, dy, z] = L[0], sub = (i) => { const d = [0, 0]; d[i] = 1; const p = score(dx - d[0], dy - d[1]), q = score(dx + d[0], dy + d[1]), k = p - 2 * z + q; return k < 0 ? Math.max(-.5, Math.min(.5, (p - q) / (2 * k))) : 0; }; out = { dx: dx + sub(0), dy: dy + sub(1), gain: z / Math.max(1, score(0, 0)), alt: L[1] ? L[1][2] / z : 0 }; } // gain: 今の位置の何倍重なるか, alt: 2番目に合う所が、どれだけ近い合い方か
  } return out;
}
export function cover(a, b, w, h, dx, dy, r) { // ずらして重ねたとき、a の線のうち b にも線がある割合。線の多い図面ほど偶然に重なるので、その分を引く(0=偶然と同じ 1=すべて重なる)
  const g = grow(b, w, h, r); dx = Math.round(dx); dy = Math.round(dy); let n = 0, k = 0, x0 = w, y0 = h, x1 = 0, y1 = 0; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (a[i] > 60) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; const u = x + dx, v = y + dy; if (u >= 0 && v >= 0 && u < w && v < h && g[v * w + u] > a[i] * KEEP) k++; } if (!n) return 0;
  let f = 0, m = 0; for (let y = Math.max(0, y0 + dy); y <= Math.min(h - 1, y1 + dy); y += 2) for (let x = Math.max(0, x0 + dx); x <= Math.min(w - 1, x1 + dx); x += 2) { m++; if (g[y * w + x] > 60) f++; } f /= m || 1; return f > .97 ? 0 : (k / n - f) / (1 - f);
}
export class Engine {
  constructor() { this.L = {}; } // L[番号]: 0=全体 1=見えている所 2=細かく調べている所。U: 違う所の印, V: 細かく調べた結果の印
  ink(w, h, buf, [r, g, b]) { const D = new Uint8ClampedArray(buf), d = darkness(D, w * h); for (let i = 0, j = 0; i < d.length; i++, j += 4) { D[j] = r; D[j + 1] = g; D[j + 2] = b; D[j + 3] = d[i]; } return { buf }; } // 白い地を消して、線だけを1色にする
  put(l, k, w, h, buf) { // k: a=重ねる方(ink で作った絵) b=下の図面
    const o = this.L[l] ||= {}, D = new Uint8ClampedArray(buf), n = w * h; if (o.w !== w || o.h !== h) this.L[l] = { w, h }; const L = this.L[l]; if (k === 'b') L.b = darkness(D, n); else { const a = L.a = new Uint8Array(n); for (let i = 0, j = 3; i < n; i++, j += 4) a[i] = D[j]; } L[k + 'm'] = null; return true;
  }
  run(l, o) { // o: { q: 重ねる範囲の4すみ, r: 同じとみなすずれ, cell, min, tot, hot: 字が違うと分かっている所, clip: 調べる部分 }(すべてドット)
    const L = this.L[l]; if (!L?.a || !L.b) return null; const { w, h, a, b } = L; for (const k of ['a', 'b']) if (L.r !== o.r || !L[k + 'm']) L[k + 'm'] = grow(L[k], w, h, o.r); L.r = o.r; L.q = span(o.q, w, h); const [lo, hi] = span(o.q, w, h, o.r + 1), c = o.clip; if (c) for (let y = 0; y < h; y++) { lo[y] = Math.max(lo[y], c[0]); hi[y] = y < c[1] || y >= c[3] ? lo[y] : Math.max(lo[y], Math.min(hi[y], c[2])); } const { am, bm } = L, ta = base(a, w, [lo, hi]), tb = base(b, w, [lo, hi]), U = L.U = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let i = y * w + lo[y], e = y * w + hi[y]; i < e; i++) { const p = a[i], q = b[i]; if (p > ta && bm[i] < p * KEEP) U[i] = 1; else if (q > tb && am[i] < q * KEEP) U[i] = 2; } let R = regions(U, w, h, o.cell, o.min, o.tot);
    for (const t of o.hot || []) { const [x0, y0, x1, y1] = [Math.max(0, Math.floor(t[0])), Math.max(0, Math.floor(t[1])), Math.min(w, Math.ceil(t[2])), Math.min(h, Math.ceil(t[3]))]; if (x1 <= x0 || y1 <= y0 || (c && (x0 >= c[2] || x1 <= c[0] || y0 >= c[3] || y1 <= c[1]))) continue; let n = 0; for (let y = y0; y < y1; y++) for (let x = Math.max(x0, lo[y]), e = Math.min(x1, hi[y]); x < e; x++) { const i = y * w + x, p = a[i], q = b[i]; if ((U[i] = p > ta && q < p * .5 ? 1 : q > tb && p < q * .5 ? 2 : 0)) n++; } if (n < 2) continue; const k = R.findIndex((r) => gap(r, t) <= o.cell / 2); if (k < 0) R.push([x0, y0, x1, y1]); else R[k] = un(R[k], [x0, y0, x1, y1]); }
    L.V = null; return order(R, h);
  }
  fold(f, l, s, ox, oy) { // 細かく調べた結果(f)を、全体の絵(l)の同じ所へ移す
    const { w, h, U } = this.L[f], T = this.L[l], V = T.N ||= new Uint8Array(T.w * T.h); for (let y = 0, i = 0; y < h; y++) { const Y = Math.floor((y + .5) * s + oy); if (Y < 0 || Y >= T.h) { i += w; continue; } for (let x = 0; x < w; x++, i++) if (U[i]) { const X = Math.floor((x + .5) * s + ox); if (X < 0 || X >= T.w) continue; const k = Y * T.w + X; V[k] = V[k] && V[k] !== U[i] ? 3 : U[i]; } } return true;
  }
  fine(l, on) { const T = this.L[l]; if (on) { T.V = T.N || new Uint8Array(T.w * T.h); T.N = null; } else T.N = T.V = null; return true;
  }
  pic(l, o) { // 結果の絵。o: { c1, c2: 色, op, same: 同じ線の濃さ, clear: 違う所の線だけ(図面に貼る用) }
    const { w, h, a, b, q: [lo, hi], V } = this.L[l], U = V || this.L[l].U, low = V ? .5 : 0, buf = new ArrayBuffer(w * h * 4), D = new Uint8ClampedArray(buf), F = new Uint32Array(buf), G1 = Uint8Array.from({ length: 256 }, (_, v) => Math.round(255 - v * o.same)), C = [null, o.c1, o.c2];
    for (let y = 0; y < h; y++) for (let i = y * w + lo[y], e = y * w + hi[y]; i < e; i++) { let u = U[i]; if (u === 3) u = a[i] > b[i] ? 1 : 2; if (!u) { if (!o.clear) { const p = a[i], q = b[i], v = G1[p > q ? p : q]; F[i] = 0xff000000 | v << 16 | v << 8 | v; } continue; } const c = C[u], j = i * 4, k = Math.max(low, Math.min(1, (u === 1 ? a[i] : b[i]) / 120)) * o.op; if (o.clear) { D[j] = c[0]; D[j + 1] = c[1]; D[j + 2] = c[2]; D[j + 3] = k * 255; } else { D[j] = 255 + (c[0] - 255) * k; D[j + 1] = 255 + (c[1] - 255) * k; D[j + 2] = 255 + (c[2] - 255) * k; D[j + 3] = 255; } } return { buf };
  }
  best(l, R) { const L = this.L[l]; return L?.a && L.b ? best(L.a, L.b, L.w, L.h, R) : null; }
  seek(l, R, r) { const L = this.L[l], o = this.best(l, R); this.free(l); return o && { ...o, fit: cover(L.a, L.b, L.w, L.h, o.dx, o.dy, r) }; } // 位置と、どれだけ重なったか
  free(l) { if (l == null) this.L = {}; else delete this.L[l]; return true; }
}
