// 図面と書き込みの文字をさがす。探し方(部分・完全・前方・後方)と、結果の前後移動
import * as S from './shapes.js';
import * as G from './geom.js';
import { tr, raw } from './i18n.js';
export const MODES = [['part', '部分一致', '言葉が入っている物をすべて探します。2G1 → 2G1・12G10'], ['whole', '完全一致', '言葉がまるごと同じ物だけを探します。2G1 → 2G1 だけ'], ['head', '前方一致', '言葉で始まる物を探します。2G → 2G1・2GX5'], ['tail', '後方一致', '言葉で終わる物を探します。G1 → 1G1・2G1']];
const PUNCT = /[()[\]{}<>「」『』【】〈〉《》,、。・:;=~〜/"']/;
export const norm = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/\s/g, '');
// 文字を1つずつ足して索引を作る。cut[i] が true の所で言葉が切れる(空白・かっこ・読点・離れた文字)
export function indexer() {
  const T = { s: '', o: [], cut: [], map: [] }; let br = true;
  return { T, brk: () => { br = true; }, add(ch, ref) { for (const c of ch.normalize('NFKC')) for (const n of c.toLowerCase()) { if (/\s/.test(n)) { br = true; continue; } const p = PUNCT.test(n); T.s += n; for (let u = 0; u < n.length; u++) { T.cut.push(!u && (br || p)); T.map.push(ref); T.o.push(u ? '' : c); } br = p; } } };
}
// 続きの文字か(1文字ずつ分かれたPDFをつなぐ)。同じ向き・同じ行・同じ大きさで、すき間がないこと
export function touching(a, b) {
  const g = (i) => { const t = i.transform, h = Math.hypot(t[2], t[3]) || i.height || 1, l = Math.hypot(t[0], t[1]) || 1; return { t, h, u: [t[0] / l, t[1] / l], v: [t[2] / h, t[3] / h] }; }, A = g(a), B = g(b), d = [B.t[4] - A.t[4], B.t[5] - A.t[5]], x = d[0] * A.u[0] + d[1] * A.u[1] - a.width, y = d[0] * A.v[0] + d[1] * A.v[1];
  return A.u[0] * B.u[0] + A.u[1] * B.u[1] > .999 && Math.abs(y) < A.h * .1 && Math.abs(A.h - B.h) < A.h * .1 && Math.abs(x) < A.h * .25;
}
export function match(T, q, mode = 'part', max = 500) { // 見つかった位置。部分一致のほかは、離れた言葉をまたがない(言葉に空白を入れて探したときは、またぐ)
  const o = [], L = T.s.length, n = norm(q), gap = /\s/.test(String(q).trim()), one = (i, e) => { for (let k = i + 1; k < e; k++) if (T.cut[k] && !PUNCT.test(T.s[k]) && !PUNCT.test(T.s[k - 1])) return false; return true; }; if (!n) return o;
  for (let i = T.s.indexOf(n); i >= 0 && o.length < max;) { const e = i + n.length, a = T.cut[i], b = e === L || T.cut[e], ok = mode === 'part' || ((mode === 'tail' || a) && (mode === 'head' || b) && (gap || one(i, e))); if (ok) o.push(i); i = T.s.indexOf(n, ok ? e : i + 1); }
  return o;
}
// 一覧に出す前後の文字。元の大文字のまま、言葉の切れ目には空白を入れる
export function around(T, i, n) {
  const e = i + n, gap = (k) => (k > 0 && k < T.s.length && T.cut[k] && !PUNCT.test(T.s[k]) && !PUNCT.test(T.s[k - 1]) ? ' ' : ''), cut = (a, b) => { let s = ''; for (let k = Math.max(0, a); k < Math.min(b, T.s.length); k++) s += (k > a ? gap(k) : '') + T.o[k]; return s; };
  return { pre: cut(i - 8, i) + gap(i), hit: cut(i, e), post: gap(e) + cut(e, e + 14) };
}
const memoHits = (p, q, mode) => p.annots.filter((a) => a.type !== 'check' && a.type !== 'link').flatMap((a) => { const t = [a.text, a.cap?.t, a.memo, ...(a.lines || [])].filter(Boolean).join('\n'); if (!t) return []; const X = indexer(); for (const c of t) X.add(c); const n = norm(q); return match(X.T, q, mode, 1).map((i) => ({ quad: G.corners(S.shape(a, p.mmpp).box), ...around(X.T, i, n.length), a })); });
export function searchPanel(ui, P, body) {
  const { el, btn } = ui.kit, A = ui.app, v = ui.v, C = (ui.set.find ||= {}), mode = () => (MODES.some((x) => x[0] === C.m) ? C.m : 'part'); let tm, L = [], at = -1;
  const i = el('input', { className: 'field', type: 'search', placeholder: '図面内の文字(例: 2GX1)', value: ui.q, 'aria-label': '検索する文字', enterKeyHint: 'search' }), how = el('p', { className: 'fh' }), modes = el('div', { className: 'chips fm fmg', role: 'group', 'aria-label': '探し方' }), opts = el('div', { className: 'chips fm' }), num = el('b', { 'aria-live': 'polite' }), out = el('div');
  const nav = el('div', { className: 'fn', hidden: true }, num, btn('up', '前の場所', () => step(-1)), btn('down', '次の場所', () => step(1)));
  const draw = () => { modes.replaceChildren(...MODES.map(([k, l]) => el('button', { type: 'button', className: mode() === k ? 'on' : '', 'aria-pressed': String(mode() === k), onclick: () => save({ m: k }) }, l))); how.textContent = tr(MODES.find((x) => x[0] === mode())[2]); opts.replaceChildren(...[['memo', '書き込みも探す', !C.nomemo, () => save({ nomemo: !C.nomemo })], ['cur', '今のページだけ', !!C.cur, () => save({ cur: !C.cur })]].map(([, l, on, f]) => el('button', { type: 'button', className: on ? 'on' : '', 'aria-pressed': String(on), onclick: f }, (on ? '✓ ' : '') + tr(l)))); };
  const save = (o) => { Object.assign(C, o); A.saveSet(); draw(); go(); };
  const show = (k, tap) => { if (!L.length) return; at = (k + L.length) % L.length; L.forEach((x, j) => { x.mk.on = j === at; x.row?.classList.toggle('on', j === at); }); const x = L[at]; num.textContent = tr(`${L.length}件中 ${at + 1}件目`); x.row?.scrollIntoView({ block: 'nearest' }); if (tap && ui.small()) { ui.closePanel(); if (L.length > 1) ui.toast(`${L.length}件中 ${at + 1}件目`, '次の場所', () => show(at + 1, true)); } v.showBox(x.p, G.bboxOf(x.quad)); v.draw(); };
  const step = (d) => show(at < 0 ? (d > 0 ? 0 : -1) : at + d);
  const hitsOf = async (p, q, m) => { const r = await A.find(p, q, m); return { l: [...r.hits, ...(C.nomemo ? [] : memoHits(p, q, m))], chars: r.chars }; };
  const go = async () => {
    ui.q = i.value; const tk = (ui.stk = S.uid()), q = i.value.trim(), m = mode(), gone = () => tk !== ui.stk; v.marks = []; L = []; at = -1; nav.hidden = true; out.replaceChildren(); v.draw(); if (!q) return;
    const head = el('p', { className: 'fh' }, '検索中…'), all = ui.m.pages, use = C.cur ? [all[v.current()]] : all; out.append(head); let chars = 0, loose = 0, t = 0;
    for (const [k, p] of use.entries()) {
      const r = await hitsOf(p, q, m); if (gone()) return; chars += r.chars; if (m !== 'part') loose += (await hitsOf(p, q, 'part')).l.length; if (gone()) return; const no = all.indexOf(p) + 1;
      if (r.l.length) { if (L.length < 300) out.append(el('h3', {}, `${no}ページ(${r.l.length}件)`)); for (const h of r.l) { const mk = { pid: p.id, q: h.quad }, n = L.length, x = { mk, p, quad: h.quad }; v.marks.push(mk); L.push(x); if (n < 300) { x.row = el('button', { type: 'button', className: 'row', onclick: () => show(n, true) }, el('span', {}, raw(h.pre), el('mark', {}, raw(h.hit)), raw(h.post)), ...(h.a ? [el('small', {}, '書き込み')] : [])); out.append(x.row); } } }
      if (Date.now() - t > 200) { t = Date.now(); head.textContent = tr(`${L.length}件(${k + 1}/${use.length}ページ)`); v.draw(); }
    }
    v.draw(); if (L.length) { head.remove(); nav.hidden = false; num.textContent = tr(`${L.length}件見つかりました`); if (L.length > 300) out.append(el('p', { className: 'fh' }, '一覧は300件までです。続きは上の矢印で見られます')); return; }
    head.textContent = tr(chars || !use.some((p) => p.src) ? '見つかりませんでした' : 'このPDFには文字情報がないため検索できません(スキャン画像など)'); if (loose) out.append(el('button', { type: 'button', className: 'fl', onclick: () => save({ m: 'part' }) }, `部分一致なら${loose}件あります`));
  };
  i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (ui.q !== i.value) { clearTimeout(tm); go(); } else step(e.shiftKey ? -1 : 1); } };
  i.oninput = () => { clearTimeout(tm); tm = setTimeout(go, 350); };
  body.append(i, modes, how, opts, nav, out); P.append(body); draw(); if (ui.q) go(); if (!ui.small()) setTimeout(() => i.focus(), 40);
}
