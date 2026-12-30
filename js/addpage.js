// ページ追加: 白紙・工事の資料のページ・ほかのPDFのページを、今の図面と同じ用紙の大きさで差し込む
import * as G from './geom.js';
import * as S from './shapes.js';
import * as DB from './store.js';
import * as IO from './pdfio.js';
import { blankPage, dispSize } from './model.js';
import { moveAnnot } from './replace.js';
import { KIND, materials } from './refs.js';
import { raw, tr } from './i18n.js';
export function fitTo(p, T) { // p を用紙 T([幅,高さ] 表示の向き)に合わせる → { s:倍率, W,H:新しいページ(回転前), d:ずれ }。縦横の向きは p のまま
  const [w, h] = dispSize(p), [a, b] = (w > h) === (T[0] > T[1]) || Math.abs(T[0] - T[1]) < 1 ? T : [T[1], T[0]], s = Math.min(a / w, b / h), [W, H] = p.rot % 180 ? [b, a] : [a, b]; return { s, W, H, d: [(W - p.w * s) / 2, (H - p.h * s) / 2] };
}
export const sameSize = (p, T) => { const [w, h] = dispSize(p), f = (a, b) => Math.abs(a - b) < 3; return (f(w, T[0]) && f(h, T[1])) || (f(w, T[1]) && f(h, T[0])); };
export async function take(app, doc, getBytes, sel, T) { // 選んだページだけを写し取る。T: 合わせる用紙(null=元の大きさ) → { src, bytes, pages, assets, foreign }
  const L = globalThis.PDFLib, pdf = await L.PDFDocument.create(), got = new Map(), F = new Map(sel.map((p) => [p, T && !sameSize(p, T) ? fitTo(p, T) : null])); for (const s of new Set(sel.map((p) => p.src).filter(Boolean))) { const use = sel.filter((p) => p.src === s), c = await pdf.copyPages(await IO.parse(await getBytes(s)), use.map((p) => p.idx)); use.forEach((p, i) => got.set(p, c[i])); }
  const real = sel.filter((p) => got.has(p)); for (const p of real) { const pg = pdf.addPage(got.get(p)), f = F.get(p); if (!f) continue; const [x0, y0, x1, y1] = p.view.map((v) => v * f.s), [w, h] = p.R % 180 ? [f.H, f.W] : [f.W, f.H]; pg.scaleContent(f.s, f.s); pg.scaleAnnotations(f.s, f.s); const X = (x0 + x1 - w) / 2, Y = (y0 + y1 - h) / 2; for (const k of ['CropBox', 'BleedBox', 'TrimBox', 'ArtBox']) pg.node.delete(L.PDFName.of(k)); pg.setMediaBox(X, Y, w, h); pg.setCropBox(X, Y, w, h); pg.node.delete(L.PDFName.of('UserUnit')); }
  let r = { pages: [], assets: {}, foreign: 0 }, src = null, bytes = null; if (real.length) { src = S.uid(); r = await IO.importPdf(await pdf.save(), src); bytes = r.bytes; }
  const assets = { ...r.assets }, gid = new Map(), pages = sel.map((p) => {
    const f = F.get(p), t = f ? { k: 0, s: f.s, d: f.d } : { k: 0, s: 1, d: [0, 0] }, n = got.has(p) ? r.pages[real.indexOf(p)] : { ...blankPage(f ? f.W : p.w, f ? f.H : p.h), ...(p.bg ? { bg: p.bg } : {}) }, annots = p.annots.filter((a) => a.type !== 'check').map((a) => { if (a.asset && doc.assets?.[a.asset]) assets[a.asset] = doc.assets[a.asset]; if (a.gid && !gid.has(a.gid)) gid.set(a.gid, S.uid()); return { ...moveAnnot(a, p, t), id: S.uid(), ...(a.gid ? { gid: gid.get(a.gid) } : {}) }; });
    return { ...n, rot: p.rot, mmpp: p.mmpp ? p.mmpp / t.s : n.mmpp, ...(p.mark ? { mark: p.mark } : {}), ...(p.dn != null ? { dn: p.dn } : {}), annots: [...n.annots, ...annots] };
  }); return { src, bytes, pages, assets, foreign: r.foreign };
}
export async function insert(app, r, at) { // 差し込んで、元に戻せるようにする
  const d = app.m.doc; if (r.src) { await DB.putFile(r.src, r.bytes); await app.v.load(r.src, r.bytes); d.sources.push(r.src); } Object.assign(d.assets, r.assets); d.foreign += r.foreign; app.insertAt(at, r.pages); app.ui.toast(`${r.pages.length}ページを追加しました`, '元に戻す', () => app.undo());
}
async function choose(app, name, pages, T) { // 絵を見てページを選ぶ → { sel, fit }
  const ui = app.ui, { el } = ui.kit, on = new Set(pages.length === 1 ? pages : []), g = el('div', { className: 'grid pgs' }), cnt = el('span', { role: 'status' }), all = el('input', { type: 'checkbox', onchange: () => { on.clear(); if (all.checked) pages.forEach((p) => on.add(p)); upd(); } }), diff = pages.some((p) => !sameSize(p, T)), fit = el('input', { type: 'checkbox', checked: true }); let live = true, chain = Promise.resolve();
  const upd = () => { all.checked = on.size === pages.length; all.indeterminate = on.size > 0 && on.size < pages.length; cnt.textContent = tr(`${on.size} / ${pages.length}ページを選択中`); [...g.children].forEach((b, i) => { b.classList.toggle('sel', on.has(pages[i])); b.setAttribute('aria-pressed', String(on.has(pages[i]))); }); };
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); chain = chain.then(async () => { if (!live) return; const c = await app.v.thumb(e.target.page, 360); if (live) e.target.firstChild.replaceChildren(c); }).catch((x) => console.warn(x)); } }, { rootMargin: '200px' });
  pages.forEach((p, i) => { const [w, h] = dispSize(p), b = el('button', { type: 'button', className: 'th', 'aria-label': `${i + 1}ページ`, onclick: () => { if (on.has(p)) on.delete(p); else on.add(p); upd(); } }, el('div', { style: `aspect-ratio:${w}/${h}` }), el('b', {}, String(i + 1)), el('i', { className: 'ok', 'aria-hidden': 'true' }, raw('✓'))); b.page = p; g.append(b); io.observe(b); }); upd();
  const r = await ui.dialog('追加するページを選ぶ', [el('p', { className: 'hint' }, raw(name)), el('div', { className: 'pall' }, el('label', { className: 'ck' }, all, '全選択'), cnt), el('div', { className: 'apg' }, g), ...(diff ? [el('label', { className: 'ck' }, fit, '今の図面と同じ用紙の大きさに合わせる')] : [])], [['やめる', null], ['追加する', () => (on.size ? 'ok' : (ui.toast('ページを選んでください'), false)), 'primary']]); live = false; io.disconnect(); await chain; return r === 'ok' ? { sel: pages.filter((p) => on.has(p)), fit: fit.checked } : null;
}
async function chooseRef(app) { // 工事の資料から1つ選ぶ → 図面 / 'open'(資料の登録へ)
  const ui = app.ui, { el } = ui.kit, J = (await DB.kvGet('jobs')) || { list: [] }, D = app.m.doc; let out = null, cur = [D.job, J.cur, J.list[0]?.id].find((i) => J.list.some((x) => x.id === i)) || ''; const box = el('div', { className: 'sp rl' }), s = el('select', { 'aria-label': '工事', onchange: () => { cur = s.value; draw(); } }, ...J.list.map((x) => el('option', { value: x.id }, raw(x.name)))), end = (v) => () => { out = v; box.closest('dialog').querySelector('.bt button').click(); }; s.value = cur;
  const draw = async () => { const L = cur ? (await materials(cur)).filter((d) => d.id !== D.id) : []; box.replaceChildren(...(L.length ? KIND.flatMap((k, i) => { const l = L.filter((d) => d.ref.kind === i); return l.length ? [el('h3', {}, k), ...l.map((d) => el('div', { className: 'rf' }, el('button', { type: 'button', className: 'row', onclick: end(d) }, d.thumb ? el('img', { src: d.thumb, alt: '' }) : null, el('span', {}, raw(d.name)), el('small', {}, `${d.pages.length}ページ`))))] : []; }) : [el('p', { className: 'empty' }, 'まだ資料がありません。先に「工事の資料」で登録してください。'), el('button', { type: 'button', className: 'ra', onclick: end('open') }, '工事の資料を開く')])); }; await draw();
  await ui.dialog('どの資料から追加しますか？', [...(J.list.length > 1 ? [s] : []), box], [['やめる', null]]); return out;
}
export async function addDialog(app, p) { // p: このページの後ろに入れる(用紙の大きさの手本)
  const ui = app.ui, { el, btnT } = ui.kit, T = dispSize(p), n = () => app.m.pages.findIndex((q) => q.id === p.id) + 1; let act = null, pos = 'after', bg = ''; const fin = (x) => (e) => { act = x; e.currentTarget.closest('dialog').querySelector('.bt button').click(); }, chips = (L, get, set) => { const c = el('div', { className: 'chips' }), d = () => c.replaceChildren(...L.map(([k, l]) => el('button', { type: 'button', className: get() === k ? 'on' : '', 'aria-pressed': String(get() === k), onclick: () => { set(k); d(); } }, l))); d(); return c; };
  await ui.dialog('ページ追加', [el('h3', { className: 'ih' }, '入れる場所'), chips([['after', `${n()}ページの後`], ['top', '最初'], ['end', '最後']], () => pos, (v) => { pos = v; }), el('h3', { className: 'ih' }, '白紙'), chips([['', '白紙'], ...Object.entries(S.GRIDS)], () => bg, (v) => { bg = v; }), btnT('plus', '白紙を追加する', fin('blank'), { className: 'ra' }), el('h3', { className: 'ih' }, '図面から選ぶ'), btnT('books', '工事の資料から選ぶ', fin('ref'), { className: 'ra' }), btnT('pages', 'ほかのフォルダのPDFから選ぶ', fin('file'), { className: 'ra' }), el('p', { className: 'hint' }, 'どれも、今の図面と同じ用紙の大きさで入れられます。元のPDFは変わりません。')], [['やめる', null]]);
  const at = () => (pos === 'top' ? 0 : pos === 'end' ? app.m.pages.length : n()); if (!act) return; if (act === 'blank') return app.insertAt(at(), [{ ...blankPage(...T), mmpp: p.mmpp, ...(bg ? { bg } : {}) }]);
  let doc, by = {}, tmp = []; const id = app.m.doc.id, get = async (s) => by[s] || (by[s] = await DB.getFile(s));
  try {
    if (act === 'ref') { doc = await chooseRef(app); if (!doc) return; if (doc === 'open') return app.refs(); }
    else { const f = await app.getPdf(); if (!f) return; await ui.busy('PDFを読み込んでいます'); const s = S.uid(), r = await IO.importPdf(new Uint8Array(await f[0].arrayBuffer()), s); by[s] = r.bytes; doc = { name: f[0].name.replace(/\.pdf$/i, ''), pages: r.pages, assets: r.assets, sources: [s] }; }
    await ui.busy('PDFを読み込んでいます'); for (const s of new Set(doc.pages.map((q) => q.src).filter(Boolean))) if (!app.v.docs[s]) { tmp.push(s); await app.v.load(s, await get(s)); } ui.busy('');
    const c = await choose(app, doc.name, doc.pages, T); if (!c || app.m.doc?.id !== id) return; await ui.busy('ページを追加しています'); const r = await take(app, doc, get, c.sel, c.fit ? T : null); if (app.m.doc?.id === id) await insert(app, r, at()); ui.busy('');
  } catch (e) { ui.busy(''); app.fail(e); } finally { for (const s of tmp) { app.v.docs[s]?.loadingTask?.destroy(); delete app.v.docs[s]; } }
}
