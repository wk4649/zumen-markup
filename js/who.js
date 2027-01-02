// だれが使っているか。入口で名前を選ぶと、書き込みと保存したPDFに残る。ホームと設定からも変えられる
// 一覧(names.js)は呼び名だけで、入口の鍵がないと読めない。1人分は [呼び名, ベトナム語の呼び名]
import { NM } from './names.js';
import { el } from './ui.js';
import { icon } from './icons.js';
import { show } from './extra.js';
import { tr, raw, lang, use } from './i18n.js';
const $ = (s) => document.querySelector(s), W = 'zumen-who', bin = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const clean = (s) => String(s ?? '').replace(/[\\/:*?"<>|→、,()（）\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
export async function people(t) { // t: 入口の鍵。開けないときは空(名前は手で入れてもらう)
  try {
    const k = await crypto.subtle.importKey('raw', bin(t), 'HKDF', false, ['deriveKey']), a = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: new TextEncoder().encode('names') }, k, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bin(NM.i) }, a, bin(NM.d)))).filter((x) => Array.isArray(x) && x[0] && x.every((v) => typeof v === 'string'));
  } catch (e) { console.warn('名前の一覧が開けません', e); return []; }
}
const face = ([a, b]) => (lang() === 'vi' && b ? [b, a] : [a, b]); // 大きく出す方・小さく添える方
export const nameOf = (app, n) => { const p = app.people.find((x) => x[0] === n); return p ? face(p)[0] : n || ''; };
export const nameGrid = (L, on, pick) => el('div', { className: 'ppl', role: 'group', 'aria-label': '名前' }, ...L.map((p) => { const [a, b] = face(p), y = on(p[0]); return el('button', { type: 'button', 'data-n': p[0], className: y ? 'on' : '', 'aria-pressed': String(y), onclick: () => pick(p[0]) }, el('b', {}, raw(a)), b ? el('small', {}, raw(b)) : null); }));
export function other(label, done) { // 一覧にない人: 押すと入力欄になる
  const i = el('input', { className: 'field', maxLength: 20, placeholder: '名前', 'aria-label': '名前', enterKeyHint: 'done' }), ok = () => { const n = clean(i.value); if (n) done(n); else i.focus(); }, box = el('div', { className: 'pot' });
  i.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); ok(); } }; box.append(el('button', { type: 'button', onclick: () => { box.replaceChildren(i, el('button', { type: 'button', onclick: ok }, label)); i.focus(); } }, '一覧にない人')); return box;
}
const NOTE = '書き込みと、保存したPDFに、この名前が残ります。';
export async function enter(app, g, setLang) { // 入口: パスワードのあとに名前を選ぶ。入力を省いている端末は、名前も覚えておく
  app.people = await people(g.t); let n = clean(g.get(W));
  if (!n) n = await new Promise((ok) => {
    const L = $('#lock'), draw = () => {
      const f = el('form', { className: 'wf', onsubmit: (e) => e.preventDefault() }, el('h1', {}, '名前を選んでください'), el('p', { className: 'hint' }, NOTE), nameGrid(app.people, (x) => x === app.set.author, ok), other('この名前で入る', ok), el('div', { className: 'chips lang' }, ...[['ja', '日本語'], ['vi', 'Tiếng Việt']].map(([k, l]) => el('button', { type: 'button', lang: k, className: lang() === k ? 'on' : '', onclick: () => { use(k); setLang(k); draw(); } }, raw(l)))));
      L.replaceChildren(f); document.title = tr('TF steelmark'); if (!app.people.length) f.querySelector('.pot button').click(); L.scrollTop = 0;
    }; draw(); document.documentElement.dataset.lock = 2;
  });
  g.set(W, n); app.keepWho = (x) => g.set(W, x); if (app.set.author !== n) { app.set.author = n; app.saveSet(); }
}
export function setWho(app, n) { app.set.author = n; app.m.who = n; app.keepWho?.(n); app.saveSet(); paint(app); show(app); }
export function paint(app, after) { for (const b of document.querySelectorAll('.who')) { b.innerHTML = icon('person') + '<span></span><small></small>'; b.children[1].textContent = nameOf(app, app.set.author) || tr('名前'); b.children[2].textContent = tr('変える'); b.onclick = () => change(app).then((y) => y && after?.()); } }
export async function change(app) { // 名前を変える。次に書く分から、新しい名前になる
  let n = ''; const { ui } = app, B = el('div', { className: 'pbx' }), pick = (x) => { n = x; B.closest('dialog').querySelector('.bt button').click(); }; B.append(nameGrid(app.people, (x) => x === app.set.author, pick), other('この名前にする', pick)); const p = ui.dialog('名前を変える', [el('p', {}, '次に書く分から、選んだ名前が残ります。前に書いた分の名前は変わりません。'), B], [['やめる', null]]); if (app.people.length) (B.querySelector('.on') || B.querySelector('button')).focus(); else B.querySelector('.pot button').click(); await p; if (!n || n === app.set.author) return false; setWho(app, n); if (app.m.doc) app.ui.status(); return true;
}
