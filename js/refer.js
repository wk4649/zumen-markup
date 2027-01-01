// 図面を参照: 図面の文字・線・円を押すと、大きさ・長さ・色などを表示する。同じ設定で書いたり、2つの間隔を測ったりできる
import * as G from './geom.js';
import * as S from './shapes.js';
import { readPage, check } from './inspect.js';
import { pageMatrix } from './model.js';
import { raw, tr } from './i18n.js';
const PT = 25.4 / 72, $ = (s) => document.querySelector(s), f = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('en-US', { maximumFractionDigits: d }), mm = (pt) => f(pt * PT, 2) + ' mm', real = (v) => f(v, v < 100 ? 1 : 0) + ' mm';
const dir = (s) => { const l = G.dist(s.a, s.b) || 1; return [(s.b[0] - s.a[0]) / l, (s.b[1] - s.a[1]) / l]; };
export function chain(R, s, dashed) { // 同じ直線上でつながる線(破線の切れ目も)をまとめた範囲
  const u = dir(s), at = (p) => [(p[0] - s.a[0]) * u[0] + (p[1] - s.a[1]) * u[1], (p[1] - s.a[1]) * u[0] - (p[0] - s.a[0]) * u[1]], L = []; for (const q of R.segs) { if (q.c !== s.c || Math.abs((q.w || 0) - (s.w || 0)) > .05) continue; const a = at(q.a); if (Math.abs(a[1]) > .2) continue; const b = at(q.b); if (Math.abs(b[1]) > .2) continue; L.push([Math.min(a[0], b[0]), Math.max(a[0], b[0])]); }
  L.sort((a, b) => a[0] - b[0]); const M = []; for (const x of L) { const m = M.at(-1); if (m && x[0] - m[1] < .12) m[1] = Math.max(m[1], x[1]); else M.push([...x]); } let i = M.findIndex((x) => x[0] <= .1 && x[1] >= s.l - .1), n = 1; if (i < 0) return { a: s.a, b: s.b, l: s.l, n: 1 }; let [lo, hi] = M[i], j = i;
  if (dashed) { const gap = (k) => (M[k] && M[k + 1] ? M[k + 1][0] - M[k][1] : 99), g0 = Math.min(gap(i - 1), gap(i)), ok = (k) => gap(k) < 7 && gap(k) < g0 * 2.2 + .3; while (ok(j)) { j++; n++; } while (i > 0 && ok(i - 1)) { i--; n++; } lo = M[i][0]; hi = M[j][1]; }
  const P = (t) => [s.a[0] + u[0] * t, s.a[1] + u[1] * t]; return { a: P(lo), b: P(hi), l: hi - lo, n };
}
export function gapOf(x, y) { // 2つの要素の間隔 → { l, a, b, k }
  const c = (o) => o.k === 'round', n = (p, s) => { const u = dir(s), t = (p[0] - s.a[0]) * u[0] + (p[1] - s.a[1]) * u[1]; return [s.a[0] + u[0] * t, s.a[1] + u[1] * t]; };
  if (c(x) && c(y)) return { k: 'cc', a: x.o, b: y.o, l: G.dist(x.o, y.o) }; if (c(x) || c(y)) { const o = c(x) ? x : y, s = c(x) ? y : x, q = n(o.o, s); return { k: 'cl', a: o.o, b: q, l: G.dist(o.o, q) }; }
  const u = dir(x), v = dir(y), sin = Math.abs(u[0] * v[1] - u[1] * v[0]); if (sin < .01) { const m = G.mid(y.a, y.b), q = n(m, x); return { k: 'll', a: q, b: m, l: G.dist(m, q) }; } const w = Math.asin(Math.min(1, sin)) * 180 / Math.PI; return { k: 'an', deg: w };
}
const hex = (c) => { if (typeof c !== 'string') return null; if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase(); const m = c.match(/\d+/g); return m?.length >= 3 ? '#' + m.slice(0, 3).map((v) => (+v).toString(16).padStart(2, '0')).join('') : null; };

export class Refer {
  constructor(app) { this.app = app; this.pages = new Map(); this.first = null; }
  used(t) { if (t === 'refer') { if (!this.hint) { this.hint = true; this.app.ui.toast('図面の文字・線・円を押すと、大きさや長さが出ます'); } const p = this.app.m.pages?.[this.app.v.current()]; if (p?.src) this.read(p).catch(() => {}); } else this.close(); }
  close() { this.now = this.first = null; const b = $('#refbox'); if (b) { b.hidden = true; b.replaceChildren(); } }
  async read(p) { // ページの線と文字(直近3ページだけ残す)
    const k = p.src + '/' + p.idx; let r = this.pages.get(k); if (r) { this.pages.delete(k); this.pages.set(k, r); return r; }
    r = (async () => { const pg = await this.app.v.docs[p.src].getPage(p.idx + 1), R = await readPage(pg, G.inv(pageMatrix(p)), p.w, p.h), d = check(R, { line: 0, text: 0, out: 0, dim: 1, debug: 1 }); R.D = d.D || []; R.Q = d.Q; R.okL = d.okL || []; return R; })(); this.pages.set(k, r); r.catch(() => this.pages.delete(k)); while (this.pages.size > 3) this.pages.delete(this.pages.keys().next().value); return r;
  }
  scaleAt(p, R, q) { // 縮尺: 設定してあればそれ、なければ近くの寸法から
    if (p.mmpp) return { s: p.mmpp / PT, set: true }; const Q = R?.Q; if (!Q?.S?.length) return null; const L = []; R.D.forEach((d, i) => { const k = Q.S.find((z) => Q.pairs[i].some((w) => Q.tol(i, w, z.s))); if (k && R.okL[i]) L.push([G.dist(d.A, q), k.s]); }); L.sort((a, b) => a[0] - b[0]); const c = new Map(); L.slice(0, 5).forEach(([, s], i) => c.set(s, (c.get(s) || 0) + 1 - i * .01)); const b = [...c].sort((x, y) => y[1] - x[1])[0]; return { s: b ? b[0] : Q.S[0].s };
  }
  find(R, q, t) { // 押した所の要素: 文字 → 円 → 線
    const T = R.texts.filter((x) => { const d = [q[0] - x.o[0], q[1] - x.o[1]], a = d[0] * x.u[0] + d[1] * x.u[1], b = d[0] * x.v[0] + d[1] * x.v[1], e = Math.min(t, x.h * .35); return a > x.b[0] - e && a < x.b[2] + e && b > x.b[1] - e && b < x.b[3] + e; }).sort((a, b) => a.h * a.w - b.h * b.w)[0];
    let bd = t, best = null; for (const r of R.rounds) { if (Math.abs(G.dist(q, r.o) - r.r) > t) continue; const d = Math.min(...r.pts.slice(1).map((p, i) => G.segDist(q, r.pts[i], p))); if (d < bd) { bd = d; best = { k: 'round', ...r }; } } for (const s of R.segs) { const d = G.segDist(q, s.a, s.b); if (d < bd - .02) { bd = d; best = { k: 'line', ...s }; } } // 円の上では円を優先
    if (best?.k !== 'round') { const r = R.rounds.find((x) => Math.abs(G.dist(q, x.o) - x.r) < bd + .15 && best && x.n === best.n); if (r) best = { k: 'round', ...r }; } if (this.first) return best || null; if (T && !(best && bd < t * .12 && !T.s.trim())) return { k: 'text', t: T }; return best;
  }
  async at(s) {
    const { v, t, ui } = this.app, p = v.pageAt(...s); if (!p) return this.close(); const q = v.toPage(p, ...s), h = t.hitAt(s, 6); if (h && !this.first) { this.now = { p, k: 'own', a: h.a, q, y: s[1] }; return this.show(); }
    if (!p.src) return ui.toast('ここには参照できるものがありません'); let R; const slow = setTimeout(() => ui.busy('図面を読み取っています'), 250); try { R = await this.read(p); } catch (e) { console.error(e); return ui.toast('図面を読み取れませんでした'); } finally { clearTimeout(slow); ui.busy(''); } if (t.tool !== 'refer') return;
    const e = this.find(R, q, 9 / v.v.z); if (!e) { if (R.texts.length < 3 && R.images > .4) return ui.toast('スキャンした図面は、文字や線を参照できません'); return ui.toast('文字か線の上を押してください。拡大すると選びやすくなります'); }
    if (this.first) { if (this.first.p.id !== p.id) return ui.toast('同じページの中で選んでください'); const g = gapOf(this.first.e, e); this.now = { p, R, k: 'gap', g, q, y: s[1], e1: this.first.e, e2: e }; this.first = null; return this.show(); }
    this.now = { p, R, e, k: e.k, q, y: s[1] }; this.show();
  }
  rows() { // 表示する内容 → [見出し, [項目, 値, 大きく, 色]...]
    const N = this.now, { R, e, k } = N, p = this.app.m.page(N.p.id) || N.p, sc = k === 'own' ? (p.mmpp ? { s: p.mmpp / PT, set: true } : null) : this.scaleAt(p, R, N.q), L = [], len = (l, name) => { if (sc) { L.push([name, real(l * PT * sc.s), 1]); L.push(['紙の上', mm(l)]); } else L.push([name + '(紙の上)', mm(l), 1]); }, color = (c) => { const h = hex(c); if (h) L.push(['色', h, 0, h]); }, ang = (u) => { const m = this.app.v.mat(p), x = m[0] * u[0] + m[2] * u[1], y = m[1] * u[0] + m[3] * u[1]; let a = -Math.atan2(y, x) * 180 / Math.PI; a = ((a % 180) + 180) % 180; if (a > 179.95) a = 0; L.push(['角度', a < .05 ? tr('水平') : Math.abs(a - 90) < .05 ? tr('垂直') : f(a, 1) + '°']); };
    const paper = [p.w, p.h].map((x) => x * PT).sort((a, b) => a - b), a3 = Math.abs(paper[0] - 297) < 4 && Math.abs(paper[1] - 420) < 5, std = sc && a3 ? [5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 80, 100, 150, 200].find((z) => Math.abs(sc.s / 2 / z - 1) < .05) : 0, big = std ? sc.s / std : 2; let title = '';
    if (k === 'text') { const t = e.t, n = [...t.s].reduce((m, c) => m + (/^[ -~｡-ﾟ]$/.test(c) ? 1 : 2), 0); title = '文字'; L.push(['内容', t.s]); L.push(['文字の高さ', mm(t.h), 1]); if (a3) L.push(['A1の図面なら', mm(t.h * big)]); L.push(['半角1文字の幅', mm(t.w / n)]); L.push(['文字列の長さ', mm(t.w)]); ang(t.u); color(t.fc); const F = (t.fn || '').replace(/^[A-Z]{6}\+/, '').slice(0, 40); if (F) L.push(['書体', F]);
      const i = R.D.findIndex((d) => d.t === t), w = i >= 0 && (R.Q.S.map((z) => R.Q.pairs[i].find((x) => R.Q.tol(i, x, z.s))).find(Boolean) || R.Q.base[i]); if (w && sc) { const got = (w[1] - w[0]) * PT * sc.s, d = R.D[i]; title = '寸法'; L.splice(1, 0, ['図で測った長さ', real(got), 1]); N.line = [d.t.at(w[0], d.y), d.t.at(w[1], d.y)]; const x = got - d.val; if (Math.abs(x) > Math.max(1, d.val * .015, .2 * PT * sc.s)) L.splice(2, 0, ['数字との差', (x > 0 ? '+' : '') + real(x)]); } }
    else if (k === 'line') { title = '線'; const one = chain(R, e), all = chain(R, e, true); N.c = all.n > 2 ? all : one; len(N.c.l, all.n > 2 ? '破線の全長' : '長さ'); ang(dir(e)); L.push(['線の太さ', mm(e.w)]); L.push(['線の種類', tr(e.d ? '破線・鎖線' : all.n > 2 ? '切れ目のある線' : '実線')]); color(e.c); }
    else if (k === 'round') { title = e.full ? '円' : '円弧'; len(e.r * 2, '直径'); L.push(['半径', sc ? real(e.r * PT * sc.s) : mm(e.r)]); L.push(['線の太さ', mm(e.w)]); color(e.pc); }
    else if (k === 'gap') { const g = N.g; title = '2つの間隔'; if (g.k === 'an') L.push(['2本の角度', f(g.deg, 1) + '°', 1]); else { len(g.l, { cc: '中心どうし', cl: '中心から線まで', ll: '線と線の間' }[g.k]); } }
    else { const a = N.a; title = '書き込み'; L.push(['種類', tr(a.type === 'ink' ? 'ペン' : S.LABEL[a.type] || '図形')]); if (a.text) L.push(['内容', a.text.slice(0, 80)]); if (a.size && a.type !== 'audio') L.push(['文字の高さ', mm(a.size), 1]); if (a.width && !['text', 'note', 'stamp'].includes(a.type)) L.push(['線の太さ', mm(a.width)]); if (a.type === 'line') len(G.dist(...a.pts), '長さ'); if (a.type === 'measure') L.push(['値', S.measureText(a, p.mmpp), 1]); color(a.color); }
    if (sc && k !== 'text') L.push(['縮尺', '1/' + f(sc.s, 1) + tr(sc.set ? '(設定した縮尺)' : '(図の寸法から自動)')]); if (sc && std && k !== 'text') L.push(['A1の図面なら', '1/' + std]); return { title, L, sc };
  }
  show() {
    const N = this.now, { ui, set } = this.app, { el } = ui.kit, box = $('#refbox'), { title, L, sc } = this.rows(), B = [], e = N.e, b = (t, fn, cls = '') => B.push(el('button', { type: 'button', className: cls, onclick: fn }, t)), use = (t, o) => () => { ui.toBase(t); Object.assign(set.styles[t], o); this.app.saveSet(); this.app.pick(t); ui.toast(t === 'text' ? '同じ設定で文字を書けます' : '同じ太さと色で線を引けます'); };
    if (N.k === 'text') { const c = hex(e.t.fc) || '#111111'; b('この大きさで書く', use('text', { size: Math.round(e.t.h * 10) / 10 })); b('大きさと色で書く', use('text', { size: Math.round(e.t.h * 10) / 10, color: c })); b('文字をコピー', async () => { try { await navigator.clipboard.writeText(e.t.s); ui.toast('コピーしました'); } catch { ui.toast('コピーできませんでした'); } }); }
    if (N.k === 'line' || N.k === 'round') { b('もう1つ選んで間隔を測る', () => { this.first = { p: N.p, e }; this.show(); }, this.first ? 'on' : ''); b('この線の設定で書く', use('line', { width: Math.max(.3, Math.round(e.w * 10) / 10), color: hex(e.c || e.pc) || '#111111' })); }
    if (sc && !sc.set && N.k !== 'text') b('この縮尺を計測に使う', () => { this.app.setScale(N.p, sc.s * PT, false); this.show(); });
    const x = Object.assign(el('button', { type: 'button', 'aria-label': '閉じる', onclick: () => { this.close(); this.app.t.overlay(); } }), { textContent: '×' }); box.replaceChildren(el('h3', {}, el('span', {}, title), x), el('dl', {}, ...L.flatMap(([k, v, big, c]) => [el('dt', {}, k), el('dd', { className: big ? 'big' : '' }, ...(c ? [el('i', { style: `background:${c}` })] : []), raw(v))])), ...(this.first ? [el('p', {}, '続けて、もう1つの線か円を押してください')] : []), ...(!sc && N.k !== 'text' && N.k !== 'own' ? [el('p', {}, 'このページの縮尺が分からないため、紙の上の長さです。縮尺を設定すると実際の寸法が出ます')] : []), ...(B.length ? [el('div', { className: 'chips' }, ...B)] : []));
    box.hidden = false; box.classList.remove('low'); box.classList.toggle('low', N.y < box.offsetHeight + 24); this.app.t.overlay();
  }
  paint(c) { // 選んだものを図面の上で強調
    const N = this.now, v = this.app.v; if (!N || !v.rectOf(N.p.id)?.on) return; const M = v.mat(N.p), path = (l, close) => { c.beginPath(); l.map((q) => G.apply(M, q)).forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q))); if (close) c.closePath(); c.stroke(); }, one = (e, l) => { if (e.k === 'round') { path(e.pts); const o = G.apply(M, e.o); c.beginPath(); c.moveTo(o[0] - 6, o[1]); c.lineTo(o[0] + 6, o[1]); c.moveTo(o[0], o[1] - 6); c.lineTo(o[0], o[1] + 6); c.stroke(); } else path([l?.a || e.a, l?.b || e.b]); };
    c.save(); c.lineCap = 'round'; c.strokeStyle = 'rgba(255,120,0,.75)'; c.lineWidth = 5; if (N.k === 'text') { c.lineWidth = 2; path(N.e.t.q, true); if (N.line) { c.lineWidth = 5; path(N.line); } } else if (N.k === 'line') one(N.e, N.c); else if (N.k === 'round') one(N.e); else if (N.k === 'gap') { one(N.e1); one(N.e2); if (N.g.a) { c.strokeStyle = '#0a9a3a'; c.lineWidth = 3; path([N.g.a, N.g.b]); } } c.restore();
  }
}
