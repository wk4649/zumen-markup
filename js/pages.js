// ページの一覧(絵): 大きさを変えられる縮小画像、選択・並べ替え、下のバー(ページ追加・選択・大きさ)
import { raw, tr } from './i18n.js';
import { addDialog } from './addpage.js';
import { dispSize } from './model.js';
import { pageMenu } from './pagemenu.js';
import { sortGrid } from './sortgrid.js';
export const TMIN = 80, TMAX = 560, sizeOf = (set) => Math.min(TMAX, Math.max(TMIN, +set.thumb || 150));
const STEP = [200, 400, 800, 1200];
class Thumbs { // 縮小画像: 見えている物だけ、必要な細かさで作る。合計の大きさに上限を付ける
  constructor(v) { this.v = v; this.c = new Map(); this.q = []; this.sum = 0; this.max = (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 600 ? 14e6 : 45e6); }
  drop(k) { const o = this.c.get(k); if (!o) return; this.c.delete(k); this.sum -= o.width * o.height; o.remove(); o.width = o.height = 0; }
  want(b, px) { b.px = px; if (!this.q.includes(b)) this.q.push(b); if (!this.on) this.run(); }
  async run() {
    this.on = true; while (this.q.length) {
      const b = this.q.shift(), p = b.page; if (!b.isConnected || !b.vis) continue; const w = STEP.find((s) => s >= b.px) || STEP.at(-1), o = this.c.get(p); if (o) { this.c.delete(p); this.c.set(p, o); if (o.parentNode !== b.firstChild) b.firstChild.replaceChildren(o); if (o.width >= w - 1) continue; }
      const c = await this.v.thumb(p, w).catch(() => null); if (!c) continue; this.drop(p); this.c.set(p, c); this.sum += c.width * c.height; if (b.isConnected) b.firstChild.replaceChildren(c); for (const k of this.c.keys()) { if (this.sum <= this.max || k === p) break; this.drop(k); }
    } this.on = false;
  }
}
export function pagesPanel(ui, P, body, fresh) {
  const { el, btnT } = ui.kit, A = ui.app, set = A.set, V = ui.v, pages = ui.m.pages, T = (ui.thumbs ||= new Thumbs(V)), sel = () => { const s = pages.filter((p) => ui.psel.has(p.id)); return s.length ? s : [pages[V.current()]]; };
  for (const i of ui.psel) if (!pages.some((p) => p.id === i)) ui.psel.delete(i); if (!ui.pedit) ui.psel.clear();
  const all = el('input', { type: 'checkbox', onchange: () => { ui.psel = new Set(all.checked ? pages.map((p) => p.id) : []); upd(); } }), cnt = el('span', { role: 'status' }), g = el('div', { className: 'grid pgs' + (ui.pedit ? ' ed' : '') }), upd = () => { const n = ui.psel.size; all.checked = n === pages.length; all.indeterminate = n > 0 && n < pages.length; cnt.textContent = tr(n ? `${n} / ${pages.length}ページを選択中` : '表示中のページが対象'); for (const w of g.children) { const on = ui.psel.has(w.page); w.firstChild.classList.toggle('sel', on); const c = w.querySelector('input'); if (c) c.checked = on; } };
  if (ui.pedit) P.append(el('div', { className: 'pa' }, btnT('rotr', '回転', () => A.rotatePages(sel())), btnT('trash', '削除', () => A.deletePages(sel())), btnT('left', '前へ', () => A.shiftPages(sel(), -1)), btnT('right', '後へ', () => A.shiftPages(sel(), 1)), btnT('share', '抜き出す', () => A.shareDialog({ pages: sel() }))), el('div', { className: 'pall' }, el('label', { className: 'ck' }, all, '全選択'), cnt));
  const px = () => { const b = g.querySelector('.th>div'); return (b?.clientWidth || sizeOf(set)) * Math.min(2, devicePixelRatio || 1) * (+set.zoom || 1); }, io = new IntersectionObserver((es) => { const w = px(); for (const e of es) { e.target.vis = e.isIntersecting; if (e.isIntersecting) T.want(e.target, w); } }, { root: body, rootMargin: '150px' });
  const cur = V.current(), pick = (p) => { if (ui.psel.has(p.id)) ui.psel.delete(p.id); else ui.psel.add(p.id); upd(); };
  pages.forEach((p, i) => {
    const [w, h] = dispSize(p), b = el('button', { type: 'button', className: 'th' + (i === cur ? ' cur' : ''), draggable: true, 'data-i': i, 'aria-label': `${i + 1}ページ`, onclick: () => { if (ui.small() && !ui.pedit) ui.closePanel(); V.go(i); }, ondragstart: (e) => { ui.dragP = ui.psel.has(p.id) ? new Set(ui.psel) : new Set([p.id]); e.dataTransfer.setData('text/x-page', p.id); e.dataTransfer.effectAllowed = 'move'; }, ondragover: (e) => { e.preventDefault(); b.classList.add('over'); }, ondragleave: () => b.classList.remove('over'), ondrop: (e) => { e.preventDefault(); e.stopPropagation(); b.classList.remove('over'); if (e.dataTransfer.types.includes('text/x-page')) A.movePages(pages.filter((q) => ui.dragP?.has(q.id)), p); } }, el('div', { style: `aspect-ratio:${w}/${h}` }), el('b', {}, String(i + 1)));
    b.page = p; const t = el('div', { className: 'tw' }, b, ...(ui.pedit ? [el('label', { className: 'tc' }, el('input', { type: 'checkbox', 'aria-label': `${i + 1}ページを選択`, onchange: () => pick(p) }))] : [])); t.page = p.id; g.append(t); io.observe(b);
  });
  const drop = (l, w) => { // 指・ペンのドラッグ: 選んだページはまとめて動く
    const by = new Map(pages.map((p) => [p.id, p])), N = l.map((t) => by.get(t.page)), S = ui.psel.has(w.page) ? pages.filter((p) => ui.psel.has(p.id)) : [by.get(w.page)], i = N.slice(0, N.indexOf(by.get(w.page))).filter((p) => !S.includes(p)).length, r = N.filter((p) => !S.includes(p)); r.splice(i, 0, ...S); ui.m.commit(r);
  }; ui.sortEnd?.(); ui.sortEnd = sortGrid(ui, g, drop, { item: '.tw', scroll: '.pb', skip: '.tc', touchOnly: true, menu: (t, x, y) => { const p = ui.m.pages.find((q) => q.id === t.page); if (p) pageMenu(ui, p, x, y); } });
  body.append(el('p', { className: 'hint' }, '長押し・右クリックで、ページコピー・貼り付け・削除'));
  if (ui.pedit) body.append(el('p', { className: 'hint' }, '左上のチェックで選びます。並べ替えはドラッグか「前へ」「後へ」。')); body.append(g);
  const size = el('input', { type: 'range', min: TMIN, max: TMAX, step: 10, value: sizeOf(set), 'aria-label': '絵の大きさ', title: '絵の大きさ' }), fit = () => { const s = sizeOf(set); P.style.setProperty('--ts', s + 'px'); P.style.setProperty('--pw', Math.max(360, s + 46) + 'px'); };
  size.oninput = () => { const c = g.querySelector('.th.cur'), y = c ? c.offsetTop - body.scrollTop : 0; set.thumb = +size.value; fit(); if (c) body.scrollTop = c.offsetTop - y; }; size.onchange = () => { A.saveSet(); const w = px(); for (const t of g.children) if (t.firstChild.vis) T.want(t.firstChild, w); };
  const foot = el('div', { className: 'pf' }, btnT('plus', 'ページ追加', () => addDialog(A, sel().at(-1)), { className: 'pfa' }), btnT('check', '選択・編集', () => { ui.pedit = !ui.pedit; ui.panel(); }, { className: ui.pedit ? 'on' : '', 'aria-pressed': String(!!ui.pedit) }), el('label', { className: 'pfs' }, el('i', { className: 's' }), size, el('i', { className: 'l' })));
  fit(); P.append(body, foot); upd(); if (fresh) requestAnimationFrame(() => g.querySelector('.th.cur')?.scrollIntoView({ block: 'nearest' }));
}
