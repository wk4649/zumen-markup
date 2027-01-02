// ホームの下の案内「データを消さないために」「容量を増やさないために」。中身は使い方(help.js)の同じ項目を出すので、文が食い違わない
import { HELP } from './help.js';
import { fig } from './figs.js';
import { icon } from './icons.js';
import { tr, raw, pick } from './i18n.js';
import { roomText } from './room.js';
const cut = (t) => { const i = t.indexOf('を') + 1; return [raw(t.slice(0, i)), document.createElement('wbr'), raw(t.slice(i))]; }; // 狭い画面では「データを」で折り返す
const K = [['keep', 'shield', 'データを消さないために', '区切りごとに「保存」を押して、PDFで残す'], ['room', 'box', '容量を増やさないために', '使い終わった図面を、ごみ箱で消す']], $ = (s) => document.querySelector(s);
export class Tips {
  constructor(app) { this.app = app; this.on = null; this.B = []; $('#foot').onkeydown = (e) => { if (e.key === 'Escape' && this.on) { e.stopPropagation(); this.shut(); } }; }
  draw() { // 言葉を替えたときも呼ぶ
    const { el } = this.app.ui.kit; this.B = K.map(([k, i, t, s]) => el('button', { type: 'button', 'aria-controls': 'tipp', onclick: () => { this.on = this.on === k ? null : k; this.show(); } }, el('i', { html: icon(i) }), el('span', {}, el('b', {}, ...cut(tr(t))), el('small', {}, s)))); $('#tips').replaceChildren(...this.B); this.show();
  }
  shut(quiet) { const i = K.findIndex((k) => k[0] === this.on); if (i < 0) return; this.on = null; this.show(); if (!quiet) this.B[i].focus(); }
  show() {
    const { el } = this.app.ui.kit, P = $('#tipp'), H = this.on && HELP.find((h) => h.id === this.on); this.B.forEach((b, i) => b.setAttribute('aria-expanded', String(K[i][0] === this.on))); P.hidden = !H; if (!H) return P.replaceChildren();
    P.setAttribute('aria-label', pick(...H.t)); P.replaceChildren(el('div', { className: 'tph' }, el('div', {}, this.on === 'room' ? el('b', { className: 'tpu' }) : null, el('p', {}, raw(pick(...H.p)))), el('button', { type: 'button', onclick: () => this.shut() }, '閉じる')), el('ol', {}, H.l.map((r) => el('li', {}, el('div', { html: fig(r[4]) }), el('div', {}, el('b', {}, raw(pick(r[0], r[2]))), el('p', {}, raw(pick(r[1], r[3])))))))); P.scrollTop = 0; this.size();
  }
  size() { const b = $('#tipp .tpu'), t = roomText(); if (b) { b.hidden = !t; b.replaceChildren(...(t || []).map((x) => this.app.ui.kit.el('span', {}, raw(x)))); } }
}
