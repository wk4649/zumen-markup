// 更新履歴: ホームのお知らせの箱と、「お使いの版から最新まで」のまとめ。
// 新しい版が出ているかは、アプリと同じ場所の news.json(make_sw.py が作る)を読むだけで確かめる。こちらから送る物はない
import { NEWS } from './help.js';
import { fig } from './figs.js';
import { icon } from './icons.js';
import { raw, pick, locale } from './i18n.js';
import { renew } from './renew.js';
const now = NEWS[0].v, KIND = [['新機能', 'k0'], ['改善', 'k1'], ['直し', 'k2']], num = (v) => String(v).split('.').reduce((a, b) => a * 1000 + +b, 0), $ = (s) => document.querySelector(s);
export const newer = (a, b) => num(a) > num(b);
export const head = (t) => t.replace(/”:\s/, '”. ').split(/。|\.\s/)[0]; // 見出し: 最初の1文(ベトナム語は「名前」: の前まで)
export const kind = (ja) => { const h = head(ja); return /直しました$/.test(h) ? 2 : /を追加|追加しました|」(ボタン)?を付けました/.test(h) ? 0 : 1; }; // 新機能・改善・直し
const ver = (v) => typeof v === 'string' && /^\d{1,3}(\.\d{1,4})+$/.test(v), good = (n) => ver(n?.v) && /^\d{4}-\d\d-\d\d$/.test(n.d) && [n.ja, n.vi].every((l) => Array.isArray(l) && l.length && l.every((t) => typeof t === 'string')) && n.ja.length === n.vi.length;
const items = (L) => L.flatMap((n) => pick(n.ja, n.vi).map((t, i) => ({ n, i, t, k: kind(n.ja[i]) })));
export class Updates {
  // set.upd: { from: 前に使っていた版, ok: 読み終えた版 }。更新を読まないうちに次の版が出ても、from は動かさない
  constructor(app, saved) {
    this.app = app; this.next = null; this.at = 0; this.from = null; // next: まだ入れていない新しい版(null は確かめていない)
    const s = app.set, was = !saved ? now : ver(s.seen) ? s.seen : NEWS.at(-1).v; if (!ver(s.upd?.from) || !ver(s.upd?.ok)) s.upd = { from: was, ok: was }; const u = s.upd; this.moved = s.seen !== now; if (!this.moved) return;
    if (newer(was, now)) u.from = u.ok = now; else if (!newer(was, u.ok)) u.from = was; s.seen = now;
  }
  get unread() { return newer(now, this.app.set.upd.ok); }
  start() { const s = this.app.set.upd, nx = this.next?.[0], v = !this.unread && nx ? now : s.from; return newer(nx?.v || now, v) ? (NEWS.find((n) => !newer(n.v, v)) || NEWS.at(-1)).v : NEWS[1].v; } // まとめの始まりの版
  since(v) { return [...(this.next || []), ...NEWS].filter((n) => newer(n.v, v)); }
  open() { this.from = null; return this.app.ui.guide('news'); }
  async check(force) { // ホームを開いたときなどに、30分に1回まで
    if (!force && Date.now() - this.at < 18e5) return; this.at = Date.now();
    try { const r = await fetch('news.json', { cache: 'no-store', signal: AbortSignal.timeout?.(8000) }); if (!r.ok) throw 0; const l = await r.json(); this.next = l.filter((n) => good(n) && newer(n.v, now)).sort((a, b) => num(b.v) - num(a.v)); } catch { this.at -= 174e4; return; } // つながらないときは、1分たてばもう一度
    this.draw();
  }
  draw() { // ホームの箱
    const B = $('#upd'), { el } = this.app.ui.kit, nx = this.next || [], L = this.unread || nx.length ? this.since(this.start()) : [NEWS[0]], it = items(L), hot = this.unread || nx.length > 0, top = L[0].v, bt = (t, f, c = '') => el('button', { type: 'button', className: c, onclick: f }, t);
    const show = it.map((x, i) => ({ ...x, i })).sort((a, b) => a.k - b.k || a.i - b.i).slice(0, 3), sub = nx.length ? `お使いの版 ${now} → 新しい版 ${top}(${L.length}回の更新)` : this.unread ? `版 ${this.start()} → ${now}(${L.length}回の更新)` : this.next ? `お使いの版 ${now} は最新です` : `お使いの版 ${now}`;
    B.className = hot ? 'hot' : ''; B.replaceChildren(el('i', { html: icon('bell') }), el('div', { className: 'ut' }, el('h2', { id: 'updh' }, '更新履歴', hot ? el('em', {}, nx.length ? '新しい版が出ています' : `新着 ${it.length}件`) : null), el('p', {}, sub)),
      el('ul', {}, show.map((x) => el('li', {}, el('b', { className: KIND[x.k][1] }, KIND[x.k][0]), el('span', {}, raw(head(x.t))))), it.length > show.length ? el('li', { className: 'mo' }, `ほか${it.length - show.length}件`) : null),
      el('div', { className: 'ub' }, ...(nx.length ? [bt('更新する', () => renew(this.app), 'primary'), bt('変わる所を見る', () => this.open())] : [bt(hot ? 'まとめて見る' : '履歴を見る', () => this.open(), hot ? 'primary' : '')])));
  }
  view(again, go) { // 「更新履歴」のタブ。again: 描き直す, go: その場所へ送る
    const { el } = this.app.ui.kit, s = this.app.set.upd, nx = this.next || []; if (this.from == null || (this.from && !this.since(this.from).length)) this.from = this.start(); const from = this.from, L = from ? this.since(from) : [...nx, ...NEWS], it = items(L), top = L[0].v, at = {}, day = (d) => raw(new Date(d + 'T00:00').toLocaleDateString(locale()));
    if (newer(top, s.ok)) { s.ok = top; this.app.saveSet(); this.draw(); } // ここを開いたら、読んだことにする
    const name = (v) => (v === now ? `版 ${v}(今の版)` : v === s.from ? `版 ${v}(前回の版)` : `版 ${v}`), sel = el('select', { className: 'field', 'aria-label': 'どの版からの更新を見るか', onchange: () => { this.from = sel.value; again(); } }, [...(nx.length ? NEWS : NEWS.slice(1)).map((n) => el('option', { value: n.v, selected: n.v === from }, name(n.v))), el('option', { value: '', selected: !from }, 'いちばん初めの版')]);
    const title = (n) => [`版 ${n.v}`, el('small', {}, day(n.d)), n.v === top ? el('em', {}, '最新') : null, nx.length && n.v === now ? el('em', { className: 'umy' }, 'お使いの版') : null], tag = (k) => el('b', { className: 'ukt ' + KIND[k][1] }, KIND[k][0]), cnt = [0, 1, 2].map((k) => [k, it.filter((x) => x.k === k).length]).filter(([, c]) => c);
    const sum = el('div', { className: 'ups' }, el('div', { className: 'upr' }, pick(null, 'Từ'), sel, el('span', {}, `から、最新の版 ${top} まで`)), el('p', { className: 'upc' }, el('strong', {}, `${L.length}回の更新・${it.length}件`), ...cnt.map(([k, c]) => el('span', {}, tag(k), raw(c)))),
      nx.length ? el('div', { className: 'upx' }, el('span', {}, nx.length > 1 ? `版 ${nx.at(-1).v}〜${top} は、まだ入っていません。更新すると使えます` : `版 ${top} は、まだ入っていません。更新すると使えます`), el('button', { type: 'button', className: 'primary', onclick: (e) => { e.target.closest('dialog').querySelector('.bt button').click(); renew(this.app); } }, '更新する')) : null);
    const list = L.length > 1 ? [el('div', { className: 'upl' }, L.map((n) => [el('h4', {}, title(n)), ...pick(n.ja, n.vi).map((t, i) => el('button', { type: 'button', onclick: () => go(at[n.v + '-' + i]) }, tag(kind(n.ja[i])), el('span', {}, raw(head(t)))))]).flat()), el('h3', { className: 'uph' }, 'くわしい説明(絵つき)')] : [];
    const card = (n, t, i) => (at[n.v + '-' + i] = el('div', { className: 'gc' }, n.f ? el('div', { html: fig(n.f[i]) }) : null, el('p', {}, raw(t)))); return [sum, ...list, ...L.map((n) => el('section', { className: 'gn' }, el('h3', {}, title(n)), el('div', { className: 'gg' }, pick(n.ja, n.vi).map((t, i) => card(n, t, i)))))];
  }
}
