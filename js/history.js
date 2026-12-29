// 途中の状態: 書き込みと構成を日付ごとに端末の中へ残し、見る・戻す
import * as DB from './store.js';
import { uid } from './shapes.js';
import { raw, tr, locale } from './i18n.js';
export const HOUR = 36e5, dayOf = (t) => { const d = new Date(t); return d.getFullYear() * 1e4 + (d.getMonth() + 1) * 100 + d.getDate(); };
const ix = (id) => 'hx:' + id, key = (id, k) => `h:${id}:${k}`;
export const count = (pages) => pages.reduce((s, p) => s + p.annots.filter((a) => a.type !== 'check').length, 0);
export const list = async (id) => (await DB.kvGet(ix(id))) || [];
export function prune(L, now = Date.now()) { // 自動の分: 今日は新しい12個、前の日は1日1つ(その日の最後)、60日分まで
  const t = dayOf(now), seen = new Map(), n = { auto: 0, before: 0, user: 0 }, drop = []; const keep = [...L].sort((a, b) => b.at - a.at || b.made - a.made).filter((x) => { let ok = true; if (x.kind === 'auto') { const d = dayOf(x.at), c = (seen.get(d) || 0) + 1; seen.set(d, c); ok = d === t ? c <= 12 : c === 1; if (ok && ++n.auto > 72) ok = false; } else ok = ++n[x.kind] <= (x.kind === 'before' ? 20 : 100); if (!ok) drop.push(x); return ok; }); return { keep, drop };
}
let chain = Promise.resolve();
export function snap(app, kind, { pages, at, label } = {}) { // その時点の状態を残す(pagesは変わらないので参照で足りる)
  const d = app.m.doc; if (!d) return chain; const P = pages || d.pages, x = { k: uid(), kind, at: at || d.updated || Date.now(), made: Date.now(), label: label || '', n: count(P), p: P.length }, rec = { pages: P, name: d.name, foreign: d.foreign, sources: [...d.sources] }; app.snapAt = Date.now();
  return (chain = chain.then(async () => { const L = await list(d.id); if (kind === 'auto' && L.some((y) => y.at === x.at)) return null; const r = prune([...L, x]); await DB.kvSet(key(d.id, x.k), rec); await DB.kvSet(ix(d.id), r.keep); for (const y of r.drop) await DB.kvDel(key(d.id, y.k)); return x; }).catch((e) => { console.error(e); app.ui.toast('途中の状態を残せませんでした(空き容量を確認してください)'); return null; }));
}
export const start = (app) => { const d = app.m.doc; app.last = { pages: d.pages, at: d.updated || Date.now(), fresh: true }; app.snapAt = Date.now(); };
export function track(app, now = Date.now()) { // 変更のたびに呼ぶ: 開いて最初の変更・日が変わった・1時間たった なら、変わる前の状態を残す
  const L = app.last, d = app.m.doc; if (L && L.pages !== d.pages && (L.fresh || dayOf(L.at) !== dayOf(now) || now - (app.snapAt || 0) >= HOUR) && L.pages.some((p) => p.annots.length)) snap(app, 'auto', { pages: L.pages, at: L.at }); app.last = { pages: d.pages, at: now, fresh: false };
}
export const get = (id, k) => DB.kvGet(key(id, k));
export async function loadSources(app, pages) { for (const s of new Set(pages.map((p) => p.src).filter(Boolean))) if (!app.v.docs[s]) { const b = await DB.getFile(s); if (!b) throw new Error(tr('保存データが見つかりません')); await app.v.load(s, b); } }
export async function restore(app, x) {
  const d = app.m.doc, r = await get(d.id, x.k); if (!r) throw new Error(tr('保存データが見つかりません')); await loadSources(app, r.pages); await snap(app, 'before', { label: tr('戻す前') });
  const src = (l) => [...new Set(l.map((p) => p.src).filter(Boolean))].sort().join(); if (src(r.pages) !== src(d.pages)) { d.handle = null; d.owOk = false; d.name = r.name; } d.foreign = r.foreign; d.sources = [...new Set([...d.sources, ...r.sources])]; app.m.commit(r.pages); app.v.clampView(); app.v.changed(); app.ui.status();
}
export async function historyDialog(app) {
  const ui = app.ui, { el, btn } = ui.kit, d = app.m.doc, box = el('div', { className: 'hs' }), T = (t) => new Date(t).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }), D = (t) => new Date(t).toLocaleDateString(locale(), { year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short' }), K = { auto: '自動', before: '', user: '' }; let act = null;
  const end = (v) => { act = v; box.closest('dialog').querySelector('.bt button').click(); }, nm = el('input', { className: 'field', maxLength: 40, placeholder: '名前(任意) 例: 1回目チェック', 'aria-label': '残す状態の名前' });
  const draw = async () => { const L = await list(d.id), out = []; let day = 0; for (const x of L) { if (dayOf(x.at) !== day) { day = dayOf(x.at); out.push(el('h3', {}, raw(D(x.at)))); } out.push(el('div', { className: 'hr' }, el('div', {}, el('b', {}, raw(T(x.at) + (x.label ? '  ' + x.label : ''))), el('small', {}, raw((K[x.kind] ? tr(K[x.kind]) + '・' : '') + tr(`書き込み${x.n}件・${x.p}ページ`)))), el('button', { type: 'button', onclick: () => end(['see', x]) }, '見る'), el('button', { type: 'button', className: 'go', onclick: () => end(['back', x]) }, '戻す'), btn('trash', '削除', async () => { await DB.kvSet(ix(d.id), (await list(d.id)).filter((y) => y.k !== x.k)); await DB.kvDel(key(d.id, x.k)); draw(); }))); } box.replaceChildren(...(out.length ? out : [el('p', { className: 'empty' }, 'まだありません。書き込みを続けると、自動で残ります。')])); };
  await chain; await draw(); await ui.dialog('途中の状態', [el('p', {}, '開いて書き始めたとき・1時間ごと・日が変わったときに、自動で残ります。前の日の分は1日1つ残ります。'), el('div', { className: 'hn' }, nm, el('button', { type: 'button', className: 'primary', onclick: async () => { await snap(app, 'user', { at: Date.now(), label: nm.value.trim() || tr('手で保存') }); nm.value = ''; draw(); } }, '今の状態を残す')), box], [['閉じる', null]]);
  if (!act) return; const [w, x] = act, name = `${D(x.at)} ${T(x.at)}${x.label ? ' ' + x.label : ''}`;
  try { if (w === 'see') { const r = await get(d.id, x.k); if (!r) throw new Error(tr('保存データが見つかりません')); await loadSources(app, r.pages); return await app.side.showPages(name, r.pages); }
    if (!await ui.confirm('この状態に戻す', raw(name + '\n' + tr('今の状態も残してから戻すので、あとで元に戻せます。')), '戻す')) return; await restore(app, x); ui.toast('前の状態に戻しました', '元に戻す', () => app.undo()); } catch (e) { console.error(e); ui.toast('この状態は開けませんでした'); }
}
