// 計算だけ(画面なし): 式・直角三角形・比・時間の表示
const norm = (s) => String(s ?? '').normalize('NFKC').replace(/[,\s、]/g, '').replace(/[−‐–—ー]/g, '-').replace(/[×*✕xX]/g, '*').replace(/[÷/]/g, '/');
export function evalExpr(src) { // 式の答え。読めないときは NaN(evalは使わない)
  const s = String(src ?? '').replace(/²/g, '^2;'), T = norm(s).match(/\d+\.?\d*|\.\d+|[-+*/^()√%;]|./g) || []; let i = 0; if (!T.length) return NaN;
  const bad = () => { throw Error('expr'); }, sum = () => { let v = mul(); while (T[i] === '+' || T[i] === '-') v = T[i++] === '+' ? v + mul() : v - mul(); return v; };
  const mul = () => { let v = un(); for (;;) { if (T[i] === '*') { i++; v *= un(); } else if (T[i] === '/') { i++; v /= un(); } else if (T[i] === '(' || T[i] === '√' || (/^[\d.]/.test(T[i] || '') && /^[);%]$/.test(T[i - 1]))) v *= un(); else return v; } };
  const un = () => (T[i] === '-' ? (i++, -un()) : T[i] === '+' ? (i++, un()) : pow());
  const pow = () => { let v = post(); while (T[i] === '^') { i++; const e = T[i] === '-' ? (i++, -post()) : post(); v **= e; if (T[i] === ';') i++; } return v; };
  const post = () => { let v = atom(); while (T[i] === '%') { i++; v /= 100; } return v; };
  const atom = () => { const t = T[i++]; if (t === '(') { const v = sum(); if (i < T.length && T[i++] !== ')') bad(); return v; } if (t === '√') return Math.sqrt(post()); if (/^(\d|\.\d)/.test(t || '')) return +t; return bad(); };
  try { const v = sum(); return i === T.length && isFinite(v) ? +v.toPrecision(13) : NaN; } catch { return NaN; }
}
export const fmt = (n, d = 8) => (Number.isFinite(n) ? (Math.abs(n) >= 1e15 || (n && Math.abs(n) < .5 * 10 ** -d) ? n.toPrecision(6) : (+n.toFixed(d) || 0).toLocaleString('en-US', { maximumFractionDigits: d })) : '');
const D = Math.PI / 180;
export function triangle(g) { // a:ヨコ b:タテ c:ナナメ t:角度(度) s:勾配(10に対するタテ)。2つ渡すと全部を返す。できなければ null
  let { a, b, c, t, s } = g; if ([a, b, c].some((v) => v != null && !(v > 0))) return null; if (s != null) { if (!(s > 0)) return null; t = Math.atan(s / 10) / D; } if (t != null && !(t > 0 && t < 90)) return null;
  if (t != null) { const r = t * D; if (a != null) { b = a * Math.tan(r); c = a / Math.cos(r); } else if (b != null) { a = b / Math.tan(r); c = b / Math.sin(r); } else if (c != null) { a = c * Math.cos(r); b = c * Math.sin(r); } else return null; }
  else if (a != null && b != null) c = Math.hypot(a, b); else if (a != null && c != null && c > a) b = Math.sqrt((c - a) * (c + a)); else if (b != null && c != null && c > b) a = Math.sqrt((c - b) * (c + b)); else return null;
  return { a, b, c, t: t ?? Math.atan2(b, a) / D, s: s ?? b / a * 10 };
}
export function pitch({ s, p, t, h }, b) { // 勾配: s:10に対して p:100に対して t:角度(度) h:高低差(平面のタテ b が要る)。1つ渡すと全部を返す
  if (h != null) { if (!(b > 0)) return null; s = h / b * 10; } else if (p != null) s = p / 10; else if (t != null) { if (!(t < 90)) return null; s = Math.tan(t * D) * 10; } if (!(s >= 0)) return null;
  return { s, p: p ?? s * 10, t: t ?? Math.atan(s / 10) / D, h: h ?? (b > 0 ? b * s / 10 : undefined) };
}
export function brace(a, b, h) { // 屋根面のブレース。a:勾配と直角の平面寸法 b:勾配の方向の平面寸法 h:高低差
  const L = Math.hypot(a, b, h); return { L, r: Math.hypot(b, h), t: Math.atan2(Math.hypot(b, h), a) / D, i: Math.asin(h / L) / D };
}
export function ratio(r) { // a:b = c:d。空いている1つを返す
  const { a, b, c, d } = r, e = ['a', 'b', 'c', 'd'].filter((k) => r[k] == null); if (e.length !== 1) return null; const v = { a: () => b * c / d, b: () => a * d / c, c: () => a * d / b, d: () => b * c / a }[e[0]](); return Number.isFinite(v) ? { k: e[0], v } : null;
}
export const hms = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)), z = (n) => String(n).padStart(2, '0'); return `${Math.floor(s / 3600)}:${z(Math.floor(s / 60) % 60)}:${z(s % 60)}`; };
export function parseHm(s) { const p = norm(String(s ?? '').replace(/時間?|小時/g, ':').replace(/分/g, '')).split(':').filter((x) => x !== '').map(Number); if (!p.length || p.length > 3 || p.some((v) => !(v >= 0))) return NaN; if (p.length === 1) return p[0] * 6e4; return (p[0] * 3600 + p[1] * 60 + (p[2] || 0)) * 1000; } // 「1:30」=1時間30分、「45」=45分
