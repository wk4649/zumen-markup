// だれのチェックか・どこまで進んだか。保存するときに選び、PDFの中に残す: 自分の図面を確かめる(自分チェック)か、だれに直してもらう分か(何人でも)
// doc.chk = [{ b: 書いた人, t: [直す人…](空は自分チェック), at: 保存した時刻, s: 0=チェック中 1=チェック済 }]。古い順。同じ人の分は、最後の1つが今の選び方
import { raw, tr, lang, locale } from './i18n.js';
import { nameGrid, nameOf, other } from './who.js';
import { icon } from './icons.js';
export const CK = ['チェック中', 'チェック済'];
const day = (t) => new Date(t).toDateString(), mine = (d, who) => (d.chk || []).filter((x) => x.b === who).at(-1);
function note(d, who, t, s, at = Date.now()) { const l = [...(d.chk || [])], k = l.at(-1), x = { b: who, t, at, s }; if (k && k.b === who && day(k.at) === day(at)) l[l.length - 1] = x; else l.push(x); d.chk = l.slice(-60); }
export const stOf = (d, who) => (mine(d, who) || d.chk?.at(-1))?.s; // 一覧に出す印: 自分が選んだ分。なければ、最後に保存した人の分
const join = (app, l) => l.map((n) => nameOf(app, n)).join(lang() === 'vi' ? ', ' : '、');
export const say = (app, x) => (x.t.length ? `${nameOf(app, x.b) || '?'} → ${join(app, x.t)}` : tr('自分チェック'));
export const now = (app) => { const x = app.m.doc && mine(app.m.doc, app.set.author); return x ? (CK[x.s] ? tr(CK[x.s]) + '・' : '') + say(app, x) : ''; };
export async function askTo(app, again) { // → 保存へ進んでよいか。前に選んだ直す人を選んだ形で出し、チェック中・チェック済は保存のボタンで選ぶ。チェック済にした日は、もう聞かない
  const { ui, set } = app, { el } = ui.kit, d = app.m.doc, me = set.author, had = mine(d, me); if (had?.s === 1 && !again && day(had.at) === day(Date.now())) { note(d, me, had.t, 1); return true; }
  let mode = had ? (had.t.length ? 'to' : 'self') : set.ckm || ''; const T = new Set(had?.t), more = [...T].filter((n) => !app.people.some((p) => p[0] === n)).map((n) => [n, '']), box = el('div', { className: 'cto' }), who = nameOf(app, me) || tr('自分');
  const pick = (n) => { T.has(n) ? T.delete(n) : T.add(n); draw(`[data-n="${CSS.escape(n)}"]`); }, card = (k, t, s) => el('button', { type: 'button', 'data-k': k, 'aria-pressed': String(mode === k), className: mode === k ? 'on' : '', onclick: () => { mode = k; draw(`[data-k=${k}]`); } }, el('i', { html: icon(k === 'self' ? 'person' : 'people') }), el('span', {}, el('b', {}, t), el('small', {}, s)));
  const draw = (f) => { // f: 描き直したあとに、選んでいた所へ戻す
    const y = box.parentNode?.scrollTop, old = (d.chk || []).filter((x) => x.b !== me).slice(-3); box.replaceChildren(el('div', { role: 'group', 'aria-label': 'だれのチェックか', className: 'ctk' }, card('self', '自分チェック', `${who} が、自分の図面を確かめる`), card('to', `${who} → 直す人`, '直す人を選びます。何人でも選べます')),
      ...(mode === 'to' ? [nameGrid([...app.people.filter((p) => p[0] !== me), ...more], (n) => T.has(n), pick), other('足す', (n) => { if (n !== me && !app.people.some((p) => p[0] === n) && !more.some((p) => p[0] === n)) more.push([n, '']); if (n !== me) T.add(n); draw('.pot button'); }), el('p', { className: 'cts', role: 'status' }, T.size ? raw(say(app, { b: me, t: [...T] }) + (T.size > 1 ? tr(`(${T.size}人)`) : '')) : '直す人を選んでください')] : []),
      ...(old.length ? [el('div', { className: 'hint cto0' }, el('b', {}, 'これまでのチェック'), ...old.map((x) => el('span', {}, raw(`${x.t.length ? say(app, x) : `${nameOf(app, x.b)} ${tr('自分チェック')}`}  ${x.at ? new Date(x.at).toLocaleString(locale(), { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}${CK[x.s] ? '  ' + tr(CK[x.s]) : ''}`))))] : [])); if (box.parentNode) box.parentNode.scrollTop = y; if (f) box.querySelector(f)?.focus({ preventScroll: true });
  }; draw();
  const go = (s) => [el('span', {}, el('b', {}, s ? 'チェック済で保存' : 'チェック中で保存'), el('small', {}, s ? '最後まで見た' : 'まだ途中')), () => { if (!mode) return ui.toast('「自分チェック」か「直す人」を選んでください'), false; if (mode === 'to' && !T.size) return ui.toast('直す人を選んでください'), false; return { s }; }, 'st' + s];
  const p = ui.dialog('だれのチェックですか', box, [['やめる', null], go(0), go(1)]); if (mode) box.closest('dialog').querySelector('.bt .st0').focus(); else { box.tabIndex = -1; box.focus(); } const r = await p; if (!r || app.m.doc !== d) return false;
  set.ckm = mode; app.saveSet(); note(d, me, mode === 'self' ? [] : [...T], r.s); return true;
}
