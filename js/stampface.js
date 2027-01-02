// 選んでいるスタンプの絵を、ツールのボタンに出す。スタンプの設定は styles.stamp が持つ(s: 選んでいる物、l: 見た目)。
// 複製(お気に入り)も同じ形なので、ボタンごとに別のスタンプを覚える
import * as S from './shapes.js';
import { lang, tr } from './i18n.js';
import { isEm, emWord } from './emart.js';
import { face as charFace } from './chara.js';
import { stampKey } from './stamplook.js';

const made = new Map();
// set.stamp・set.stst は、今使っているボタンの中身を指す
export function linkStamp(set) {
  const h = (set.styles.stamp ||= { op: 1 }); if (!('s' in h)) { h.s = set.stamp; h.l = set.stst || {}; }
  for (const [k, q] of [['stamp', 's'], ['stst', 'l']]) Object.defineProperty(set, k, { enumerable: true, configurable: true, get() { return this.styles.stamp[q]; }, set(v) { this.styles.stamp[q] = v; } });
}
export const stampName = (s) => (!s ? tr('スタンプ') : isEm(s.ch) ? emWord(s.ch, lang() === 'vi') : s.ch ? tr('キャラクタースタンプ') : s.lines ? tr('日付印') : s.text || '');
export const lookIn = (h) => h.l?.[stampKey(h.s)] || { color: h.s.color, op: 1 };
function text(a) { // 文字・日付のスタンプ
  const p = S.shape(a, 0), b = p.box, k = Math.min(132 / (b[2] - b[0]), 96 / (b[3] - b[1])), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = Math.ceil((b[2] - b[0]) * k) + 6; c.height = Math.ceil((b[3] - b[1]) * k) + 6; g.translate(3, 3); g.scale(k, k); g.translate(-b[0], -b[1]); S.paint(g, p.prims, () => null); return c;
}
export function putFace(ui, node, h) { // node の中の最初の絵を、スタンプの絵に替える
  const s = h?.s; if (!s) return node; const a = s.ch ? null : ui.t.stampAnnot(s, { rot: 0, w: 842, h: 842 }, [0, 0], lookIn(h)), key = s.ch ? `${s.ch} ${s.st || ''}` : JSON.stringify({ ...a, id: 0 });
  const put = (u) => { const v = node.querySelector('svg.i'); if (!v || !u) return; const m = new Image(); m.className = 'spic'; m.alt = ''; m.draggable = false; m.src = u; v.replaceWith(m); }, keep = (c) => { if (!c) return ''; const u = c.toDataURL('image/png'); if (made.size > 60) made.delete(made.keys().next().value); made.set(key, u); return u; };
  if (made.has(key)) put(made.get(key)); else if (a) put(keep(text(a))); else charFace(s).then(keep).then(put).catch((e) => (s.st ? console.warn : console.error)(e)); return node;
}
