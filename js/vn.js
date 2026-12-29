// ベトナム語の文字。標準書体(Helvetica/Times)にない記号は、もとの字に線を足して描く。書体ファイルの埋め込みが要らない
const ALL = new Set([...'ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝàáâãèéêìíòóôõùúýĂăĐđĨĩŨũƠơƯư', ...Array.from({ length: 90 }, (_, i) => String.fromCharCode(0x1ea0 + i))]);
export const isVn = (ch) => ALL.has(ch);
export const nfc = (s) => (/[\u0300-\u036f]/.test(s) ? s.normalize('NFC') : s); // 分解された形で入力された文字をまとめる
const HORN = { o: [656, 529], O: [857, 722], u: [669, 542], U: [854, 776] }, W = {};
export function vnW(ch, serif, base) { // 送り幅(1/1000)。画面の書体(Arial/Times)と同じ
  const k = ch + (serif ? 1 : 0); if (W[k]) return W[k]; const d = ch.normalize('NFD'), b = ch === 'đ' ? 'd' : ch === 'Đ' ? 'D' : d[0]; return (W[k] = d.includes('\u031b') ? HORN[b][serif ? 1 : 0] : b === 'i' && !/[\u0323\u0309]/.test(d) ? 278 : base(b));
}
const TONE = { '\u0301': [[-15, 85], [55, 200]], '\u0300': [[15, 85], [-55, 200]], '\u0309': [[-54, 184], [-36, 214], [0, 224], [40, 210], [50, 178], [28, 148], [4, 132], [0, 92]], '\u0303': [[-108, 112], [-82, 146], [-46, 156], [0, 136], [46, 116], [82, 126], [108, 160]] };
// → { c: 標準書体の文字番号, hide: もとの字を描かない, m: [{ p: 折れ線, w: 太さ, r: 丸い端 }] }。座標は1/1000、上向き
export function vnGlyph(ch, serif, base) {
  const code = ch.charCodeAt(0); if (code <= 0xff) return { c: code, m: [] }; const w = serif ? 48 : 66, m = [], add = (p, o = {}) => m.push({ p, w, ...o });
  if (ch === 'đ' || ch === 'Đ') { add(ch === 'đ' ? (serif ? [[270, 575], [492, 575]] : [[306, 608], [556, 608]]) : serif ? [[14, 340], [330, 340]] : [[0, 376], [330, 376]], { w: serif ? 40 : 62 }); return { c: ch === 'đ' ? 100 : 68, m }; }
  const d = ch.normalize('NFD'), b = d[0], low = b >= 'a', bw = base(b), top = low ? (serif ? 460 : 523) : serif ? 662 : 718, cx = bw / 2; let c = b.charCodeAt(0), hide = false, dx = 0, dy = 0; const at = (l, x, y) => l.map(([a, e]) => [a + x, e + y]);
  if (d.includes('\u0302')) { c = (b + '\u0302').normalize('NFC').charCodeAt(0); dx = 128; dy = 62; } else if (d.includes('\u0306')) { add(at([[-96, 198], [-78, 142], [-40, 112], [0, 104], [40, 112], [78, 142], [96, 198]], cx, top)); dy = 118; }
  else if (d.includes('\u031b')) add(at({ o: [[-84, -78], [-14, -66], [32, -24], [48, 34], [44, 100]], O: [[-112, -98], [-30, -84], [22, -40], [42, 20], [38, 86]], u: [[-68, -56], [4, -46], [50, -6], [66, 46], [62, 108]], U: [[-84, -56], [0, -46], [58, -6], [78, 46], [76, 108]] }[b], bw, top));
  if (b === 'i' && !d.includes('\u0323')) { hide = true; if (serif) { add([[139, 0], [139, 455]], { w: 80 }); add([[24, 10], [252, 10]], { w: 20 }); add([[24, 416], [136, 436]], { w: 30 }); } else add([[bw === 222 && d.includes('\u0309') ? 111 : 139, 0], [bw === 222 && d.includes('\u0309') ? 111 : 139, 523]], { w: 88 }); }
  for (const t of d.slice(1)) { if (t === '\u0323') add([[b === 'y' ? cx + 95 : cx, -132], [b === 'y' ? cx + 95 : cx, -132]], { w: serif ? 92 : 104, r: true }); else if (TONE[t]) { const st = t === '\u0303' && dx, x = b === 'i' && !serif && t === '\u0303' ? 139 : cx; add(at(TONE[t], x + (st ? 0 : t === '\u0300' ? -dx : dx), top + (st ? 128 : dy)), { r: t === '\u0309' || t === '\u0303' }); } }
  return { c, hide, m };
}
