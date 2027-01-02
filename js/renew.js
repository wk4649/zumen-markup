// 「更新」: 書き込みを保存し、新しい版があれば取り込んでから読み直す。開いていた図面とページに戻る
import { NEWS } from './help.js';
const K = 'zumen-back', box = { get() { try { return sessionStorage.getItem(K); } catch { return null; } }, set(v) { try { sessionStorage.setItem(K, v); } catch { /* 使えない環境 */ } }, del() { try { sessionStorage.removeItem(K); } catch { /* 使えない環境 */ } } };
const settle = (w) => new Promise((ok, ng) => { const t = setTimeout(() => ng(new Error('時間切れ')), 9e4), f = () => { if (w.state === 'activated') { clearTimeout(t); ok(); } else if (w.state === 'redundant') { clearTimeout(t); ng(new Error('取り込み失敗')); } }; w.addEventListener('statechange', f); f(); });
let busy = false;
export async function renew(app) {
  if (busy) return; busy = true; const { ui, m } = app, stop = (t) => { busy = false; ui.busy(''); ui.toast(t); };
  await ui.busy('更新を確かめています'); app.t.closeEditor(); if (m.doc) { await app.flush(true); if (app.pending) { busy = false; return ui.busy(''); } } // 保存できないときは読み直さない(知らせは flush が出す)
  if (!navigator.onLine) return stop('ネットにつながっていないため、更新できません。書き込みは残っています');
  try { const r = await navigator.serviceWorker?.getRegistration(); if (r) { await r.update(); const w = r.installing || r.waiting; if (w) { await ui.busy('新しい版を取り込んでいます'); await settle(w); } } } catch (e) { console.warn(e); return stop('更新できませんでした。ネットのつながりを確かめて、もう一度押してください'); }
  if (m.doc) await app.flush(true); box.set(JSON.stringify({ id: m.doc?.id, page: m.doc && m.pages[app.v.current()]?.id, v: NEWS[0].v })); location.reload();
}
export async function restart(app, note) { // 設定を入れ替えたあと: 書き込みを保存して読み直し、同じ所に戻る
  const { m } = app; app.t.closeEditor(); if (m.doc) await app.flush(true); box.set(JSON.stringify({ id: m.doc?.id, page: m.doc && m.pages[app.v.current()]?.id, n: note })); location.reload();
}
export async function comeBack(app) { // 読み直したあと
  let b = null; try { b = JSON.parse(box.get()); } catch { /* 壊れた控え */ } box.del(); if (!b) return;
  if (b.id && !app.m.doc) await app.openStored(b.id, b.page); if (b.n) app.ui.toast(b.n); else if (b.v === NEWS[0].v) app.news.check(true).then(() => app.ui.toast(app.news.next?.length ? '新しい版を配っている途中です。10分ほどたってから、もう一度「更新」を押してください' : `最新の版です(版 ${NEWS[0].v})`));
}
