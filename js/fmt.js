// 書式のコピー: 1つの書き込みの色・太さ・大きさなどを、ほかの書き込みに写す
import * as S from './shapes.js';
import { can as ok } from './recolor.js';
import { kindOf } from './issue.js';
import * as G from './geom.js';
import { pick, raw, tr } from './i18n.js';
import { tip } from './tipbar.js';
import { Bulk } from './fmtall.js';
const LN = ['color', 'op', 'width', 'dash', 'ends', 'hs'], CL = ['color', 'op', 'width', 'dash', 'fill', 'fop', 'hatch', 'hg', 'cs'], K = { ink: ['color', 'op', 'width'], line: LN, polyline: LN, polygon: CL, rect: CL, ellipse: CL, text: ['color', 'op', 'size', 'font', 'bold', 'italic', 'ul', 'strike', 'align', 'border', 'fill', 'fop'], measure: ['color', 'op', 'width', 'dash', 'size'], stamp: ['color', 'op', 'size', 'frame', 'fc', 'fw', 'fill', 'fop'], audio: ['color', 'size', 'cap'], note: ['color'], tmark: ['color', 'op'], image: ['color', 'op', 'width'] };
export const can = (a) => !!a && ok(a) && !!K[a.type];
const val = (a, k) => (k === 'ends' ? S.endsOf(a) : k === 'size' ? (a.type === 'stamp' ? S.stampSize(a) : a.type === 'audio' ? S.pinSize(a) : a.size) : k === 'op' ? a.op ?? 1 : a[k]);
export function take(a) { return { type: a.type, hl: !!a.hl, v: Object.fromEntries(K[a.type].map((k) => [k, structuredClone(val(a, k))])) }; }
const heads = (e) => e?.some((x) => x !== 'none'), TINT = ['color', 'fill', 'fc'], FOP = { text: 1, stamp: 1 };
// 写す書式の分け方: [組, 名前, 項目]。選び方(only)は '' 全部・'-c' 色以外・選んだ組の並び
const GR = [['color', '色', ['color', 'fc']], ['width', '太さ', ['width']], ['dash', '線の種類', ['dash']], ['ends', '矢印', ['ends', 'hs']], ['size', '大きさ', ['size']], ['cs', '雲の大きさ', ['cs']], ['font', '書体・太字など', ['font', 'bold', 'italic', 'ul', 'strike', 'align']], ['frame', '枠', ['border', 'frame', 'fw']], ['fill', '塗り', ['fill', 'fop', 'hatch', 'hg']], ['op', '不透明度', ['op']], ['cap', 'コメント', ['cap']]];
const groups = (f) => GR.filter(([g, , l]) => l.some((k) => K[f.type].includes(k)) && (g !== 'cs' || f.cloud) && (g !== 'cap' || f.v.cap) && (f.type !== 'image' || f.v[g] !== undefined)).map(([g, n]) => [g, g === 'size' && ['text', 'measure'].includes(f.type) ? '文字の大きさ' : n]), chosen = (only, k) => !only || (only === '-c' ? !TINT.includes(k) : GR.some(([g, , l]) => only.includes(g) && l.includes(k)));
export function keys(f, a, { only = '', bulk } = {}) { // a に写す項目。両方にある物だけ。only: 写す書式, bulk: まとめて写すとき
  const own = Array.isArray(only), skip = {
    ends: () => bulk && !own && !(heads(f.v.ends) && heads(S.endsOf(a))), // まとめて写すときは、ただの線に矢印を付けたり、矢印を消したりしない。「矢印」を選んだときは別
    width: () => f.hl !== !!a.hl && (bulk || !own), // ペンと蛍光ペンの太さは別の物。1つずつ、「太さ」を選んで押したときは写す
    size: () => f.type !== a.type && [f.type, a.type].includes('audio'), cap: () => !a.cap || !f.v.cap };
  return K[a.type].filter((k) => k in f.v && chosen(only, k) && !skip[k]?.());
}
export function give(f, a, o = {}) { // 書式だけを写す。中身の文字・場所・形は変えない
  if (!can(a)) return a; const L = keys(f, a, o); let r = { ...a };
  for (const k of L) { const v = f.v[k]; if (k === 'cap') r.cap = { ...v, t: a.cap.t, ...(o.only === '-c' ? Object.fromEntries(TINT.map((c) => [c, a.cap[c]])) : {}) }; else if (k === 'size') { if (v) r = a.type === 'audio' ? S.sizePin(r, v) : { ...r, size: v }; } else if (v === undefined || v === '') delete r[k]; else r[k] = structuredClone(v); }
  if (L.some((k) => !TINT.includes(k) && !['op', 'fop'].includes(k))) r = a.type === 'text' ? S.fitText(r) : a.type === 'stamp' ? S.fitStamp(r) : r; return r; // 色だけのときは、枠を測り直さない
}
function now(f, g, el) { // ボタンに出す、見本の今の値
  const v = f.v, sw = (c, q) => el('i', { className: q ? 'swc sq' : 'swc', style: `background:${c}` }), yn = (x) => (x ? 'あり' : 'なし'), n = (x) => raw(Math.round(x * 10) / 10), x = { color: () => v.color && sw(v.color), width: () => v.width && n(v.width), dash: () => S.DASH[v.dash || ''], ends: () => yn(heads(v.ends)), size: () => v.size && n(v.size), cs: () => n(v.cs || 1), frame: () => yn(f.type === 'text' ? v.border : v.frame !== 'none'), fill: () => (v.fill ? sw(v.fill, true) : yn(v.hatch)), op: () => raw(Math.round(v.op * 100) + '%') }[g]?.();
  return !x ? [] : [x.nodeType ? x : el('small', {}, x)];
}
const look = (a, k) => { const v = k === 'fop' ? (a.fill ? a.fop ?? (FOP[a.type] || .3) : 0) : k === 'hg' ? (a.hatch ? a.hg || 8 : 0) : k === 'cs' ? (a.cloud ? a.cs || 1 : 0) : k === 'hs' ? (heads(S.endsOf(a)) ? a.hs || 1 : 0) : k === 'fw' ? a.fw ?? 1 : k === 'align' ? a.align || 'left' : val(a, k); return typeof v === 'number' ? Math.round(v * 1000) / 1000 : v || ''; };
export const same = (a, b) => K[a.type].every((k) => JSON.stringify(look(a, k)) === JSON.stringify(look(b, k))); // 見た目が同じか。書き方が違うだけの物は、同じと数える
export class Fmt {
  constructor(t) { this.t = t; this.src = this.from = null; this.want = ''; this.more = false; this.bulk = new Bulk(this); } // src: 見本の書式, from: 見本にした書き込み { id, p: ページ }, want: 選んだ書式, more: 選ぶボタンを帯に出しているか, bulk: まとめて写す
  start() { const s = this.t.m.selected().find((x) => can(x.a)); this.src = this.from = null; this.t.use('fmt'); if (s) this.pick(s.a, s.p); } // 先に選んであれば、それを見本にする
  used(t) { this.bulk.rest(); this.more = false; if (t !== 'fmt') { if (this.on) { this.on = false; tip(this.t.ui); } return; } this.on = true; this.show(); }
  pick(a, p) { if (!can(a)) return this.t.ui.toast('この書き込みの書式は写せません'); this.src = { ...take(a), kind: kindOf(a), cloud: !!a.cloud }; this.from = p ? { id: a.id, p: p.id } : null; this.bulk.fresh(); this.show(); this.t.overlay(); }
  // ---- 写す書式を選ぶ ----
  groups() { return this.src ? groups(this.src) : []; }
  get only() { const g = this.groups().map((x) => x[0]), w = this.want; if (g.length < 2) return ''; if (!Array.isArray(w)) return w; const L = g.filter((k) => w.includes(k)); return L.length ? L : ''; } // 見本を替えて、選んだ書式がどれも無くなったら「全部」
  choose(k) { const w = this.only; this.want = !k || k === '-c' ? k : !Array.isArray(w) ? [k] : w.includes(k) ? w.filter((x) => x !== k) : [...w, k]; this.bulk.fresh(); } // 「太さ」を押すと太さだけ。続けて「色」も押すと2つ。全部外すと「全部」に戻る
  label() { const w = this.only; if (!w) return tr('全部'); if (w === '-c') return tr('色以外'); const L = this.groups().filter(([k]) => w.includes(k)).map((g) => tr(g[1])); return L.length > 1 ? L.slice(0, 2).join(pick('・', ', ')) + (L.length > 2 ? ` +${L.length - 2}` : '') : pick(`${L[0]}だけ`, `chỉ ${L[0].toLowerCase()}`); }
  tail() { return this.only ? pick(`(${this.label()})`, ` (${this.label()})`) : ''; } // 知らせに添える「(太さだけ)」
  chips(then) { const { el } = this.t.ui.kit, w = this.only, c = (k, ...x) => { const on = Array.isArray(w) ? w.includes(k) : w === k; return el('button', { type: 'button', className: on ? 'on' : '', 'aria-pressed': String(on), onclick: () => { this.choose(k); then(); } }, ...x); }; return [c('', '全部'), c('-c', '色以外'), el('s'), ...this.groups().map(([k, n]) => c(k, n, ...now(this.src, k, el)))]; }
  row() { // 案内の帯に足す分: 「写す書式: 全部 ▾」と、押すと下に出る選ぶボタン
    if (this.groups().length < 2) return {}; const { el } = this.t.ui.kit, again = () => { if (this.bulk.st) this.bulk.sync(); this.show(); this.t.overlay(); };
    return { a: el('button', { type: 'button', className: this.only ? 'fmw on' : 'fmw', 'aria-expanded': String(this.more), onclick: () => { this.more = !this.more; this.show(); } }, el('span', {}, `写す書式: ${this.label()}`), el('em', { 'aria-hidden': 'true' }, this.more ? '▴' : '▾')), x: this.more ? el('div', { className: 'chips fch', role: 'group', 'aria-label': '写す書式' }, ...this.chips(again)) : null };
  }
  name() { const s = this.src, n = tr(s.type === 'ink' ? 'ペン' : s.cloud ? '雲' : S.LABEL[s.type] || '図形'), w = ['size', 'width'].find((k) => K[s.type].includes(k) && s.v[k]), v = w && Math.round(s.v[w] * 10) / 10; return raw(tr(w === 'size' ? `見本:「${n}」 大きさ${v}` : w ? `見本:「${n}」 太さ${v}` : `見本:「${n}」`)); } // 見本の説明
  show() {
    if (this.bulk.st) return this.bulk.show(); const ui = this.t.ui, s = this.src, end = ['終わる', () => this.t.use('hand')], how = ['使い方', () => ui.how('fmtf', 'fmtpick', 'fmtall', 'fmtlook'), false, 'hw', 'help'];
    tip(ui, { s: ['見本にする書き込みを押す', '同じにしたい書き込みを押す(いくつでも)'], i: s ? 1 : 0, ...(s ? { t: this.name(), c: s.v.color, ...this.row() } : {}), b: [how, ...(s ? [['まとめて写す', () => this.bulk.open(), false, 'all'], ['見本を替える', () => { this.src = this.from = null; this.show(); this.t.overlay(); }]] : []), end] });
  }
  at(s) { if (this.bulk.st === 'look') return this.bulk.tap(s); const h = this.t.hitAt(s), ui = this.t.ui; if (!h) return ui.toast(this.t.v.pageAt(...s)?.src ? '自分で書いた線・文字・図形の上を押してください。図面そのものの線や文字には使えません' : '書き込みの上を押してください'); if (!this.src) return this.pick(h.a, h.p); if (h.a.id === this.from?.id) return ui.toast('これが見本です。同じにしたい書き込みを押してください'); this.put([h.a]); this.fold(); }
  fold() { if (this.more && matchMedia('(max-width:640px),(max-height:480px)').matches) { this.more = false; this.show(); } } // 小さい画面では、書き込みを押したら選ぶボタンをしまう
  paint(c) { // 見本にした書き込みを、点線の枠と「見本」の札で示す
    if (this.on) this.bulk.paint(c); const f = this.on && this.src && this.from, v = this.t.v, p = f && this.t.m.page(f.p), a = p && v.rectOf(p.id)?.on && p.annots.find((x) => x.id === f.id); if (!a) return; const M = v.mat(p), [x, y, x1, y1] = G.bboxOf(G.corners(S.shape(a, p.mmpp).box).map((q) => G.apply(M, q)), 7), t = tr('見本');
    c.save(); c.strokeStyle = '#d9480f'; c.lineWidth = 2; c.setLineDash([7, 4]); c.strokeRect(x, y, x1 - x, y1 - y); c.setLineDash([]); c.font = '600 13px sans-serif'; const w = c.measureText(t).width + 14, ty = y > 24 ? y - 21 : y1 + 1; c.fillStyle = '#d9480f'; c.fillRect(x - 1, ty, w, 20); c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(t, x + 6, ty + 10.5); c.restore();
  }
  put(l) {
    const ui = this.t.ui, f = this.src, o = { only: this.only }, C = l.filter(can), P = C.filter((a) => keys(f, a, o).length), L = P.filter((a) => !same(a, give(f, a, o))), x = this.tail(); if (!P.length) return ui.toast(C.length && x ? raw(tr('この書き込みには、選んだ書式がありません') + x) : 'この書き込みには写せません');
    if (!L.length) return ui.toast(raw(tr('もう同じ書式です') + x)); this.t.m.mapAnnots(new Set(L.map((a) => a.id)), (a) => give(f, a, o)); ui.toast(raw(tr(L.length > 1 ? `${L.length}件に書式を写しました` : '書式を写しました') + x), '元に戻す', () => ui.app.undo());
  }
}
