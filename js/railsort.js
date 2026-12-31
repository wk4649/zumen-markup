// ツールのバーの中で、そのまま並べ替える。マウスはドラッグ、指・ペンは長押ししてから動かす(動かさずに待つとメニュー)
const $ = (s) => document.querySelector(s);
export function railSort(ui) {
  const R = $('#rail'), box = () => R.querySelector('.in'), hz = () => R.classList.contains('hz'), S = ui.set, B = ui.bars; let d = null;
  const order = () => [...box().children].map((b) => b.dataset.id || 'sep'), eat = () => { const f = (e) => { e.preventDefault(); e.stopPropagation(); }; addEventListener('click', f, true); setTimeout(() => removeEventListener('click', f, true), 80); };
  const lift = () => { d.on = B.sorting = true; d.was = [...box().children]; d.t.classList.add('lift'); R.classList.add('moving'); };
  const go = () => { // 動き始めた: 絵を指に付ける
    d.mv = true; ui.closePopups(); const r = d.t.getBoundingClientRect(), g = (d.g = d.t.cloneNode(true)); g.classList.remove('lift'); g.classList.add('rgh'); g.removeAttribute('data-id'); g.setAttribute('aria-hidden', 'true'); g.style.width = r.width + 'px'; g.style.height = r.height + 'px'; d.dx = d.x - r.left; d.dy = d.y - r.top; R.append(g); tick();
  };
  const seat = () => { // 指の位置に近い所へ入れる。すべっている間は待つ
    if (performance.now() < d.wait) return; const h = hz(), p = d.p[h ? 0 : 1], L = [...box().children].filter((e) => e !== d.t), to = L.find((e) => { const r = e.getBoundingClientRect(); return p < (h ? r.left + r.width / 2 : r.top + r.height / 2); }) || null;
    if (to === d.t.nextElementSibling) return; B.slide([box()], () => box().insertBefore(d.t, to)); d.wait = performance.now() + 180;
  };
  const tick = () => { if (!d?.mv) return; const b = box(), r = b.getBoundingClientRect(), h = hz(), p = d.p[h ? 0 : 1], v = p < (h ? r.left : r.top) + 30 ? -7 : p > (h ? r.right : r.bottom) - 30 ? 7 : 0; if (v) b[h ? 'scrollLeft' : 'scrollTop'] += v; seat(); d.rf = requestAnimationFrame(tick); };
  const end = (ok) => {
    const c = d; if (!c) return; if (c.mv && ok) { c.wait = 0; seat(); } d = null; clearTimeout(c.tm); if (c.roll) return eat(); if (!c.on) return; cancelAnimationFrame(c.rf); c.g?.remove(); c.t.classList.remove('lift'); R.classList.remove('moving'); B.sorting = false; if (!c.mv) return;
    eat(); if (!ok) c.was.forEach((e) => box().append(e)); const l = order(), old = S.layout; if (l.join() === old.join()) return ui.toolChanged();
    const set = (x) => { S.layout = x; ui.app.saveSet(); ui.toolChanged(); }; set(l); ui.toast('ツールを並べ替えました', '元に戻す', () => set(old));
  };
  R.addEventListener('pointerdown', (e) => {
    const t = e.target.closest('.in>[data-id]'); if (!t || e.button || d || !e.isPrimary) return; const pen = e.pointerType === 'pen'; d = { t, x: e.clientX, y: e.clientY, p: [e.clientX, e.clientY], id: e.pointerId, touch: e.pointerType !== 'mouse', pen, wait: 0 };
    if (d.touch) d.tm = setTimeout(() => { if (d && !d.roll) lift(); }, 280);
  });
  addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return; const far = Math.hypot(e.clientX - d.x, e.clientY - d.y), q = d.p; d.p = [e.clientX, e.clientY];
    if (d.roll) { const b = box(); if (hz()) b.scrollLeft -= d.p[0] - q[0]; else b.scrollTop -= d.p[1] - q[1]; return; }
    if (!d.mv) { if (far < (d.pen ? 12 : 7)) return; if (!d.on) { clearTimeout(d.tm); if (d.pen) { d.roll = true; return; } if (d.touch) { d = null; return; } lift(); } go(); }
    d.g.style.left = d.p[0] - d.dx + 'px'; d.g.style.top = d.p[1] - d.dy + 'px';
  });
  addEventListener('pointerup', (e) => { if (d && e.pointerId === d.id) end(true); }); addEventListener('pointercancel', (e) => { if (d && e.pointerId === d.id) end(false); });
  addEventListener('keydown', (e) => { if (d?.mv && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); } }, true);
  R.addEventListener('touchmove', (e) => { if (d?.on || d?.pen) e.preventDefault(); }, { passive: false }); // 並べ替えの間は、バーを送らない
  for (const [n, v] of [['pointerover', 'none'], ['pointerleave', '']]) R.addEventListener(n, (e) => { if (e.pointerType === 'pen') box().style.touchAction = v; }); R.addEventListener('dragstart', (e) => e.preventDefault());
}
