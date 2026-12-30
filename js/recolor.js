// 色をまとめて変える: 書いた日時(a.t)の期間と今の色で選ぶ。ほかの日の書き込みには触らない
import { meanOf } from './prefs.js';
import { raw, tr, locale } from './i18n.js';
import { colorOf, colorName } from './issue.js';
import { dayOf } from './history.js';
const low = (c) => (c || '').toLowerCase(), p2 = (n) => String(n).padStart(2, '0');
export const can = (a) => a.type !== 'check' && a.type !== 'link' && !a.redact && !a.cut && colorOf(a) !== 'none';
export const day0 = (t) => new Date(t).setHours(0, 0, 0, 0), day1 = (t) => new Date(t).setHours(23, 59, 59, 999);
export const dayName = (t, now = Date.now()) => (t ? new Date(t).toLocaleDateString(locale(), { ...(new Date(t).getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }), month: 'numeric', day: 'numeric', weekday: 'short' }) + (dayOf(t) === dayOf(now) ? ` ${tr('今日')}` : '') : tr('日付なし'));
export function days(pages, ok = can) { const m = new Map(); pages.forEach((p, i) => { for (const a of p.annots) if (ok(a)) { const k = a.t ? dayOf(a.t) : 0; if (!m.has(k)) m.set(k, { k, t: a.t || 0, l: [] }); m.get(k).l.push({ a, p, i }); } }); return [...m.values()].sort((a, b) => b.k - a.k); } // 新しい日から。日付なしは最後
// o: { from, to: ミリ秒かnull, none: 日付なしだけ, cs: Set(空=すべて), page: ページidかnull }
export const pick = (pages, o) => pages.filter((p) => !o.page || p.id === o.page).flatMap((p) => p.annots.filter((a) => can(a) && (o.none ? !a.t : (o.from == null && o.to == null) || (a.t && a.t >= (o.from ?? -Infinity) && a.t <= (o.to ?? Infinity))) && (!o.cs?.size || o.cs.has(colorOf(a)))).map((a) => ({ a, p })));
export function recolor(m, l, c) { const L = l.filter(({ a }) => colorOf(a) !== low(c)); if (L.length) m.mapAnnots(new Set(L.map(({ a }) => a.id)), (a) => ({ ...a, color: c, ...(a.fill && low(a.fill) === low(a.color) ? { fill: c } : {}) })); return L.length; }
export async function recolorDialog(ui, day) { // day: { t } 最初に選んでおく日
  const { el } = ui.kit, m = ui.m, D = days(m.pages), names = Object.fromEntries(ui.COLORS.map(([c, n]) => [c, n])); if (!D.length) return ui.toast('色を変えられる書き込みがありません');
  const first = day ? D.find((x) => x.k === (day.t ? dayOf(day.t) : 0)) : D.find((x) => x.k === dayOf(Date.now())), o = { from: null, to: null, none: false, cs: new Set(), page: null }; let nc = '';
  const useDay = (x) => { o.none = !!x && !x.t; o.from = x?.t ? day0(x.t) : null; o.to = x?.t ? day1(x.t) : null; }, isDay = (x) => (x.t ? o.from === day0(x.t) && o.to === day1(x.t) : o.none); useDay(first);
  const chip = (on, f, ...c) => el('button', { type: 'button', className: on ? 'on' : '', 'aria-pressed': String(!!on), onclick: () => { f(); draw(); } }, ...c), sw = (c) => el('i', { className: 'swc', style: `background:${c}` }), loc = (t) => { const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const cd = el('div', { className: 'chips' }), cc = el('div', { className: 'chips' }), cp = el('div', { className: 'chips' }), cn = el('div', { className: 'chips' }), sum = el('p', { className: 'rs', role: 'status' });
  const time = (k, l) => { const i = el('input', { type: 'datetime-local', className: 'field', 'aria-label': l, onchange: () => { const v = i.value ? new Date(i.value).getTime() : NaN; o.none = false; o[k] = Number.isFinite(v) ? v + (k === 'to' ? 59999 : 0) : null; draw(); } }); return i; }, fI = time('from', 'いつから'), tI = time('to', 'いつまで');
  const custom = el('input', { type: 'color', value: '#e02020', 'aria-label': 'ほかの色', title: 'ほかの色', oninput: () => { nc = custom.value; draw(); } }), ms = ui.set.means.l.filter((x) => x.t), pal = [...ms.map((x) => [low(x.c), raw(meanOf(ui.set, x.t).split('\n')[0])]), ...ui.COLORS.filter(([c]) => c !== '#ffffff' && !ms.some((x) => low(x.c) === c))], cur = m.pages[ui.v.current()];
  const hit = () => pick(m.pages, o), left = () => hit().filter(({ a }) => colorOf(a) !== nc);
  const draw = () => {
    cd.replaceChildren(chip(!o.none && o.from == null && o.to == null, () => useDay(null), 'すべての日'), ...D.map((x) => chip(isDay(x), () => useDay(x), raw(`${dayName(x.t)}  ${x.l.length}`))));
    fI.value = o.from == null ? '' : loc(o.from); tI.value = o.to == null ? '' : loc(o.to);
    const n = new Map(); for (const { a } of pick(m.pages, { ...o, cs: null })) n.set(colorOf(a), (n.get(colorOf(a)) || 0) + 1); for (const c of o.cs) if (!n.has(c)) o.cs.delete(c);
    cc.replaceChildren(chip(!o.cs.size, () => o.cs.clear(), 'すべての色'), ...[...n].sort((a, b) => b[1] - a[1]).map(([c, k]) => chip(o.cs.has(c), () => (o.cs.has(c) ? o.cs.delete(c) : o.cs.add(c)), sw(c), raw(`${colorName(c, names)} ${k}`))));
    cp.replaceChildren(chip(!o.page, () => { o.page = null; }, '全ページ'), chip(!!o.page, () => { o.page = cur.id; }, '今のページだけ'));
    cn.replaceChildren(...pal.map(([c, t]) => chip(nc === c, () => { nc = c; }, sw(c), t)), el('label', { className: 'cx' + (nc && !pal.some(([c]) => c === nc) ? ' on' : '') }, custom, 'ほかの色'));
    const L = nc ? left() : hit(), b = sum.closest('dialog')?.querySelector('.bt .primary'); sum.textContent = o.from != null && o.to != null && o.from > o.to ? tr('「いつから」が「いつまで」より後になっています') : !hit().length ? tr('当てはまる書き込みがありません') : !nc ? tr(`${L.length}件が当てはまります。新しい色を選んでください`) : L.length ? tr(`${L.length}件(${new Set(L.map(({ p }) => p.id)).size}ページ)の色を変えます`) : tr('もう全部この色です'); if (b) b.disabled = !nc || !L.length;
  };
  draw(); const r = ui.dialog('色をまとめて変える', [el('div', { className: 'rc' }, el('h3', {}, '1. いつ書いた分'), cd, el('div', { className: 'rt' }, el('label', {}, el('small', {}, 'いつから'), fI), el('label', {}, el('small', {}, 'いつまで'), tI)), el('h3', {}, '2. 今の色'), cc, el('h3', {}, '3. ページ'), cp, el('h3', {}, '4. 新しい色'), cn), sum, ...(m.doc.foreign ? [el('p', { className: 'hint' }, 'ほかのソフトの書き込みは変わりません。先に「ほかのアプリの書き込みを直せるようにする」を使ってください。')] : [])], [['やめる', null], ['色を変える', 'ok', 'primary']]); draw();
  if (await r !== 'ok') return; const k = recolor(m, hit(), nc); if (k) ui.toast(`${k}件の色を変えました`, '元に戻す', () => ui.app.undo());
}
