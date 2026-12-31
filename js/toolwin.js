// ツールの設定の窓。選んでいるツール(▼)をもう一度押すと出る。ピンで固定すると、図面に書いても、ツールを替えても出たまま
import * as G from './geom.js';
import { icon } from './icons.js';
const $ = (s) => document.querySelector(s);
export class ToolWin {
  constructor(ui) { this.ui = ui; this.el = $('#tset'); $('#stage').addEventListener('pointerdown', () => this.hide(), true); this.el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !this.pin) { e.stopPropagation(); this.close(); } }); }
  get cfg() { return this.ui.bars.cfg; }
  get pin() { return !!this.cfg.tpin; }
  get free() { return innerHeight > 480 && this.cfg.tp; } // 動かした場所。横にしたスマホは狭いので使わない
  get on() { return !!this.ui.m.doc && (this.show || this.pin); }
  can(t = this.ui.t.tool) { return t === 'stamp' || !!this.ui.inkOf(t); }
  id() { const U = this.ui, t = U.t.tool, f = U.favOn(t); return f ? 'fav:' + f.id : U.solo(t) ? t : U.set.layout.find((x) => x.startsWith('g:') && U.groupTools(x.slice(2)).includes(t)); }
  open() { this.show = true; this.tool = this.key(); this.ui.toolChanged(); }
  close() { this.show = this.cfg.tpin = false; this.ui.app.saveSet(); this.ui.toolChanged(); }
  hide() { if (this.show && !this.pin) { this.show = false; this.ui.toolChanged(); } } // 固定していなければしまう
  toggle() { if (this.pin) return; if (this.show) this.close(); else if (this.can()) this.open(); }
  key() { return this.ui.m.doc?.id + this.ui.t.tool + (this.ui.favOn(this.ui.t.tool)?.id || ''); }
  paint() {
    const e = this.el, U = this.ui, { el, btn } = U.kit; if (this.show && !this.pin && this.tool !== this.key()) this.show = false; if (!this.on) { e.hidden = true; return; }
    const t = U.t.tool, id = this.id(), f = U.favOn(t), box = el('div', { className: 'bx' }), y = e.querySelector('.bx')?.scrollTop || 0, pin = this.pin, a = document.activeElement, back = e.contains(a) && a.getAttribute('aria-label');
    const head = el('div', { className: 'tsh' }, el('i', { html: icon(t) }), el('b', {}, f ? U.item(id).label : U.toolName(t)), ...(id ? [btn('menu', '置き換える・複製・削除', (v) => U.toolMenu(v.currentTarget, id))] : []), btn('pin', pin ? '固定をやめる' : '固定して出したままにする', () => { this.cfg.tpin = !pin; this.show = true; this.tool = this.key(); U.app.saveSet(); U.bar(); }, { className: pin ? 'on' : '', 'aria-pressed': String(pin) }), btn('x', '閉じる', () => this.close()));
    if (id) head.children[2].dataset.pop = 1; U.bar({ t, live: true, box }); const g = id?.startsWith('g:') ? [el('div', { className: 'tsg', role: 'group', 'aria-label': 'ツールを選ぶ' }, ...U.groupTools(id.slice(2)).map((x) => btn(x, U.toolName(x), () => { U.toBase(x); U.app.pick(x); this.open(); }, { className: x === t ? 'on' : '', 'aria-pressed': String(x === t) })))] : []; // まとめボタンは、ここでも中のツールを替えられる
    e.replaceChildren(head, ...g, box); e.classList.toggle('pinned', pin); e.hidden = false; box.scrollTop = y; if (back) [...e.querySelectorAll('[aria-label]')].find((x) => x.getAttribute('aria-label') === back)?.focus(); this.grab(head); this.place();
  }
  room() { const t = Math.max($('#top').getBoundingClientRect().bottom, $('#tabs').getBoundingClientRect().bottom), e = this.el; return { x0: 8, y0: t + 8, x1: Math.max(8, innerWidth - e.offsetWidth - 8), y1: Math.max(t + 8, innerHeight - e.offsetHeight - 8) }; }
  place() {
    const e = this.el; if (e.hidden || this.moving) return; { const R = $('#rail'), r = R.getBoundingClientRect(), t = Math.max($('#top').getBoundingClientRect().bottom, $('#tabs').getBoundingClientRect().bottom), a = !R.classList.contains('hz') || this.free ? innerHeight - t - 16 : r.top > innerHeight / 2 ? r.top - t - 16 : innerHeight - r.bottom - 16; e.style.maxHeight = `min(${Math.max(150, Math.round(a))}px,${innerWidth <= 640 ? '46dvh' : '620px'})`; } /* バーに重ならない高さ */ const s = this.room(), p = this.free; let x, y; if (p) { x = s.x0 + p[0] * (s.x1 - s.x0); y = s.y0 + p[1] * (s.y1 - s.y0); } else {
      const R = $('#rail'), r = R.getBoundingClientRect(), b = (R.querySelector(`[data-id="${this.id()}"]`) || R).getBoundingClientRect(), w = e.offsetWidth, h = e.offsetHeight; // バーの横。選んだツールに高さを合わせる
      if (R.classList.contains('hz')) { x = b.left + b.width / 2 - w / 2; y = r.top > innerHeight / 2 ? r.top - h - 8 : r.bottom + 8; } else { x = r.left > innerWidth / 2 ? r.left - w - 8 : r.right + 8; y = b.top - 8; }
    }
    e.style.left = G.clamp(x, s.x0, s.x1) + 'px'; e.style.top = G.clamp(y, s.y0, s.y1) + 'px';
  }
  grab(h) { // 見出しをつかんで動かす
    h.onpointerdown = (v) => {
      if (v.button || v.target.closest('button')) return; v.preventDefault(); const e = this.el, r = e.getBoundingClientRect(), dx = v.clientX - r.left, dy = v.clientY - r.top; this.moving = true;
      const mv = (q) => { if (q.pointerId !== v.pointerId) return; const s = this.room(); e.style.left = G.clamp(q.clientX - dx, s.x0, s.x1) + 'px'; e.style.top = G.clamp(q.clientY - dy, s.y0, s.y1) + 'px'; };
      const up = (q) => { if (q.pointerId !== v.pointerId) return; for (const [t, f] of L) removeEventListener(t, f); this.moving = false; const s = this.room(), n = e.getBoundingClientRect(); if (Math.hypot(n.left - r.left, n.top - r.top) > 3) { this.cfg.tp = [(n.left - s.x0) / Math.max(1, s.x1 - s.x0), (n.top - s.y0) / Math.max(1, s.y1 - s.y0)]; this.ui.app.saveSet(); } }, L = [['pointermove', mv], ['pointerup', up], ['pointercancel', up]]; for (const [t, f] of L) addEventListener(t, f);
    };
  }
}
