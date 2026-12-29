// 長押し(指・ペン)・右クリック(マウス)で出すメニュー: 書き込みの上なら回転などの操作、何もない所ならページの操作
import * as G from './geom.js';
import * as S from './shapes.js';
export function turn(t, deg) { // 選択中の書き込みを、見た目の中心で回す(右回りが正)
  const f = t.frame(); if (!f || !f.l.some(({ a }) => !S.isPin(a))) return; const m = G.rotAbout([f.cx, f.cy], deg * Math.PI / 180); t.m.mapAnnots(new Set(f.l.map(({ a }) => a.id)), (a) => S.moveBy(a, m));
}
export function pressMenu(ui, s, touch) {
  const T = ui.t, M = ui.m, A = ui.app; if (ui.set.press === 'ring') return ui.radial(s); const f0 = T.frame(), h = f0 && G.inPoly(s, T.handles(f0).box) ? null : T.hitAt(s, touch ? 16 : 8), on = h ? h.a.type !== 'check' : f0 && G.inPoly(s, T.handles(f0).box);
  const { btnT, el } = ui.kit, go = (f) => () => { ui.closePopups(); f(); }, b = (i, l, f, o) => btnT(i, l, go(f), o), hr = () => el('hr'), ring = b('settings', 'ツールを選ぶ', () => ui.radial(s)); let L;
  if (on) {
    if (h && !M.sel.has(h.a.id)) { const id = h.a.id; if (!['select', 'lasso'].includes(T.tool)) T.use('select'); M.select([id]); } else if (!['select', 'lasso'].includes(T.tool)) { const ids = [...M.sel]; T.use('select'); M.select(ids); }
    const l = M.selected(), { a, p } = l[0], one = l.length === 1, edit = one && { text: () => T.editText(p, a), link: () => ui.editLink(a), note: () => ui.editNote(a, p, s) }[a.type], rot = l.some((x) => !S.isPin(x.a));
    L = [...(rot ? [btnT('rotr', '右に90°回す', () => turn(T, 90)), btnT('rotl', '左に90°回す', () => turn(T, -90)), b('angle', '角度を決めて回す', async () => { const v = await ui.ask('回す角度(右回り。左回りは−)', '45', '', 'text'), n = parseFloat(String(v ?? '').normalize('NFKC').replace(/[−ー–]/g, '-')); if (isFinite(n)) turn(T, n % 360); }), hr(), b('fliph', '左右反転', () => T.flip(true)), b('flipv', '上下反転', () => T.flip(false)), hr()] : []),
      ...(edit ? [b('edit', '内容を直す', edit)] : []), b('copy', '複製', () => T.duplicate()), b('clip', 'コピー', () => { T.copy(); ui.toast('コピーしました。何もない所を長押しすると貼り付けできます'); }), ...(one && a.type !== 'note' ? [b('note', 'メモ', () => ui.editMemo([a]))] : []), b('front', '最前面へ', () => M.order(true)), b('back', '最背面へ', () => M.order(false)), hr(), ring, b('trash', '削除', () => M.remove(new Set(M.sel)), { className: 'danger' })];
  } else {
    const p = T.v.pageAt(...s) || M.pages[T.v.current()], q = T.v.toPage(p, ...s), all = M.pages.length > 1;
    L = [ring, ...(T.clip.length ? [b('clip', 'ここに貼り付け', () => T.paste(p, q))] : []), hr(), b('rotr', 'ページを右に回す', () => A.rotatePages([p])), b('rotl', 'ページを左に回す', () => A.rotatePages([p], 270)), ...(all ? [b('rotr', '全ページを右に回す', () => A.rotatePages(M.pages)), b('rotl', '全ページを左に回す', () => A.rotatePages(M.pages, 270))] : []), hr(), b('rect', '全体を表示', () => ui.v.fit()), b('split', A.side.mode ? '2画面をやめる' : '2画面で見る', () => A.side.toggle()), b('undo', '元に戻す', () => A.undo())];
  }
  const x = s[0] + ui.v.ox; let y0 = s[1] + ui.v.oy - (touch ? 18 : 2), y1 = y0 + (touch ? 36 : 4); if (on) { const B = T.handles(T.frame()).box.map((q) => q[1] + ui.v.oy), a = Math.min(...B), b = Math.max(...B); if (b - a < innerHeight * .4) { y0 = Math.min(y0, a - 8); y1 = Math.max(y1, b + 8); } } // 回す書き込みを隠さない
  ui.pop({ cls: 'two', closest: () => null, getBoundingClientRect: () => ({ left: x, right: x, top: y0, bottom: y1, width: 0, height: y1 - y0 }) }, L); ui.pressOn = true;
}
export function holdMenu(root) { // iPad・iPhoneは長押しで右クリックの合図が出ないので、代わりに出す
  let h = 0, at = null, fired = 0; const stop = () => { clearTimeout(h); at = null; };
  root.addEventListener('pointerdown', (e) => { stop(); fired = 0; if (e.pointerType === 'mouse' || !e.isPrimary || e.target.closest('.grip')) return; at = [e.clientX, e.clientY]; const t = e.target; h = setTimeout(() => { fired = performance.now(); t.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: at[0], clientY: at[1] })); }, 550); });
  root.addEventListener('pointermove', (e) => { if (at && G.dist(at, [e.clientX, e.clientY]) > 9) stop(); }); for (const t of ['pointerup', 'pointercancel']) root.addEventListener(t, stop);
  root.addEventListener('click', (e) => { if (fired) { fired = 0; e.preventDefault(); e.stopPropagation(); } }, true);
  root.addEventListener('contextmenu', (e) => { if (!e.isTrusted) return; if (fired) { e.preventDefault(); e.stopPropagation(); } else stop(); }, true);
}
