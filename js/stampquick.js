// スタンプ・署名のボタンを押したときの小さな窓。大きな一覧(登録パネル)を開かずに、その場で選ぶ
import * as S from './shapes.js';
import { EM, isEm } from './emart.js';
import { putFace, stampName } from './stampface.js';
import { stampKey } from './stamplook.js';
import { lang, raw, tr } from './i18n.js';
import { icon } from './icons.js';

export function strip(ui, texts) { // 設定の窓の一番上に並ぶ、選べるスタンプ
  const { el } = ui.kit, set = ui.set, w = set.emw === false ? '' : 'auto', now = set.stamp, vi = lang() === 'vi' ? texts.map((s) => ({ ...s, text: tr(s.text) })) : [];
  const L = [...Object.keys(EM).map((ch) => ({ ch, w })), ...(set.chs || []).filter((s) => !isEm(s.ch)), { lines: set.dateStamp, color: '#d01818' }, ...texts, ...vi, ...set.stamps];
  const same = (s) => !!now && (s.ch ? s.ch === now.ch && (isEm(s.ch) || (s.w === now.w && (s.t || '') === (now.t || '') && (s.st || '') === (now.st || ''))) : !now.ch && stampKey(s) === stampKey(now));
  const r = el('div', { className: 'sqs', role: 'group', 'aria-label': 'スタンプを選ぶ' }, ...L.map((s) => { const n = stampName(s), on = same(s); return putFace(ui, el('button', { type: 'button', className: on ? 'on' : '', title: raw(n), 'aria-label': raw(n), 'aria-pressed': String(on), html: icon('stamp'), onclick: () => { ui.setStamp(s); ui.app.saveSet(); ui.toolChanged(); ui.t.overlay(); } }), { s, l: set.stst }); }));
  r.addEventListener('wheel', (e) => { if (!e.deltaX) { r.scrollLeft += e.deltaY; e.preventDefault(); e.stopPropagation(); } }, { passive: false }); r.onscroll = () => { if (r.isConnected) ui.sqx = r.scrollLeft; }; return r;
}
export function show(ui, box) { // 作り直しても同じ所を見せる。選んでいる物が見えなければ、そこまで送る
  const r = box.querySelector('.sqs'), b = r?.querySelector('.on'); if (!r) return; r.scrollLeft = ui.sqx || 0; if (!b) return; const q = r.getBoundingClientRect(), a = b.getBoundingClientRect(); if (a.left < q.left - 2 || a.right > q.right + 2) r.scrollLeft += a.left + a.width / 2 - q.left - q.width / 2;
}
export function signMenu(ui, b) { // 署名と、登録した書き込み。押すと図面に入る
  const { el, btn, btnT } = ui.kit, A = ui.app, go = (f) => () => { ui.closePopups(); f(); }, sort = (k) => A.lib.filter((x) => (x.kind === 'sign') === k);
  const grid = (l) => el('div', { className: 'sgs' }, ...l.map((x) => { const c = el('canvas'); ui.drawItem(c, x.annots, x.assets); return el('button', { type: 'button', title: raw(x.name), onclick: go(() => A.useLib(x)) }, el('i', {}, c), el('span', {}, raw(x.name))); })), a = sort(true), o = sort(false);
  b.cls = 'sgm'; ui.pop(b, [el('div', { className: 'sgh' }, el('b', {}, '署名・登録'), btn('x', '閉じる', () => ui.closePopups())), ...(a.length ? [grid(a)] : [el('p', {}, '署名はまだありません')]), ...(o.length ? [el('h3', {}, 'よく使う書き込み'), grid(o)] : []), el('hr'), btnT('sign', '署名を作る', go(() => ui.signPad())), btnT('menu', '一覧を開く(削除など)', go(() => ui.libPanel('sign')))]);
}
