// ツールの設定(色・太さ)。選んでいるツール(▼)をもう一度押すと出る。形は4つ: 1列(row)・窓(win)・左のバー(left)・右のバー(right)
// 「出したままにする」にすると、図面に書いても、ツールを替えても出たまま。出したままの左右のバーは、図面の横に場所を取る(図面を隠さない)
import { show } from './stampquick.js';
import { dupTool, kindOf } from './toolmenu.js';
import { lockMenu, lockIcon } from './raillock.js';
import * as G from './geom.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';
const $ = (s) => document.querySelector(s), SHAPES = [['row', '1列で出す', 'minus'], ['win', '窓で出す', 'rect'], ['left', '左のバーにする', 'dock-left'], ['right', '右のバーにする', 'dock-right']];
export class ToolWin {
  constructor(ui) {
    this.ui = ui; this.el = $('#tset'); this.sp = $('#tsp'); this.z = document.createElement('i'); this.z.className = 'tsz'; $('#stage').addEventListener('pointerdown', () => this.hide(), true); this.el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !this.pin) { e.stopPropagation(); this.close(); } }); this.sizer();
    this.el.addEventListener('wheel', (e) => { const b = this.el.querySelector('.bx'); if (this.shape === 'row' && b && !e.deltaX && b.scrollWidth > b.clientWidth) { e.preventDefault(); b.scrollLeft += e.deltaY; } }, { passive: false });
  }
  get cfg() { return this.ui.bars.cfg; }
  get pin() { return !!this.cfg.tpin; }
  get shape() { const s = this.cfg.ts || (this.cfg === this.ui.set.ui.m ? 'win' : 'row'); return innerWidth <= 640 && ['left', 'right'].includes(s) ? 'win' : s; } // 狭い画面に横のバーは入らない
  get side() { return ['left', 'right'].includes(this.shape); }
  get free() { return innerHeight > 480 && this.cfg[this.shape === 'row' ? 'tr' : 'tp']; } // 動かした場所。横にしたスマホは狭いので使わない
  get on() { return !!this.ui.m.doc && (this.show || this.pin); }
  get low() { return !this.el.hidden && this.shape === 'row' && !this.free; } // 図面の下に出ている
  can(t = this.ui.t.tool) { return t === 'stamp' || t === 'loupe' || !!this.ui.inkOf(t); }
  id() { const U = this.ui, t = U.t.tool, f = U.favOn(t); return f ? 'fav:' + f.id : U.solo(t) ? t : U.set.layout.find((x) => x.startsWith('g:') && U.groupTools(x.slice(2)).includes(t)); }
  open() { this.show = true; this.tool = this.key(); this.ui.toolChanged(); }
  close() { this.show = this.cfg.tpin = false; this.ui.app.saveSet(); this.ui.toolChanged(); }
  hide() { if (this.show && !this.pin) { this.show = false; this.ui.toolChanged(); } } // 固定していなければしまう
  toggle() { if (this.pin) return; if (this.show) this.close(); else if (this.can()) this.open(); }
  key() { return this.ui.m.doc?.id + this.ui.t.tool + (this.ui.favOn(this.ui.t.tool)?.id || ''); }
  setShape(s) { this.cfg.ts = s; if (['left', 'right'].includes(s)) this.cfg.tpin = true; this.show = true; this.tool = this.key(); this.ui.app.saveSet(); this.ui.toolChanged(); }
  paint() {
    const e = this.el, U = this.ui, { el, btn, btnT } = U.kit, row = this.shape === 'row'; if (this.show && !this.pin && this.tool !== this.key()) this.show = false;
    if (!this.on || (row && U.m.sel.size)) { e.hidden = true; this.place(); return; } // 1列のときは、選んだ書き込みの設定(#bar)と入れ替わる
    const t = U.t.tool, id = this.id(), f = U.favOn(t), box = el('div', { className: 'bx' }), o = e.querySelector('.bx'), keep = o && this.kept === this.key() + this.shape ? [o.scrollLeft, o.scrollTop] : [0, 0], pin = this.pin, a = document.activeElement, back = e.contains(a) && a.getAttribute('aria-label'), g = id?.startsWith('g:') && U.groupTools(id.slice(2)), name = () => (f ? U.item(id).label : U.toolName(t));
    const use = (x) => { U.closePopups(); U.toBase(x); U.app.pick(x); this.open(); }, pop = (l, ic, fn, x) => { const b = btn(ic, l, (v) => fn(v.currentTarget), x); b.dataset.pop = 1; return b; };
    const title = row && g ? el('button', { type: 'button', className: 'tsk', 'data-pop': 1, title: 'ツールを選ぶ', 'aria-label': 'ツールを選ぶ', onclick: (v) => U.pop(v.currentTarget, g.map((x) => btnT(x, U.toolName(x), () => use(x), { className: x === t ? 'on' : '' }))), }, el('i', { html: icon(t) }), el('span', {}, name()), el('em', {}, '▾')) : el('span', { className: 'tsk' }, el('i', { html: icon(t) }), el('span', {}, name()));
    const head = el('div', { className: 'tsh' }, el('i', { className: 'tsd', title: 'ドラッグで移動', html: icon('grip') }), title, ...(id ? [pop('置き換える・複製・削除', 'menu', (b) => U.toolMenu(b, id), { className: 'tsm' })] : []), pop('設定の出し方', 'arrange', (b) => this.shapes(b)), pop('ツールの並びの鍵', lockIcon(U), (b) => lockMenu(U, b), { className: U.set.railLock ? 'on' : '' }), btn('x', '閉じる', () => this.close()));
    U.bar({ t, live: true, box }); if (id && kindOf(U, id)) box[row ? 'prepend' : 'append'](btnT('copy', '複製', () => dupTool(U, id), { title: 'このツールを複製' })); if (id) U.face(title, U.item(id)?.face); const G1 = g && !row ? [el('div', { className: 'tsg', role: 'group', 'aria-label': 'ツールを選ぶ' }, ...g.map((x) => btn(x, U.toolName(x), () => use(x), { className: x === t ? 'on' : '', 'aria-pressed': String(x === t) })))] : []; // まとめボタンは、ここでも中のツールを替えられる
    this.z.title = tr('引っ張って幅を変える'); e.replaceChildren(head, ...G1, box, this.z); e.className = 'ts-' + this.shape + (pin ? ' pinned' : ''); e.hidden = false; this.kept = this.key() + this.shape; [box.scrollLeft, box.scrollTop] = keep; show(U, box); if (back) [...e.querySelectorAll('[aria-label]')].find((x) => x.getAttribute('aria-label') === back)?.focus(); this.grab(head); this.place(); this.more(); box.onscroll = () => this.more();
  }
  shapes(b) { const { btnT, el } = this.ui.kit, C = this.cfg, l = SHAPES.filter(([k]) => innerWidth > 640 || !['left', 'right'].includes(k)); this.ui.pop(b, [...l.map(([k, n, ic]) => btnT(ic, n, () => { this.ui.closePopups(); this.setShape(k); }, { className: k === this.shape ? 'on' : '' })), el('hr'), btnT('dock-bottom', '出したままにする', () => { this.ui.closePopups(); C.tpin = !this.pin; this.show = true; this.tool = this.key(); this.ui.app.saveSet(); this.ui.toolChanged(); }, { className: this.pin ? 'on' : '', 'aria-pressed': String(this.pin) }), btnT('undo', '場所と幅を元に戻す', () => { this.ui.closePopups(); delete C.tr; delete C.tp; delete C.tw; this.ui.app.saveSet(); this.ui.toolChanged(); })]); }
  more() { const b = this.el.querySelector('.bx'); b?.classList.toggle('cont', b.scrollWidth - b.clientWidth - b.scrollLeft > 3); }
  top0() { return Math.max($('#top').getBoundingClientRect().bottom, $('#tabs').getBoundingClientRect().bottom); }
  room() { const t = this.top0(), e = this.el; return { x0: 8, y0: t + 8, x1: Math.max(8, innerWidth - e.offsetWidth - 8), y1: Math.max(t + 8, innerHeight - e.offsetHeight - 8) }; }
  wide() { const s = this.shape, w = this.cfg.tw?.[s === 'right' ? 'left' : s], [lo, hi, d] = s === 'row' ? [320, $('#stage').clientWidth - 16, 0] : [240, Math.min(620, innerWidth * (this.side ? .5 : 1) - 16), 312]; return w || d ? G.clamp(w || d, Math.min(lo, hi), hi) : 0; } // 0: 中身に合わせる
  place() {
    const e = this.el, P = this.sp, s = this.shape, E = $('#editor'), B = this.ui.bars, R = B.railOf(this.id()), SR = B.side(s), S1 = this.side && !e.hidden && this.pin, same = !!SR, st = e.style; if (this.moving) return; E.dataset.ts = S1 ? s : '';
    if (S1) { P.hidden = false; P.style.gridArea = s === 'left' ? 'l' : 'r'; P.style.width = this.wide() + (same ? SR.offsetWidth : 0) + 'px'; } else P.hidden = true; if (e.hidden) return;
    const w = this.wide(); st.width = w ? w + 'px' : 'max-content'; st.maxHeight = st.height = st.maxWidth = ''; const rr = R.getBoundingClientRect(), hz = R.classList.contains('hz') && R.dataset.at !== 'float', t = this.top0();
    if (this.side) { const y0 = B.side('top')?.getBoundingClientRect().bottom ?? t, y1 = B.side('bottom')?.getBoundingClientRect().top ?? innerHeight, p = S1 && P.getBoundingClientRect(), k = same ? SR.getBoundingClientRect().width : 0; st.left = (s === 'left' ? (p ? p.left : 0) + k : (p ? p.right : innerWidth) - k - w) + 'px'; st.top = y0 + 'px'; st.height = y1 - y0 + 'px'; return; }
    const g = $('#stage').getBoundingClientRect(), f = this.free; if (s === 'row') { st.maxWidth = g.width - 16 + 'px'; const r = this.room(); st.left = (f ? r.x0 + f[0] * (r.x1 - r.x0) : g.left + (g.width - e.offsetWidth) / 2) + 'px'; st.top = (f ? r.y0 + f[1] * (r.y1 - r.y0) : g.bottom - e.offsetHeight - 12) + 'px'; return; }
    const a = !hz || f ? innerHeight - t - 16 : rr.top > innerHeight / 2 ? rr.top - t - 16 : innerHeight - rr.bottom - 16; st.maxHeight = `min(${Math.max(150, Math.round(a))}px,${innerWidth <= 640 ? '46dvh' : '620px'})`; // バーに重ならない高さ
    const r = this.room(); let x, y; if (f) { x = r.x0 + f[0] * (r.x1 - r.x0); y = r.y0 + f[1] * (r.y1 - r.y0); } else {
      const b = (R.querySelector(`[data-id="${this.id()}"]`) || R).getBoundingClientRect(), W = e.offsetWidth, h = e.offsetHeight; // バーの横。選んだツールに高さを合わせる
      if (R.classList.contains('hz')) { x = b.left + b.width / 2 - W / 2; y = rr.top > innerHeight / 2 ? rr.top - h - 8 : rr.bottom + 8; } else { x = rr.left > innerWidth / 2 ? rr.left - W - 8 : rr.right + 8; y = b.top - 8; }
    }
    st.left = G.clamp(x, r.x0, r.x1) + 'px'; st.top = G.clamp(y, r.y0, r.y1) + 'px';
  }
  follow(v, mv, up) { const L = [['pointermove', (q) => q.pointerId === v.pointerId && mv(q)], ['pointerup', (q) => fin(q, true)], ['pointercancel', (q) => fin(q, false)]], fin = (q, ok) => { if (q.pointerId !== v.pointerId) return; for (const [t, f] of L) removeEventListener(t, f); up(q, ok); }; for (const [t, f] of L) addEventListener(t, f); }
  grab(h) { // 見出しをつかんで動かす。画面の左右の端で離すと、そこのバーになる。バーを引き出すと窓になる
    h.onpointerdown = (v) => {
      if (v.button || v.target.closest('button')) return; v.preventDefault(); const e = this.el, r = e.getBoundingClientRect(), was = this.shape, side = this.side, D = $('#dock'); let dx = v.clientX - r.left, dy = v.clientY - r.top, on = false, to = null;
      this.follow(v, (q) => {
        if (!on) { if (Math.hypot(q.clientX - v.clientX, q.clientY - v.clientY) < 6) return; on = true; if (side) { this.cfg.ts = 'win'; this.ui.bar(); dx = Math.min(dx, e.offsetWidth - 20); } this.moving = true; }
        const s = this.room(); e.style.left = G.clamp(q.clientX - dx, s.x0, s.x1) + 'px'; e.style.top = G.clamp(q.clientY - dy, s.y0, s.y1) + 'px'; to = innerWidth > 640 && q.clientY > this.top0() ? (q.clientX < 54 ? 'left' : q.clientX > innerWidth - 54 ? 'right' : null) : null; D.hidden = !to; D.dataset.to = to || '';
      }, (q, ok) => {
        D.hidden = true; this.moving = false; if (!on) return; if (!ok) { this.cfg.ts = was; return this.ui.toolChanged(); } if (to) return this.setShape(to);
        const s = this.room(), n = e.getBoundingClientRect(); this.cfg[this.shape === 'row' ? 'tr' : 'tp'] = [G.clamp((n.left - s.x0) / Math.max(1, s.x1 - s.x0), 0, 1), G.clamp((n.top - s.y0) / Math.max(1, s.y1 - s.y0), 0, 1)]; this.ui.app.saveSet(); this.ui.toolChanged();
      });
    };
  }
  sizer() { // 端を引っ張って幅を変える
    this.z.onpointerdown = (v) => {
      if (v.button) return; v.preventDefault(); v.stopPropagation(); const w0 = this.el.offsetWidth, s = this.shape, k = s === 'right' ? -1 : s === 'row' && !this.free ? 2 : 1, n = s === 'right' ? 'left' : s, x0 = this.el.getBoundingClientRect().left;
      this.follow(v, (q) => { (this.cfg.tw ||= {})[n] = Math.round(w0 + (q.clientX - v.clientX) * k); this.place(); this.more(); this.cfg.tw[n] = this.wide(); if (this.free && !this.side) { this.el.style.left = x0 + 'px'; } }, () => { if (this.free && !this.side) { const r = this.room(); this.free[0] = G.clamp((x0 - r.x0) / Math.max(1, r.x1 - r.x0), 0, 1); } this.ui.app.saveSet(); this.ui.toolChanged(); });
    };
  }
}
