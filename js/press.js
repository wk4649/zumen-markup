// 長押し(指・ペン)・右クリック(マウス)で出すメニュー: 書き込みの上なら回転などの操作、何もない所ならページの操作
import * as G from './geom.js';
import * as S from './shapes.js';
import { raw, tr } from './i18n.js';
import { colorOf, groups } from './issue.js';
import { collect } from './memolist.js';
import { isGroup } from './groupbar.js';
import { wordsDialog, wordOf, meanOf } from './prefs.js';
const $ = (s) => document.querySelector(s);
export function turn(t, deg) { // 選択中の書き込みを、見た目の中心で回す(右回りが正)
  const f = t.frame(); if (!f || !f.l.some(({ a }) => !S.isPin(a))) return; const m = G.rotAbout([f.cx, f.cy], deg * Math.PI / 180); t.m.mapAnnots(new Set(f.l.map(({ a }) => a.id)), (a) => S.moveBy(a, m));
}
export function finish(ui, on) { // 選んだ書き込みを「済」にする・外す。印は1か所に1つ
  const T = ui.t, M = ui.m, l = M.selected().filter(({ a }) => a.type !== 'link'); if (!l.length) return; const p = l[0].p, ids = new Set(l.map(({ a }) => a.id)), head = new Set(groups({ ...p, annots: l.map(({ a }) => a) }).map((g) => g.l[0].id)), cs = new Set(l.map(({ a }) => colorOf(a)).filter((c) => c !== 'none'));
  M.mapAnnots(ids, (a) => { const { fin, ...o } = a; return on ? { ...o, done: 1, ...(head.has(a.id) ? { fin: true } : {}) } : { ...o, done: 0 }; }); M.select([]); T.overlay(); const n = cs.size ? collect(M.pages, cs).filter((x) => !x.done && !x.skip).length : -1; ui.toast(n < 0 ? (on ? '済にしました' : '済を外しました') : on ? (n ? `済にしました。同じ色の残りは${n}か所です` : '済にしました。同じ色はすべて済みです') : `済を外しました。同じ色の残りは${n}か所です`, '元に戻す', () => ui.app.undo());
}
function colorRow(ui, l) { // 登録した色の意味と、ほかの色。押すとすぐ変わる
  const { el } = ui.kit, cur = colorOf(l[0].a), ms = ui.set.means.l.filter((x) => x.t), low = (c) => c.toLowerCase(), set = (c) => () => { ui.closePopups(); ui.m.mapAnnots(new Set(l.map(({ a }) => a.id)), (a) => ({ ...a, color: c })); }, sw = (c) => el('i', { className: 'swc', style: `background:${c}` });
  return el('div', { className: 'pc', role: 'group', 'aria-label': '色を変える' }, ...ms.map((x) => el('button', { type: 'button', className: 'm' + (low(x.c) === cur ? ' on' : ''), 'aria-pressed': String(low(x.c) === cur), onclick: set(x.c) }, sw(x.c), el('span', {}, raw(meanOf(ui.set, x.t))))), ...ui.COLORS.filter(([c]) => c !== '#ffffff' && !ms.some((x) => low(x.c) === c)).map(([c, n]) => el('button', { type: 'button', className: 'c' + (c === cur ? ' on' : ''), title: n, 'aria-label': n, 'aria-pressed': String(c === cur), onclick: set(c) }, sw(c))));
}
export function pressMenu(ui, s, touch) {
  const T = ui.t, M = ui.m, A = ui.app; const f0 = T.frame(), h = f0 && G.inPoly(s, T.handles(f0).box) ? null : T.hitAt(s, touch ? 16 : 8), on = h ? h.a.type !== 'check' : f0 && G.inPoly(s, T.handles(f0).box);
  const { btnT, el } = ui.kit, go = (f) => () => { ui.closePopups(); f(); }, b = (i, l, f, o) => btnT(i, l, go(f), o), hr = () => el('hr'); let L;
  const marks = async (p) => { // しおり: 付ける・外す・押してそのページへ
    const go2 = (i) => () => { ui.closePopups(); ui.v.go(i); }, no = M.pages.findIndex((x) => x.id === p.id), row = (t, i, d) => el('button', { type: 'button', className: 'w bk' + (i === no ? ' on' : ''), style: `padding-left:${6 + d * 14}px`, onclick: go2(i) }, el('span', {}, raw(t)), el('small', {}, `${i + 1}ページ`)), own = M.pages.map((x, i) => ({ x, i })).filter(({ x }) => x.mark), org = await A.outline().catch(() => []);
    show([b('mark', p.mark ? 'このページのしおりを直す' : 'このページにしおりを付ける', async () => { const n = await ui.ask('しおりの名前', p.mark || tr(`${no + 1}ページ`)); if (n?.trim()) { M.editPage(p.id, (x) => ({ ...x, mark: n.trim().slice(0, 100) })); ui.toast('しおりを付けました'); } }, { className: 'w' }), ...(p.mark ? [b('trash', 'このページのしおりを外す', () => M.editPage(p.id, ({ mark, ...x }) => x), { className: 'w' })] : []), hr(), el('h3', { className: 'w' }, '付けたしおり'), ...own.map(({ x, i }) => row(x.mark, i, 0)), ...(own.length ? [] : [el('p', { className: 'w' }, 'まだありません')]), ...(org.length ? [el('h3', { className: 'w' }, 'PDFに元からあるしおり'), ...org.slice(0, 300).map((o) => row(o.t, o.i, o.d))] : [])]);
  }, mark = (p) => btnT('mark', 'しおり', () => marks(p));
  if (on) {
    if (h && !M.sel.has(h.a.id)) { const id = h.a.id; if (!['select', 'lasso'].includes(T.tool)) T.use('select'); M.select([id]); } else if (!['select', 'lasso'].includes(T.tool)) { const ids = [...M.sel]; T.use('select'); M.select(ids); }
    const l = M.selected(), { a, p } = l[0], one = l.length === 1, edit = one && { text: () => T.editText(p, a), link: () => ui.editLink(a), note: () => ui.editNote(a, p, s), audio: () => ui.audioCap(a) }[a.type] || (!one && ((t) => t && M.sel.has(t.a.id) && (() => T.editText(t.p, t.a)))(T.textAt(s, touch ? 16 : 8))), rot = l.some((x) => !S.isPin(x.a));
    const mk = l.filter((x) => x.a.type !== 'link' && !x.a.cut), dn = mk.length && mk.every((x) => x.a.done), col = l.filter((x) => x.a.type !== 'note' && x.a.type !== 'image' && !x.a.redact && !x.a.cut);
    L = [...(mk.length ? [b('check', dn ? '済を外す' : '済にする', () => finish(ui, !dn), { className: 'w' })] : []), ...(col.length ? [colorRow(ui, col)] : []), hr(), ...(rot ? [btnT('rotr', '右に90°回す', () => turn(T, 90)), btnT('rotl', '左に90°回す', () => turn(T, -90)), b('angle', '角度を決めて回す', async () => { const v = await ui.ask('回す角度(右回り。左回りは−)', '45', '', 'text'), n = parseFloat(String(v ?? '').normalize('NFKC').replace(/[−ー–]/g, '-')); if (isFinite(n)) turn(T, n % 360); }), hr(), b('fliph', '左右反転', () => T.flip(true)), b('flipv', '上下反転', () => T.flip(false)), hr()] : []),
      ...(edit ? [b('edit', one && a.type === 'audio' ? (a.cap ? 'コメントを直す' : 'コメントを付ける') : '内容を直す', edit)] : []), b('copy', '複製', () => T.duplicate()), b('clip', 'コピー', () => { T.copy(); ui.toast('コピーしました。何もない所を長押しすると貼り付けできます'); }), ...(T.clip.length ? [b('paste', 'ここに貼り付け', () => { const g = T.v.pageAt(...s) || p; T.paste(g, T.v.toPage(g, ...s)); })] : []), ...(one && a.type !== 'note' ? [b('note', 'メモ', () => ui.editMemo([a]))] : []), ...(one ? [] : [((g) => b(g ? 'ungroup' : 'group', g ? 'グループを解除' : 'グループにする', () => T.group(!g), { className: 'w' }))(isGroup(l.map((x) => x.a)))]), b('front', '最前面へ', () => M.order(true)), b('back', '最背面へ', () => M.order(false)), hr(), mark(p), b('trash', '削除', () => M.remove(new Set(M.sel)), { className: 'danger' })];
  } else {
    const p = T.v.pageAt(...s) || M.pages[T.v.current()], q = T.v.toPage(p, ...s), all = M.pages.length > 1;
    const words = (f, ...pre) => () => show([...pre, ...ui.set.words.map((w) => b('word', raw(wordOf(ui.set, w)), () => f(wordOf(ui.set, w)))), hr(), b('edit', '言葉を編集', () => wordsDialog(ui))]); let find = null;
    if (p.src) { find = btnT('search', '文字を読み取り中…', () => {}, { className: 'w', disabled: true }); A.textAt(p, q).catch(() => '').then((t) => { if (!find.isConnected) return; if (!t) { find.lastChild.textContent = tr('ここに図面の文字はありません'); return; } find.lastChild.textContent = tr(`「${t}」を全ページからさがす`); find.title = find.lastChild.textContent; find.setAttribute('aria-label', find.title); find.disabled = false; find.onclick = go(() => { ui.q = t; ui.openPanel('search'); }); }); }
    let other = null; if (M.doc.foreign) { other = b('edit', 'ほかのアプリの書き込みを直せるようにする', () => A.convert(true), { className: 'w', hidden: true }); A.foreignAt(p, q).then((y) => { other.hidden = !y; }).catch(() => {}); }
    L = [...(T.clip.length ? [b('paste', 'ここに貼り付け', () => T.paste(p, q), { className: 'w on' }), hr()] : []), ...(find ? [find] : []), ...(other ? [other] : []), btnT('word', '言葉をここに置く', words((w) => T.putWord(p, q, w))), btnT('cloud', '雲マークと指摘文', words((w) => T.putCloud(p, q, w), b('edit', '自分で入力する', () => T.putCloud(p, q), { className: 'w' }))), hr(), b('rotr', 'ページを右に回す', () => A.rotatePages([p])), b('rotl', 'ページを左に回す', () => A.rotatePages([p], 270)), ...(all ? [b('rotr', '全ページを右に回す', () => A.rotatePages(M.pages)), b('rotl', '全ページを左に回す', () => A.rotatePages(M.pages, 270))] : []), hr(), mark(p), b('books', '工事の資料', () => A.refs()), b('rect', '全体を表示', () => ui.v.fit()), b('split', A.side.mode ? '2画面をやめる' : '2画面で見る', () => A.side.toggle()), b('undo', '元に戻す', () => A.undo())];
  }
  const x = s[0] + ui.v.ox; let side = null, y0 = s[1] + ui.v.oy - (touch ? 18 : 2), y1 = y0 + (touch ? 36 : 4); if (on) { const B = T.handles(T.frame()).box, X = B.map((q) => q[0] + ui.v.ox), Y = B.map((q) => q[1] + ui.v.oy), a = Math.min(...Y), c = Math.max(...Y); if (c - a < innerHeight * .4) { y0 = Math.min(y0, a - 8); y1 = Math.max(y1, c + 8); side = [Math.min(...X) - 12, Math.max(...X) + 12]; } } // 回す書き込みを隠さない
  $('#toast').hidden = true; show(L); // 続きの一覧も同じ場所に出す
  function show(k) { ui.pop({ cls: 'two', closest: () => null, getBoundingClientRect: () => ({ left: x, right: x, top: y0, bottom: y1, width: 0, height: y1 - y0 }) }, k); const P = $('#pop'), h = P.offsetHeight, w = P.offsetWidth, room = Math.max(y0, innerHeight - y1) - 16; P.scrollTop = 0; ui.pressOn = true; if (!side || h <= room) return; // 上下に入らなければ横へ、横もなければ高さを抑える
    if (innerWidth - side[1] >= w + 8) P.style.left = side[1] + 'px'; else if (side[0] >= w + 8) P.style.left = side[0] - w + 'px'; else if (room >= 220) { P.style.maxHeight = room + 'px'; P.style.top = (innerHeight - y1 >= y0 ? y1 + 8 : 8) + 'px'; } }
}
export function holdMenu(root) { // iPad・iPhoneは長押しで右クリックの合図が出ないので、代わりに出す
  let h = 0, at = null, fired = 0; const stop = () => { clearTimeout(h); at = null; };
  root.addEventListener('pointerdown', (e) => { stop(); fired = 0; if (e.pointerType === 'mouse' || !e.isPrimary || e.target.closest('.grip,.in')) return; at = [e.clientX, e.clientY]; const t = e.target; h = setTimeout(() => { fired = performance.now(); t.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: at[0], clientY: at[1] })); }, 550); });
  root.addEventListener('pointermove', (e) => { if (at && G.dist(at, [e.clientX, e.clientY]) > 9) stop(); }); for (const t of ['pointerup', 'pointercancel']) root.addEventListener(t, stop);
  root.addEventListener('click', (e) => { if (fired) { fired = 0; e.preventDefault(); e.stopPropagation(); } }, true);
  root.addEventListener('contextmenu', (e) => { if (!e.isTrusted) return; if (fired) { e.preventDefault(); e.stopPropagation(); } else stop(); }, true);
}
