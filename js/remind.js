// 保存の注意: 書き込みをPDFに保存しないまま時間がたったら知らせる(端末の中の自動保存とは別)
import { tr } from './i18n.js';
export const REMIND = [[15, '15分'], [30, '30分'], [60, '60分'], [0, '出さない']];
const $ = (s) => document.querySelector(s);
export const dueOf = (d) => (d.due ? d.due : d.clean === false && (d.updated || 0) > (d.exported || 0) ? d.exported || d.updated : 0); // 保存していない最初の書き込みの時刻
export const pdfOf = (d) => (dueOf(d) ? 'no' : d.exported ? (d.sent ? 'sent' : 'ok') : d.sources.length || d.pages.some((p) => p.annots.length) ? 'no' : ''); // 一覧の印: no=まだPDFに無い物がある, ok=PDFにある, sent=共有で渡した, 空=何も書いていない白紙
export function late(app, now = Date.now()) { // → 出すなら経過した分、出さないなら0
  const d = app.m.doc, lim = (app.set.remind ?? 30) * 60000; if (!d || !lim) return 0; const t = dueOf(d); if (!t || now - t < lim || (app.later && now - app.later < lim)) return 0; return Math.floor((now - t) / 60000);
}
export function remind(app, now) {
  const E = $('#late'), n = late(app, now), { el } = app.ui.kit; if (!n) { E.hidden = true; return; } const t = n < 60 ? tr(`${n}分`) : n < 1440 ? tr(`${Math.floor(n / 60)}時間`) : tr(`${Math.floor(n / 1440)}日`), k = document.documentElement.lang + t; if (!E.hidden && E.dataset.k === k) return; E.dataset.k = k;
  E.replaceChildren(el('div', {}, el('b', {}, `${t}以上、PDFに保存していません`), '書き込みはこの端末の中に残っています。'), el('button', { type: 'button', onclick: () => { app.later = Date.now(); E.hidden = true; } }, 'あとで'), el('button', { type: 'button', className: 'go', onclick: () => app.save() }, '保存する')); E.hidden = false;
}
export function startRemind(app) { setInterval(() => remind(app), 15000); document.addEventListener('visibilitychange', () => { if (!document.hidden) remind(app); }); }
