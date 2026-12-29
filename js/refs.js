// 工事の資料: 構造図・意匠図などを工事ごとに登録し、2画面ですぐ開く。くり抜いた絵を図面へ貼る
import * as G from './geom.js';
import * as S from './shapes.js';
import * as DB from './store.js';
import { dispSize } from './model.js';
import { drawNo } from './drawno.js';
import { raw, tr } from './i18n.js';
export const KIND = ['構造図', '意匠図', 'そのほか'];
export const guess = (n) => (/構造|構図|鉄骨|(^|[^A-Za-z])S[-_ ]?\d/i.test(n) ? 0 : /意匠|建築|平面|立面|矩計|(^|[^A-Za-z])A[-_ ]?\d/i.test(n) ? 1 : 2);
const load = async () => (await DB.kvGet('jobs')) || { list: [], cur: '' }, save = (J) => DB.kvSet('jobs', J), clean = (s, n = 60) => String(s || '').trim().slice(0, n);
export const materials = async (job) => (await DB.listDocs()).filter((d) => d.ref?.job === job).sort((a, b) => a.ref.kind - b.ref.kind || a.name.localeCompare(b.name, 'ja', { numeric: true }));
function pick() { return new Promise((ok) => { const i = document.querySelector('#refs'); i.value = ''; i.onchange = () => ok([...i.files]); i.oncancel = () => ok([]); i.click(); }); }
export async function addRefs(app, job, files, say = () => {}) { // PDFを資料として取り込む(チェックリストは付けない)。失敗したものの名前を返す
  const bad = []; let n = 0; for (const f of files) {
    say(tr(`資料を登録しています ${++n} / ${files.length}`)); await new Promise((r) => setTimeout(r, 30)); let doc = null, src = null;
    try { const r = await app.makeDoc(f, null, true); doc = r.doc; src = doc.sources[0]; doc.ref = { job, kind: guess(f.name) }; await app.v.load(src, r.by[src]); const c = await app.v.thumb(doc.pages[0], 240, false).catch(() => null); if (c) { doc.thumb = c.toDataURL('image/jpeg', .7); c.width = c.height = 0; } await DB.putDoc(doc); } catch (e) { console.error(e); bad.push([f.name, e]); if (doc) await DB.delDoc(doc).catch(() => {}); }
    if (src) { app.v.docs[src]?.loadingTask?.destroy(); delete app.v.docs[src]; }
  } return bad;
}
export async function refsDialog(app) {
  const ui = app.ui, { el, btn, btnT } = ui.kit, J = await load(), D = app.m.doc, has = (id) => J.list.some((x) => x.id === id); let cur = has(D?.ref?.job) ? D.ref.job : has(D?.job) ? D.job : has(J.cur) ? J.cur : J.list[0]?.id || '', open = null;
  const head = el('div', { className: 'rj' }), box = el('div', { className: 'sp rl' }), use = async (id) => { cur = J.cur = id; if (D && D.job !== id) { D.job = id; app.pending = true; app.flush(); } await save(J); };
  const AT = '資料を追加(PDF・複数選べます)', ab = el('button', { type: 'button', className: 'ra', onclick: () => add() }, AT), gone = async (d) => { if (app.side.id === d.id && app.side.mode) { app.side.ref = null; app.side.close(); } await DB.delDoc(d); };
  const end = (id) => { open = id; box.closest('dialog').querySelector('.bt button').click(); }, nameJob = async (t) => { const n = clean(await ui.ask('工事の名前', t?.name || '', '例: ○○ビル新築工事')); if (!n) return false; if (t) t.name = n; else { const x = { id: S.uid(), name: n }; J.list.push(x); await use(x.id); } await save(J); return true; };
  const add = async () => { if (!cur && !await nameJob()) return; const f = await pick(); if (!f.length) return draw(); ab.disabled = true; const bad = await addRefs(app, cur, f, (s) => { ab.textContent = s; }); ab.disabled = false; ab.textContent = tr(AT); await draw(); if (bad.length) ui.dialog('登録できなかった資料があります', [el('p', {}, raw(bad.map(([n]) => n).join('\n'))), el('p', { className: 'hint' }, bad.some(([, e]) => e.code === 'encrypted') ? 'パスワードや編集制限で保護されたPDFは登録できません。発行元で保護を外したPDFを使ってください。' : bad.some(([, e]) => e.name === 'QuotaExceededError') ? '端末の空き容量が足りません。不要な図面や資料を削除してください。' : 'PDFとして読み取れませんでした。')], [['閉じる', null, 'primary']]); };
  const edit = async (d) => { const n = el('input', { className: 'field', value: d.name, maxLength: 80, 'aria-label': '資料の名前' }); let k = d.ref.kind; const c = el('div', { className: 'chips' }), dc = () => c.replaceChildren(...KIND.map((l, i) => el('button', { type: 'button', className: k === i ? 'on' : '', onclick: () => { k = i; dc(); } }, l))); dc(); const r = await ui.dialog('資料の名前と種類', [n, c], [['削除', 'del', 'danger'], ['やめる', null], ['決定', 'ok', 'primary']]); if (r === 'ok') { d.name = clean(n.value, 80) || d.name; d.ref = { ...d.ref, kind: k }; await DB.putDoc(d); } else if (r === 'del' && await ui.confirm('資料を削除', raw(tr(`「${d.name}」をこの端末から削除します。元のPDFファイルは消えません。図面に貼った絵も残ります。`)), '削除する', true)) await gone(d); draw(); };
  const delJob = async () => { const t = J.list.find((x) => x.id === cur), L = await materials(cur); if (!await ui.confirm('工事を削除', raw(tr(`「${t.name}」と、登録した資料${L.length}件をこの端末から削除します。元のPDFファイルは消えません。`)), '削除する', true)) return; for (const d of L) await gone(d); J.list = J.list.filter((x) => x !== t); await use(J.list[0]?.id || ''); draw(); };
  const draw = async () => {
    const L = cur ? (await materials(cur)).filter((d) => d.id !== D?.id) : [], s = el('select', { 'aria-label': '工事', onchange: async () => { await use(s.value); draw(); } }, ...J.list.map((x) => el('option', { value: x.id }, raw(x.name)))); s.value = cur;
    head.replaceChildren(...(J.list.length ? [s, btn('edit', '工事の名前を変える', async () => { await nameJob(J.list.find((x) => x.id === cur)); draw(); }), btn('trash', '工事を削除', delJob)] : []), btnT('plus', '新しい工事', async () => { await nameJob(); draw(); }));
    box.replaceChildren(...(L.length ? KIND.flatMap((k, i) => { const l = L.filter((d) => d.ref.kind === i); return l.length ? [el('h3', {}, k), ...l.map((d) => el('div', { className: 'rf' }, el('button', { type: 'button', className: 'row', onclick: () => end(d.id) }, d.thumb ? el('img', { src: d.thumb, alt: '' }) : null, el('span', {}, raw(d.name)), el('small', {}, `${d.pages.length}ページ`)), btn('edit', `${d.name} の名前・種類・削除`, () => edit(d))))] : []; }) : [el('p', { className: 'empty' }, cur ? 'まだ資料がありません。「資料を追加」で、構造図や意匠図のPDFを選んでください。' : 'はじめに「新しい工事」で工事の名前を付けてください。')]));
  }; await draw();
  await ui.dialog('工事の資料', [head, box, ab, el('p', { className: 'hint' }, D ? '押すと、図面と並べて開きます。資料はこの端末の中だけに残ります。' : '図面を開いているときは、並べて開きます。資料はこの端末の中だけに残ります。')], [['閉じる', null]]);
  if (!open) return; if (cur && J.cur !== cur) await use(cur); else if (D && D.job !== cur) await use(cur); if (D) return app.side.stored(open, null, 'ref'); return app.openStored(open);
}
// ---- くり抜き ----
export async function cut(app, V, name, p, a, b) { // V: 資料側の表示, a,b: ページ上の2点 → 図面の表示の中央へ貼る
  const ui = app.ui, set = app.set, R = G.rotMat(p.rot, p.w, p.h), [W, H] = dispSize(p), d = G.bboxOf([a, b].map((q) => G.apply(R, q))), x = G.clamp(d[0], 0, W), y = G.clamp(d[1], 0, H), w = G.clamp(d[2], 0, W) - x, h = G.clamp(d[3], 0, H) - y; if (!(w > 1 && h > 1)) return null;
  try {
    await ui.busy('くり抜いています'); const s = Math.min(8, 1800 / Math.max(w, h), Math.sqrt(2.4e6 / (w * h))), c = await app.crop(p, s, x, y, w, h, V), id = S.uid(); app.m.doc.assets[id] = c.toDataURL('image/png'); c.width = c.height = 0; const no = await drawNo({ v: V }, p).catch(() => ''), i = V.m.pages.findIndex((q) => q.id === p.id);
    const M = app.v, z = M.v.z, t = app.m.pages[M.current()], k = Math.min(V.v.z / z, M.W * .5 / z / w, M.H * .5 / z / h, dispSize(t)[0] * .6 / w), iw = w * k, ih = h * k, gid = S.uid(), col = '#5a6778', L = [{ id: 'x', type: 'image', x: 0, y: 0, w: iw, h: ih, width: 1, op: 1, angle: 0, asset: id }, { id: 'y', type: 'rect', x: 0, y: 0, w: iw, h: ih, color: col, width: G.clamp(1.4 / z, .4, 2), op: 1, angle: 0 }];
    if (set.cutName !== false) { const size = G.clamp(11 / z, 3, 14), tail = ' ' + (no || tr(`${i + 1}ページ`)); let n = name; while (n.length > 1 && S.textW(n + '…' + tail, size) > iw - S.PAD * 2) n = n.slice(0, -1); const text = (n === name ? n : n + '…') + tail; L.push(S.fitText({ id: 'z', type: 'text', x: 0, y: ih, w: iw, h: 10, auto: false, text, size, color: '#33404f', fill: '#ffffff', op: 1, angle: 0 })); }
    ui.busy(''); const out = app.t.insert(L.map((o) => ({ ...o, gid, cut: true }))); ui.toast('貼り付けました。ドラッグで動かせます', '矢印で場所を示す', () => app.pick('arrow')); return out;
  } catch (e) { ui.busy(''); console.error(e); ui.toast('くり抜けませんでした'); return null; }
}
