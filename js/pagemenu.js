// ページの絵の長押し・右クリック: ページコピー・貼り付け・削除。ほかの図面を開いてからでも貼り付けできる
import * as S from './shapes.js';
import * as DB from './store.js';
import { dispSize } from './model.js';
import { take, insert } from './addpage.js';
import { raw, tr } from './i18n.js';

export const copyOf = (m, p) => { const { mark, ...q } = p; return { ...q, id: S.uid(), annots: m.clone(p.annots) }; };
export function copyPages(app, L) { const d = app.m.doc; app.pclip = { doc: { id: d.id, name: d.name, assets: { ...d.assets } }, pages: L.map((p) => ({ ...p })) }; app.ui.toast(raw(tr(`${L.length}ページをコピーしました。貼りたい所の絵を長押しか右クリックします`))); }
export async function pastePages(app, i) { // i: 入れる位置
  const c = app.pclip, d = app.m.doc; if (!c || !d) return;
  if (c.doc.id === d.id && c.pages.every((p) => !p.src || app.v.docs[p.src])) { for (const p of c.pages) for (const a of p.annots) if (a.asset && c.doc.assets[a.asset]) d.assets[a.asset] ||= c.doc.assets[a.asset]; app.insertAt(i, c.pages.map((p) => copyOf(app.m, p))); return app.ui.toast(`${c.pages.length}ページを貼り付けました`, '元に戻す', () => app.undo()); }
  await app.ui.busy('ページを貼り付けています'); try { const r = await take(app, c.doc, async (s) => { const b = await DB.getFile(s); if (!b) throw new Error('nofile'); return b; }, c.pages.map(({ mark, ...p }) => p), dispSize(app.m.pages[Math.max(0, i - 1)])); if (app.m.doc?.id === d.id) await insert(app, r, i); } catch (e) { console.warn(e); app.ui.toast('コピー元の図面が見つかりません。もう一度コピーしてください'); } app.ui.busy('');
}
// メニューを出す。x,y: 押した場所。ダイアログの中でも前に出す
export function popAt(ui, x, y, title, kids, host = document.body) { const P = document.querySelector('#pop'); if (P.parentNode !== host) host.append(P); ui.pop({ cls: 'pgm', closest: () => null, getBoundingClientRect: () => ({ left: x, right: x, top: y, bottom: y, width: 0, height: 0 }) }, [ui.kit.el('b', { className: 'tmn' }, title), ...kids]); }
export function pageMenu(ui, p, x, y) {
  const A = ui.app, M = ui.m, { btnT, el } = ui.kit, L = ui.psel.has(p.id) ? M.pages.filter((q) => ui.psel.has(q.id)) : [p], n = L.length, i = M.pages.indexOf(p), b = (ic, l, f, o) => btnT(ic, l, () => { ui.closePopups(); f(); }, o), c = A.pclip;
  popAt(ui, x, y, n > 1 ? `選んだ${n}ページ` : `${i + 1}ページ`, [b('copy', 'ページコピー', () => copyPages(A, L)), ...(c ? [b('paste', c.pages.length > 1 ? `この後ろに貼り付け(${c.pages.length}ページ)` : 'この後ろに貼り付け', () => pastePages(A, i + 1), { className: 'on' }), b('paste', 'この前に貼り付け', () => pastePages(A, i))] : [btnT('paste', '貼り付け(先にページコピー)', () => {}, { disabled: true })]), el('hr'), b('number', '連番を入れる', () => A.serial(L.map((q) => M.pages.indexOf(q)))), b('rotr', 'ページを右に回す', () => A.rotatePages(L)), b('trash', '削除', () => A.deletePages(L), { className: 'danger' })]);
}
