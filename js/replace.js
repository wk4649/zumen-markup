// 差し替え: 新しい版のPDFへ書き込みを移す。図面番号と図面の文字でページを対応させ、文字の位置で向き・大きさ・ずれを合わせる
import * as G from './geom.js';
import * as S from './shapes.js';
import * as DB from './store.js';
import * as IO from './pdfio.js';
import { pageMatrix } from './model.js';
import { drawNo } from './drawno.js';
import { count, snap } from './history.js';
import { raw, tr } from './i18n.js';
const med = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
export const kept = (p) => !p.src || p.annots.some((a) => a.type === 'check'); // 白紙・チェックリスト: そのまま残すページ
export async function pageTexts(app, p) { // ページの文字と位置(ページの座標)
  const pg = await app.v.docs[p.src].getPage(p.idx + 1), I = G.inv(pageMatrix(p)), tc = await pg.getTextContent(); return tc.items.map((t) => ({ s: (t.str || '').normalize('NFKC').replace(/\s/g, ''), q: t.transform && G.apply(I, [t.transform[4], t.transform[5]]) })).filter((t) => t.s.length > 1 && t.q);
}
export function match(O, N) { // O, N: [{ no, set }] → N番目の相手 { o, sure } または null
  const C = []; N.forEach((n, j) => O.forEach((o, i) => { let c = 0; for (const s of n.set) if (o.set.has(s)) c++; const u = n.set.size + o.set.size - c, sim = u ? c / u : 0, same = !!n.no && n.no === o.no, v = sim + (same ? 1 : 0) - (n.no && o.no && !same ? .45 : 0) - Math.abs(i - j) * 1e-4; if (v > .2) C.push({ i, j, v, sure: same || sim > .6 }); })); C.sort((a, b) => b.v - a.v);
  const R = N.map(() => null), used = new Set(); for (const c of C) if (!R[c.j] && !used.has(c.i)) { R[c.j] = { o: c.i, sure: c.sure }; used.add(c.i); }
  N.forEach((n, j) => { if (!R[j] && !n.set.size && O[j] && !O[j].set.size && !used.has(j)) { R[j] = { o: j, sure: false }; used.add(j); } }); return R; // 文字のない図面(スキャン)は同じ順番のページ
}
export function align(a, b, A, B) { // a,b: 前と新しい版の文字 / A,B: ページ → { k:90度の回数, s:倍率, d:ずれ, sure }
  const one = (l) => { const m = new Map(); for (const t of l) m.set(t.s, m.has(t.s) ? null : t.q); return m; }, x = one(a), y = one(b), P = []; for (const [s, q] of x) if (q && y.get(s)) P.push([q, y.get(s)]); let best = null; const D = Math.hypot(B.w, B.h), fits = [];
  for (let k = 0; k < 4; k++) { const [w, h] = k % 2 ? [A.h, A.w] : [A.w, A.h], M = G.rotMat(k * 90, A.w, A.h), s0 = Math.min(B.w / w, B.h / h); fits.push({ k, s: s0, d: [0, 0], n: 0, sure: false, same: Math.abs(B.w / w - B.h / h) < .02 }); if (P.length < 5) continue; const Q = P.map(([p, q]) => [G.apply(M, p), q]), r = []; for (let i = 0, n = Q.length; i < n && r.length < 400; i++) { const j = (i + (n >> 1)) % n, e = G.dist(Q[i][0], Q[j][0]); if (e > D * .1) r.push(G.dist(Q[i][1], Q[j][1]) / e); }
    let s = med(r) || s0; if (Math.abs(s / s0 - 1) < .003) s = s0; const X = Q.map(([p, q]) => [q[0] - p[0] * s, q[1] - p[1] * s]), d = [med(X.map((v) => v[0])), med(X.map((v) => v[1]))], n = X.filter((v) => G.dist(v, d) < D * .003).length; if (n >= Math.max(4, P.length * .3) && (!best || n > best.n)) best = { k, s, d: Math.hypot(...d) < .3 ? [0, 0] : d, n, sure: true }; }
  if (best) return best; const { same, ...f } = fits.find((z) => z.same) || fits[0]; return f;
}
export function moveAnnot(a, A, t) { // 前のページの書き込みを、新しいページの位置へ
  let o = t.k ? S.moveBy(a, G.rotMat(t.k * 90, A.w, A.h)) : a; if (Math.abs(t.s - 1) > 1e-6) { o = S.scaleBy(o, [0, 0], t.s, t.s, 0, false); if (o.width) o.width *= t.s; } return t.d[0] || t.d[1] ? S.moveBy(o, [1, 0, 0, 1, ...t.d]) : o;
}
export function build(old, news, R, T, keep) { // R[j]=前のページの番号かnull, T[j]=位置合わせ → 新しい構成
  const at = new Map(), out = [], head = []; let last = null; for (const [i, p] of old.entries()) { if (!kept(p)) { last = i; continue; } if (last == null) head.push(p); else at.set(last, [...(at.get(last) || []), p]); }
  const used = new Set(R.filter((x) => x != null)); news.forEach((n, j) => { const i = R[j]; if (i == null) { out.push(n); return; } const o = old[i], t = T[j]; out.push({ ...n, id: o.id, rot: (o.rot - t.k * 90 + 360) % 360, mmpp: o.mmpp ? o.mmpp / t.s : n.mmpp, ...(o.mark ? { mark: o.mark } : {}), ...(o.dn != null && n.dn == null ? { dn: o.dn } : {}), annots: [...n.annots, ...o.annots.map((a) => moveAnnot(a, o, t))] }, ...(at.get(i) || [])); at.delete(i); });
  const rest = keep ? old.filter((p, i) => !kept(p) && !used.has(i) && p.annots.length) : []; return [...head, ...out, ...[...at.values()].flat(), ...rest];
}
export async function replaceDialog(app, file, handle) {
  const ui = app.ui, { el } = ui.kit, d = app.m.doc, old = d.pages, src = S.uid(); let r;
  try { await ui.busy('新しい版を読み込んでいます'); r = await IO.importPdf(new Uint8Array(await file.arrayBuffer()), src); await DB.putFile(src, r.bytes); await app.v.load(src, r.bytes); } catch (e) { await DB.delFile(src).catch(() => {}); return app.fail(e); }
  const drop = async () => { app.v.docs[src]?.loadingTask?.destroy(); delete app.v.docs[src]; await DB.delFile(src); };
  try {
    const idx = old.map((p, i) => i).filter((i) => !kept(old[i])), info = async (p, i, n) => { await ui.busy(`ページを照らし合わせています ${i} / ${n}`); const t = await pageTexts(app, p); return { no: await drawNo(app, p), t, set: new Set(t.map((x) => x.s)) }; }, O = [], N = [], all = idx.length + r.pages.length; for (const i of idx) O.push(await info(old[i], O.length + 1, all)); for (const p of r.pages) N.push(await info(p, O.length + N.length + 1, all)); ui.busy('');
    const R = match(O, N), box = el('div', { className: 'rp' }), sum = el('p', { className: 'rs', role: 'status' }), ck = el('input', { type: 'checkbox', checked: true, onchange: () => draw() }), ckl = el('label', { className: 'ck' }, ck, '行き先がない書き込みは、前のページごと最後に残す'), nt = (i) => count([old[idx[i]]]), name = (x, i) => tr(`${i + 1}ページ`) + (x.no ? ' ' + x.no : ''), tot = count(idx.map((i) => old[i]));
    const draw = () => { const used = new Set(R.filter(Boolean).map((x) => x.o)), left = O.map((o, i) => i).filter((i) => !used.has(i) && nt(i)), nl = left.reduce((s, i) => s + nt(i), 0); sum.textContent = tr(`書き込み${tot}件のうち${tot - nl}件を移します`) + (nl ? '。' + tr(`行き先がないもの${nl}件`) + ': ' + left.map((i) => name(O[i], idx[i])).join('、') : ''); ckl.hidden = !nl; sum.classList.toggle('warn', !!nl);
      box.replaceChildren(...N.map((n, j) => { const x = R[j], s = el('select', { 'aria-label': tr(`新しい版の${j + 1}ページに移す、前のページ`), onchange: () => { const v = s.value === '' ? null : +s.value; if (v != null) R.forEach((y, q) => { if (y?.o === v) R[q] = null; }); R[j] = v == null ? null : { o: v, sure: true }; draw(); } }, el('option', { value: '' }, 'なし(新しいページ)'), ...O.map((o, i) => el('option', { value: String(i) }, raw(name(o, idx[i]) + (nt(i) ? ` (${tr(`${nt(i)}件`)})` : ''))))); s.value = x ? String(x.o) : ''; return el('div', { className: 'rr' + (x && !x.sure ? ' q' : '') }, el('b', {}, raw(name(n, j))), el('span', {}, '←'), s, x && !x.sure ? el('small', {}, '要確認') : null); })); }; draw();
    const ok = await ui.dialog('新しい版に差し替える', [el('p', {}, raw(`${tr('新しい版')}: ${file.name}`)), sum, el('p', { className: 'hint' }, '左が新しい版のページ、右が書き込みを移す元のページです。違うときは選び直してください。'), box, ckl], [['やめる', null], ['差し替える', 'ok', 'primary']]); if (ok !== 'ok') { await drop(); return; }
    await ui.busy('書き込みを移しています'); const T = R.map((x, j) => (x ? align(O[x.o].t, N[j].t, old[idx[x.o]], r.pages[j]) : null)), pages = build(old, r.pages, R.map((x) => (x ? idx[x.o] : null)), T, ck.checked), prev = d.name, moved = tot - (() => { const u = new Set(R.filter(Boolean).map((x) => x.o)); return O.reduce((s, o, i) => s + (u.has(i) ? 0 : nt(i)), 0); })(), un = R.filter((x, j) => x && nt(x.o) && !T[j].sure).length;
    await snap(app, 'before', { label: tr('差し替え前') }); d.sources.push(src); Object.assign(d.assets, r.assets); d.foreign = r.foreign; d.handle = null; d.owOk = false; d.name = file.name.replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]/g, '_'); app.m.commit(pages); app.v.fit(Math.min(app.v.current(), pages.length - 1)); ui.status(); ui.busy(''); const undo = () => { d.name = prev; app.undo(); app.v.fit(); ui.status(); };
    if (un) await ui.dialog('差し替えました', [`${moved}件の書き込みを移しました。`, `${un}ページは図面の文字で位置を確かめられませんでした。書き込みがずれていないか見てください。`], [['閉じる', null, 'primary']]); else ui.toast(`${moved}件の書き込みを移しました`, '元に戻す', undo);
  } catch (e) { console.error(e); ui.busy(''); if (!d.sources.includes(src)) await drop().catch(() => {}); app.fail(e); }
}
