// 印刷: 書き込みを焼き込んだPDFを作り、パソコンは印刷画面を直接、スマホ・タブレットは共有の画面から「プリント」を開く
import { tr } from './i18n.js';
const touch = () => /iPhone|iPad|iPod|Android/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
export function printFrame(f) { // 見えない枠にPDFを開いて印刷画面を出す → 出せたら true
  document.querySelector('#pframe')?.remove(); const u = URL.createObjectURL(f), i = document.createElement('iframe'); i.id = 'pframe'; i.title = 'print'; i.setAttribute('aria-hidden', 'true'); i.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
  return new Promise((ok) => { const t = setTimeout(() => ok(false), 15000); i.onload = () => setTimeout(() => { clearTimeout(t); try { i.contentWindow.focus(); i.contentWindow.print(); ok(true); } catch (e) { console.warn(e); ok(false); } }, 400); i.src = u; document.body.append(i); setTimeout(() => { URL.revokeObjectURL(u); i.remove(); }, 15 * 60000); });
}
export async function printDialog(app, o = {}) {
  const ui = app.ui, { el } = ui.kit, all = app.m.pages; let P = o.pages;
  if (!o.issue && !P && all.length > 1) {
    let mode = 'all'; const range = el('input', { className: 'field', placeholder: '例: 1-3,5', 'aria-label': 'ページ範囲', hidden: true }), c = el('div', { className: 'chips' }), draw = () => { c.replaceChildren(...[['all', 'すべてのページ'], ['one', 'このページ'], ['range', 'ページを指定']].map(([k, l]) => el('button', { type: 'button', className: mode === k ? 'on' : '', onclick: () => { mode = k; draw(); if (k === 'range') range.focus(); } }, l))); range.hidden = mode !== 'range'; }; draw();
    const at = app.v.current(), pick = () => (mode === 'all' ? all : mode === 'one' ? [all[at]] : [...new Set(ui.parseRange(range.value, all.length))].map((i) => all[i]).filter(Boolean)), r = await ui.dialog('印刷', [el('h3', { className: 'ih' }, '印刷するページ'), c, range], [['やめる', null], ['印刷へ進む', () => (pick().length ? 'ok' : (ui.toast('ページが指定されていません'), false)), 'primary']]); if (r !== 'ok') return; if (mode !== 'all') P = pick();
  }
  let f; try { const b = await app.build({ ...o, pages: P, flat: true, print: true, ...(o.issue ? { issue: { ...o.issue, flat: true } } : {}) }); f = new File([b], app.m.doc.name + tr('_印刷') + '.pdf', { type: 'application/pdf' }); } catch (e) { if (e.name === 'AbortError') return; console.error(e); return ui.dialog('印刷できませんでした', e.message || String(e), [['閉じる', true, 'primary']]); }
  const open = () => { const u = URL.createObjectURL(f); window.open(u, '_blank'); setTimeout(() => URL.revokeObjectURL(u), 15 * 60000); return 'ok'; };
  if (!touch()) { await ui.busy('印刷画面を開いています'); const ok = await printFrame(f); ui.busy(''); if (ok) return; }
  const can = touch() && navigator.canShare?.({ files: [f] }); return ui.dialog('印刷の準備ができました', can ? '次に開く画面を下へ動かし、「プリント」または「印刷」を選んでください。用紙の大きさや枚数は、そのあとの画面で選べます。' : '開いたPDFの画面から、印刷を選んでください。', [['印刷へ進む', can ? async () => { try { await navigator.share({ files: [f] }); return 'ok'; } catch (e) { return e.name === 'AbortError' ? false : open(); } } : open, 'primary'], ['閉じる', null]], true);
}
