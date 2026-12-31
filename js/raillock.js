// ツールの並びの鍵。全体(set.railLock)と、1つずつ(set.railKeep = 固定したツールのid)
// 1つずつ固定したツールは「上から何番目」のまま動かない。ほかのツールは、固定した場所を飛ばして並び替わる
import { isBar } from './rails.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';

const $ = (s) => document.querySelector(s), ids = (ui) => ui.set.layout.filter((x) => x !== 'sep' && !isBar(x));
export const kept = (ui) => ids(ui).filter((x) => ui.set.railKeep.includes(x));
export const isKept = (ui, id) => !!ui.set.railLock || ui.set.railKeep.includes(id);
export const lockIcon = (ui) => (ui.set.railLock || kept(ui).length ? 'lock' : 'unlock');
const done = (ui) => { ui.app.saveSet(); ui.toolChanged(); };

export function lockAll(ui, v = !ui.set.railLock, say = true) {
  ui.set.railLock = v; done(ui); if (say) ui.toast(v ? 'ツールの並びを全部固定しました。ドラッグしても動きません' : kept(ui).length ? '全体の固定をやめました。1つずつの鍵は残っています' : '並びの固定をやめました。ドラッグで並べ替えられます');
}
export function lockOne(ui, id, v = !isKept(ui, id), say = true) {
  const S = ui.set; if (S.railLock) { S.railKeep = ids(ui); S.railLock = false; } // 全体を固定中に1つ外す = ほかは固定のまま
  S.railKeep = S.railKeep.filter((x) => x !== id); if (v) S.railKeep.push(id); done(ui); if (say) ui.toast(v ? 'このツールを固定しました。ほかのツールを動かしても、この場所のままです' : 'このツールの固定を外しました');
}
// 隣へ動かすときの相手の番号。固定したツールは飛ばす。なければ -1
export function nextFree(ui, i, d) { const L = ui.set.layout; if (isKept(ui, L[i])) return -1; for (let k = i + d; k >= 0 && k < L.length; k += d) { if (isBar(L[k])) return -1; if (!isKept(ui, L[k])) return k; } return -1; }
// 並べ替え中の新しい並び。was: 動かす前の並び、t: 動かす物、to: この物の前へ(nullなら最後)、fix: 動かない物か
export function seats(was, now, t, to, fix) {
  const free = now.filter((e) => e !== t && !fix(e)), at = to ? now.slice(0, now.indexOf(to)).filter((e) => e !== t && !fix(e)).length : free.length; if (t) free.splice(at, 0, t);
  const r = []; for (let i = 0; i < was.length || free.length; i++) { const e = was[i]; if (e && fix(e)) r.push(e); else if (free.length) r.push(free.shift()); } return r;
}
export function lockMenu(ui, a) {
  const { el, btnT } = ui.kit, S = ui.set;
  const kids = () => {
    const all = !!S.railLock, n = kept(ui).length, re = (f) => (e) => { const i = [...$('#pop').querySelectorAll('button')].indexOf(e.currentTarget), y = $('#pop').scrollTop; f(); $('#pop').replaceChildren(...kids()); $('#pop').scrollTop = y; const b = [...$('#pop').querySelectorAll('button')]; (b[i] || b[0]).focus({ preventScroll: true }); };
    return [btnT(all ? 'lock' : 'unlock', '全体を固定', re(() => lockAll(ui)), { className: all ? 'on' : '', 'aria-pressed': String(all) }), el('hr'), el('b', { className: 'tmn' }, '1つずつ固定(押すと切り替え)'),
      ...ids(ui).map((id) => { const i = ui.item(id), v = isKept(ui, id), b = el('button', { type: 'button', className: 'lkr' + (v ? ' on' : ''), 'aria-pressed': String(v), 'data-lk': id, onclick: re(() => lockOne(ui, id, !v, false)) }, el('i', { className: 'lki', html: icon(i.icon) }), el('span', {}, i.label), el('i', { className: 'lkk', html: icon(v ? 'lock' : 'unlock') })); if (i.color) b.firstChild.append(el('u', { style: `background:${i.color}` })); ui.face(b.firstChild, i.face); return b; }),
      ...(all || n ? [el('hr'), btnT('unlock', '鍵を全部外す', re(() => { S.railKeep = []; lockAll(ui, false); }))] : [])];
  };
  ui.pop(a, kids());
}
// バーの端の鍵の見た目。青 = 全体を固定中、青い線 = いくつか固定中
export function lockUp(ui, b) {
  const k = lockIcon(ui), n = kept(ui).length, all = !!ui.set.railLock; if (b.dataset.k !== k) { b.dataset.k = k; b.innerHTML = icon(k); } b.title = tr('ツールの並びの鍵') + (all ? tr('(全体を固定中)') : n ? tr(`(${n}個を固定中)`) : ''); b.setAttribute('aria-label', b.title); b.setAttribute('aria-haspopup', 'menu'); b.classList.toggle('on', all); b.classList.toggle('some', !all && !!n);
}
