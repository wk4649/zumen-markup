// 書式のコピー: 1つの書き込みの色・太さ・大きさなどを、ほかの書き込みに写す
import * as S from './shapes.js';
import { can as ok } from './recolor.js';
import { raw, tr } from './i18n.js';
import { tip } from './tipbar.js';
const LN = ['color', 'op', 'width', 'dash', 'ends', 'hs'], CL = ['color', 'op', 'width', 'dash', 'fill', 'fop', 'hatch', 'hg', 'cs'], K = { ink: ['color', 'op', 'width'], line: LN, polyline: LN, polygon: CL, rect: CL, ellipse: CL, text: ['color', 'op', 'size', 'font', 'bold', 'italic', 'ul', 'strike', 'align', 'border', 'fill', 'fop'], measure: ['color', 'op', 'width', 'dash', 'size'], stamp: ['color', 'op', 'size', 'frame', 'fc', 'fw', 'fill', 'fop'], audio: ['color', 'size', 'cap'], note: ['color'], tmark: ['color', 'op'], image: ['color', 'op', 'width'] };
export const can = (a) => !!a && ok(a) && !!K[a.type];
const val = (a, k) => (k === 'ends' ? S.endsOf(a) : k === 'size' ? (a.type === 'stamp' ? S.stampSize(a) : a.type === 'audio' ? S.pinSize(a) : a.size) : k === 'op' ? a.op ?? 1 : a[k]);
export function take(a) { return { type: a.type, hl: !!a.hl, v: Object.fromEntries(K[a.type].map((k) => [k, structuredClone(val(a, k))])) }; }
export function give(f, a) { // 両方にある項目だけを写す。中身の文字・場所・形は変えない
  if (!can(a)) return a; let o = { ...a }; const same = f.type === a.type;
  for (const k of K[a.type]) {
    if (!(k in f.v)) continue; if (k === 'width' && (f.hl !== !!a.hl)) continue; if (k === 'size' && !same && (f.type === 'audio' || a.type === 'audio')) continue; const v = f.v[k];
    if (k === 'cap') { if (a.cap && v) o.cap = { ...v, t: a.cap.t }; } else if (k === 'size') { if (v) o = a.type === 'audio' ? S.sizePin(o, v) : { ...o, size: v }; } else if (v === undefined || v === '') delete o[k]; else o[k] = structuredClone(v);
  }
  if (a.type === 'text') o = S.fitText(o); if (a.type === 'stamp') o = S.fitStamp(o); return o;
}
export class Fmt {
  constructor(t) { this.t = t; this.src = null; }
  used(t) { if (t !== 'fmt') { if (this.on) { this.on = false; tip(this.t.ui); } return; } this.on = true; this.show(); }
  pick(a) { if (!can(a)) return this.t.ui.toast('この書き込みの書式は写せません'); this.src = take(a); this.show(); }
  show() {
    const ui = this.t.ui, s = this.src, n = s && tr(s.type === 'ink' ? 'ペン' : S.LABEL[s.type] || '図形'), end = ['終わる', () => this.t.use('hand')];
    tip(ui, s ? { t: `「${n}」の書式を写す先を、順に押してください`, c: s.v.color, b: [['選び直す', () => { this.src = null; this.show(); }], end] } : { t: '写したい書式の書き込みを押してください', b: [end] });
  }
  at(s) { const h = this.t.hitAt(s), ui = this.t.ui; if (!h) return ui.toast('書き込みの上を押してください'); if (!this.src) return this.pick(h.a); this.put([h.a]); }
  put(l) { const ui = this.t.ui, f = this.src, L = l.filter((a) => can(a) && JSON.stringify(give(f, a)) !== JSON.stringify(a)); if (!l.some(can)) return ui.toast('この書き込みには写せません'); if (!L.length) return ui.toast('もう同じ書式です'); const id = new Set(L.map((a) => a.id)); this.t.m.mapAnnots(id, (a) => give(f, a)); ui.toast(L.length > 1 ? `${L.length}件に書式を写しました` : '書式を写しました', '元に戻す', () => ui.app.undo()); }
}
