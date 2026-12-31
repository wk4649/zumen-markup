// 強調スタンプの絵(200×200のSVG)。n: 言葉 v: ベトナム語。言葉の帯は全部同じ(黒地に黄色。chara.js の drawEm)
const Y = '#ffd12e', K = '#1a1a1a', R = '#e0201b', B = '#1557d6', W = '#fff', S = '#8b99a8';
const P = (d, c = K, w = 9, x = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`, F = (d, f, s = K, w = 6) => `<path d="${d}" fill="${f}" stroke="${s}" stroke-width="${w}" stroke-linejoin="round"/>`, C = (x, y, r, f, s = K, w = 6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`, T = (x, y, t, z, c = K) => `<text x="${x}" y="${y}" font-family="Arial,Helvetica,sans-serif" font-weight="900" font-size="${z}" text-anchor="middle" fill="${c}">${t}</text>`;
const bang = (x, y, h, c) => { const w = h * .17, b = y + h * .66, r = h * .125; return `<path d="M${x - w} ${y + w}Q${x - w} ${y} ${x} ${y}Q${x + w} ${y} ${x + w} ${y + w}L${x + w * .5} ${b}Q${x} ${b + w * .7} ${x - w * .5} ${b}Z" fill="${c}"/><circle cx="${x}" cy="${y + h - r}" r="${r}" fill="${c}"/>`; };
const halo = (s) => `<g stroke="#fff" stroke-width="16" stroke-linejoin="round">${s}</g>${s}`;
const box = (s) => `<rect x="5" y="5" width="190" height="190" rx="30" fill="#fff"/><rect x="13" y="13" width="174" height="174" rx="24" fill="${Y}" stroke="${K}" stroke-width="9"/>${s}`, no = (s) => `<circle cx="100" cy="100" r="97" fill="#fff"/>${s}<circle cx="100" cy="100" r="82" fill="none" stroke="${R}" stroke-width="20"/><path d="M42 42L158 158" stroke="${R}" stroke-width="20"/>`, disc = (s, c = B) => `<circle cx="100" cy="100" r="97" fill="#fff"/><circle cx="100" cy="100" r="90" fill="${c}"/>${s}`;
const starD = (x, y, r, k = .42, n = 5) => 'M' + Array.from({ length: n * 2 }, (_, i) => { const q = -Math.PI / 2 + i * Math.PI / n, s = i % 2 ? r * k : r; return `${(x + s * Math.cos(q)).toFixed(1)} ${(y + s * Math.sin(q)).toFixed(1)}`; }).join('L') + 'Z';
const oct = (s) => `<path d="M65 8H135L192 65V135L135 192H65L8 135V65Z" fill="#fff"/><path d="M68 15H132L185 68V132L132 185H68L15 132V68Z" fill="${R}"/>${s}`;
export const EM = {
  'e-chui': { n: '注意', v: 'Chú ý', s: `<path d="M100 22L184 172H16Z" fill="#fff" stroke="#fff" stroke-width="34" stroke-linejoin="round"/><path d="M100 22L184 172H16Z" fill="${Y}" stroke="${K}" stroke-width="16" stroke-linejoin="round"/>${bang(100, 62, 98, K)}` },
  'e-bang2': { n: '最重要', v: 'Rất quan trọng', s: halo(bang(64, 12, 176, R) + bang(136, 12, 176, R)) },
  'e-kinshi': { n: '禁止', v: 'Cấm', s: no('') },
  'e-batsu': { n: '不可', v: 'Không được', s: P('M38 38L162 162M162 38L38 162', W, 50) + P('M38 38L162 162M162 38L38 162', R, 33) },
  'e-juten': { n: '重点', v: 'Trọng điểm', s: `<path d="${starD(100, 106, 92)}" fill="#fff" stroke="#fff" stroke-width="22" stroke-linejoin="round"/><path d="${starD(100, 106, 88)}" fill="${R}" stroke="${R}" stroke-width="8" stroke-linejoin="round"/>` },
  'e-koko': { n: 'ここを確認', v: 'Xem chỗ này', s: `<g stroke="#fff" stroke-width="20" stroke-linejoin="round"><path d="M10 66H52V158H10ZM52 74L92 62H178A15 15 0 0 1 178 94H126V150L112 160H52Z" fill="#fff"/></g>${F('M52 76L84 62H176A15 15 0 0 1 176 92H122Q132 98 130 106Q128 114 122 114Q128 120 126 128Q124 136 118 136Q122 142 118 150Q114 158 104 158H66L52 150Z', '#ffe0bd', K, 7)}${P('M122 92H96M122 114H100M118 136H98', K, 6)}${F('M12 66H52V160H12Z', B, K, 7)}` },
  'e-kansho': { n: '干渉注意', v: 'Chú ý va chạm', s: box(F('M24 84H112V120H24Z', S) + F('M112 32H146V168H112Z', '#9ec5f0') + `<path d="${starD(112, 102, 42, .5, 9)}" fill="${R}" stroke="#fff" stroke-width="5"/>` + bang(112, 80, 44, W)) },
  'e-shikyu': { n: '至急', v: 'Gấp', s: disc(`<circle cx="108" cy="104" r="50" fill="#fff"/>` + P('M108 72V106L130 118', R, 11) + P('M26 78H50M20 104H46M26 130H50', W, 9) + F('M96 34H120V46H96Z', W, W, 4), R) },
  'e-stop': { n: '作業ストップ', v: 'Dừng làm', s: oct(T(100, 120, 'STOP', 56, W)) },
  'e-shonin': { n: '承認待ち', v: 'Chờ duyệt', s: disc(P('M60 40H140M60 160H140', W, 12) + F('M70 46H130Q130 82 106 100Q130 118 130 154H70Q70 118 94 100Q70 82 70 46Z', '#fff3dd', W, 6) + F('M82 72H118Q112 86 100 94Q88 86 82 72ZM78 150Q84 128 100 120Q116 128 122 150Z', '#f07800', '#f07800', 2), '#f07800') },
};
export const isEm = (ch) => typeof ch === 'string' && Object.hasOwn(EM, ch);
export const emWord = (ch, vi) => (isEm(ch) ? EM[ch][vi ? 'v' : 'n'] : '');
export const emSrc = (ch) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">${EM[ch].s}</svg>`);
