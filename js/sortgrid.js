// 絵の一覧をドラッグで並べ替える(指・ペンは少し押してから、マウスはすぐ)。端へ寄せると一覧が送られる
export function sortGrid(ui, grid, done) {
  let d = null; const box = () => grid.closest('.insp'), items = () => [...grid.children];
  const place = (x, y) => { d.g.style.transform = `translate(${x - d.dx}px,${y - d.dy}px) scale(1.06)`; };
  const start = () => { const r = d.t.getBoundingClientRect(); d.on = true; d.dx = d.x - r.left; d.dy = d.y - r.top; const g = d.t.cloneNode(true), a = d.t.querySelector('canvas'), b = g.querySelector('canvas'); if (a && b) b.getContext('2d').drawImage(a, 0, 0); g.style.width = r.width + 'px'; d.g = document.createElement('div'); d.g.className = 'cg pgs sg'; d.g.append(g); grid.closest('dialog').append(d.g); d.t.classList.add('lift'); grid.classList.add('moving'); d.p = [d.x, d.y]; place(...d.p); };
  const seat = () => { // 指の下の絵の前か後ろへ入れる。すべっている間は待つ
    if (!d?.on || performance.now() < d.wait) return; const [x, y] = d.p, o = document.elementsFromPoint(x, y).map((e) => e.closest?.('.ct')).find((e) => e && e !== d.t && e.parentElement === grid); if (!o) return;
    const L = items(), to = L.indexOf(d.t) < L.indexOf(o) ? o.nextSibling : o; if (to === d.t || to === d.t.nextSibling) return; ui.bars.slide([grid], () => grid.insertBefore(d.t, to)); d.wait = performance.now() + 190;
  };
  const tick = () => { if (!d?.on) return; const B = box(), r = B.getBoundingClientRect(), y = d.p[1], v = y < r.top + 70 ? -9 : y > r.bottom - 60 ? 9 : 0; if (v) B.scrollTop += v; seat(); d.rf = requestAnimationFrame(tick); };
  const end = (ok) => { if (!d) return; const c = d; d = null; clearTimeout(c.tm); if (!c.on) return; cancelAnimationFrame(c.rf); c.g.remove(); c.t.classList.remove('lift'); grid.classList.remove('moving'); { const eat = (e) => { e.preventDefault(); e.stopPropagation(); }; addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 80); } /* 離したときのタップで選択が外れないように */ if (!ok) c.was.forEach((e) => grid.append(e)); else if (c.was.some((e, i) => e !== grid.children[i])) done(items()); };
  grid.addEventListener('pointerdown', (e) => { const t = e.target.closest('.ct'); if (!t || e.button || d || !e.isPrimary || e.target.closest('.cz,.cpos')) return; d = { t, x: e.clientX, y: e.clientY, id: e.pointerId, touch: e.pointerType !== 'mouse', wait: 0, was: items() }; if (d.touch) d.tm = setTimeout(() => { if (d && !d.on) { start(); tick(); } }, 260); });
  const move = (e) => { if (!d || e.pointerId !== d.id) return; if (!d.on) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return; if (d.touch) return end(); start(); tick(); } d.p = [e.clientX, e.clientY]; place(...d.p); seat(); };
  const up = (e) => { if (!d || e.pointerId !== d.id) return; if (d.on) { d.wait = 0; seat(); } end(true); }, no = (e) => { if (d && e.pointerId === d.id) end(false); }, esc = (e) => { if (d?.on && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); } };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', no); addEventListener('keydown', esc, true);
  grid.addEventListener('touchmove', (e) => { if (d?.on) e.preventDefault(); }, { passive: false }); grid.addEventListener('contextmenu', (e) => e.preventDefault()); grid.addEventListener('dragstart', (e) => e.preventDefault());
  return () => { end(false); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', no); removeEventListener('keydown', esc, true); };
}
