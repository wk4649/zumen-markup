// ツールバーを何本も出す。並びは set.layout の1本のまま、途中の「bar:2」などの印から後ろが2本目以降のバーに入る。
// 場所と列の数は端末の種類ごと: 1本目は cfg、2本目以降は cfg.more[n] = { rail, rf, rv, cols }
import { tr } from './i18n.js';

const $ = (s) => document.querySelector(s);
export const MAX = 4, isBar = (id) => /^bar:[2-4]$/.test(id), num = (id) => +id.slice(4), SIDES = ['left', 'right', 'top', 'bottom'];
export const SIDEN = { left: '左', right: '右', top: '上', bottom: '下', float: '浮かせる' };
export const segs = (L) => { const r = [{ n: 1, ids: [] }]; for (const x of L) if (isBar(x)) r.push({ n: num(x), ids: [] }); else r.at(-1).ids.push(x); return r; };
export const join = (R) => R.flatMap((r) => (r.n === 1 ? r.ids : ['bar:' + r.n, ...r.ids]));
export const tidy = (L) => { const s = new Set(); return L.filter((x) => !isBar(x) || (!s.has(x) && s.add(x))); };
export const colsOf = (c) => Math.min(3, Math.max(1, Math.round(+c.cols) || 1));

// その端末での、n本目のバーの場所。まだ決まっていなければ空いている辺に置く
export function conf(bars, n) {
  const c = bars.cfg; if (n === 1) return c; if (!c.more || typeof c.more !== 'object') c.more = {};
  let o = c.more[n]; if (!o || typeof o !== 'object' || ![...SIDES, 'float'].includes(o.rail)) o = c.more[n] = { rail: free(bars, n), rf: [.1 * n, .1], rv: true, cols: 1 }; return o;
}
const used = (bars, n) => bars.list().filter((r) => r.n !== n).map((r) => (r.n === 1 ? bars.cfg.rail : bars.cfg.more?.[r.n]?.rail));
const free = (bars, n) => { const u = used(bars, n); return (innerWidth <= 640 ? ['bottom', 'top', 'left', 'right'] : ['left', 'right', 'top', 'bottom']).find((s) => !u.includes(s)) || 'float'; };
// 同じ辺に2本は置けないので、先にいたバーと場所を入れ替える
export function moveTo(bars, n, side) {
  const o = conf(bars, n), was = o.rail, m = side !== 'float' && bars.list().find((r) => r.n !== n && conf(bars, r.n).rail === side); o.rail = side; if (m) { const q = conf(bars, m.n); q.rail = 'float'; q.rail = was === 'float' || was === side ? free(bars, m.n) : was; }
}
export function settle(bars) { const s = new Set(); for (const { n } of bars.list()) { const c = conf(bars, n); if (c.rail !== 'float' && s.has(c.rail)) c.rail = free(bars, n); s.add(c.rail); } } // 重なっていたら空いている辺へ
export function addBar(ui, ids = [], say = true) {
  const S = ui.set, B = ui.bars, n = [2, 3, 4].find((k) => !S.layout.includes('bar:' + k)); if (!n) return 0; for (const c of Object.values(S.ui)) if (c.more) delete c.more[n];
  S.layout = [...S.layout.filter((x) => !ids.includes(x)), 'bar:' + n, ...ids]; conf(B, n); ui.app.saveSet(); B.apply(); ui.toolChanged(); if (say) ui.toast(ids.length ? '新しいバーに移しました' : '空のバーを追加しました。ほかのバーのツールをドラッグして入れます'); return n;
}
export function dropBar(ui, n) { // バーだけをなくす。ツールは1本目の終わりへ
  const S = ui.set, B = ui.bars, old = [...S.layout], more = structuredClone(Object.fromEntries(Object.entries(S.ui).map(([k, c]) => [k, c.more || {}]))), R = segs(S.layout), r = R.find((x) => x.n === n); if (!r || n === 1) return;
  R[0].ids.push(...r.ids); S.layout = join(R.filter((x) => x !== r)); for (const c of Object.values(S.ui)) if (c.more) delete c.more[n]; const end = () => { ui.app.saveSet(); B.apply(); ui.toolChanged(); }; end();
  ui.toast('バーをなくしました。ツールは1本目のバーへ移しました', '元に戻す', () => { S.layout = old; for (const k in more) S.ui[k].more = more[k]; end(); });
}
export function sendTo(ui, id, n) { const R = segs(ui.set.layout.filter((x) => x !== id)), r = R.find((x) => x.n === n); if (!r) return; r.ids.push(id); ui.set.layout = join(R); ui.app.saveSet(); ui.toolChanged(); }
export const barName = (bars, n) => tr(`バー${n}`) + `(${tr(SIDEN[conf(bars, n).rail])})`;

const all = (ui) => () => { ui.app.saveSet(); ui.bars.apply(); ui.toolChanged(); };
export function colPick(ui, n, after = () => {}) { // 列(横のバーは段)の数
  const { el } = ui.kit, c = conf(ui.bars, n), k = colsOf(c), hz = ui.bars.hz(c); return el('div', { className: 'pc cols', role: 'group', 'aria-label': hz ? '段の数' : '列の数' }, ...[1, 2, 3].map((v) => el('button', { type: 'button', className: v === k ? 'on' : '', 'aria-pressed': String(v === k), onclick: () => { c.cols = v; all(ui)(); after(); } }, hz ? tr(`${v}段`) : tr(`${v}列`))));
}
export function sidePick(ui, n, after = () => {}) { // 場所
  const { btnT } = ui.kit, B = ui.bars, c = conf(B, n), go = (f) => () => { f(); all(ui)(); after(); }, on = (x) => ({ className: x ? 'on' : '' });
  return [...[['left', '左に固定'], ['right', '右に固定'], ['top', '上に固定'], ['bottom', '下に固定']].map(([v, t]) => btnT('dock-' + v, t, go(() => moveTo(B, n, v)), on(c.rail === v))), btnT('grip', '浮かせる(縦)', go(() => { c.rail = 'float'; c.rv = true; }), on(c.rail === 'float' && c.rv)), btnT('grip', '浮かせる(横)', go(() => { c.rail = 'float'; c.rv = false; }), on(c.rail === 'float' && !c.rv))];
}
export function railMenu(ui, b, n) {
  const { btnT, el } = ui.kit, B = ui.bars, hide = () => ui.closePopups();
  ui.pop(b, [el('b', { className: 'tmn' }, barName(B, n)), ...sidePick(ui, n, hide), el('hr'), colPick(ui, n, hide), el('hr'),
    ...(B.list().length < MAX ? [btnT('plus', 'バーを追加', () => { hide(); addBar(ui); })] : []), ...(n > 1 ? [btnT('trash', 'このバーをなくす', () => { hide(); dropBar(ui, n); })] : []), btnT('settings', 'ツールの並び替え、編集', () => { hide(); B.customize(); })]);
}
export function sendMenu(ui, b, id) { // ツールの長押し →「別のバーへ移す」
  const { btnT, el } = ui.kit, B = ui.bars, L = B.list(), now = L.find((r) => r.ids.includes(id))?.n;
  ui.pop(b, [el('b', { className: 'tmn' }, ui.item(id).label), ...L.filter((r) => r.n !== now).map((r) => { const s = conf(B, r.n).rail; return btnT(s === 'float' ? 'grip' : 'dock-' + s, barName(B, r.n), () => { ui.closePopups(); sendTo(ui, id, r.n); }); }), ...(L.length < MAX ? [btnT('plus', '新しいバーへ移す', () => { ui.closePopups(); addBar(ui, [id]); })] : [])]);
}
