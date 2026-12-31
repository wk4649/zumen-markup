// ツールバーのツールを長押し・右クリック: 置き換える・複製・削除。複製(お気に入り)は1つずつ自分の色・太さを持つ
import { sendMenu } from './rails.js';
import { raw, tr } from './i18n.js';
import * as S from './shapes.js';
import { icon } from './icons.js';
import { isKept, lockMenu, lockOne, nextFree } from './raillock.js';

const FAV = (id) => id.startsWith('fav:'), NOCOPY = ['calib', 'image'];
const find = (ui, id) => ui.set.presets.find((p) => 'fav:' + p.id === id);
// その項目のツールと設定。複製できない物(移動・選択など)は null
export function kindOf(ui, id) { const f = FAV(id) && find(ui, id), t = f ? f.t : id.startsWith('g:') ? ui.last[id.slice(2)] : id; if (f) return { t, s: f.s, name: f.name }; return ui.set.styles[t] && !NOCOPY.includes(t) ? { t, s: ui.baseStyle(t) } : null; }
const keep = (ui) => { const S0 = ui.set, l = [...S0.layout], p = [...S0.presets], k = [...S0.railKeep]; return () => { S0.layout = l; S0.presets = p; S0.railKeep = k; end(ui); }; }, end = (ui) => { ui.app.saveSet(); ui.toolChanged(); };

export function dupTool(ui, id, use = true) {
  const k = kindOf(ui, id), S0 = ui.set; if (!k) return null; const f = { id: S.uid(), t: k.t, s: structuredClone(k.s), ...(k.name ? { name: k.name } : {}) }, i = S0.layout.indexOf(id);
  S0.presets.push(f); S0.layout.splice(i < 0 ? S0.layout.length : i + 1, 0, 'fav:' + f.id); if (use) ui.useFav(f); else end(ui); const st = k.t === 'stamp'; if (use && st) { ui.libPanel('stamp'); ui.auto = true; } ui.toast(st ? '複製しました。一覧からスタンプを選ぶと、このボタンだけに残ります' : '複製しました。色や太さを変えると、このツールだけに残ります'); return f;
}
export function delTool(ui, id) {
  const S0 = ui.set, back = keep(ui), f = FAV(id); if (f) S0.presets = S0.presets.filter((p) => 'fav:' + p.id !== id); S0.layout = S0.layout.filter((x) => x !== id); S0.railKeep = S0.railKeep.filter((x) => x !== id); end(ui);
  ui.toast(f ? 'ツールを削除しました' : 'バーから外しました。「ツールの並び替え、編集」からいつでも戻せます', '元に戻す', back);
}
export function putTool(ui, id, to) { // idの場所にtoを置く。もうバーにあるツールは、設定を別に持つ1本として置く
  const S0 = ui.set, back = keep(ui), i = S0.layout.indexOf(id); if (i < 0) return; let n = to, f = null;
  if (S0.layout.includes(to)) { const k = kindOf(ui, to); if (!k) return; f = { id: S.uid(), t: k.t, s: structuredClone(k.s) }; n = 'fav:' + f.id; }
  if (FAV(id)) S0.presets = S0.presets.filter((p) => 'fav:' + p.id !== id); if (f) S0.presets.push(f); S0.layout[i] = n; S0.railKeep = S0.railKeep.map((x) => (x === id ? n : x)); f ||= find(ui, n);
  if (f) ui.useFav(f); else { end(ui); if (kindOf(ui, n) && !n.startsWith('g:')) { ui.toBase(n); ui.pickTool(n); } } ui.toast('ツールを置き換えました', '元に戻す', back);
}
export function swapDialog(ui, id) {
  const { el } = ui.kit, L = ui.set.layout, has = new Set(L), P = ['pen', 'hl', 'eraser'], ok = (x) => x !== id && ui.item(x) && (!has.has(x) || (!FAV(x) && !x.startsWith('g:') && kindOf(ui, x))), all = ui.allItems(), used = new Set(P); let done;
  const G = [['ペン・マーカー', P], ...['shape', 'text', 'measure', 'mark'].map((g) => { const l = ui.groupTools(g); l.forEach((x) => used.add(x)); return [ui.groupName(g), l]; }), ['しまってあるお気に入り', all.filter(FAV)], ['そのほか', all.filter((x) => !FAV(x) && !used.has(x))]];
  const tile = (x) => { const i = ui.item(x), b = el('button', { type: 'button', className: 'tile', title: i.label, 'aria-label': i.label, 'data-id': x, onclick: () => { done(); putTool(ui, id, x); }, html: icon(i.icon) + '<small></small>' }); b.lastChild.textContent = tr(i.label); if (i.color) b.append(el('u', { style: `background:${i.color}` })); return ui.face(b, i.face); };
  const box = el('div', { className: 'swapt' }, ...G.map(([t, l]) => [t, l.filter(ok)]).filter((g) => g[1].length).flatMap(([t, l]) => [el('h3', {}, t), el('div', { className: 'tiles' }, ...l.map(tile))])); done = () => box.closest('dialog')?.querySelector('.bt button').click();
  return ui.dialog('どのツールに置き換えますか', [el('p', {}, raw(`${tr('今のツール')}: ${tr(ui.item(id).label)}`)), box], [['やめる', '']]);
}
export function toolMenu(ui, b, id) {
  const { el, btnT } = ui.kit, L = ui.set.layout, f = FAV(id) && find(ui, id), k = id !== 'sep' && kindOf(ui, id), go = (fn) => () => { ui.closePopups(); fn(); }, i = L.indexOf(id), mv = (d) => go(() => { const n = nextFree(ui, i, d); if (n >= 0) [L[i], L[n]] = [L[n], L[i]]; end(ui); }), g = id.startsWith('g:'), S1 = isKept(ui, id);
  ui.pop(b, [el('b', { className: 'tmn' }, ui.item(id).label), btnT('replace', '置き換える', go(() => swapDialog(ui, id))), ...(k ? [btnT('copy', g ? raw(tr(`${tr(ui.toolName(k.t))} を複製`)) : '複製', go(() => dupTool(ui, id)))] : []), btnT('trash', '削除', go(() => delTool(ui, id))), el('hr'),
    ...(k && (k.t === 'stamp' || ui.inkOf(k.t)) ? [btnT('swatch', '色・太さの窓を出す', go(() => { if (f) ui.useFav(f); else { ui.toBase(k.t); ui.pickTool(k.t); } ui.tset.open(); }))] : []),
    ...(f ? [btnT('edit', '名前を付ける', go(async () => { const n = await ui.ask('お気に入りの名前', f.name || '', '例: 赤の細線'); if (n != null) { f.name = n.trim(); end(ui); } }))] : []), btnT('left', '前へ移動', mv(-1), { disabled: nextFree(ui, i, -1) < 0 }), btnT('right', '後へ移動', mv(1), { disabled: nextFree(ui, i, 1) < 0 }), btnT(S1 ? 'lock' : 'unlock', S1 ? 'このツールの固定を外す' : 'このツールを固定', go(() => lockOne(ui, id)), { className: S1 ? 'on' : '' }), btnT('lock', '鍵をまとめて設定', () => lockMenu(ui, b)), btnT('swap', '別のバーへ移す', () => sendMenu(ui, b, id)), btnT('settings', 'ツールの並び替え、編集', go(() => ui.bars.customize()))]);
}
