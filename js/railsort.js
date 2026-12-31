// ツールのバーの中で、そのまま並べ替える。マウスはドラッグ。指・ペンは、バーが画面に収まっていればすぐ動かせる。
// 長いバーは、少し押してから動かすか、バーと直角の向きへ引き出す(すぐ動かすとバーが送られる)。動かさずに離すとメニュー
// 鍵(railLock = 全体、railKeep = 1つずつ)で固定したツールは並べ替えない。バーを送る・長押しのメニュー・押して選ぶ、はそのまま
// ブラウザ任せの画面送りは、並べ替えと取り違えて操作を取り消すので使わない(touch-action:none)。送りもここで行う
import { isKept, lockAll, lockOne, seats } from './raillock.js';
const $ = (s) => document.querySelector(s), HOLD = 200, MENU = 450;
export function railSort(ui) {
  const R = $('#rail'), box = () => R.querySelector('.in'), hz = () => R.classList.contains('hz'), S = ui.set, B = ui.bars, long = () => (hz() ? box().scrollWidth - box().clientWidth : box().scrollHeight - box().clientHeight) > 2; let d = null, glide = 0, last = -1e9;
  const order = () => [...box().children].map((b) => b.dataset.id || 'sep'), eat = () => { const f = (e) => { e.preventDefault(); e.stopPropagation(); }; addEventListener('click', f, true); setTimeout(() => removeEventListener('click', f, true), 80); }, by = (v) => { if (hz()) box().scrollLeft += v; else box().scrollTop += v; };
  const pos = () => { d.g.style.left = d.p[0] - d.dx + 'px'; d.g.style.top = d.p[1] - d.dy + 'px'; };
  const lift = () => { // 絵が浮いて、動かせる合図になる
    d.on = B.sorting = true; d.was = [...box().children]; const r = d.t.getBoundingClientRect(), g = (d.g = d.t.cloneNode(true)); g.classList.add('rgh'); g.removeAttribute('data-id'); g.setAttribute('aria-hidden', 'true'); g.style.width = r.width + 'px'; g.style.height = r.height + 'px'; d.dx = d.x - r.left; d.dy = d.y - r.top; d.t.classList.add('lift'); R.classList.add('moving'); R.append(g); pos();
  };
  const go = () => { d.mv = true; ui.closePopups(); tick(); };
  const seat = () => { // 指の位置に近い所へ入れる。すべっている間は待つ
    if (performance.now() < d.wait) return; const h = hz(), p = d.p[h ? 0 : 1], L = [...box().children].filter((e) => e !== d.t), to = L.find((e) => { const r = e.getBoundingClientRect(); return p < (h ? r.left + r.width / 2 : r.top + r.height / 2); }) || null;
    const N = seats(d.was, [...box().children], d.t, to, (e) => !!e.dataset.id && isKept(ui, e.dataset.id)); if (N.every((e, i) => e === box().children[i])) return; B.slide([box()], () => N.forEach((e, i) => { if (box().children[i] !== e) box().insertBefore(e, box().children[i] || null); })); d.wait = performance.now() + 180;
  };
  const tick = () => { if (!d?.mv) return; const r = box().getBoundingClientRect(), h = hz(), p = d.p[h ? 0 : 1], v = p < (h ? r.left : r.top) + 30 ? -7 : p > (h ? r.right : r.bottom) - 30 ? 7 : 0; if (v) by(v); seat(); d.rf = requestAnimationFrame(tick); };
  const roll = (v) => { const f = () => { if (Math.abs(v) < .5) return; by(-v); v *= .94; glide = requestAnimationFrame(f); }; f(); };
  const end = (ok) => {
    const c = d; if (!c) return; if (c.touch) last = performance.now(); if (c.mv && ok) { c.wait = 0; seat(); } d = null; clearTimeout(c.tm); if (c.roll) { eat(); if (ok && performance.now() - c.at < 60) roll(c.v); return; }
    if (!c.on) { if (c.lock && !c.no && c.touch && c.t && ok && performance.now() - c.t0 >= MENU) { eat(); ui.toolMenu(c.t, c.t.dataset.id); } return; } cancelAnimationFrame(c.rf); c.g.remove(); c.t.classList.remove('lift'); R.classList.remove('moving'); B.sorting = false;
    if (!c.mv) { if (ok && performance.now() - c.t0 >= MENU) { eat(); ui.toolMenu(c.t, c.t.dataset.id); } return; }
    eat(); if (!ok) c.was.forEach((e) => box().append(e)); const l = order(), old = S.layout; if (l.join() === old.join()) return ui.toolChanged();
    const set = (x) => { S.layout = x; ui.app.saveSet(); ui.toolChanged(); }; set(l); ui.toast('ツールを並べ替えました', '元に戻す', () => set(old));
  };
  R.addEventListener('pointerdown', (e) => {
    cancelAnimationFrame(glide); const t = e.target.closest('.in>[data-id]'), touch = e.pointerType !== 'mouse'; if (e.button || d || !e.isPrimary || !(t || (touch && e.target.closest('.in')))) return; d = { t, x: e.clientX, y: e.clientY, p: [e.clientX, e.clientY], id: e.pointerId, touch, wait: 0, t0: performance.now(), long: long(), lock: !!t && isKept(ui, t.dataset.id) };
    if (touch && t && !d.lock) d.tm = setTimeout(() => { if (d && !d.on && !d.roll) lift(); }, HOLD);
  });
  addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return; const q = d.p, far = Math.hypot(e.clientX - d.x, e.clientY - d.y), i = hz() ? 0 : 1; d.p = [e.clientX, e.clientY];
    if (d.roll) { const n = performance.now(), m = d.p[i] - q[i]; by(-m); d.v = d.v * .6 + m / Math.max(1, n - d.at) * 16 * .4; d.at = n; return; }
    if (d.no) return; if (!d.mv) {
      if (far < (d.touch ? 16 : 7)) { if (d.on) pos(); return; } if (!d.on) { clearTimeout(d.tm); const a = Math.abs([e.clientX - d.x, e.clientY - d.y][i]), b = Math.abs([e.clientX - d.x, e.clientY - d.y][1 - i]); if (d.lock && d.t && !(d.touch && d.long && a > b)) { d.no = true; const d0 = d.t.dataset.id; if (S.railLock) ui.toast('ツールの並びは固定中です', '並びの固定をやめる', () => lockAll(ui, false)); else ui.toast('このツールは固定中です', 'このツールの固定を外す', () => lockOne(ui, d0, false)); return; } if (!d.t || (d.touch && d.long && a > b)) { d.roll = true; d.v = 0; d.at = performance.now(); return; } lift(); } go();
    }
    pos();
  });
  addEventListener('pointerup', (e) => { if (d && e.pointerId === d.id) end(true); }); addEventListener('pointercancel', (e) => { if (d && e.pointerId === d.id) end(false); });
  addEventListener('keydown', (e) => { if (d?.mv && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); } }, true);
  R.addEventListener('contextmenu', (e) => { if (e.isTrusted && (d?.touch || performance.now() - last < 700)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true); // 指・ペンのメニューは、離したときにこちらで出す
  R.addEventListener('touchmove', (e) => { if (d) e.preventDefault(); }, { passive: false }); R.addEventListener('dragstart', (e) => e.preventDefault());
}
