// 置いたキャラクタースタンプの画風を、後から変える。選んで、設定バーの「画風」→ 7つのボタン
import { castOf, make, gafuRow, NOPIC } from './chara.js';
import { sty } from './gafu.js';
const P = () => document.querySelector('#pop'), open = () => !P().hidden && P().classList.contains('gfp'), picked = (ui) => ui.m.selected().filter((x) => castOf(x.a)); let turn = 0;
const row = (ui) => { const k = new Set(picked(ui).map((x) => sty(castOf(x.a).st))); return gafuRow(ui, k.size === 1 ? [...k][0] : null, (st) => restyle(ui, st)); }; // いくつか選んで画風が違うときは、印なし
export function artBtn(ui) { // 設定バーのボタン。キャラクターを選んでいるときだけ出る
  if (!picked(ui).length) return []; const b = ui.kit.btnT('brush', '画風', () => (open() ? ui.closePopups() : show(ui, b)), { className: 'gfo', 'aria-haspopup': 'true' }); b.dataset.pop = 1; b.cls = 'gfp'; return [b];
}
function show(ui, b) { // バーのまん中の上(バーが上にあるときは下)に出す
  ui.pop(b, [row(ui)]); const p = P(), r = document.querySelector('#bar').getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight, y = r.top > innerHeight / 2 ? r.top - h - 8 : r.bottom + 8; p.style.left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8)) + 'px'; p.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + 'px';
}
export function syncArt(ui) { // 「元に戻す」や削除のとき、開いている窓の印も合わせる
  if (!open()) return; if (!picked(ui).length) return ui.closePopups(); const f = P().contains(document.activeElement) && document.activeElement.dataset.st; P().replaceChildren(row(ui)); if (f != null && f !== false) P().querySelector(`[data-st="${f}"]`)?.focus({ preventScroll: true });
}
async function restyle(ui, st) { // 中心・高さ・向き・濃さ・のばした形は、そのまま
  const { m } = ui, d = m.doc, L = picked(ui), n = ++turn; if (!L.length) return ui.closePopups();
  const R = await Promise.all(L.map(async ({ a }) => { const c = { ...castOf(a), st }, r = await make(c), u = d.assets[a.asset], im = new Image(); if (!r || !u) throw new Error('絵がありません ' + a.asset); im.src = u; await im.decode(); return [a.id, { c, r, k: im.naturalWidth / im.naturalHeight }]; })).catch((e) => { (st ? console.warn : console.error)(e); return null; });
  if (n !== turn || m.doc !== d) return; if (!R) return ui.toast(st ? NOPIC : '絵を用意できませんでした。もう一度押してください'); // 続けて押したときは、最後に押した画風だけにする
  const M = new Map(R); for (const { r } of M.values()) d.assets[r.id] ||= r.url;
  m.mapAnnots(new Set(M.keys()), (a) => { const { c, r, k } = M.get(a.id), w = a.w * r.r / k; return a.asset === r.id ? a : { ...a, x: a.x + (a.w - w) / 2, w, asset: r.id, cst: c }; });
}
