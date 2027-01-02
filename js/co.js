// 共同作業: 共有フォルダ(Box Driveなど)に、図面のコピーと「1人1ファイル」の書き込みを置いて見せ合う
// session.json=図面の構成 / s0.pdf…=図面 / w_<人>.json=その人の書き込み / a_<id>.txt=絵や音声(書いたら変えない)
import * as G from './geom.js';
import * as S from './shapes.js';
import * as DB from './store.js';
import { raw, tr, locale } from './i18n.js';
const TICK = 5000, WAIT = 2000, MAX = 60e6, COL = ['#7a3fc4', '#0b7a53', '#b3560a', '#0a6fb8', '#b0246b', '#5c6b00', '#3a4a9f', '#8a3b2a'], $ = (s) => document.querySelector(s), OKID = /^[a-z0-9]{4,40}$/, ASSET = /^data:(image\/(png|jpeg|webp|gif)|audio\/[\w.+-]+)[;,]/;
const num = (v) => typeof v === 'number' && isFinite(v), str = (v, n) => String(v ?? '').slice(0, n), safe = (n) => str(n, 80).replace(/[\\/:*?"<>|.]/g, '_').trim() || '図面';
export const NOTES = [
  ['見える人', '選んだフォルダに入れる人は全員、図面と書き込みを見られます。必要な人だけのフォルダを使ってください'],
  ['フォルダに置くもの', '図面のコピーと書き込みを置きます。元のPDFは変わりません。中のファイルは、名前を変えたり消したりしないでください'],
  ['遅れて届く', 'ほかの人の書き込みは、10〜15秒ほど遅れて出ます。通信が悪いと、もっとかかります'],
  ['手分けする', '同じ所を二人で直さないように、担当のページを先に決めてください'],
  ['直せるのは自分の分だけ', 'ほかの人の書き込みは見るだけです。直してほしいときは、そばに書いて伝えてください'],
  ['ページの変更は伝わらない', 'ページの追加・削除・回転・並べ替えは、自分の画面だけに効きます。図面が新しい版になったら、共同作業を新しく始めてください'],
  ['保存と印刷', 'ふつうの保存・印刷・出図に入るのは、自分の書き込みだけです。最後に「全員分を1つのPDFにする」を使ってください'],
  ['墨消し', '墨消しをしても、共有フォルダの図面には元の内容が残ります。隠したい内容がある図面では使わないでください'],
  ['閉じる前に', '画面の上の表示が「同期済み」になってから閉じてください。開き直したら「続ける」を押します'],
  ['使える端末', 'Box Driveなどで共有フォルダを開けるパソコンとSurfaceの、ChromeかEdgeで使えます。iPad・iPhoneでは使えません'],
];
export const can = () => typeof window.showDirectoryPicker === 'function';
const read = async (d, n) => { const f = await (await d.getFileHandle(n)).getFile(); if (f.size > MAX) throw new Error('big'); return f; };
const write = async (d, n, b) => { const w = await (await d.getFileHandle(n, { create: true })).createWritable(); try { await w.write(b); await w.close(); } catch (e) { await w.abort?.().catch(() => {}); throw e; } };
const has = (d, n) => d.getFileHandle(n).then(() => true, (e) => { if (e.name === 'NotFoundError') return false; throw e; });
export function readSession(j) { // 受け取った構成を確かめる
  if (j?.v !== 1 || !OKID.test(j.sid) || !Array.isArray(j.sources) || !Array.isArray(j.pages) || !j.pages.length || j.pages.length > 5000) return null; const seen = new Set();
  const sources = j.sources.map((s, i) => ({ n: `s${i}.pdf`, size: +s?.size || 0 })), pages = j.pages.map((p) => { if (!OKID.test(p?.id) || seen.has(p.id) || !(p.w > 0 && p.h > 0) || ![0, 90, 180, 270].includes(p.R) || ![0, 90, 180, 270].includes(p.rot)) return null; seen.add(p.id); if (p.src != null && !(Number.isInteger(p.src) && sources[p.src] && Number.isInteger(p.idx) && p.idx >= 0)) return null; if (!Array.isArray(p.view) || p.view.length !== 4 || !p.view.every(num)) return null; return { id: p.id, src: p.src ?? null, idx: p.idx || 0, R: p.R, rot: p.rot, w: +p.w, h: +p.h, view: p.view, mmpp: p.mmpp > 0 ? +p.mmpp : 0, annots: [], ...(p.mark ? { mark: str(p.mark, 100) } : {}), ...(p.dn != null ? { dn: str(p.dn, 60) } : {}), ...(p.src == null && p.bg ? { bg: str(p.bg, 20) } : {}) }; });
  return pages.includes(null) ? null : { sid: j.sid, name: safe(j.name), by: str(j.by, 40), at: +j.at || 0, sources, pages };
}
export function readPerson(j, sid) { // ほかの人のファイルを確かめる
  if (j?.v !== 1 || j.sid !== sid || !OKID.test(j.pid) || typeof j.pages !== 'object' || !j.pages) return null; const pages = new Map(); let n = 0;
  for (const [id, l] of Object.entries(j.pages)) { if (!OKID.test(id) || !Array.isArray(l)) continue; const a = l.slice(0, 20000).map(S.sanitize).filter((x) => x && (!x.asset || OKID.test(x.asset))); if (a.length) { pages.set(id, a); n += a.length; } }
  return { pid: j.pid, name: str(j.name, 40).trim() || '?', at: +j.at || 0, pages, n };
}
export class Co {
  constructor(app) {
    this.hold = true; // 使用禁止・確認中。確認がすんだら false にする(ホームの index.html の札と、使い方の案内も外す)
    this.app = app; this.E = $('#co'); this.stop(); this.names = true; app.v.extra = (c, p, vb) => this.paint(c, p, vb); app.v.more = (id) => this.assets[id];
    app.m.addEventListener('change', () => { if (this.on) { this.dirty = true; clearTimeout(this.wt); this.wt = setTimeout(() => this.sync(), WAIT); this.chip(); } });
    document.addEventListener('visibilitychange', () => { if (this.on) this.sync(); });
  }
  stop() { clearTimeout(this.wt); clearTimeout(this.tt); this.free?.(); this.free = null; this.on = false; this.state = ''; this.people = new Map(); this.assets = {}; this.keys = new Map(); this.sent = null; this.dirty = false; this.last = 0; this.hide = new Set(); this.cols = new Map(); this.gen = (this.gen || 0) + 1; if (this.E) this.E.hidden = true; }
  async me() { return (this.pid ||= (await DB.kvGet('co:me')) || (await (async () => { const i = S.uid(); await DB.kvSet('co:me', i); return i; })())); }
  get name() { return this.app.set.coName || this.app.set.author || ''; }
  // ---- 始める・参加・続ける ----
  async start(root) { // 今の図面で始める
    const A = this.app, d = A.m.doc, src = [...new Set(d.pages.map((p) => p.src).filter(Boolean))], base = tr('共同作業') + '_' + safe(d.name); let name = base, i = 1;
    for (;;) { const x = await root.getDirectoryHandle(name).catch((e) => { if (e.name === 'NotFoundError') return null; throw e; }); if (!x) break; name = `${base}_${++i}`; }
    const dir = await root.getDirectoryHandle(name, { create: true }), sources = []; for (const [k, s] of src.entries()) { const b = await DB.getFile(s); await write(dir, `s${k}.pdf`, b); sources.push({ size: b.length ?? b.byteLength }); }
    const j = { v: 1, sid: S.uid(), name: d.name, by: this.name, at: Date.now(), sources, pages: d.pages.map((p) => ({ id: p.id, src: p.src ? src.indexOf(p.src) : null, idx: p.idx, R: p.R, rot: p.rot, w: p.w, h: p.h, view: p.view, mmpp: p.mmpp, mark: p.mark, dn: p.dn, bg: p.bg })) }; await write(dir, 'session.json', JSON.stringify(j));
    d.co = { sid: j.sid, dir, folder: name }; await A.flush(true); await this.open(true); return name;
  }
  async find(root) { // フォルダの中の共同作業を集める
    const get = async (dir) => { try { const s = readSession(JSON.parse(await (await read(dir, 'session.json')).text())); return s && { dir, s }; } catch (e) { if (e.name === 'NotFoundError' || e instanceof SyntaxError) return null; throw e; } }, own = await get(root); if (own) return [own]; const L = []; let n = 0;
    for await (const h of root.values()) if (h.kind === 'directory' && n++ < 300) { const x = await get(h).catch(() => null); if (x) L.push(x); } return L.sort((a, b) => b.s.at - a.s.at);
  }
  async join({ dir, s }) {
    const A = this.app, old = (await DB.listDocs()).find((d) => d.co?.sid === s.sid); if (old) { old.co = { sid: s.sid, dir, folder: dir.name }; await DB.putDoc(old); if (A.m.doc) await A.leave(); return A.openStored(old.id); }
    const ids = [], by = {}; for (const x of s.sources) { let f = null; try { f = await read(dir, x.n); } catch (e) { if (e.name !== 'NotFoundError') throw e; } if (!f || f.size !== x.size) { const e = new Error(tr('図面がまだフォルダに届いていません。少し待ってから、もう一度お試しください。')); e.co = true; throw e; } const id = S.uid(), b = new Uint8Array(await f.arrayBuffer()); ids.push(id); by[id] = b; await DB.putFile(id, b); }
    const me = await this.me(), assets = {}; let mine = null; try { mine = readPerson(JSON.parse(await (await read(dir, `w_${me}.json`)).text()), s.sid); } catch (e) { if (e.name !== 'NotFoundError' && !(e instanceof SyntaxError)) throw e; } // 前にこの端末で書いた分は引き継ぐ
    if (mine) for (const l of mine.pages.values()) for (const a of l) if (a.asset && !assets[a.asset]) { const t = await read(dir, `a_${a.asset}.txt`).then((f) => f.text()).catch(() => ''); if (ASSET.test(t)) assets[a.asset] = t; }
    if (A.m.doc) await A.leave(); const doc = { id: S.uid(), name: s.name, sources: ids, pages: s.pages.map((p) => ({ ...p, src: p.src == null ? null : ids[p.src], annots: mine?.pages.get(p.id) || [] })), assets, foreign: 0, handle: null, updated: Date.now(), exported: Date.now(), clean: true, co: { sid: s.sid, dir, folder: dir.name } }; await A.show(doc, by); await A.flush(true);
  }
  async open(ask) { // 図面を開いたときに続ける。ask: 押した直後(許可を聞ける)
    if (this.hold) return;
    const c = this.app.m.doc?.co; this.stop(); if (!c?.dir) return; const g = this.gen, q = { mode: 'readwrite' }; let p = 'granted'; try { p = (await c.dir.queryPermission?.(q)) ?? 'granted'; if (p !== 'granted' && ask) p = await c.dir.requestPermission(q); } catch (e) { console.warn(e); p = 'prompt'; } if (g !== this.gen) return;
    if (p !== 'granted') { this.state = 'perm'; return this.chip(); } await this.me(); const ok = await this.lock(c.sid); if (g !== this.gen) { if (ok) this.free?.(); return; } if (!ok) { this.state = 'dup'; return this.chip(); }
    this.on = true; this.dirty = true; this.state = 'wait'; this.chip(); await this.sync();
  }
  lock(sid) { if (!navigator.locks) return Promise.resolve(true); return new Promise((ok) => { navigator.locks.request(`co:${sid}:${this.pid}`, { ifAvailable: true }, (l) => { if (!l) { ok(false); return; } return new Promise((r) => { this.free = r; ok(true); }); }).catch(() => ok(true)); }); }
  async close() { if (this.on && this.dirty) await Promise.race([this.sync(true), new Promise((r) => setTimeout(r, 5000))]); this.stop(); this.app.v.draw(); }
  // ---- 同期 ----
  sync(last) { clearTimeout(this.tt); const g = this.gen; return (this.run = (this.run || Promise.resolve()).then(async () => { if (g !== this.gen || !this.on) return; try { await this.push(); if (!last) await this.pull(g); if (g !== this.gen) return; this.last = Date.now(); this.state = this.dirty ? 'wait' : 'ok'; } catch (e) { if (g !== this.gen) return; console.warn('共同作業', e); if (e.name === 'NotAllowedError' || e.name === 'SecurityError') { this.stop(); this.state = 'perm'; this.chip(); return; } this.state = 'err'; } this.chip(); clearTimeout(this.tt); this.tt = setTimeout(() => this.sync(), TICK); })); }
  async push() {
    const d = this.app.m.doc, dir = d.co.dir; this.dirty = false; try {
      const pages = {}; for (const p of d.pages) if (p.annots.length) pages[p.id] = p.annots; const body = JSON.stringify({ name: this.name, pages }, (k, v) => (typeof v === 'number' && k !== 't' ? Math.round(v * 1e3) / 1e3 : v)); if (body === this.sent) return;
      for (const id of new Set(d.pages.flatMap((p) => p.annots.map((a) => a.asset)).filter(Boolean))) if (d.assets[id] && !this.keys.has('a' + id)) { if (!await has(dir, `a_${id}.txt`)) await write(dir, `a_${id}.txt`, d.assets[id]); this.keys.set('a' + id, 1); }
      await write(dir, `w_${this.pid}.json`, `{"v":1,"sid":"${d.co.sid}","pid":"${this.pid}","at":${Date.now()},${body.slice(1)}`); this.sent = body;
    } catch (e) { this.dirty = true; throw e; }
  }
  async pull(g) {
    const d = this.app.m.doc, dir = d.co.dir, seen = new Set(); let ch = false;
    for await (const [n, h] of dir.entries()) { const m = /^w_([a-z0-9]{4,40})\.json$/.exec(n); if (!m || h.kind !== 'file' || m[1] === this.pid) continue; const id = m[1]; seen.add(id);
      try { const f = await h.getFile(), k = f.lastModified + ':' + f.size; if (this.keys.get(id) === k || f.size > MAX) continue; const p = readPerson(JSON.parse(await f.text()), d.co.sid); if (g !== this.gen) return; if (!p || p.pid !== id) { this.keys.set(id, k); continue; } let miss = false;
        for (const l of p.pages.values()) for (const a of l) if (a.asset && !this.assets[a.asset] && !d.assets[a.asset]) { const t = await read(dir, `a_${a.asset}.txt`).then((x) => x.text()).catch(() => ''); if (ASSET.test(t)) this.assets[a.asset] = t; else miss = true; }
        if (g !== this.gen) return; const old = this.people.get(id); this.people.set(id, p); if (!miss) this.keys.set(id, k); ch = true; if (!old && this.last) this.app.ui.toast(raw(tr(`${p.name} さんが参加しました`))); } catch (e) { if (e.name === 'NotAllowedError') throw e; } } // 同期の途中で読めないときは次の回に読む
    for (const id of [...this.people.keys()]) if (!seen.has(id)) { this.people.delete(id); this.keys.delete(id); ch = true; } if (ch) { this.app.v.draw(); this.onlist?.(); }
  }
  // ---- 表示 ----
  color(pid) { if (!this.cols.has(pid)) this.cols.set(pid, this.cols.size); return COL[this.cols.get(pid) % COL.length]; }
  paint(c, p, vb) {
    if (!this.people.size) return; const v = this.app.v, M = v.mat(p), tags = [];
    for (const [id, w] of this.people) { if (this.hide.has(id)) continue; const L = w.pages.get(p.id); if (!L) continue; const near = []; for (const a of L) { const s = S.shape(a, p.mmpp); if (!G.boxHit(s.box, vb)) continue; S.paint(c, s.prims, (i) => v.image(i)); if (!this.names) continue; const b = G.bboxOf(G.corners(s.box).map((q) => G.apply(M, q))); if (near.some((q) => Math.abs(q[0] - b[0]) < 110 && Math.abs(q[1] - b[1]) < 70)) continue; near.push([b[0], b[1]]); tags.push([b[0], b[1], w.name, this.color(id)]); } }
    if (!tags.length) return; c.save(); c.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); c.font = '600 11px "Yu Gothic UI",Meiryo,sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'left'; for (const [x, y, n, col] of tags) { const t = n.length > 12 ? n.slice(0, 11) + '…' : n, w = c.measureText(t).width + 10; c.globalAlpha = .92; c.fillStyle = col; c.fillRect(x, y - 17, w, 16); c.globalAlpha = 1; c.fillStyle = '#fff'; c.fillText(t, x + 5, y - 8.5); } c.restore();
  }
  chip() {
    const c = this.app.m.doc?.co, E = this.E; if (!c || !this.state) { E.hidden = true; return; } const st = this.on && this.dirty && this.state === 'ok' ? 'wait' : this.state, { btnT } = this.app.ui.kit, t = { ok: `共同作業 ${this.people.size + 1}人・同期済み`, wait: '共同作業・送っています', err: '共同作業・フォルダに届きません', perm: '共同作業を続ける', dup: 'ほかの画面で共同作業中です' }[st], k = document.documentElement.lang + st + t; E.hidden = false; if (E.dataset.k === k) return; E.dataset.k = k; E.className = 'flt ' + st; E.replaceChildren(btnT('people', t, () => (this.state === 'perm' || this.state === 'dup' ? this.open(true) : coDialog(this.app))));
  }
  merged() { const by = this.app.set.author || this.name; return { ...this.app.m.doc, assets: { ...this.assets, ...this.app.m.doc.assets }, pages: this.app.m.pages.map((p) => ({ ...p, annots: [...p.annots.map((a) => ({ ...a, author: a.author ?? by })), ...[...this.people.values()].flatMap((w) => (w.pages.get(p.id) || []).map(({ redact, ...a }) => ({ ...a, author: w.name })))] })) }; }
}
export async function coDialog(app) {
  if (app.co.hold) { const { el } = app.ui.kit; return app.ui.dialog('共同作業は使用禁止です(確認中)', [el('p', { className: 'heldbox', role: 'note' }, '安全に使えるかを確認しているため、今は使わないでください。確認が終わったら、更新履歴でお知らせします。'), ...(app.m.doc?.co ? [el('p', {}, 'この図面の共有フォルダとのやり取りは止めてあります。自分の書き込みはこの図面に残っていて、保存や印刷はいつもどおりできます。')] : [])], [['閉じる', null, 'primary']]); }
  const ui = app.ui, C = app.co, { el, btnT } = ui.kit, d = app.m.doc, fin = (x) => (e) => { act = x; e.currentTarget.closest('dialog').querySelector('.bt button').click(); }; let act = null;
  const notes = (open) => el('details', { className: 'cn', open }, el('summary', {}, '共同作業の注意点'), el('ul', {}, ...NOTES.map(([h, t]) => el('li', {}, el('b', {}, h), el('span', {}, t)))));
  if (d?.co && !C.on && can()) { await C.open(true); if (!C.on) return ui.toast(C.state === 'dup' ? 'この図面は、ほかの画面で共同作業中です' : 'フォルダを使う許可が必要です。もう一度押して「許可」を選んでください'); }
  if (d?.co && C.on) {
    const box = el('div', { className: 'cp' }), draw = () => { const all = [[null, { name: C.name, n: d.pages.reduce((s, p) => s + p.annots.length, 0), at: 0 }], ...C.people]; box.replaceChildren(...all.map(([id, w]) => el('label', { className: 'row' }, el('input', { type: 'checkbox', checked: !C.hide.has(id), disabled: !id, onchange: (e) => { if (e.target.checked) C.hide.delete(id); else C.hide.add(id); app.v.draw(); } }), el('i', { style: `background:${id ? C.color(id) : 'var(--brand)'}` }), el('span', {}, raw(w.name + (id ? '' : tr('(自分)')))), el('small', {}, raw(tr(`${w.n}件`) + (w.at ? '・' + new Date(w.at).toLocaleString(locale(), { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '')))))); if (all.length < 2) box.append(el('p', { className: 'hint' }, 'まだほかの人はいません。同じフォルダで「参加する」を押してもらってください。')); }; draw(); C.onlist = draw;
    const nm = el('input', { type: 'checkbox', checked: C.names, onchange: () => { C.names = nm.checked; app.v.draw(); } });
    await ui.dialog('共同作業', [el('p', { className: 'hint' }, raw(`${tr('フォルダ')}: ${d.co.folder}`)), box, el('label', { className: 'ck' }, nm, '書き込みに名前を付けて見せる'), btnT('save', '全員分を1つのPDFにする', fin('merge'), { className: 'ra' }), notes(false)], [['閉じる', null], ['共同作業をやめる', () => { act = 'end'; return null; }, 'danger']]); C.onlist = null;
    if (act === 'merge') return mergeAll(app); if (act === 'end' && await ui.dialog('共同作業をやめますか？', 'ほかの人の書き込みは見えなくなり、これから書く分も伝わりません。自分がこれまでに書いた分は、共有フォルダに残ります。フォルダで「参加する」を押すと、また始められます。', [['続ける', null], ['共同作業をやめる', 'yes', 'danger']]) === 'yes') { await C.close(); delete d.co; app.pending = true; await app.flush(true); C.chip(); } return;
  }
  if (!can()) return ui.dialog('共同作業', ['この端末のブラウザでは、共同作業を使えません。パソコンかSurfaceの、ChromeかEdgeで開いてください。', notes(true)], [['閉じる', null, 'primary']]);
  const name = el('input', { className: 'field', value: C.name, maxLength: 20, placeholder: '例: 山本', 'aria-label': '自分の名前' }), ok = () => { const v = name.value.trim(); if (!v) { ui.toast('自分の名前を入れてください'); name.focus(); return false; } app.set.coName = v; app.saveSet(); return true; }, go = (x) => (e) => { if (ok()) fin(x)(e); };
  await ui.dialog('共同作業', [el('p', {}, '共有フォルダを使って、同じ図面に何人かで書き込みます。'), notes(true), el('label', { className: 'fl' }, el('span', {}, '自分の名前(ほかの人に見えます)'), name), ...(d ? [el('button', { type: 'button', className: 'ra', onclick: go('start') }, 'この図面で始める(フォルダを選ぶ)')] : []), el('button', { type: 'button', className: 'ra', onclick: go('join') }, '始まっている共同作業に参加する(フォルダを選ぶ)')], [['閉じる', null]]);
  if (!act) return; let root; try { root = await window.showDirectoryPicker({ id: 'tfco', mode: 'readwrite' }); } catch (e) { if (e.name !== 'AbortError') { console.error(e); ui.toast('このフォルダは使えません。別のフォルダを選んでください'); } return; }
  try {
    if (act === 'start') { await ui.busy('共有フォルダに図面を置いています'); const n = await C.start(root); ui.busy(''); return ui.dialog('共同作業を始めました', [el('p', {}, raw(tr(`フォルダ「${n}」を作りました。`))), 'ほかの人には、アプリの「共同作業」→「参加する」で、このフォルダを選んでもらってください。'], [['閉じる', null, 'primary']]); }
    await ui.busy('共同作業をさがしています'); const L = await C.find(root); ui.busy(''); if (!L.length) return ui.dialog('共同作業が見つかりません', 'このフォルダには、始まっている共同作業がありません。始めた人にフォルダの場所を確かめてください。届くまで少し時間がかかることもあります。', [['閉じる', null, 'primary']]);
    let x = L[0]; if (L.length > 1) { x = null; await ui.dialog('どれに参加しますか？', [el('div', { className: 'sp' }, ...L.map((y) => el('button', { type: 'button', className: 'row', onclick: (e) => { x = y; e.currentTarget.closest('dialog').querySelector('.bt button').click(); } }, el('span', {}, raw(y.s.name)), el('small', {}, raw(`${y.s.by} ${new Date(y.s.at).toLocaleDateString(locale())}`)))))], [['やめる', null]]); } if (!x) return; await ui.busy('図面を開いています'); await C.join(x); ui.busy('');
  } catch (e) { console.error(e); ui.busy(''); ui.dialog('共同作業を始められませんでした', [e.co ? raw(e.message) : 'フォルダに書き込めないか、同期が止まっています。Box Driveの状態と、フォルダの権限を確かめてください。', ...(e.co ? [] : [el('p', { className: 'hint' }, raw(e.message || e.name))])], [['閉じる', null, 'primary']]); }
}
async function mergeAll(app) {
  const C = app.co, ui = app.ui; await ui.busy('みんなの書き込みを集めています'); await C.sync(); ui.busy(''); if (C.state !== 'ok' && !await ui.confirm('最新ではないかもしれません', '共有フォルダと同期できていません。今見えている書き込みだけで作りますか？', '作る')) return;
  const W = [...C.people.values()], lost = W.some((w) => [...w.pages.keys()].some((id) => !app.m.page(id))), red = W.some((w) => [...w.pages.values()].some((l) => l.some((a) => a.redact))); if ((lost || red) && !await ui.confirm('確かめてください', [lost ? tr('自分の画面で消したページにある、ほかの人の書き込みは入りません。') : '', red ? tr('ほかの人の墨消しは、黒い四角になるだけで、下の図面は消えません。') : ''].filter(Boolean).join('\n'), '作る')) return; return app.shareDialog({ all: true });
}
