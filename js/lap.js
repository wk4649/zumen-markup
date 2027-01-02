// 重ね見: 写した範囲を、ほかの図面の上に色を付けて重ね、違う所を色で見せる
//   ① 重ねる方を囲んで写す → ② その中の基準の位置を押す → ③ 重ねる図面で、同じ位置を押す
// 図面や書き込みには手を加えない。「終わる」まで、ほかのツール(赤ペンなど)に替えても重ねたまま
import * as G from './geom.js';
import * as S from './shapes.js';
import * as DB from './store.js';
import { Viewer } from './viewer.js';
import { Shot } from './shot.js';
import { nearest, vectorIndex } from './snap.js';
import { dispSize, pageMatrix } from './model.js';
import { raw, tr } from './i18n.js';
import { tip } from './tipbar.js';
import { charsOf, swaps } from './chars.js';
import { Engine, join, order } from './lapdiff.js';
import { LapWin } from './lapwin.js';
import { Eye } from './eye.js';
const STEP = { range: 0, base: 1, pa: 1, place: 2, pb: 2, on: 3 }; // 今の段が、手順の何番目か
const MM = 72 / 25.4, mob = matchMedia('(pointer: coarse)').matches, MAX0 = mob ? 3.2e6 : 6e6, MAX1 = mob ? 4e6 : 8e6, FINE = 14, OR = '#d9480f'; // 絵の大きさの上限(端末のメモリを使いすぎないため)
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }, free = (c) => { if (c) c.width = c.height = 0; }, data = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), R = (p) => G.rotMat(p.rot, p.w, p.h), wait = (ms) => new Promise((r) => setTimeout(r, ms)), cut = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])], area = (b) => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]), fat = (b, m) => [b[0] - m, b[1] - m, b[2] + m, b[3] + m], has = (a, b) => a[0] <= b[0] + .01 && a[1] <= b[1] + .01 && a[2] >= b[2] - .01 && a[3] >= b[3] - .01, about = (o, m) => G.mul(G.mul([1, 0, 0, 1, ...o], m), [1, 0, 0, 1, -o[0], -o[1]]), sheet = (p) => [0, 0, ...dispSize(p)], key = (x) => JSON.stringify(x);
class Range extends Shot { // 重ねる方を囲む。動かし方は「範囲を画像でコピー」と同じ
  constructor(L) { super(L.t); this.L = L; }
  get kind() { return 'lap' + !!this.L.src; }
  keys({ btn, btnT }) { return [btnT('lap', 'この範囲を写す', () => this.copy(), { className: 'primary' }), btn('x', this.L.src ? '枠を消して、囲み直す' : 'やめる', () => this.clear())]; }
  copy() { const p = this.shown(); if (p) this.L.take(p, this.r.b); }
}
class Calc { // 計算の受け渡し。別の処理を使えない環境では、この画面の中で計算する
  constructor() { this.n = 0; this.q = new Map(); }
  start() {
    return this.ok ||= new Promise((ok) => {
      const no = () => { this.E ||= new Engine(); ok(false); }; let W, t; try { W = this.W = new Worker(new URL('./lapwork.js', import.meta.url), { type: 'module' }); } catch { return no(); } t = setTimeout(no, 6000);
      W.onmessage = (e) => { const [id, r, x] = e.data; if (!id) { clearTimeout(t); return ok(true); } const q = this.q.get(id); this.q.delete(id); if (x) q?.[1](new Error(x)); else q?.[0](r); }; W.onerror = () => { clearTimeout(t); no(); this.fail('worker'); }; W.postMessage([0]);
    });
  }
  fail(m) { for (const q of this.q.values()) q[1](new Error(m)); this.q.clear(); }
  async go(fn, args, move = []) { const w = await this.start(); if (!w || this.E) return this.E[fn](...args); return new Promise((ok, ng) => { const id = ++this.n; this.q.set(id, [ok, ng]); this.W.postMessage([id, fn, args], move); }); }
  stop() { this.W?.terminate(); this.fail('stop'); this.W = this.E = this.ok = null; }
}
export class Lap {
  constructor(t) { this.t = t; this.sel = new Range(this); this.calc = new Calc(); this.win = new LapWin(this); this.eye = new Eye(this); this.rad = 12; this.gen = 0; this.zero(); t.v.under = (c, p) => this.draw(c, p); t.v.onview.push(() => { if (this.on) this.soon(320); if (this.hot && this.st === 'place' && this.here !== this.home()) this.show(); if (this.mouse && this.aims && !this.t.g) this.aim(this.mouse); }); }
  get ui() { return this.t.ui; }
  get app() { return this.t.ui.app; }
  get set() { return this.t.st('lap'); }
  page() { const o = this.on, m = this.t.m; return o && m.doc?.id === o.doc ? m.page(o.id) || null : null; } // 下の図面。別の図面を見ている間は null
  get D() { return G.mul(R(this.page()), this.on.M); } // 写した図面 → 下の図面(どちらも、見ている向きの座標)
  get k() { const M = this.on.M; return Math.hypot(M[0], M[1]); } // 重ねる大きさの倍率
  get mk() { return key([this.on.M, this.page()?.rot]); } // 絵を作ったときと、置き方・紙の向きが同じか
  get picking() { return ['pa', 'pb'].includes(this.st); }
  get over() { return this.picking || this.st === 'on'; } // 重ねた図面の上にいる
  home() { const s = this.src, T = this.t; return !!s && T.m.doc?.id === s.doc && T.m.pages[T.v.current()]?.id === s.p.id; } // 写したページを見ているか
  get aims() { return this.hot && !!this.src && (['base', 'pa', 'pb'].includes(this.st) || (this.st === 'place' && !!this.src.b)); } // 点を押して合わせる段
  get diff() { return this.set.mode !== 'over' && !this.picking && !this.mv; }
  zero() { this.eye.drop(); this.st = 'range'; this.from = this.low = this.D0 = this.pa = this.gh = null; this.raw = this.two = false; this.src = this.on = this.T0 = this.B0 = this.P0 = this.P1 = this.F = this.TX = this.W = null; this.sc = false; this.full = this.A0 = this.R0 = this.C0 = this.A1 = this.R1 = this.C1 = ''; this.boxes = []; this.cur = -1; this.out = this.bad = this.mv = false; }
  clean() { const h = this.src?.host; this.gen++; clearTimeout(this.tm); for (const x of [this.T0, this.P0, this.P1]) free(x?.c); if (h) for (const d of Object.values(h.docs)) d.loadingTask?.destroy(); this.calc.stop(); this.zero(); this.win.sync(); this.t.v.draw(); }
  end() { this.clean(); if (this.t.tool === 'lap') this.t.use('hand'); else this.t.overlay(); }
  redo() { this.clean(); this.sel.r = null; this.show(); this.t.overlay(); }
  // ---- 案内と、段どり ----
  used(t) {
    const was = this.hot; this.hot = t === 'lap'; this.leave(); if (!this.hot) { if (!was) return; tip(this.ui); if (this.picking) { this.undo(); this.to('on'); } else if (this.from && !this.wait) { this.st = this.from.st; this.from = null; this.win.sync(); } return; } // ほかのツールに替えたら、直すのはやめて元の段へ
    if (this.st === 'range' && this.src) this.frame(); this.show(); if (this.page()) this.win.open();
  }
  start() { // 道具から選んだとき。重ねたまま、写した図面で選んだら①の範囲から直し、ほかの図面で選んだら、同じ範囲をここにも重ねる
    if (this.on && !this.page() && !this.from) { if (this.t.m.doc?.id === this.src.doc) { this.from = { st: 'on', doc: this.on.doc }; this.st = 'range'; } else { this.on = null; this.st = 'place'; } this.win.sync(); } this.t.use('lap');
  }
  to(st) { if (st === 'pb') this.D0 = this.D; if (st !== 'range') this.sel.r = null; this.st = st; this.t0 = performance.now(); this.aim(null); this.show(); this.win.sync(); this.win.refresh(); this.t.v.draw(); this.t.overlay(); }
  show() {
    if (!this.hot) return; const ui = this.ui, s = this.src, st = this.st, hold = this.t.touchSeen ? '。押したままにすると、大きく見えます' : null, at = this.here = this.home(), how = ['使い方', () => ui.how('lapf', 'lapzf', 'lapgo'), false, 'hw', 'help'], end = ['終わる', () => this.end()], back = [this.from ? '直さずに戻る' : '1つ戻る', () => (this.from ? this.ret() : this.back()), false, 'hw', 'left'], no = ['やめる', () => this.back()];
    if (st === 'on') return tip(ui); if (this.two && this.picking) return tip(ui, { s: ['重ねた線で、基準から遠い点を押す', '下の図面の同じ点を押す'], i: st === 'pa' ? 0 : 1, ...(st === 'pa' ? { c: this.set.c1, t: 'この色の線が、重ねた方です' } : {}), b: [no] });
    const o = { s: ['範囲を囲む', '基準を押す', '同じ位置を押す'], i: STEP[st], go: (n) => this.can(n) && (() => this.go(n)) };
    if (st === 'range') tip(ui, { ...o, t: !s ? '重ねる方の図面を、ドラッグで囲みます' : s.whole ? '今はページ全体です。ドラッグで囲むと、範囲を変えられます' : '青い枠を直して「この範囲を写す」を押します', b: [how, ['ページ全体', () => this.whole()], ...(s ? [back] : []), end] });
    else if (st === 'base') tip(ui, { ...o, t: [s.b ? '印が今の基準です。正しい点を押すと直ります' : '通り芯や部材の角など、両方の図面にある点', hold], b: [how, ...(s.b ? [] : [['基準なしで進む', () => this.skip()]]), back, end] });
    else if (st === 'place') tip(ui, { ...o, t: at ? (s.b ? '下の図面を開いて、同じ点を押します' : '下の図面を開きます') : s.b ? ['この図面で、同じ点を押します', hold] : '「自動で合わせる」を押すと重なります', ...(s.pic ? { p: [s.pic, () => this.go(1), '基準のまわりの見本(押すと、基準を押し直せます)'] } : {}), b: [how, at ? ['図面を開く', (e) => { const T = this.app.tabs; T.L.length > 1 ? T.list(e.currentTarget) : T.plus(e.currentTarget); }, false, 'primary'] : ['自動で合わせる', () => this.find(), false, s.b ? '' : 'primary'], back, end] });
    else tip(ui, { ...o, ...(st === 'pa' ? { c: this.set.c1, t: ['この色の線の上で、基準にする点を押します', hold] } : { t: ['下の図面で、同じ点を押します', hold] }), b: [...(st === 'pa' ? [['写した図面で押す', () => this.detour(1)]] : []), no] });
  }
  can(n) { const s = this.src, f = this.from, i = STEP[this.st]; return !!s && n !== i && (n < 2 || i > 2 || !!s.b || (!!f && f.st !== 'base')); } // その番号の手順へ移れるか
  go(n, esc) { // 番号を押したとき。写した範囲・基準・重ねた位置は、消さずに持って移る
    const s = this.src; if (this.busy || !this.can(n)) return; if (this.over && n) { this.undo(); if (n === 1 || !s.b) return this.repick(false); this.two = false; this.pa = s.b; return this.to('pb'); }
    if (n === 2) return this.ret(); if (n === 1 && this.st === 'range') { if (this.from?.st === 'base') this.from = null; return this.to('base'); } return this.detour(n, esc);
  }
  async detour(n, esc) { // 写した図面へ移って直す。済んだら、今の図面の今の所へ戻る
    const T = this.t, A = this.app, s = this.src, v = T.v, st = this.over ? 'on' : this.st, far = st === 'place' && T.m.doc.id === s.doc && A.tabs.find(this.low); if (this.busy) return; this.undo(); this.from ||= far ? { st, doc: this.low } : { st, doc: T.m.doc.id, view: A.tabs.view() }; if (esc) this.from.esc = true;
    this.st = n ? 'base' : 'range'; this.busy = true; let ok = false; try { ok = await this.visit(); } catch (e) { console.error(e); } finally { this.busy = false; } if (!ok) { await this.ret(); return this.ui.toast('写した図面を開けませんでした'); }
    this.to(n ? 'base' : 'range'); const p = T.m.page(s.p.id); if (!n) { this.frame(); const b = this.sel.r && this.sel.box(p); if (b && (b[0] < 0 || b[1] < 0 || b[2] > v.W || b[3] > v.H)) v.fit(T.m.pages.indexOf(p)); } else if (s.b) { const [x, y] = G.apply(v.mat(p), G.apply(G.inv(s.R), s.b)); if (x < 24 || y < 24 || x > v.W - 24 || y > v.H - 24) v.pan(v.W / 2 - x, v.H / 2 - y); }
  }
  async ret(st) { // 直し終わったとき・「直さずに戻る」
    const f = this.from, s = this.src, T = this.t, tabs = this.app.tabs, was = this.busy; this.from = null; this.sel.r = null; if (!f || f.st === 'base') return this.to(f || !s.b ? 'base' : 'place');
    this.st = f.st; this.busy = true; try { if (T.m.doc?.id !== f.doc) await tabs.go(f.doc); else if (f.view) tabs.see(f.view); } catch (e) { console.error(e); } finally { this.busy = was; }
    if (f.st === 'on' && !this.page()) { this.on = null; this.st = st = 'place'; } if (T.tool !== 'lap') T.use('lap'); this.to(st || f.st); if (this.on) this.soon();
  }
  skip() { this.src.b = this.src.pic = null; if (this.from && this.from.st !== 'base') this.ret(); else { this.from = null; this.to('place'); } }
  back() { // Esc・「1つ戻る」・「やめる」
    const st = this.st, f = this.from; if (!this.src || st === 'on') return false; if (this.picking) { this.undo(); this.to('on'); this.soon(); } else if (f && !f.esc) this.ret(); else if (st === 'range') return false; else this.go(st === 'place' ? 1 : 0, true); return true;
  }
  frame() { const s = this.src, p = this.t.m.doc?.id === s.doc && this.t.m.page(s.p.id); if (p && !s.whole) this.sel.set(p, G.bboxOf(G.corners(s.box).map((q) => G.apply(G.inv(s.R), q)))); } // ①へ戻ったとき: 写した範囲の枠を、もう一度出す
  park(home) { this.sel.r = null; this.leave(); this.wait = this.hot && !!this.src && !this.over && !(home && this.on); if (home && this.on) this.clean(); this.win.sync(); this.P1 = null; this.A1 = ''; } // 図面を切り替える前
  resume(kept) { // 切り替えた後。写した範囲を持ったまま続ける。kept: タブが見ていた場所を覚えている
    const s = this.src, f = this.from, d = this.t.m.doc.id, w = this.wait && !!s; this.wait = false; if (s) this.app.prepSnap();
    if (w) { if (f && this.st !== 'place' && d === f.doc && d !== s.doc) { this.st = f.st; this.from = null; } if (this.st === 'place' && d !== s.doc) this.low = d; this.t.use('lap'); if (this.st === 'place' && d !== s.doc && !kept) this.like(); } this.win.sync(); if (this.on) this.soon(200);
  }
  like() { // はじめて開いた下の図面は、写した図面で見ていたのと同じ所を、同じ大きさで見せる(目を動かさずに、同じ点を探せる)
    const s = this.src, w = s.seen, v = this.t.v, P = this.t.m.pages, n = s.pages.findIndex((x) => x.id === s.p.id), i = P.length === s.pages.length && n >= 0 ? n : v.current(), p = P[i]; if (!w || !p) return; const D = this.fit(p, null), q = G.apply(D, w.q), z = Math.min(40, w.z / D[0]), [W, H] = dispSize(p); if (q[0] < 0 || q[1] < 0 || q[0] > W || q[1] > H) return;
    if (v.single && v.cur !== i) { v.cur = i; v.layout(); } const r = v.rectOf(p.id); if (r) this.app.tabs.see({ z, cur: i, c: [r.x + q[0] + (v.W / 2 - w.s[0]) / z, r.y + q[1] + (v.H / 2 - w.s[1]) / z] });
  }
  // ---- ① 写す ----
  whole() { const p = this.t.m.pages[this.t.v.current()]; if (p) this.take(p, [0, 0, p.w, p.h], true); }
  async load(s, p) { // 写した図面は、別に開いておく。元のタブを替えても閉じても使える
    if (p.src && !s.host.docs[p.src]) await Viewer.prototype.load.call(s.host, p.src, (await DB.getFile(p.src).catch(() => null)) || await this.t.v.docs[p.src].getData());
    s.img = new Map(); for (const a of p.annots) { const u = a.asset && a.type !== 'audio' && s.assets[a.asset]; if (!u || s.img.has(a.asset)) continue; const im = new Image(); im.src = u; await im.decode().catch(() => {}); s.img.set(a.asset, im); }
  }
  async take(p, b, whole = false) {
    if (this.busy) return; this.busy = true; const ui = this.ui, m = this.t.m, d = m.doc, o = this.src, f = this.from, same = !!o && o.doc === d.id && o.p.id === p.id && o.p.rot === p.rot; // same: 同じページで範囲だけを直す。基準と、重ねた位置を引きつぐ
    try {
      await ui.busy('範囲を写しています'); if (!same) this.clean(); const Q = R(p), s = { p, R: Q, b: same ? o.b : null, pic: same ? o.pic : null, ix: same ? o.ix : null, box: G.bboxOf(G.corners(b).map((q) => G.apply(Q, q))), whole, host: same ? o.host : { docs: {} }, doc: d.id, name: d.name, pages: m.pages, assets: d.assets }; await this.load(s, p); if (m.doc !== d || this.t.tool !== 'lap') return;
      if (same) this.wipe(); this.src = s; if (s.b) s.seen = o.seen; else this.spot(p, [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]); this.app.prepSnap(p); this.tone(Math.min(FINE / MM, Math.sqrt(MAX0 / area(s.box)))).then(() => this.t.overlay(), (e) => { if (this.src === s) console.error(e); });
      if (!same && f && f.st !== 'base' && f.doc !== d.id) this.from = { ...f, st: 'place' }; if (same && (s.b || (f && f.st !== 'base'))) await this.ret(); else { if (this.from?.st === 'base') this.from = null; this.to('base'); }
    } catch (e) { console.error(e); ui.toast('この範囲は写せませんでした'); } finally { this.busy = false; ui.busy(''); }
  }
  wipe() { this.gen++; clearTimeout(this.tm); for (const x of [this.T0, this.P0, this.P1]) free(x?.c); this.T0 = this.P0 = this.P1 = null; this.boxes = []; this.cur = -1; this.A0 = this.A1 = this.R0 = this.full = ''; } // 範囲やページを替えたので、作り直す
  spot(p, q) { const s = this.src, v = this.t.v; s.seen = { z: v.v.z, s: G.apply(v.mat(p), q), q: G.apply(s.R, q) }; } // 今の見え方を覚えておく
  peek(p, q) { // 基準のまわりの小さな見本。同じ点を探す目印にする
    const v = this.t.v, d = v.dpr, W = 92, H = 62, [x, y] = G.apply(v.mat(p), q).map((n, i) => n - [W, H][i] / 2), c = cv(W * d, H * d), g = c.getContext('2d'), a = Math.max(0, x), b = Math.max(0, y), e = Math.min(v.W, x + W), f = Math.min(v.H, y + H); g.scale(d, d); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); if (e > a && f > b) g.drawImage(v.main, a * d, b * d, (e - a) * d, (f - b) * d, a - x, b - y, e - a, f - b); this.mark(g, [W / 2, H / 2]); return c;
  }
  // ---- ② ③ 基準を合わせる ----
  inside([x, y]) { const b = this.src.box; return x >= b[0] && y >= b[1] && x <= b[2] && y <= b[3]; } // 写した範囲の中か
  near(p, q, r) { return nearest(this.app.snapIndex(p), p.annots.flatMap((a) => (S.hasVerts(a) ? a.pts : ['rect', 'image'].includes(a.type) ? S.boxPts(a) : [])), q, r, true); }
  async point(p, s) { // 押した所の近くに線の端・交点・線があれば、そこへ寄せる。k が無ければ、寄る所が無かった
    const A = this.app, v = this.t.v, q = v.toPage(p, ...s), r = this.rad / v.v.z; if (p.src && !A.snapIndex(p)) { const t = performance.now(), slow = setTimeout(() => this.ui.busy('図面の線を読み取っています'), 250); while (!A.snapIndex(p) && performance.now() - t < 6000) await wait(40); clearTimeout(slow); this.ui.busy(''); } return this.near(p, q, r) || { q };
  }
  aim(s, touch = false) { // 押す前に、寄せる先・重ねた見え方・まわりを大きくした絵を見せる
    const T = this.t, v = T.v, src = this.src, st = this.st, p = s && this.aims && v.pageAt(...s); let a = null; if (p) {
      const home = T.m.doc.id === src.doc && p.id === src.p.id, q0 = v.toPage(p, ...s), r = this.rad / v.v.z;
      if (st === 'pa') { if (p.id === this.on.id) { const M = G.mul(this.on.M, src.R), h = nearest(src.ix?.x, [], G.apply(G.inv(M), q0), r / this.k, true); a = { h, q: h ? G.apply(M, h.q) : q0, D: this.D, main: true }; } }
      else if (st === 'base' ? home : st === 'place' || p.id === this.on.id) { const h = this.near(p, q0, r), q = h ? h.q : q0, d = G.apply(R(p), q); a = { h, q }; if (st === 'pb') { const E = this.meet(d); if (E) { this.on.M = G.mul(G.inv(R(p)), E); v.draw(); } a.D = this.D; a.main = true; } else if (st === 'place' && !(home && this.inside(G.apply(src.R, q)))) a.D = this.fit(p, d); }
    }
    T.sn = a?.h ? { p, q: a.q, k: a.h.k } : null; this.gh = a?.D && st === 'place' ? { p, D: a.D } : null; if (a) this.eye.show({ ...a, s, p, touch }); else { this.eye.hide(); this.rest(); }
    if (touch && a) { const k = a.h?.k === 'point' ? a.q.join() : '', H = this.hist ||= []; if (H.at(-1)?.k !== k) H.push({ t: performance.now(), k }); H.at(-1).s = s; } else this.hist = null; T.overlay(); if (a?.main) requestAnimationFrame(() => { if (this.eye.on) T.overlay(); }); // 下の絵が描き直ってから、拡大鏡ももう一度
  }
  aimed(s) { const H = this.hist || [], i = H.findLastIndex((x, j) => x.k && H[j + 1]?.t - x.t > 140); if (i >= 0 && performance.now() - H[i + 1].t < 100) s = H[i].s; this.aim(null); return this.at(s); } // 指・ペンを離したとき。合っていた点から、離すはずみで外れた分は、数えない
  leave() { this.mouse = null; this.aim(null); }
  rest() { const p = this.st === 'pb' && this.D0 && this.page(); if (p) { this.on.M = G.mul(G.inv(R(p)), this.D0); this.t.v.draw(); } } // 動かして見せていた色の線を、元の位置へ
  undo() { this.rest(); this.D0 = null; }
  async index() { const s = this.src, p = s.p; if (!p.src) return null; if (s.ix?.p !== p) s.ix = { p, x: (this.t.m.doc?.id === s.doc && this.app.snapIndex(p)) || await vectorIndex(await s.host.docs[p.src].getPage(p.idx + 1), G.inv(pageMatrix(p))).catch(() => null) }; return s.ix.x; }
  async at(s) { // 図面を押したとき
    const T = this.t, v = T.v, ui = this.ui, src = this.src, st = this.st; if (!src || this.busy || performance.now() - (this.t0 || 0) < 300) return; const p = v.pageAt(...s), gone = () => this.src !== src || this.st !== st; if (!p) return; // 続けて2回押した分は数えない
    if (st === 'on') { const i = this.hitBox(s); if (i !== this.cur) { this.cur = i; this.win.state(); T.overlay(); } return; }
    this.busy = true; try {
      const home = T.m.doc.id === src.doc && p.id === src.p.id, base = (q) => { src.b = G.apply(src.R, q); this.spot(p, q); src.pic = this.peek(p, q); };
      if (st === 'base') { if (!home) return ui.toast('写した図面の上を押してください', '写したページへ', () => this.visit()); const { q } = await this.point(p, s), f = this.from; if (gone()) return; base(q); if (f && f.st !== 'base') { this.two = false; this.pa = src.b; await this.ret(f.st === 'on' ? 'pb' : ''); } else { this.from = null; this.to('place'); } }
      else if (st === 'place') {
        if (!src.b) return ui.toast('「自動で合わせる」を押すと重なります'); const { q, k } = await this.point(p, s); if (gone()) return; const u = home && G.apply(src.R, q); if (u && G.dist(u, src.b) < 2) return ui.toast('写した所と同じ場所です。重ねる図面を開いてから押してください');
        if (u && this.inside(u)) { base(q); this.to('place'); return ui.toast('基準を押し直しました。次は、下の図面で同じ点を押します', ...(this.app.tabs.find(this.low) ? ['下の図面へ', () => this.app.tabs.go(this.low)] : [])); } this.raw = k !== 'point'; this.put(p, q);
      }
      else if (st === 'pa') { if (p.id !== this.on.id) return; const u = G.apply(G.inv(this.on.M), v.toPage(p, ...s)), ix = await this.index(), h = nearest(ix, [], G.apply(G.inv(src.R), u), this.rad / v.v.z / this.k, true); if (gone()) return; this.pa = h ? G.apply(src.R, h.q) : u; if (this.two && G.dist(this.pa, src.b) * this.k * v.v.z < 40) return ui.toast('基準から、もっと離れた点を押してください'); this.to('pb'); }
      else if (st === 'pb') { if (p.id !== this.on.id) return; const { q, k } = await this.point(p, s); if (gone()) return; this.raw = k !== 'point'; this.pair(G.apply(R(p), q)); }
    } finally { this.busy = false; }
  }
  async visit() { // 写した図面の、写したページへ
    const s = this.src, T = this.t, v = T.v; if (T.m.doc?.id !== s.doc) await this.app.tabs.go(s.doc); const i = T.m.doc?.id === s.doc ? T.m.pages.findIndex((x) => x.id === s.p.id) : -1; if (i < 0) return false; if (v.current() !== i || !v.rectOf(s.p.id)?.on) v.go(i); if (T.tool !== 'lap') T.use('lap'); return true;
  }
  fit(p, o) { // はじめの大きさ: 縮尺が両方にあれば縮尺から、紙の大きさだけ違うとき(A1とA3など)は紙の比から
    const s = this.src.p, [w, h] = dispSize(p), [a, b] = dispSize(s), r = w / a; let k = s.mmpp && p.mmpp ? s.mmpp / p.mmpp : Math.abs(r * b / h - 1) < .02 ? r : 1; if (Math.abs(k - 1) < .012) k = 1; const B = (o && this.src.b) || [0, 0], O = o || [0, 0]; return [k, 0, 0, k, O[0] - k * B[0], O[1] - k * B[1]];
  }
  put(p, q, D = this.fit(p, q && G.apply(R(p), q))) { // q: 下の図面の基準(ページの座標)。無ければ同じ場所へ
    const k = D[0]; this.on = { doc: this.t.m.doc.id, id: p.id, M: G.mul(G.inv(R(p)), D) }; this.cur = -1; this.ask = true; this.to('on'); this.win.open(); this.soon(); if (k !== 1) this.ui.toast(`紙の大きさか縮尺が違うため、${Math.round(k * 1000) / 10}%の大きさで重ねました`);
  }
  async find() { // 「自動で合わせる」(③): 紙の同じ場所から11cmまでの間で、いちばん重なる所を探して置く
    const s = this.src, v = this.t.v, ui = this.ui, p = this.t.m.pages[v.current()]; if (!p || this.busy) return; if (p.id === s.p.id && this.t.m.doc.id === s.doc) return ui.toast('今開いているのは、写したページです。重ねる図面を開いてから押してください'); this.busy = true; const D = this.fit(p, null), m = 110 * MM, ok = () => this.src === s && this.st === 'place' && !!this.t.m.page(p.id); let r = null, z = 1;
    try { await ui.busy('合う位置を探しています'); const b = G.bboxOf(G.corners(s.box).map((q) => G.apply(D, q))), u = cut(fat(b, m), sheet(p)), V = [Math.min(b[0], u[0]), Math.min(b[1], u[1]), Math.max(b[2], u[2]), Math.max(b[3], u[3])]; z = Math.min(8 / MM, Math.sqrt(MAX0 / area(V))); if (await this.lay(2, V, z, ok, p, D)) r = await this.calc.go('seek', [2, m * z, Math.max(1, Math.round(.3 * MM * z))]); } catch (e) { if (ok()) console.error(e); } finally { this.busy = false; ui.busy(''); }
    if (!ok()) return; const hit = !!r && r.fit > .6 && r.alt < .95, d = hit ? [r.dx / z, r.dy / z] : [0, 0], l = Math.round(Math.hypot(...d) / MM * 10) / 10; if (!hit && s.b) return ui.toast('合う位置がはっきりしません。基準と同じ点を押してください'); this.put(p, null, G.mul([1, 0, 0, 1, ...d], D)); this.ask = false; if (D[0] === 1 || !hit) ui.toast(!hit ? '合う位置がはっきりしないため、紙の同じ場所に重ねました' : l < .3 ? 'いちばん重なる位置に置きました' : `いちばん重なる位置に置きました(紙の同じ場所から${l}mm)`);
  }
  move(D) { this.on.M = G.mul(G.inv(R(this.page())), D); this.soon(); this.t.v.draw(); this.t.overlay(); } // 置き直す
  center() { const s = this.src; return G.apply(this.D, s.b || [(s.box[0] + s.box[2]) / 2, (s.box[1] + s.box[3]) / 2]); } // 基準(無ければ範囲の真ん中)の、下の図面での位置
  nudge(x, y, n = 1) { const e = this.set.step * MM * n; this.move(G.mul([1, 0, 0, 1, x * e, y * e], this.D)); }
  scale(f) { this.move(G.mul(about(this.center(), [f, 0, 0, f, 0, 0]), this.D)); this.win.refresh(); }
  turn(m) { this.move(G.mul(about(this.center(), m), this.D)); } // 90°回す・左右反転(勝手違いを比べる)
  repick(two) { this.two = two; if (this.t.tool !== 'lap') this.t.use('lap'); this.to('pa'); this.soon(); this.index().catch(() => {}); }
  meet(q, D = this.D0) { // 色の線の点 pa と、下の図面の点 q を合わせた置き方。2点目は、基準を動かさずに大きさと傾きを合わせる
    const a = G.apply(D, this.pa); if (!this.two) return G.mul([1, 0, 0, 1, q[0] - a[0], q[1] - a[1]], D); const o = G.apply(D, this.src.b), x = [a[0] - o[0], a[1] - o[1]], y = [q[0] - o[0], q[1] - o[1]]; let k = Math.hypot(...y) / Math.hypot(...x), w = Math.atan2(y[1], y[0]) - Math.atan2(x[1], x[0]); if (!(k > .02 && k < 50)) return null; if (Math.abs(Math.sin(w)) < .004 && Math.cos(w) > 0) w = 0; if (Math.abs(k - 1) < .002) k = 1; return G.mul(about(o, G.mul(G.rotAbout([0, 0], w), [k, 0, 0, k, 0, 0])), D);
  }
  pair(q) { const s = this.src, E = this.meet(q); if (!E) return this.ui.toast('基準から、もっと離れた点を押してください'); if (!this.two) { s.b = this.pa; s.pic = this.peek(this.page(), G.apply(G.inv(R(this.page())), q)); } this.undo(); this.ask = !this.two; this.to('on'); this.move(E); this.win.refresh(); }
  async auto() { // いちばん重なる位置を探す
    if (this.busy) return; this.busy = true; const ui = this.ui, D = this.D; this.gen++; clearTimeout(this.tm); let mine = false; try { await ui.busy('合う位置を探しています'); while (this.job) await wait(15); this.job = mine = true; await this.lv0(null, true); const z = this.B0?.z, r = !this.out && z && await this.calc.go('best', [0, 45 * MM * z]); this.job = mine = false; ui.busy(''); if (!this.page() || !r) return ui.toast('合う位置が見つかりませんでした'); const d = [r.dx / z, r.dy / z], l = Math.hypot(...d) / MM; if (r.gain < 1.004 || l < .05) { ui.toast('今の位置が、いちばん合っています'); this.soon(); return; } this.move(G.mul([1, 0, 0, 1, ...d], D)); ui.toast(`いちばん重なる位置へ、${Math.round(l * 10) / 10}mm動かしました`, '元に戻す', () => { if (this.page()) this.move(D); }); } catch (e) { if (this.page()) { console.error(e); ui.toast('合う位置が見つかりませんでした'); } } finally { if (mine) this.job = false; ui.busy(''); this.busy = false; if (this.more) this.soon(); }
  }
  async check(g) { // 置いた直後に1回だけ: 近くにもっと重なる位置があれば、知らせる(押した点が1本となりの線だったときなど)。角や交点に寄らない所を押して置いたときは、5mmまでなら合わせてしまう
    const z = this.B0.z, r = await this.calc.go('best', [0, 45 * MM * z]), l = r && Math.hypot(r.dx, r.dy) / z / MM; if (g !== this.gen || !this.page() || !r || r.gain < 1.12 || l < .25) return; const d = [r.dx / z, r.dy / z], M = this.mk, D = this.D, n = Math.round(l * 10) / 10, go = () => { if (this.page() && this.mk === M) this.move(G.mul([1, 0, 0, 1, ...d], D)); };
    if (this.raw && l < 5) { go(); this.ui.toast(`近くの線に合うように、${n}mm動かしました`, '元に戻す', () => { if (this.page()) this.move(D); }); } else this.ui.toast(`${n}mm動かすと、もっとよく重なります`, '合わせる', go);
  }
  async step(n) { // 前・次のページどうしを、同じ合わせ方で比べる
    if (this.busy) return; const s = this.src, m = this.t.m, i = s.pages.findIndex((x) => x.id === s.p.id) + n, j = m.pages.findIndex((x) => x.id === this.on.id) + n, a = s.pages[i], b = m.pages[j]; if (!a || !b) return; this.busy = true;
    try { await this.ui.busy('次の図面を用意しています'); const D = this.D; await this.load(s, a); if (this.src !== s || !this.page()) return; s.p = a; s.R = R(a); s.box = s.whole ? sheet(a) : cut(s.box, sheet(a)); this.on = { doc: m.doc.id, id: b.id, M: G.mul(G.inv(R(b)), D) }; s.pic = null; this.wipe(); this.t.v.go(j); this.win.refresh(); this.soon(); } catch (e) { console.error(e); this.ui.toast('次の図面を読み取れませんでした'); } finally { this.busy = false; this.ui.busy(''); }
  }
  pages(n) { const s = this.src, m = this.t.m, i = s.pages.findIndex((x) => x.id === s.p.id) + n, j = m.pages.findIndex((x) => x.id === this.on.id) + n; return !!(s.pages[i] && m.pages[j]); }
  // ---- 違う所 ----
  scr(b, m = 0) { const M = this.t.v.mat(this.page()), q = G.bboxOf(G.corners(b).map((x) => G.apply(M, x))), w = Math.max(0, 16 - (q[2] - q[0])) / 2, h = Math.max(0, 16 - (q[3] - q[1])) / 2; return [q[0] - w - m, q[1] - h - m, q[2] + w + m, q[3] + h + m]; }
  hitBox(s) { let b = -1, m = Infinity; if (!this.diff || !this.page()) return b; this.boxes.forEach((x, i) => { const q = this.scr(x, 8), a = area(q); if (s[0] >= q[0] && s[0] <= q[2] && s[1] >= q[1] && s[1] <= q[3] && a < m) { m = a; b = i; } }); return b; }
  jump(n) { const N = this.boxes.length; if (!N) return; this.cur = this.cur < 0 ? (n > 0 ? 0 : N - 1) : (this.cur + n + N) % N; this.t.v.showBox(this.page(), fat(this.boxes[this.cur], 6)); this.aside(); this.win.state(); this.t.overlay(); }
  aside() { // 小窓の下に隠れるときは、空いている側の真ん中へ寄せる
    const v = this.t.v, E = this.win.E, l = v.live.getBoundingClientRect(), r = E.getBoundingClientRect(), w = [r.left - l.left, r.top - l.top, r.right - l.left, r.bottom - l.top], b = this.scr(this.boxes[this.cur], 12); if (b[2] < w[0] || b[0] > w[2] || b[3] < w[1] || b[1] > w[3]) return; const F = [[0, 0, w[0], v.H], [w[2], 0, v.W, v.H], [0, 0, v.W, w[1]], [0, w[3], v.W, v.H]].map((f) => cut(f, [0, 0, v.W, v.H])).sort((x, y) => area(y) - area(x))[0]; v.pan((F[0] + F[2] - b[0] - b[2]) / 2, (F[1] + F[3] - b[1] - b[3]) / 2);
  }
  cloud() { // 違う所を、雲マークの書き込みにする
    const p = this.page(), s = this.t.st('cloud'), N = this.boxes.length; if (!N) return; this.t.m.add(p.id, this.boxes.map((b) => { const w = Math.max(20, b[2] - b[0] + 10), h = Math.max(20, b[3] - b[1] + 10); return { id: S.uid(), type: 'rect', cloud: true, x: (b[0] + b[2] - w) / 2, y: (b[1] + b[3] - h) / 2, w, h, angle: 0, color: s.color, width: s.width, op: s.op ?? 1, ...(s.cs ? { cs: s.cs } : {}) }; })); this.ui.toast(`違う所${N}か所を、雲で囲みました`, '元に戻す', () => this.app.undo());
  }
  async stick() { // 色の線を、画像の書き込みとして図面に貼る(保存したPDFにも出る)
    if (this.busy) return; this.busy = true; const ui = this.ui, m = this.t.m, d = m.doc, p = this.page();
    try {
      await ui.busy('色の線を貼っています'); let c, q; if (this.diff && this.B0 && this.P0) { const B = this.B0, r = await this.calc.go('pic', [0, { ...this.look(), clear: true }]); q = B.q; c = cv(B.w, B.h); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.buf), B.w, B.h), 0, 0); } else { q = cut(G.bboxOf(this.quad()), sheet(p)); const z = Math.min(4, Math.sqrt(MAX0 / area(q))), T = await this.tone(z * this.k); c = this.onto(T, q, z); const x = c.getContext('2d'); x.globalCompositeOperation = 'destination-in'; x.globalAlpha = this.set.op; x.setTransform(1, 0, 0, 1, 0, 0); x.fillRect(0, 0, c.width, c.height); }
      const u = c.toDataURL('image/png'), id = S.uid(), o = G.apply(G.inv(R(p)), [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2]), w = q[2] - q[0], h = q[3] - q[1]; free(c); if (m.doc !== d || !m.page(p.id)) return; d.assets[id] = u; m.add(p.id, { id: S.uid(), type: 'image', x: o[0] - w / 2, y: o[1] - h / 2, w, h, width: 1, op: 1, angle: this.t.up0(p), asset: id }); ui.toast('色の線を図面に貼りました。保存したPDFにも出ます', '元に戻す', () => this.app.undo());
    } catch (e) { console.error(e); ui.toast('貼れませんでした'); } finally { this.busy = false; ui.busy(''); }
  }
  // ---- 絵を作る(0: 全体を1枚 → 1: 拡大しているときは、見えている所だけ細かく → 2: 手が空いたら、全体を区切って細かく調べ直す) ----
  quad() { return G.corners(this.src.box).map((q) => G.apply(this.D, q)); }
  soon(ms = 0) { this.gen++; this.due = true; clearTimeout(this.tm); this.tm = setTimeout(() => this.work(), ms); this.win.state(); }
  async work() {
    this.due = false; if (this.job) { this.more = true; return; } this.job = true; this.more = false; const g = this.gen, ok = () => g === this.gen;
    try { if (this.page() && this.src) { await this.lv0(g); if (ok()) await this.lv1(g); if (ok()) { this.bad = false; if (this.ask && this.page() && this.diff && !this.out) { this.ask = false; await this.check(g); } await this.deep(g); } } } catch (e) { if (ok() && this.page()) { console.error(e); this.bad = true; } } finally { this.job = false; if (this.src && (this.more || !ok())) { clearTimeout(this.tm); this.tm = setTimeout(() => this.work(), 0); } else this.win.state(); }
  }
  async pic(p, host, s, b) { // 図面の一部の絵(書き込みは入れない)。元のPDFが無い白紙のページは、書き込みを図面とみなす
    const w = b[2] - b[0], h = b[3] - b[1]; if (p.src) return Viewer.prototype.renderTo.call({ docs: host.docs }, p, s, b[0], b[1], w, h); const c = cv(w * s, h * s), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.setTransform(...G.mul([s, 0, 0, s, -b[0] * s, -b[1] * s], R(p))); if (p.bg) S.paint(x, S.gridPrims(p.bg, p.w, p.h)); for (const a of p.annots) S.paint(x, S.shape(a, p.mmpp).prims, (i) => (host.docs === this.src?.host.docs ? this.src.img.get(i) : this.t.v.image(i))); return c;
  }
  async line(c) { const w = c.width, h = c.height, d = data(c), col = this.set.c1; free(c); const r = await this.calc.go('ink', [w, h, d, rgb(col)], [d]), n = cv(w, h); n.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.buf), w, h), 0, 0); n.col = col; return n; } // 白い地を消して、色の線だけにする
  dye(c) { const k = this.set.c1; if (!c || c.col === k) return; const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-in'; x.fillStyle = k; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'source-over'; c.col = k; }
  async tone(z) { // 写した範囲の全体。z: 1pt あたりのドット
    const s = this.src, p = s.p, T = this.T0; if (T && T.p === p && T.z / z > .75 && T.z / z < 1.8) return T; if (this.tj?.p === p) { await this.tj.w; if (this.src === s && this.T0?.p === p && this.T0.z / z > .75) return this.T0; } const w = this.pic(p, s.host, z, s.box).then((c) => this.line(c)); this.tj = { p, w: w.catch(() => {}) }; try { const c = await w; if (this.src !== s || s.p !== p) { free(c); return null; } free(this.T0?.c); return (this.T0 = { c, z, p }); } finally { this.tj = null; }
  }
  onto(T, q, z, D = this.D) { const b = this.src.box, c = cv((q[2] - q[0]) * z, (q[3] - q[1]) * z), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.setTransform(...G.mul([z, 0, 0, z, -q[0] * z, -q[1] * z], D)); const t = T.b || b; x.drawImage(T.c, t[0], t[1], t[2] - t[0], t[3] - t[1]); return c; } // 下の図面の座標に置いた、重ねる方の線
  async put2(l, k, c, B) { const d = data(c); free(c); await this.calc.go('put', [l, k, B.w, B.h, d], [d]); }
  async part(V, z, D = this.D) { const s = this.src, I = G.inv(D), b = cut(G.bboxOf(G.corners(V).map((n) => G.apply(I, n))), s.box); if (area(b) < .01) return null; const k = z * Math.hypot(D[0], D[1]), c = await this.line(await this.pic(s.p, s.host, k, b)); return { c, b: [b[0], b[1], b[0] + c.width / k, b[1] + c.height / k] }; } // 下の図面の V にあたる、重ねる方の線
  async lay(l, V, z, ok, p = this.page(), D = this.D) { // V の所を z の細かさで描いて、計算の l 番へ渡す
    const [x, t] = await Promise.all([this.pic(p, this.t.v, z, V), this.part(V, z, D)]); if (!ok() || !t) { free(x); free(t?.c); return null; } const B = { q: V, z, w: x.width, h: x.height }, o = this.onto(t, V, z, D); free(t.c); await Promise.all([this.put2(l, 'b', x, B), this.put2(l, 'a', o, B)]); return ok() ? B : null;
  }
  get tol() { return this.sc ? Math.max(.5, this.set.tol) : this.set.tol; } // スキャンした図面は、紙の伸びと線のにじみがあるので、0.5mmまでは同じとみなす
  async scans() { const A = this.app, p = this.page(), s = this.src, t = performance.now(), few = (x) => !!x?.segs && x.segs.length < 20; if (p.src && !A.snapIndex(p)) while (!A.snapIndex(p) && this.page() === p && performance.now() - t < 4000) await wait(40); return (!!p.src && few(A.snapIndex(p))) || (!!s.p.src && few(await this.index())); }
  async letters(p, docs) { if (!p.src) return []; const k = [p.src, p.idx, p.rot].join('/'), m = (this.W ||= new Map()); if (!m.has(k)) m.set(k, docs[p.src].getPage(p.idx + 1).then((g) => charsOf(g, G.mul(R(p), G.inv(pageMatrix(p))))).catch(() => [])); return m.get(k); }
  async texts() { // 同じ場所にあるのに、字が違う所(寸法の数字など)。小さな字は、絵だけでは見分けにくい
    const p = this.page(), s = this.src, D = this.D, k = key([D, s.p.id, s.p.rot, s.box, p.id, p.rot]); if (this.TX?.k === k) return; const [A, B] = await Promise.all([this.letters(s.p, s.host.docs), this.letters(p, this.t.v.docs)]), words = (L) => { const m = new Map(); for (const c of L) { if (!m.has(c.it)) m.set(c.it, []); c.i = m.get(c.it).push(c.c) - 1; } for (const c of L) c.w ??= m.get(c.it).join(''); return L; }, put = (L, M) => words(L).map((c) => { const q = c.q.map((x) => G.apply(M, x)), b = G.bboxOf(q); return { c: c.c, w: c.w, i: c.i, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, h: G.dist(q[0], q[3]), b }; }); this.TX = { k, r: swaps(put(A.filter((c) => has(s.box, G.bboxOf(c.q))), D), put(B, [1, 0, 0, 1, 0, 0])) };
  }
  opt(B, q, c) { const u = MM * B.z, d = u > 9, px = (b) => b.map((n, i) => (n - B.q[i % 2]) * B.z), cell = Math.max(6, Math.round(2.5 * u)), f = this.sc ? 8 : 1; return { q: q.map(px), r: Math.max(1, Math.round(this.tol * u)), cell, min: Math.max(3, Math.round(.02 * f * u * u)), tot: Math.max(d ? 4 : 6, Math.round(.025 * f * u * u)), hot: this.TX.r.map((r) => px(r.b)), clip: c && px(c).map(Math.round) }; }
  look() { const s = this.set; return { c1: rgb(s.c1), c2: rgb(s.c2), op: s.op, same: s.same }; }
  bk(p) { return p.src ? `${p.id}/${p.src}/${p.idx}/${p.rot}` : key([p.id, p.rot, p.annots]); }
  async shot(l, B, L) { const r = await this.calc.go('pic', [l, L]), c = cv(B.w, B.h); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.buf), B.w, B.h), 0, 0); return c; }
  async lv0(g, all) { // all: 「重ねるだけ」でも、比べる用意をする
    const p = this.page(), s = this.src, q = this.quad(), F = sheet(p), b = cut(G.bboxOf(q), F), ok = () => g == null || g === this.gen; this.out = area(b) < 1; if (this.out) { this.boxes = []; free(this.P0?.c); this.P0 = null; return; } const Q = cut(fat(b, 26), F), z1 = Math.min(FINE / MM, Math.sqrt(MAX0 / area(Q))); if (!this.diff && !all) { await this.tone(z1 * this.k); this.t.v.draw(); return; }
    let B = this.B0; const bk = this.bk(p), tp = this.tone((B?.k === bk && has(B.q, b) ? B.z : z1) * this.k); tp.catch(() => {}); if (!B || B.k !== bk || !has(B.q, b)) { const c = await this.pic(p, this.t.v, z1, Q); if (!ok()) return free(c); B = { k: bk, q: Q, z: z1, w: c.width, h: c.height }; await this.put2(0, 'b', c, B); this.B0 = B; this.A0 = ''; }
    const T = await tp; if (!T || !ok()) return; const M = this.mk, ak = key([M, B, T.z, s.box, s.p.id]); if (this.A0 !== ak) { await this.put2(0, 'a', this.onto(T, B.q, B.z), B); this.A0 = ak; this.M0 = M; this.R0 = ''; if (!ok()) return; } if (!this.diff) return;
    this.sc = await this.scans(); if (!ok()) return; const rk = ak + this.tol; if (this.R0 !== rk) { await this.texts(); if (!ok()) return; const l = await this.calc.go('run', [0, this.opt(B, q)]); if (!ok()) return; this.mine(l.map((x) => x.map((n, i) => n / B.z + B.q[i % 2]))); this.R0 = rk; this.C0 = ''; }
    await this.face(ok);
  }
  async face(ok) { const B = this.B0, p = this.page(), L = this.look(), k = this.R0 + key(L) + (this.full === this.R0), m = this.M0; if (this.C0 !== k) { const c = await this.shot(0, B, L); if (!ok()) return free(c); free(this.P0?.c); this.P0 = { c, q: B.q, m, id: p.id }; this.C0 = k; } this.t.v.draw(); this.t.overlay(); this.win.state(); }
  mine(l) { this.say = l.map((b) => { const t = this.TX.r.filter((r) => G.boxHit(r.b, b)).slice(0, 2); return t.length ? [t.map((r) => r.a).join(' '), t.map((r) => r.n).join(' ')] : null; }); const I = G.inv(R(this.page())), c = this.boxes[this.cur], n = l.map((b) => G.bboxOf(G.corners(b).map((q) => G.apply(I, q)))); this.cur = c ? n.findIndex((b) => G.boxHit(b, c)) : -1; this.boxes = n; } // 選んでいた所は、選んだままに
  async lv1(g) {
    const v = this.t.v, p = this.page(), r = v.rectOf(p.id), d = this.diff, z = v.v.z * v.dpr, z0 = this.out ? 1e9 : d ? this.B0.z : (this.T0?.z || 1e9) / this.k, none = () => { free(this.P1?.c); this.P1 = null; this.A1 = ''; }, ok = () => g === this.gen; if (!r?.on || z <= z0 * 1.12) return none();
    const a = v.toWorld(0, 0), e = v.toWorld(v.W, v.H), q = this.quad(), F = cut(G.bboxOf(q), sheet(p)), see = cut([a[0] - r.x, a[1] - r.y, e[0] - r.x, e[1] - r.y], F); if (area(see) < .5) return none(); const V = cut(fat(see, 3 * MM), sheet(p)), z1 = Math.min(z, Math.sqrt(MAX1 / area(V))); if (z1 <= z0 * 1.12) return none();
    const m = this.mk, ak = key([this.bk(p), this.src.p.id, V.map((n) => Math.round(n * 50)), Math.round(z1 * 100), m, d]);
    if (this.A1 !== ak) { this.R1 = ''; if (!d) { const t = await this.part(V, z1); if (!ok() || !t) return free(t?.c); free(this.P1?.c); this.P1 = { ...t, m, id: p.id, over: true }; this.A1 = ak; v.draw(); return; } const B = await this.lay(1, V, z1, ok); if (!B) return; this.B1 = B; this.A1 = ak; }
    if (!d) return; const B = this.B1, rk = ak + this.tol; if (this.R1 !== rk) { await this.calc.go('run', [1, this.opt(B, q)]); this.R1 = rk; this.C1 = ''; if (!ok()) return; } const L = this.look(), ck = rk + key(L); if (this.C1 !== ck || !this.P1) { const c = await this.shot(1, B, L); if (!ok()) return free(c); free(this.P1?.c); this.P1 = { c, q: V, m, id: p.id }; this.C1 = ck; } v.draw();
  }
  async deep(g) { // 1mmを14ドットの細かさで全体を調べ直す。高さ1.2mmの数字の、1本の線の違いまで見つかる
    const B = this.B0, p = this.page(), k = this.R0, ok = () => g === this.gen; if (!this.diff || this.out || !B || !k || this.full === k) return; if (B.z * MM > 11) { this.full = k; return; }
    if (this.F?.k !== k) { const b = cut(G.bboxOf(this.quad()), sheet(p)), w = b[2] - b[0], h = b[3] - b[1], z = Math.min(FINE / MM, Math.sqrt(MAX0 * 8 / (w * h))), m = 1.5 * MM, V = []; let x = 1, y = 1; while ((w / x + 2 * m) * (h / y + 2 * m) * z * z > MAX0) if (w / x > h / y) x++; else y++; for (let j = 0; j < y; j++) for (let i = 0; i < x; i++) V.push([b[0] + w * i / x, b[1] + h * j / y, b[0] + w * (i + 1) / x, b[1] + h * (j + 1) / y]); this.F = { k, z, m, V, i: 0, bx: [], ti: [] }; await this.calc.go('fine', [0, false]); }
    const F = this.F; this.win.state(); await wait(500); while (F.i < F.V.length) {
      if (!ok()) return; const c = F.V[F.i], V = cut(fat(c, F.m), sheet(p)), L = await this.lay(2, V, F.z, ok); if (!ok()) return; if (L) { const l = await this.calc.go('run', [2, this.opt(L, this.quad(), c)]); if (!ok()) return; await this.calc.go('fold', [2, 0, B.z / L.z, (V[0] - B.q[0]) * B.z, (V[1] - B.q[1]) * B.z]); for (const x of l) { F.bx.push(x.map((n, i) => n / L.z + V[i % 2])); F.ti.push(F.i); } } F.i++; this.win.state();
    }
    if (!ok()) return; await this.calc.go('fine', [0, true]); await this.calc.go('free', [2]); this.full = k; this.mine(order(join(F.bx, 5 * MM, (i, j) => F.ti[i] !== F.ti[j]), sheet(p)[3])); await this.face(() => this.R0 === k && !!this.page());
  }
  live() { for (const x of [this.T0, this.P1?.over && this.P1]) this.dye(x?.c); if (this.diff) this.soon(60); this.t.v.draw(); this.t.overlay(); } // 色・透明度を動かしている間
  // ---- 描く ----
  draw(c, p) { // 図面の上・書き込みの下(viewer.js から呼ばれる)。座標はページ
    const o = this.on; if (!o || !this.src || this.page()?.id !== p.id) return; if (this.diff && !this.job && this.P0 && (this.P0.m !== this.mk || (!p.src && this.B0?.k !== this.bk(p)))) this.soon(120); const s = this.set, m = this.mk, P = this.P0, X = this.P1?.m === m && this.P1.id === p.id ? this.P1 : null, b = this.src.box, img = (x, q) => c.drawImage(x.c, q[0], q[1], q[2] - q[0], q[3] - q[1]); c.save(); c.imageSmoothingQuality = 'high';
    if (this.diff && P?.m === m && P.id === p.id) { c.transform(...G.inv(R(p))); img(P, P.q); if (X && !X.over) img(X, X.q); } else { c.transform(...o.M); if (s.mode === 'over' && s.low < 1 && !this.picking) { c.globalAlpha = 1 - s.low; c.fillStyle = '#fff'; c.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]); } c.globalCompositeOperation = 'multiply'; c.globalAlpha = this.picking || this.mv ? .9 : s.op; for (const x of [this.T0, X]) this.dye(x?.over || x === this.T0 ? x?.c : null); const T = this.T0?.p === this.src.p ? this.T0 : null; if (X?.over) { c.save(); c.beginPath(); c.rect(b[0], b[1], b[2] - b[0], b[3] - b[1]); c.rect(X.b[0], X.b[1], X.b[2] - X.b[0], X.b[3] - X.b[1]); c.clip('evenodd'); if (T) img(T, b); c.restore(); img(X, X.b); } else if (T) img(T, b); }
    c.restore(); if (!s.notes) return; c.save(); c.transform(...o.M); c.beginPath(); c.rect(b[0], b[1], b[2] - b[0], b[3] - b[1]); c.clip(); c.transform(...this.src.R); for (const a of this.src.p.annots) S.paint(c, S.shape(a, this.src.p.mmpp).prims, (i) => this.src.img.get(i)); c.restore();
  }
  mark(c, [x, y], t) { // 基準の印
    for (const [w, k] of [[5, 'rgba(255,255,255,.9)'], [2, OR]]) { c.strokeStyle = k; c.lineWidth = w; c.beginPath(); c.arc(x, y, 9, 0, 7); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(x + a * 4, y + b * 4); c.lineTo(x + a * 17, y + b * 17); } c.stroke(); } if (t) this.tag(c, x + 14, y - 30, t, OR);
  }
  label(c, q, i) { // 選んだ所の番号と、字の違い(重ねた方の色・下の図面の色)
    const v = this.t.v, y = q[1] > 30 ? q[1] - 27 : q[3] + 2, s = this.set, t = this.say?.[i]; c.font = '700 15px sans-serif'; const n = String(i + 1), a = c.measureText(n).width + 14, W = t ? t.map((x) => c.measureText(x).width) : [], w = a + (t ? W[0] + W[1] + 34 : 0), x = G.clamp(q[0] - 1.5, 4, Math.max(4, v.W - w - 4)); c.textAlign = 'left'; c.textBaseline = 'middle'; if (t) { c.fillStyle = '#fff'; c.fillRect(x, y, w, 25); c.strokeStyle = OR; c.lineWidth = 1.5; c.strokeRect(x, y, w, 25); c.fillStyle = s.c1; c.fillText(t[0], x + a + 8, y + 13); c.fillStyle = '#777'; c.fillText('/', x + a + W[0] + 13, y + 13); c.fillStyle = s.c2; c.fillText(t[1], x + a + W[0] + 24, y + 13); } c.fillStyle = OR; c.fillRect(x, y, a, 25); c.fillStyle = '#fff'; c.fillText(n, x + 7, y + 13);
  }
  tag(c, x, y, t, k) { c.font = '600 13px sans-serif'; const w = c.measureText(t).width + 12; c.fillStyle = k; c.fillRect(x, y, w, 20); c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(t, x + 6, y + 10.5); }
  paint(c) { // 画面の上の印(座標は画面)
    const T = this.t, v = T.v, s = this.src; if (!s) return; const p = this.page(), sp = T.m.doc.id === s.doc && T.m.page(s.p.id), sv = sp && v.rectOf(sp.id)?.on; c.save();
    if (!this.over && this.hot) {
      if (sv) { const M = v.mat(sp), I = G.inv(s.R); if (this.st !== 'range') { const b = G.bboxOf(G.corners(s.box).map((q) => G.apply(M, G.apply(I, q)))); c.strokeStyle = '#2f6fed'; c.lineWidth = 2; c.setLineDash([8, 5]); c.strokeRect(b[0], b[1], b[2] - b[0], b[3] - b[1]); c.setLineDash([]); this.tag(c, b[0] - 1, b[1] > 24 ? b[1] - 21 : b[1] + 1, tr('写した範囲'), '#2f6fed'); } if (s.b) this.mark(c, G.apply(M, G.apply(I, s.b)), tr('基準')); }
      const g = this.gh, r = g && this.T0 && v.rectOf(g.p.id); if (r) { const z = v.v.z, b = s.box; c.save(); c.transform(z, 0, 0, z, v.v.x + r.x * z, v.v.y + r.y * z); c.beginPath(); c.rect(0, 0, r.w, r.h); c.clip(); c.transform(...g.D); c.globalAlpha = .6; c.drawImage(this.T0.c, b[0], b[1], b[2] - b[0], b[3] - b[1]); c.restore(); } // 置いたときの見え方
    }
    if (p && v.rectOf(p.id)?.on) {
      if (this.diff && this.set.frame && this.P0?.m === this.mk) this.boxes.forEach((b, i) => { const q = this.scr(b, 5), on = i === this.cur; if (q[2] < 0 || q[0] > v.W || q[3] < 0 || q[1] > v.H) return; c.strokeStyle = on ? OR : 'rgba(240,120,0,.75)'; c.lineWidth = on ? 3 : 1.5; c.setLineDash(on ? [] : [5, 4]); c.strokeRect(q[0], q[1], q[2] - q[0], q[3] - q[1]); c.setLineDash([]); if (on) this.label(c, q, i); });
      const M = G.mul(v.mat(p), this.on.M); if (s.b && (this.hot || this.mv) && this.over && (this.st !== 'pb' || this.two)) this.mark(c, G.apply(M, s.b), this.st === 'on' ? '' : tr('基準')); if (this.st === 'pb') this.mark(c, G.apply(M, this.pa), this.two ? tr('2点目') : tr('基準'));
    } c.restore();
  }
  hover(s) { this.mouse = s; this.rad = 12; this.aim(s); this.t.v.live.style.cursor = this.grab(s, 12) ? 'move' : this.st === 'on' ? (s && this.hitBox(s) >= 0 ? 'pointer' : 'grab') : 'crosshair'; } // マウスを動かしたとき
  grab(s, r) { const p = this.page(), v = this.t.v; return !!(s && this.st === 'on' && this.hot && this.src.b && p && v.rectOf(p.id)?.on && G.dist(G.apply(G.mul(v.mat(p), this.on.M), this.src.b), s) <= r); } // 基準の印
  hold() { this.mv = true; this.D0 = this.D; this.t.v.draw(); }
  drag(s) { const v = this.t.v, p = this.page(), q = v.toPage(p, ...s), h = this.near(p, q, this.rad / v.v.z), o = G.apply(R(p), h ? h.q : q), a = G.apply(this.D0, this.src.b); this.t.sn = h ? { p, ...h } : null; this.on.M = G.mul(G.inv(R(p)), G.mul([1, 0, 0, 1, o[0] - a[0], o[1] - a[1]], this.D0)); v.draw(); this.eye.show({ s, p, q: h ? h.q : q, h, D: this.D, main: true, touch: this.rad > 12 }); this.t.overlay(); requestAnimationFrame(() => { if (this.eye.on) this.t.overlay(); }); }
  drop(ok) { this.mv = false; this.eye.hide(); this.t.sn = null; if (!ok && this.page()) this.on.M = G.mul(G.inv(R(this.page())), this.D0); this.soon(); this.t.v.draw(); this.t.overlay(); }
}
