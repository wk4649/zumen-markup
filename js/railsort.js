// ツールのバーの中・バーとバーの間で、そのまま並べ替える。マウスはドラッグ。指・ペンは、バーが画面に収まっていればすぐ動かせる。
// 長いバーは、少し押してから動かすか、バーと直角の向きへ引き出す(すぐ動かすとバーが送られる)。動かさずに離すとメニュー
// 鍵(railLock = 全体、railKeep = 1つずつ)で固定したツールは並べ替えない。バーを送る・長押しのメニュー・押して選ぶ、はそのまま
// ブラウザ任せの画面送りは、並べ替えと取り違えて操作を取り消すので使わない(touch-action:none)。送りもここで行う
import { isKept, lockAll, lockOne, seats } from './raillock.js';
import { join } from './rails.js';
const HOLD = 200, MENU = 450;
export function railSort(ui) {
  const S = ui.set, B = ui.bars, hzOf = (x) => x.parentNode.classList.contains('hz'), boxes = () => B.list().map((r) => B.el(r.n).querySelector('.in')), long = (x) => (hzOf(x) ? x.scrollWidth - x.clientWidth : x.scrollHeight - x.clientHeight) > 2; let d = null, glide = 0, last = -1e9;
  const order = () => join(B.list().map((r) => ({ n: r.n, ids: [...B.el(r.n).querySelector('.in').children].map((b) => b.dataset.id || 'sep') }))), eat = () => { const f = (e) => { e.preventDefault(); e.stopPropagation(); }; addEventListener('click', f, true); setTimeout(() => removeEventListener('click', f, true), 80); }, by = (x, v) => { if (hzOf(x)) x.scrollLeft += v; else x.scrollTop += v; };
  const pos = () => { d.g.style.left = d.p[0] - d.dx + 'px'; d.g.style.top = d.p[1] - d.dy + 'px'; }, fix = (e) => !!e.dataset.id && isKept(ui, e.dataset.id);
  const lift = () => { // 絵が浮いて、動かせる合図になる
    d.on = B.sorting = true; d.box = d.t.parentNode; d.was = new Map(boxes().map((x) => [x, [...x.children]])); const r = d.t.getBoundingClientRect(), g = (d.g = d.t.cloneNode(true)); g.classList.add('rgh'); g.removeAttribute('data-id'); g.setAttribute('aria-hidden', 'true'); g.style.width = r.width + 'px'; g.style.height = r.height + 'px'; d.dx = d.x - r.left; d.dy = d.y - r.top; d.t.classList.add('lift'); for (const x of d.was.keys()) x.parentNode.classList.add('moving'); d.R.append(g); pos();
  };
  const go = () => { d.mv = true; ui.closePopups(); tick(); };
  const under = () => [...d.was.keys()].find((x) => { const r = x.parentNode.getBoundingClientRect(); return d.p[0] > r.left - 8 && d.p[0] < r.right + 8 && d.p[1] > r.top - 8 && d.p[1] < r.bottom + 8; }) || d.box;
  const before = (x) => { // 指の位置より後ろにある最初の物
    const h = hzOf(x), [X, Y] = d.p, many = x.parentNode.classList.contains('many'); return [...x.children].filter((e) => e !== d.t).find((e) => { const r = e.getBoundingClientRect(), mx = r.left + r.width / 2, my = r.top + r.height / 2; if (!many || !e.dataset.id) return h ? X < mx : Y < my; return h ? X < r.left || (X < r.right && Y < my) : Y < r.top || (Y < r.bottom && X < mx); }) || null;
  };
  const lay = (x, N) => N.forEach((e, i) => { if (x.children[i] !== e) x.insertBefore(e, x.children[i] || null); });
  const seat = () => { // 指の位置に近い所へ入れる。すべっている間は待つ
    if (performance.now() < d.wait) return; B.settle(d.was.keys()); const x = under(), o = d.box, N = seats(d.was.get(x), [...x.children], d.t, before(x), fix); if (x === o && N.every((e, i) => e === x.children[i])) return;
    B.slide(x === o ? [x] : [x, o], () => { lay(x, N); if (x !== o) lay(o, seats(d.was.get(o), [...o.children], null, null, fix)); }); d.box = x; d.wait = performance.now() + 180;
  };
  const tick = () => { if (!d?.mv) return; const x = d.box, r = x.getBoundingClientRect(), h = hzOf(x), p = d.p[h ? 0 : 1], v = !long(x) ? 0 : p < (h ? r.left : r.top) + 30 ? -7 : p > (h ? r.right : r.bottom) - 30 ? 7 : 0; if (v) by(x, v); seat(); d.rf = requestAnimationFrame(tick); };
  const roll = (x, v) => { const f = () => { if (Math.abs(v) < .5) return; by(x, -v); v *= .94; glide = requestAnimationFrame(f); }; f(); };
  const end = (ok) => {
    const c = d; if (!c) return; if (c.touch) last = performance.now(); if (c.mv && ok) { c.wait = 0; seat(); } d = null; clearTimeout(c.tm); if (c.roll) { eat(); if (ok && performance.now() - c.at < 60) roll(c.src, c.v); return; }
    if (!c.on) { if (c.lock && !c.no && c.touch && c.t && ok && performance.now() - c.t0 >= MENU) { eat(); ui.toolMenu(c.t, c.t.dataset.id); } return; } cancelAnimationFrame(c.rf); c.g.remove(); c.t.classList.remove('lift'); for (const x of c.was.keys()) x.parentNode.classList.remove('moving'); B.sorting = false;
    if (!c.mv) { if (ok && performance.now() - c.t0 >= MENU) { eat(); ui.toolMenu(c.t, c.t.dataset.id); } return; }
    eat(); if (!ok) for (const [x, l] of c.was) x.append(...l); const l = order(), old = S.layout; if (l.join() === old.join()) return ui.toolChanged();
    const set = (x) => { S.layout = x; ui.app.saveSet(); ui.toolChanged(); }; set(l); ui.toast('ツールを並べ替えました', '元に戻す', () => set(old));
  };
  for (const R of B.els) {
    R.addEventListener('pointerdown', (e) => {
      cancelAnimationFrame(glide); const t = e.target.closest('.in>[data-id]'), touch = e.pointerType !== 'mouse', src = R.querySelector('.in'); if (e.button || d || !e.isPrimary || !(t || (touch && e.target.closest('.in')))) return; d = { R, src, t, x: e.clientX, y: e.clientY, p: [e.clientX, e.clientY], id: e.pointerId, touch, wait: 0, t0: performance.now(), long: long(src), lock: !!t && isKept(ui, t.dataset.id) };
      if (touch && t && !d.lock) d.tm = setTimeout(() => { if (d && !d.on && !d.roll) lift(); }, HOLD);
    });
    R.addEventListener('contextmenu', (e) => { if (e.isTrusted && (d?.touch || performance.now() - last < 700)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true); // 指・ペンのメニューは、離したときにこちらで出す
    R.addEventListener('touchmove', (e) => { if (d) e.preventDefault(); }, { passive: false }); R.addEventListener('dragstart', (e) => e.preventDefault());
  }
  addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return; const q = d.p, far = Math.hypot(e.clientX - d.x, e.clientY - d.y), i = hzOf(d.src) ? 0 : 1; d.p = [e.clientX, e.clientY];
    if (d.roll) { const n = performance.now(), m = d.p[i] - q[i]; by(d.src, -m); d.v = d.v * .6 + m / Math.max(1, n - d.at) * 16 * .4; d.at = n; return; }
    if (d.no) return; if (!d.mv) {
      if (far < (d.touch ? 16 : 7)) { if (d.on) pos(); return; }
      if (!d.on) {
        clearTimeout(d.tm); const a = Math.abs([e.clientX - d.x, e.clientY - d.y][i]), b = Math.abs([e.clientX - d.x, e.clientY - d.y][1 - i]), send = d.touch && d.long && a > b;
        if (d.lock && d.t && !send) { d.no = true; const id = d.t.dataset.id; if (S.railLock) ui.toast('ツールの並びは固定中です', '並びの固定をやめる', () => lockAll(ui, false)); else ui.toast('このツールは固定中です', 'このツールの固定を外す', () => lockOne(ui, id, false)); return; }
        if (!d.t || send) { d.roll = true; d.v = 0; d.at = performance.now(); return; } lift();
      } go();
    }
    pos();
  });
  addEventListener('pointerup', (e) => { if (d && e.pointerId === d.id) end(true); }); addEventListener('pointercancel', (e) => { if (d && e.pointerId === d.id) end(false); });
  addEventListener('keydown', (e) => { if (d?.mv && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); } }, true);
}
