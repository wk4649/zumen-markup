// 設定を合わせる: ツールの並び・色などの設定をファイルにして、ほかの端末で受け取る。図面・書き込み・工事の資料は入れない
import * as DB from './store.js';
import { tr, raw, locale } from './i18n.js';
import { ymd } from './prefs.js';
import { restart } from './renew.js';
import { take } from './extra.js';
// 設定の名前 → まとまり。ここに無い名前は「操作とファイル」に入る
const G = { tool: 'layout railLock railKeep presets styles pal stamp chs chw chst emw keys ruler snap osnap hold serial adds tool', place: 'ui lefty pright zoom size barMin side tabv', look: 'look', words: 'means words word wordsOwn warn', reg: 'stamps dateStamp', check: 'checks viList', me: 'coName lang' };
export const NAMES = { tool: 'ツールの並び・色・太さ・お気に入り', place: 'バーの場所・文字の大きさ・利き手', use: '操作とファイル名の決まり', words: '色の意味・よく使う言葉・注意書きのデザイン', reg: '登録したスタンプ・書き込み', check: 'チェックリスト', look: 'デザイン', me: '言語・署名' };
const OF = new Map(Object.entries(G).flatMap(([g, l]) => l.split(' ').map((k) => [k, g]))), groupOf = (k) => OF.get(k) || 'use';
const SKIP = new Set(['seen', 'upd', 'mvTip', 'rulerTip', 'base', 'author', 'ckm']), KEEP = 'before-share'; // 端末ごとの控え
const b64 = (buf) => { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }, bin = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), kind = (v) => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v), str = (v) => typeof v === 'string';

export async function pack(app, me = true) {
  const s = structuredClone(app.set); s.styles = { ...s.styles, ...s.base }; for (const k of Object.keys(s)) if (SKIP.has(k) || (!me && groupOf(k) === 'me')) delete s[k]; // お気に入りを使っている間は、元の設定が base にある
  const files = {}; for (const c of s.checks) if (c.file) { const f = await DB.getFile(c.file); if (f) files[c.file] = b64(f); } s.checks = s.checks.filter((c) => !c.file || files[c.file]);
  const photo = s.look?.photo && await DB.kvGet('photo'); return { tf: 'settings', v: 1, at: Date.now(), by: me ? app.set.author || '' : '', set: s, lib: app.lib.filter((x) => me || x.kind !== 'sign'), files, ...(photo ? { photo: b64(photo) } : {}) };
}
export function read(text) { const j = JSON.parse(String(text).replace(/^\ufeff/, '')); if (j?.tf !== 'settings' || !obj(j.set)) throw new Error('form'); return j; }
// 形の合わない物は受け取らない(壊れたファイルで動かなくならないように)
const FIT = {
  layout: (v) => v.filter(str), presets: (v, now) => v.filter((p) => obj(p) && str(p.id) && obj(p.s) && now.styles[p.t]), words: (v) => v.filter(str), dateStamp: (v) => v.filter(str), stamps: (v) => v.filter(obj),
  styles: (v, now) => ({ ...now.styles, ...now.base, ...Object.fromEntries(Object.entries(v).filter(([k, x]) => now.styles[k] && obj(x))) }), checks: (v) => v.filter((c) => obj(c) && str(c.id) && str(c.name) && (str(c.items) || /^chk-\w+$/.test(c.file))),
  means: (v) => Array.isArray(v.l) && { ...v, l: v.l.filter((x) => obj(x) && str(x.c) && str(x.t)) }, ui: (v, now) => obj(v.d) && obj(v.m) && { d: { ...now.ui.d, ...v.d }, m: { ...now.ui.m, ...v.m } },
};
const join = (old, add, eq) => [...old.map((x) => add.find((y) => eq(x, y)) || x), ...add.filter((y) => !old.some((x) => eq(x, y)))]; // 登録した物は、この端末の分も残す
const libs = (j) => (Array.isArray(j.lib) ? j.lib.filter((x) => obj(x) && str(x.id) && str(x.name) && Array.isArray(x.annots) && x.annots.length) : []);
export function groups(j) { const has = new Set(Object.keys(j.set).filter((k) => !SKIP.has(k)).map(groupOf)), L = libs(j); if (L.some((x) => x.kind === 'sign')) has.add('me'); if (L.some((x) => x.kind !== 'sign')) has.add('reg'); return Object.keys(NAMES).filter((g) => has.has(g)); }
export async function apply(app, j, on) {
  const now = app.set, n = structuredClone(now), take = (g) => on.includes(g); clearTimeout(app.sst);
  for (const [k, v] of Object.entries(j.set)) { if (SKIP.has(k) || !/^[a-zA-Z]{1,24}$/.test(k) || !take(groupOf(k)) || (now[k] != null && kind(now[k]) !== kind(v))) continue; const x = FIT[k] ? kind(v) === (/^(styles|means|ui)$/.test(k) ? 'object' : 'array') && FIT[k](v, now) : v; if (x !== false || v === false) n[k] = x; }
  if (take('tool') && obj(j.set.stamp) && !obj(j.set.styles?.stamp?.s)) n.styles = { ...n.styles, stamp: { op: 1, s: j.set.stamp, l: obj(j.set.stst) ? j.set.stst : {} } }; // 1.85までのファイル
  if (take('tool')) { n.base = {}; n.adds = Array.isArray(j.set.layout) ? +j.set.adds || 0 : now.adds; } // 古い版の並びには、足りないツールを起動時に足す
  const files = obj(j.files) ? j.files : {}, eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (take('check') && Array.isArray(j.set.checks)) { const add = n.checks.filter((c) => !c.file || str(files[c.file])); for (const c of add) if (c.file) await DB.putFile(c.file, bin(files[c.file])); n.checks = join(now.checks, add, (a, b) => a.id === b.id || (!a.file && !b.file && a.name === b.name && a.items === b.items)); n.viList = now.viList || n.viList; }
  if (take('reg') && Array.isArray(j.set.stamps)) n.stamps = join(now.stamps, n.stamps, eq);
  const lib = join(app.lib, libs(j).filter((x) => take(x.kind === 'sign' ? 'me' : 'reg')), (a, b) => a.id === b.id);
  await DB.kvSet(KEEP, { at: Date.now(), set: structuredClone(now), lib: app.lib, photo: await DB.kvGet('photo') });
  if (take('look')) { if (n.look?.photo && str(j.photo)) await DB.kvSet('photo', bin(j.photo).buffer); else if (n.look && obj(j.set.look)) n.look = { ...n.look, photo: false }; }
  await put(app, n, lib);
}
async function put(app, n, lib) { clearTimeout(app.sst); await DB.kvSet('library', lib); await DB.kvSet('settings', n); app.lib = lib; for (const k of Object.keys(app.set)) if (!(k in n)) delete app.set[k]; Object.assign(app.set, structuredClone(n)); }
export async function undo(app) { // 受け取る前の設定に戻す
  const b = await DB.kvGet(KEEP); if (!b) return false; const c = []; for (const x of b.set.checks) if (!x.file || await DB.getFile(x.file)) c.push(x);
  const old = app.set.checks.filter((x) => x.file && !c.some((y) => y.file === x.file)); await DB.kvSet('photo', b.photo ?? null); await put(app, { ...b.set, checks: c }, b.lib); for (const x of old) await DB.delFile(x.file); await DB.kvDel(KEEP); return true;
}
// ---- 画面 ----
const day = (t) => new Date(t).toLocaleString(locale(), { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
export async function shareDialog(app) {
  const { ui } = app, { el, btnT } = ui.kit, old = await DB.kvGet(KEEP).catch(() => null), me = el('input', { type: 'checkbox', checked: true }), end = (e) => e.currentTarget.closest('dialog').querySelector('.bt button').click(), go = (f) => (e) => { end(e); setTimeout(f, 30); };
  const give = async () => { try { const f = new File([JSON.stringify(await pack(app, me.checked))], `${tr('TFsteelmark設定')}_${ymd()}.txt`, { type: 'text/plain' }); await app.give(f, '設定のファイルができました', '合わせたい端末へ送ってください(LINE WORKS・AirDrop・Boxなど)。その端末で「設定を合わせる」→「設定のファイルを選ぶ」を押します。'); } catch (e) { console.error(e); ui.toast('設定のファイルを作れませんでした'); } };
  const choose = async () => { const f = await app.choose(el('input', { type: 'file', accept: '.txt,.json,text/plain,application/json' })); if (f) await receive(app, f); };
  return ui.dialog('設定を合わせる', [el('div', { className: 'shs' }, el('p', {}, 'ツールの並びや色などの設定をファイルにして、ほかの端末でも同じにできます。'),
    el('h3', {}, '1. いつもの端末で: 設定を渡す'), el('label', { className: 'ck' }, me, '名前と署名も入れる(ほかの人に渡すときは外す)'), btnT('share', '設定のファイルを作る', go(give), { className: 'primary' }),
    el('h3', {}, '2. 合わせたい端末で: 設定を受け取る'), btnT('down', '設定のファイルを選ぶ', go(choose), { className: 'primary' }),
    ...(old ? [el('h3', {}, '受け取る前の設定に戻す'), el('p', { className: 'hint' }, `${day(old.at)} に受け取る前の設定が残っています。`), btnT('undo', '前の設定に戻す', go(() => back(app)))] : []),
    el('p', { className: 'hint' }, '自動では合いません。設定を変えたときは、もう一度ファイルを渡してください。'), el('p', { className: 'hint' }, '図面・書き込み・工事の資料・計算の記録は入りません。'))], [['閉じる', null]]);
}
async function safe(app) { app.t.closeEditor(); if (app.m.doc) await app.flush(true); return !app.pending; } // 書き込みを保存できないときは進まない(知らせは flush が出す)
async function back(app) { if (!await app.ui.confirm('前の設定に戻す', '設定を受け取る前の状態に戻します。受け取った後に変えた設定や登録も、元に戻ります。図面と書き込みはそのままです。', '戻す')) return; if (!await safe(app)) return; try { await undo(app); } catch (e) { console.error(e); return app.ui.toast('設定を戻せませんでした'); } return restart(app, '前の設定に戻しました'); }
export async function receive(app, f) {
  const { ui } = app, { el } = ui.kit; let j; try { if (f.size > 300e6) throw new Error('big'); const s = await f.text(); if (/^\ufeff?\s*\{\s*"tf":\s*"extra"/.test(s)) return take(app, JSON.parse(s.replace(/^\ufeff/, ''))); j = read(s); } catch (e) { console.warn(e); return ui.dialog('読み込めませんでした', 'このアプリの設定のファイルではありません。「設定のファイルを作る」で作ったファイルを選んでください。', [['閉じる', true, 'primary']]); }
  const mine = [j.by, j.set.author].includes(app.set.author), /* 使う人の名前は入口で選ぶので、受け取らない */ L = groups(j).map((g) => [g, el('input', { type: 'checkbox', checked: g !== 'me' || mine })]);
  const on = () => L.filter(([, i]) => i.checked).map(([g]) => g), by = str(j.by) && j.by ? ` ${j.by.slice(0, 40)}` : '';
  const r = await ui.dialog('この設定に合わせますか', [el('p', {}, raw(`${tr('作った日')}: ${+j.at ? day(+j.at) : '-'}${by}`)), el('div', { className: 'shs' }, ...L.map(([g, i]) => el('label', { className: 'ck' }, i, NAMES[g]))), el('p', { className: 'hint' }, 'チェックした設定が入れ替わります。登録したスタンプ・書き込み・チェックリストは、この端末の分も残します。'), el('p', { className: 'hint' }, 'アプリを読み直します。書き込みは保存され、後から前の設定にも戻せます。')], [['やめる', null], ['この設定に合わせる', () => (on().length ? 'ok' : (ui.toast('合わせる設定を選んでください'), false)), 'primary']]); if (r !== 'ok') return;
  try { await ui.busy('設定を合わせています'); if (!await safe(app)) return ui.busy(''); await apply(app, j, on()); } catch (e) { console.error(e); ui.busy(''); return ui.dialog('設定を合わせられませんでした', e.name === 'QuotaExceededError' ? '端末の空き容量が足りません。不要な図面を一覧から削除してください。' : 'ファイルが壊れている可能性があります。もう一度作り直してください。', [['閉じる', true, 'primary']]); }
  return restart(app, '設定を合わせました');
}
