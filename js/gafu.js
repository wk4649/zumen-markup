// キャラクタースタンプの画風。絵は art/ にあり、使う画風の分だけを読み込んで、端末に控える(全部で12MBあるため、はじめの取り込みには入れない)
// 体(言葉なし)と言葉は別の絵。言葉は選べるので、描くときに重ねる。作り方は 提案_TF君/gafu34 の layers.py → pack.py
export const STY = { water: '水彩', pencil: '色えんぴつ', torn: 'ちぎり絵', crayon: 'クレヨン', sumi: '筆と墨', poster: 'ポスター' };
export const sty = (s) => (Object.hasOwn(STY, s || '') ? s : ''); // 知らない画風は「いまの絵」
const ART = 'e5aab7d0', BOX = 'tfart-' + ART, BASE = new URL('../art/', import.meta.url).href, keep = new Map(); // ART: 絵の中身の印。絵を変えると make_sw.py が知らせる
const W = 320, H = 360, K = 1.5, LOW = 48, UP = { torn: 4, crayon: 5 }, CUT = { water: 331, pencil: 313, torn: 317, crayon: 313, sumi: 345, poster: 291 }; // CUT: 言葉なしのとき、下の余白を詰めた高さ。UP: 言葉の白いふちが端で切れないよう、上げる分
const BLUE = ' a-bacchiri a-tasukari a-check b04 b07 b11 b17 ', NAVY = ' a-saiko a-ganbari a-chosi b01 b08 b09 b13 b14 b16 b19 b21 ', band = (ch) => 'b-' + (BLUE.includes(` ${ch} `) ? 'B' : NAVY.includes(` ${ch} `) ? 'K' : 'R'); // ポスターの帯の色

// ---- 絵を読む ----
let box = null; const store = () => (box ||= (async () => { if (!globalThis.caches) return null; for (const k of await caches.keys()) if (k.startsWith('tfart-') && k !== BOX) await caches.delete(k); return caches.open(BOX); })().catch(() => null)); // 古い絵の控えは消す
async function get(u) { const c = await store(), h = await c?.match(u).catch(() => null); if (h) return h.blob(); const r = await fetch(u); if (!r.ok) throw new Error(`絵がありません ${r.status} ${u}`); if (c) await c.put(u, r.clone()).catch(() => {}); return r.blob(); } // 空きがなくて控えられなくても、絵は出す
function pic(st, n) {
  const k = `${st}/${n}`, had = keep.get(k); if (had) return had;
  const p = get(`${BASE}${k}.webp?v=${ART}`).then(async (b) => { const u = URL.createObjectURL(b), m = new Image(); try { m.src = u; await m.decode(); } finally { URL.revokeObjectURL(u); } return m; });
  keep.set(k, p); p.then(() => { if (!/^[wb]-/.test(n)) keep.delete(k); }, () => setTimeout(() => keep.delete(k), 1500)); return p; // 読んでいる間は二重に取りに行かない。言葉と帯はくり返し使うので持っておく
}
// ---- 書き文字のない言葉(自分で書いた言葉・ベトナム語)は、端末の書体を画風に合わせて描く ----
const COL = { pencil: ['#e2483d', '#f08a1c', '#2f9a58', '#3f7fd0', '#8a5cc8', '#e0587f'], torn: ['#e0503e', '#ee8a22', '#2f9a62', '#3a7fc9', '#8a62c4', '#e0628a'], crayon: ['#e8305a', '#2f86dc', '#3fa84a', '#f0641e', '#8a4fd0'] };
const C0 = (st) => !!COL[st], VN = /[À-ỹ]/, KANJI = /[\u3040-\u30ff\u3400-\u9fff\uff01-\uff60]/, TURN = /[ー〜～\-―…‥()（）「」『』【】]/, SMALL = /[っゃゅょゎぁぃぅぇぉッャュョヮヵヶァィゥェォ]/, TEN = /[、。，．]/, GOTHIC = '"Hiragino Sans","BIZ UDPGothic","Yu Gothic UI",Meiryo,"Segoe UI",sans-serif';
const font = (st, t, z) => (st === 'sumi' ? `900 ${z}px ${VN.test(t) ? '"Times New Roman"' : 'HGGyoshotai,"Hiragino Mincho ProN","Yu Mincho","BIZ UDPMincho"'},serif` : `900 ${z}px ${VN.test(t) ? '"Segoe UI","Helvetica Neue",Roboto,"Noto Sans",sans-serif' : 'HGPSoeiKakupoptai,' + GOTHIC}`);
const chars = (t) => (globalThis.Intl?.Segmenter ? [...new Intl.Segmenter().segment(t)].map((x) => x.segment) : [...t]), sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export const across = (st, t) => st === 'sumi' && !KANJI.test(t); // 筆と墨でも、たて書きにできない言葉は下に横書き
function type(st, t, col, w, h, k) {
  const c = sheet(w, h), g = c.getContext('2d'); g.scale(k, k); g.textBaseline = 'middle'; g.lineJoin = 'round'; t = t.normalize('NFC');
  if (st === 'sumi' && !across(st, t)) { // たて書き
    const L = chars(t.replace(/\s+/g, '')), z = Math.min(54, 262 / L.length); g.font = font(st, t, z); g.textAlign = 'center'; g.fillStyle = '#1d1b1f'; L.forEach((ch, i) => { g.save(); g.translate(288, 16 + z * (i + .5)); if (TURN.test(ch)) g.rotate(Math.PI / 2); else if (SMALL.test(ch)) g.translate(z * .1, -z * .1); else if (TEN.test(ch)) g.translate(z * .58, -z * .58); g.fillText(ch, 0, 0); g.restore(); }); return c;
  }
  const max = st === 'poster' ? 54 : 46, full = st === 'poster' ? 264 : 296; g.font = font(st, t, max); const z = Math.min(max, max * full / Math.max(1, g.measureText(t).width)); g.font = font(st, t, z);
  const y = Math.min(st === 'sumi' ? 372 : st === 'poster' ? 311 : 329, h / k - 5 - (st === 'torn' ? z * .09 + 4 : C0(st) ? z * .03 : 0) - (g.measureText(t).actualBoundingBoxDescent || z / 2)); // 下に出る字(g や ạ)も、ふちまで入れる
  const L = chars(t), ws = L.map((ch) => g.measureText(ch).width), all = ws.reduce((a, b) => a + b, 0); let x = 160 - all / 2, n = 0; const C = COL[st];
  L.forEach((ch, i) => {
    const turn = C ? Math.sin(i * 2.3 + 1) * .06 : 0; g.save(); g.translate(x + ws[i] / 2, y + (C ? Math.sin(i * 1.7) * z * .03 : 0)); g.rotate(turn); g.textAlign = 'center'; x += ws[i];
    if (st === 'torn') { g.shadowColor = '#00000050'; g.shadowBlur = 2.5 * k; g.shadowOffsetX = g.shadowOffsetY = 1.1 * k; g.strokeStyle = '#faf7ee'; g.lineWidth = z * .17; g.strokeText(ch, 0, 0); g.shadowColor = 'transparent'; }
    g.fillStyle = C ? C[(ch.trim() ? n++ : n) % C.length] : st === 'water' ? col : st === 'poster' ? '#f6ebcf' : '#1d1b1f'; g.fillText(ch, 0, 0); g.restore();
  });
  const over = (op, f) => { g.save(); g.globalCompositeOperation = op; f(); g.restore(); }, x0 = 160 - all / 2, rnd = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  if (st === 'water') over('source-atop', () => { const q = g.createLinearGradient(0, y - z / 2, 0, y + z / 2); q.addColorStop(0, '#ffffff38'); q.addColorStop(.5, '#ffffff00'); q.addColorStop(1, '#20104855'); g.fillStyle = q; g.fillRect(0, y - z, W, z * 2); for (let i = 0; i < 9; i++) { const a = x0 + all * rnd(i), b = y + (rnd(i + 20) - .5) * z, r = z * (.25 + .35 * rnd(i + 40)), o = g.createRadialGradient(a, b, 0, a, b, r); o.addColorStop(0, i % 2 ? '#ffffff4c' : '#3018502e'); o.addColorStop(1, '#ffffff00'); g.fillStyle = o; g.fillRect(a - r, b - r, r * 2, r * 2); } });
  if (st === 'pencil') over('destination-out', () => { g.strokeStyle = '#000'; for (let i = -z; i < all + z; i += 2.6) { g.globalAlpha = .2 + .35 * rnd(i); g.lineWidth = .5 + .5 * rnd(i + 9); g.beginPath(); g.moveTo(x0 + i, y + z * .7); g.lineTo(x0 + i + z * .9, y - z * .7); g.stroke(); } });
  if (st === 'crayon') over('destination-out', () => { for (let i = 0, N = all * z / 3.2; i < N; i++) { g.globalAlpha = .35 + .6 * rnd(i + .3); g.fillRect(x0 + all * rnd(i), y - z * .62 + z * 1.24 * rnd(i + .5), .7 + rnd(i + .7), .7 + rnd(i + .9)); } });
  return c;
}
function halo(g, c, r) { const q = sheet(c.width, c.height), x = q.getContext('2d'); for (let i = 0; i < 12; i++) x.drawImage(c, r * Math.cos(i * Math.PI / 6), r * Math.sin(i * Math.PI / 6)); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, q.width, q.height); g.drawImage(q, 0, 0); } // 図面の線の上でも読めるよう、字の下を白く
// s: {ch, st}、w: {t: 言葉, c: 色, k: 書き文字の名前(なければ端末の書体)}、px: 高さ(0なら絵のままの細かさ)
export async function paint(s, w, px = 0) {
  const st = s.st, h = !w.t ? CUT[st] : !w.k && across(st, w.t) ? H + LOW : H, k = px ? px / h : K, c = sheet(Math.round(W * k), Math.round(h * k)), g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  const [body, word, strip] = await Promise.all([pic(st, s.ch), w.t && w.k ? pic(st, 'w-' + (w.k === 'iine' && s.ch === 'a-iine' ? 'iine0' : w.k)) : null, w.t && st === 'poster' ? pic(st, band(s.ch)) : null]), put = (x, m) => x.drawImage(m, 0, 0, W * k, H * k);
  let L = null; if (word) { L = sheet(c.width, c.height); const x = L.getContext('2d'); x.imageSmoothingQuality = 'high'; x.translate(0, -(UP[st] || 0) * k); put(x, word); } else if (w.t) L = type(st, w.t, w.c, c.width, c.height, k);
  if (L && !strip) halo(g, L, 2.4 * k); put(g, body); if (strip) put(g, strip); if (L) g.drawImage(L, 0, 0); return c;
}
