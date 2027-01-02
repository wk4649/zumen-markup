// 重ね見の小窓: 見せ方・色・透明度・違う所の数・位置の直し
import * as G from './geom.js';
import { icon } from './icons.js';
import { raw, tr } from './i18n.js';
const $ = (s) => document.querySelector(s), MM = 72 / 25.4, phone = () => innerWidth <= 640;
export class LapWin {
  constructor(L) { this.L = L; this.op = { pos: !phone() && innerHeight > 760, more: false, keep: false }; this.mini = false; this.at = null; addEventListener('resize', () => this.place()); }
  get E() { return $('#lap'); }
  get shown() { return !this.E.hidden; }
  sync() { const on = !!this.L.page() && this.L.over; if (on === this.shown) return; this.E.hidden = !on; if (on) { this.draw(); this.place(); } }
  open() { this.small(phone()); this.sync(); this.refresh(); } // スマホは、図面が隠れないよう細い帯から
  refresh() { if (!this.shown) return; const a = document.activeElement, l = this.E.contains(a) && a.getAttribute('aria-label'), i = l && [...this.E.querySelectorAll('[aria-label]')].filter((x) => x.getAttribute('aria-label') === l).indexOf(a), y = this.E.querySelector('.lb')?.scrollTop || 0; this.draw(); this.E.querySelector('.lb').scrollTop = y; if (l) [...this.E.querySelectorAll('[aria-label]')].filter((x) => x.getAttribute('aria-label') === l)[i]?.focus({ preventScroll: true }); this.place(); }
  small(on) { const E = this.E, r = E.getBoundingClientRect(); if (this.mini === on) return; this.mini = on; E.classList.toggle('mini', on); if (!this.shown) return; if (this.at) this.at = [r.right - E.offsetWidth, r.top]; this.place(); this.state(); E.querySelector(on ? '.mx' : '.mi')?.focus({ preventScroll: true }); }
  place() { // はじめは図面の右上。色の意味の窓があれば、その下。スマホは下
    const E = this.E; if (!this.shown) return; const g = $('#stage').getBoundingClientRect(), m = $('#mean'), q = m && !m.hidden && m.getBoundingClientRect(), top = !phone() && q?.height && g.bottom - q.bottom > 380 ? q.bottom + 8 : g.top + 8; if (!phone()) E.style.maxHeight = g.bottom - Math.min(top, this.at?.[1] ?? top) - 8 + 'px'; else E.style.maxHeight = ''; E.classList.remove('nn'); if (this.mini && this.mc.scrollWidth > this.mc.clientWidth + 1) E.classList.add('nn'); // 細い帯が画面に入りきらなければ、名前を省いて数を残す
    const w = E.offsetWidth, h = E.offsetHeight; let p = this.at; if (!p || phone()) p = phone() ? [g.left + (g.width - w) / 2, g.bottom - h - 6] : [(top > g.top + 8 || !q?.height ? g.right : q.left) - w - 12, top];
    E.style.left = G.clamp(p[0], 4, Math.max(4, innerWidth - w - 4)) + 'px'; E.style.top = G.clamp(p[1], phone() ? 4 : g.top + 4, Math.max(4, g.bottom - h - 4)) + 'px';
  }
  save() { this.L.app.saveSet(); }
  real(mm) { const p = this.L.page(), r = p?.mmpp && mm * MM * p.mmpp; return r ? (r < 10 ? Math.round(r * 10) / 10 : Math.round(r)) : 0; } // 縮尺を設定した図面では、実寸も出す
  draw() {
    const L = this.L, U = L.ui, { el, btn, btnT } = U.kit, s = L.set, diff = s.mode !== 'over', E = this.E; if (!L.page()) return;
    const head = el('header', { title: 'ドラッグで移動' }, el('i', { className: 'dots', html: icon('grip') }), el('b', {}, '重ね見'), (this.mc = el('span', { className: 'mc' })), btn('left', '前の違う所', () => L.jump(-1), { className: 'mn' }), btn('right', '次の違う所', () => L.jump(1), { className: 'mn' }), btn('minus', '縮小', () => this.small(true), { className: 'mi' }), btn('rect', '元の大きさに戻す', () => this.small(false), { className: 'mx' }), btn('x', '重ね見を終わる', () => L.end()));
    head.onpointerdown = (e) => { // 見出しをつかんで動かす。縮めているときは、押すと元の大きさ
      if (e.button || e.target.closest('button')) return; e.preventDefault(); const r = E.getBoundingClientRect(), d = [e.clientX - r.left, e.clientY - r.top]; let mv = false; try { head.setPointerCapture(e.pointerId); } catch { /* 合成イベント */ }
      head.onpointermove = (m) => { if (!mv && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 5) return; mv = true; E.style.left = G.clamp(m.clientX - d[0], 4, Math.max(4, innerWidth - r.width - 4)) + 'px'; E.style.top = G.clamp(m.clientY - d[1], 4, Math.max(4, innerHeight - r.height - 4)) + 'px'; }; head.onpointerup = head.onpointercancel = (u) => { head.onpointermove = head.onpointerup = head.onpointercancel = null; if (mv) this.at = [parseFloat(E.style.left), parseFloat(E.style.top)]; else if (this.mini && u.type === 'pointerup') this.small(false); };
    };
    const way = el('div', { className: 'lw', role: 'group', 'aria-label': '見せ方' }, [['diff', '違いを色分け'], ['over', '重ねるだけ']].map(([k, l]) => el('button', { type: 'button', className: s.mode === k ? 'on' : '', 'aria-pressed': String(s.mode === k), onclick: () => { s.mode = k; this.save(); this.refresh(); L.soon(); L.t.v.draw(); L.t.overlay(); } }, l)));
    const set = (t) => { const b = el('div', { className: 'bx' }); U.bar({ t, st: s, live: true, box: b }); b.addEventListener('input', () => L.live()); return b; }, fold = (k, l, ...x) => { const d = el('details', { open: this.op[k] }, el('summary', {}, l), el('div', { className: 'ld' }, ...x)); d.ontoggle = () => { if (this.op[k] !== d.open) { this.op[k] = d.open; this.place(); } }; return d; };
    const pct = Math.round(L.k * 1000) / 10, go = (ic, l, x, y) => btn(ic, l, (e) => L.nudge(x, y, e.shiftKey ? 10 : 1)), two = (l, f, o) => el('button', { type: 'button', onclick: f, ...o }, l), nx = (n) => L.pages(n);
    this.ct = el('p', { role: 'status' }); this.cw = el('p', { className: 'cw', hidden: true }, el('span', {}, '重ねた方'), el('b', { style: `color:${s.c1}` }), el('span', {}, '下の図面'), el('b', { style: `color:${s.c2}` })); this.pn = [btnT('left', '前の所', () => L.jump(-1)), btnT('right', '次の所', () => L.jump(1))]; this.pn[1].append(this.pn[1].firstChild); // 「次の所」は矢印を右に
    const step = el('div', { className: 'ls', role: 'group', 'aria-label': '手順に戻って直す' }, el('span', {}, '直す'), ...['範囲', '基準', '同じ位置'].map((l, i) => el('button', { type: 'button', onclick: () => L.go(i) }, el('b', {}, String(i + 1)), l)));
    const body = el('div', { className: 'lb' }, way, diff ? el('div', { className: 'lc' }, this.ct, el('div', {}, ...this.pn), this.cw) : this.ct, step, set('lap'),
      fold('pos', '位置を直す', el('div', { className: 'la' }, go('aleft', '左へ動かす', -1, 0), go('up', '上へ動かす', 0, -1), go('down', '下へ動かす', 0, 1), go('aright', '右へ動かす', 1, 0)), set('lap3'), this.real(s.step) ? el('p', {}, `実寸で約${this.real(s.step)}mmずつ動きます`) : null, el('div', { className: 'l2' }, two('自動で合わせる', () => L.auto()))),
      fold('more', 'くわしい設定', set('lap2'), diff && L.sc && s.tol < .5 ? el('p', {}, 'スキャンした図面なので、0.5mmまでのずれは同じとみなしています') : diff && this.real(s.tol) ? el('p', {}, `実寸で約${this.real(s.tol)}mmまでのずれは、同じとみなします`) : null, el('div', { className: 'la' }, el('span', {}, '重ねる大きさ'), two(raw(pct + '%'), async () => { const v = await U.ask('重ねる大きさ(%)', String(pct), '', 'text'), n = parseFloat(String(v ?? '').normalize('NFKC')); if (n > 1 && n < 5000 && L.page()) L.scale(n / 100 / L.k); }, { className: 'val', 'aria-label': '重ねる大きさを数字で入力' }), btn('rotr', '右に90°回す', () => L.turn([0, 1, -1, 0, 0, 0])), btn('fliph', '左右反転(勝手違いを比べる)', () => L.turn([-1, 0, 0, 1, 0, 0]))), el('div', { className: 'l2' }, two('2点目で大きさと傾きを合わせる', () => L.repick(true), { disabled: !L.src.b })), nx(-1) || nx(1) ? el('div', { className: 'l2' }, two('前のページどうし', () => L.step(-1), { disabled: !nx(-1) }), two('次のページどうし', () => L.step(1), { disabled: !nx(1) })) : null),
      fold('keep', '図面に残す', el('div', { className: 'l2' }, ...(diff ? [(this.cb = two('違う所を雲で囲む', () => L.cloud()))] : []), two('色の線を図面に貼る', () => L.stick()))),
      el('div', { className: 'l2 le' }, two('最初から', () => { L.redo(); if (L.t.tool !== 'lap') L.t.use('lap'); }), two('重ね見を終わる', () => L.end())));
    E.classList.toggle('mini', this.mini); E.replaceChildren(head, body); this.state();
  }
  state() { // 数と進みぐあいだけを書き換える
    const L = this.L; if (!this.shown || !this.ct || !L.on) return; const N = L.boxes.length, fresh = L.P0 && L.P0.m === L.mk, busy = L.full !== L.R0, diff = L.set.mode !== 'over', now = L.cur >= 0 ? `${L.cur + 1} / ${N}か所目` : `違う所 ${N}か所`, t = L.bad ? '読み取れませんでした。基準を押し直すか、最初からやり直してください' : L.out ? '図面の外に出ています。位置を直してください' : !diff ? '' : !fresh ? '比べています…' : N ? now : busy ? '比べています…' : '違う所はありません'; const w = tr(t) + (diff && fresh && N && busy && !L.bad ? ' ' + tr(`(確認中 ${Math.round(L.F ? L.F.i / L.F.V.length * 100 : 0)}%)`) : ''); if (this.ct.textContent !== w) this.ct.textContent = w; if (this.mc.textContent !== w) { this.mc.textContent = w; if (this.mini) this.place(); } this.ct.hidden = !t; const y = diff && fresh && L.say?.[L.cur]; this.cw.hidden = !y; if (y) this.cw.querySelectorAll('b').forEach((b, i) => { b.textContent = y[i]; });
    const off = !diff || !fresh || !N; for (const b of [...this.pn, ...this.E.querySelectorAll('.mn')]) b.disabled = off; if (this.cb) this.cb.disabled = off; this.E.classList.toggle('over', !diff);
  }
}
