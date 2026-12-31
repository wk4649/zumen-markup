// キャラクタースタンプ(TF君): 絵(SVG)と言葉を1枚の画像にして、押した所へ置く。置いた後は、ふつうの画像と同じように動かせる
import * as S from './shapes.js';
import { raw, lang } from './i18n.js';
import { EM, isEm, emWord, emSrc } from './emart.js';
export const WORDS = { iine: ['いいね！', 'Tốt lắm!', '#ff5a4f'], saiko: ['最高！', 'Tuyệt vời!', '#f08a00'], sasuga: ['さすが！', 'Giỏi quá!', '#8a3ffc'], bacchiri: ['ばっちり！', 'Chuẩn rồi!', '#d62f3c'], check: ['ナイスチェック！', 'Kiểm tra tốt lắm!', '#0b7285'], mosukoshi: ['もう少し！', 'Sắp xong rồi!', '#e8461e'], ganbari: ['頑張っているね', 'Bạn cố gắng lắm!', '#1c7ed6'], chosi: ['その調子！', 'Cứ thế nhé!', '#d9480f'], daijobu: ['大丈夫！', 'Không sao đâu!', '#0ca678'], arigato: ['ありがとう！', 'Cảm ơn!', '#e0457b'], tasukari: ['助かりました！', 'Bạn giúp tôi nhiều lắm!', '#2b8fc9'], otsukare: ['お疲れさま！', 'Bạn vất vả rồi!', '#2f9e5b'] };
const X = -22, Y = -28, W = 344, H0 = 330, H1 = 392, INK = '#2a2342', made = new Map(); let ART = null;
export const load = async () => (ART ||= (await import('./charart.js')).ART);
const word = (s) => { if (isEm(s.ch)) return { t: s.w === '' ? '' : emWord(s.ch, lang() === 'vi') }; const k = s.w === 'auto' ? ART[s.ch].w : s.w; return k === 'own' ? { t: s.t || '', c: '#e0457b' } : WORDS[k] ? { t: WORDS[k][lang() === 'vi' ? 1 : 0], c: WORDS[k][2] } : { t: '' }; };
async function drawEm(s, px) { // 強調スタンプ: 絵の下に、黒い帯と黄色の言葉。w: '' なら絵だけ
  const t = word(s).t, h = t ? 254 : 200, k = px / h, c = document.createElement('canvas'), g = c.getContext('2d'), im = new Image(); c.width = Math.round((t ? 240 : 200) * k); c.height = Math.round(h * k);
  await new Promise((ok, ng) => { im.onload = ok; im.onerror = ng; im.src = emSrc(s.ch); }); g.drawImage(im, t ? 20 * k : 0, 0, 200 * k, 200 * k); if (!t) return c;
  g.setTransform(k, 0, 0, k, 0, 0); const f = (z) => { g.font = `900 ${z}px "Hiragino Sans","BIZ UDPGothic","Yu Gothic UI",Meiryo,"Segoe UI",sans-serif`; }; f(42); const z = Math.min(42, 42 * 218 / Math.max(1, g.measureText(t).width)); f(z);
  g.fillStyle = '#fff'; g.fillRect(0, 202, 240, 52); g.fillStyle = '#1a1a1a'; g.beginPath(); g.moveTo(12, 205); g.arcTo(237, 205, 237, 251, 9); g.arcTo(237, 251, 3, 251, 9); g.arcTo(3, 251, 3, 205, 9); g.arcTo(3, 205, 237, 205, 9); g.fill(); g.fillStyle = '#ffd12e'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 120, 229.5); return c;
}
const hash = (t) => { let h = 5381; for (const c of t) h = (h * 33 + c.codePointAt(0)) >>> 0; return h.toString(36); };
async function draw(s, px) { // 絵と言葉を、高さ px の画像に
  if (isEm(s.ch)) return drawEm(s, px);
  const w = word(s), h = w.t ? H1 : H0, k = px / h, c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(h * k);
  const u = URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(W * k)}" height="${Math.round(H0 * k)}" viewBox="${X} ${Y} ${W} ${H0}">${ART[s.ch].s}</svg>`], { type: 'image/svg+xml' })), im = new Image(), g = c.getContext('2d');
  try { await new Promise((ok, ng) => { im.onload = ok; im.onerror = ng; im.src = u; }); g.drawImage(im, 0, 0, Math.round(W * k), Math.round(H0 * k)); } finally { URL.revokeObjectURL(u); }
  if (w.t) { // 言葉は端末にある太い書体で。画像にするので、ほかの端末でも同じ見た目になる
    g.setTransform(k, 0, 0, k, -X * k, -Y * k); const f = (z) => { g.font = `900 ${z}px ${/[À-ỹ]/.test(w.t) ? '' : 'HGPSoeiKakupoptai,'}"Hiragino Sans","BIZ UDPGothic","Yu Gothic UI",Meiryo,"Segoe UI",sans-serif`; }; f(46); const z = Math.min(46, 46 * 304 / Math.max(1, g.measureText(w.t).width)); f(z); g.textAlign = 'center'; g.lineJoin = 'round';
    for (const [col, lw] of [[INK, 13], ['#ffffff', 7]]) { g.strokeStyle = col; g.lineWidth = lw * Math.max(.7, z / 46); g.strokeText(w.t, 150, 340); } g.fillStyle = w.c; g.fillText(w.t, 150, 340);
  }
  return c;
}
export async function face(s) { if (!isEm(s.ch)) { await load(); if (!ART[s.ch]) return null; } return draw({ ch: s.ch, w: '' }, 96); } // ボタンに出す小さい絵(言葉なし)
const key = (s) => `ch-${s.ch}-${hash(word(s).t)}`;
export const ready = (s) => (isEm(s.ch) || ART?.[s.ch] ? made.get(key(s)) : null);
export async function make(s) { if (!isEm(s.ch)) { await load(); if (!ART[s.ch]) return null; } const id = key(s); if (!made.has(id)) { const c = await draw(s, 620), url = c.toDataURL('image/png'), im = new Image(); im.src = url; await im.decode?.().catch(() => {}); made.set(id, { id, url, im, r: c.width / c.height }); if (made.size > 40) made.delete(made.keys().next().value); } return made.get(id); }
export const SIZE = 160, sizeOf = (s) => (isEm(s?.ch) ? 84 : SIZE); // はじめの高さ(A3の図面のとき)
export const annot = (s, m, p, q, look, angle) => { const h = (look.size || sizeOf(s)) * Math.max(.6, Math.min(p.w, p.h) / 842), w = h * m.r; return { id: S.uid(), type: 'image', x: q[0] - w / 2, y: q[1] - h / 2, w, h, width: 1, op: look.op ?? 1, angle, asset: m.id, ...(isEm(s.ch) ? { em: s.ch } : {}) }; };
const same = (a, b) => a?.ch === b?.ch && a?.w === b?.w && (a?.t || '') === (b?.t || '');
export function use(ui, s) { // これから押すキャラクターにする
  const set = ui.set; ui.setStamp(s); if (!isEm(s.ch)) set.chs = [s, ...(set.chs || []).filter((x) => !same(x, s))].slice(0, 6); ui.app.saveSet(); ui.t.use('stamp'); if (ui.tab === 'lib' && !document.querySelector('#panel').hidden) { if (ui.small()) ui.closePanel(); else ui.panel(true); }
  make(s).then(() => ui.t.overlay()); if (ui.t.slide) ui.toast('「書く」にしてから、置きたい所を押します', '書く', () => ui.t.write(true)); else ui.toast('置きたい所を押すと、そこに入ります');
}
const label = (s) => { if (isEm(s.ch)) return emWord(s.ch, lang() === 'vi'); const a = ART[s.ch], t = word(s).t; return `${lang() === 'vi' ? a.v : a.n}${t ? ' ' + t : ''}`; };
const thumb = (ui, s, on, f) => { const { el } = ui.kit, c = el('span', { className: 'chc' }), b = el('button', { type: 'button', className: 'cht' + (on ? ' on' : ''), 'aria-pressed': on, onclick: f }, c); (isEm(s.ch) ? Promise.resolve() : load()).then(() => { if (!isEm(s.ch) && !ART[s.ch]) return b.remove(); b.title = label(s); b.setAttribute('aria-label', label(s)); return draw(s, 200).then((v) => c.replaceChildren(v)); }).catch((e) => console.error(e)); return b; };
export const recent = (ui, on) => (ui.set.chs || []).map((s) => thumb(ui, s, on && same(s, ui.set.stamp), () => (on && same(s, ui.set.stamp) ? ui.stampOff() : use(ui, s))));
export function emGrid(ui, on) { // 登録パネルの「強調スタンプ」
  const { el } = ui.kit, w = ui.set.emw === false ? '' : 'auto'; return [el('div', { className: 'chips' }, ...[[true, '言葉あり'], [false, '絵だけ']].map(([v, n]) => el('button', { type: 'button', className: (w !== '') === v ? 'on' : '', 'aria-pressed': (w !== '') === v, onclick: () => { ui.set.emw = v; if (isEm(ui.set.stamp?.ch)) ui.set.stamp = { ...ui.set.stamp, w: v ? 'auto' : '' }; ui.app.saveSet(); ui.panel(true); } }, n))),
    el('div', { className: 'chg emg' }, ...Object.keys(EM).map((ch) => { const s = { ch, w }, cur = on && ui.set.stamp?.ch === ch; return thumb(ui, s, cur, () => (cur ? ui.stampOff() : use(ui, s))); }))];
}
export async function charaDialog(ui) {
  const { el } = ui.kit; await load(); const cur = ui.set.stamp?.ch && !isEm(ui.set.stamp.ch) ? ui.set.stamp : null, box = el('div', { className: 'chb' }), chips = el('div', { className: 'chips', role: 'group', 'aria-label': '言葉' }), own = el('input', { className: 'field', maxLength: 14, value: cur?.t || ui.set.chw || '', placeholder: '例: ナイス！', 'aria-label': '言葉を自分で書く' }), row = el('div', { hidden: true }, own); let w = cur?.w ?? 'auto', got = null, tm = 0;
  const mk = (ch) => ({ ch, w, ...(w === 'own' ? { t: own.value.trim() } : {}) }), tile = (ch) => thumb(ui, mk(ch), !!cur && same(mk(ch), cur), (e) => { got = mk(ch); e.currentTarget.closest('dialog').dispatchEvent(new Event('cancel', { cancelable: true })); });
  const list = () => { const K = Object.keys(ART), y = box.scrollTop; box.replaceChildren(el('h3', {}, 'はがねのTF君'), el('div', { className: 'chg' }, ...K.filter((k) => k[0] === 'a').map(tile)), el('h3', {}, 'TF君の仲間たち'), el('div', { className: 'chg' }, ...K.filter((k) => k[0] === 'b').map(tile))); box.scrollTop = y; };
  const tabs = () => { chips.replaceChildren(...[['auto', 'おまかせ'], ...Object.entries(WORDS).map(([k, v]) => [k, raw(v[lang() === 'vi' ? 1 : 0])]), ['own', '自分で書く'], ['', '言葉なし']].map(([k, n]) => el('button', { type: 'button', className: k === w ? 'on' : '', 'aria-pressed': k === w, onclick: () => { w = k; tabs(); list(); if (k === 'own') own.focus(); } }, n))); row.hidden = w !== 'own'; };
  own.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { ui.set.chw = own.value.trim(); list(); }, 350); }; tabs(); list();
  await ui.dialog('キャラクタースタンプ', [el('p', { className: 'hint' }, '言葉を選んでから、絵を押してください'), chips, row, box], [['閉じる', null]]); clearTimeout(tm); if (got) { if (got.w === 'own') ui.set.chw = got.t; use(ui, got); }
}
