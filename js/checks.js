// チェックリスト: ひな形の登録、図面の先頭への追加、結果の記録
import * as S from './shapes.js';
import * as G from './geom.js';
import * as DB from './store.js';
import * as IO from './pdfio.js';
import { blankPage, dispSize } from './model.js';
import { tr, raw, locale } from './i18n.js';
export const SAMPLE = [{ id: 'sample', name: '図面チェック(例)', items: '■ 図枠・一般\n図面番号・図面名称は正しいか\n最新の版(リビジョン)か\n縮尺・尺度の記載は正しいか\n■ 寸法\n通り芯・スパン寸法は合っているか\n全体寸法と各部寸法の合計は一致するか\nレベル・高さの記載は正しいか\n■ 部材\n部材符号・サイズは部材リストと一致するか\n材質の記載漏れはないか\n■ その他\n他図面との食い違いはないか\n前回の指摘は反映されているか' }];
export const SAMPLE_VI = { name: 'Kiểm tra bản vẽ (mẫu)', items: '■ Khung tên / chung\nSố và tên bản vẽ có đúng không\nCó phải phiên bản mới nhất không\nTỷ lệ ghi có đúng không\n■ Kích thước\nKích thước trục và nhịp có đúng không\nTổng kích thước có khớp với từng phần không\nCao độ ghi có đúng không\n■ Cấu kiện\nKý hiệu và kích thước cấu kiện có khớp danh sách không\nCó thiếu ghi vật liệu không\n■ Khác\nCó mâu thuẫn với bản vẽ khác không\nĐã sửa các chỗ được chỉ ra lần trước chưa' };
export const parseItems = (t) => String(t || '').split(/\r?\n/).map((l) => l.replace(/\t+/g, ' ').trim()).filter(Boolean).slice(0, 2000).map((l) => (/^[■●◆【#]/.test(l) ? { head: true, text: l.replace(/^[■●◆#]+\s*/, '').slice(0, 300) } : { text: l.replace(/^([□☐・]\s*|[-*]\s+)/, '').slice(0, 1000) })).filter((x) => x.text);

export function buildPages(tpl, info, ref) { // ひな形 → A4縦の比率のページ。高さは図面の短辺に合わせる
  const [rw, rh] = ref ? dispSize(ref) : [595, 842], H = Math.max(841.89, Math.min(rw, rh)), W = H / Math.SQRT2, k = H / 841.89, m = 36 * k, w = W - m * 2, s = 11 * k, cid = S.uid(), rows = parseItems(tpl.items), pages = [];
  if (rows[0] && !rows[0].head) rows.unshift({ head: true, text: tr('項目') }); const total = rows.filter((r) => !r.head).length, mk = (o) => ({ id: S.uid(), type: 'check', width: 1, op: 1, color: '#1c2736', x: m, w, size: s, cid, t: Date.now(), ...o });
  let y = 1e9, cur; rows.forEach((r, i) => {
    const h = r.head ? 24 * k : Math.max(30 * k, S.wrap(r.text, s, w * S.CK.memo - s * 3.2).length * s * S.LH + s * 1.1);
    if (y + h + (r.head ? 30 * k : 0) > H - m) { cur = []; pages.push(cur); cur.push(mk({ role: 'title', y: m, h: 50 * k, size: 17 * k, text: tpl.name, name: info })); y = m + 58 * k; }
    if (r.head && cur.length > 1) y += 6 * k; cur.push(mk({ role: r.head ? 'head' : 'item', y, h, text: r.text, ...(r.head ? {} : { st: 0 }) })); y += h;
  });
  return pages.map((a, i) => ({ ...blankPage(W, H), annots: a.map((x) => (x.role === 'title' ? { ...x, text: x.text + (pages.length > 1 ? ` (${i + 1}/${pages.length})` : ''), pg: `0/${total}` } : x)) }));
}
export function lists(pages) { const M = new Map(); for (const p of pages) for (const a of p.annots) if (a.type === 'check') { let l = M.get(a.cid); if (!l) M.set(a.cid, (l = { cid: a.cid, title: '', rows: [], pages: new Set() })); l.pages.add(p.id); if (a.role === 'title') l.title ||= a.text.replace(/ \(\d+\/\d+\)$/, ''); else l.rows.push(a); } return [...M.values()].map((l) => { const it = l.rows.filter((a) => a.role === 'item'); return { ...l, n: it.length, done: it.filter((a) => a.st).length, ng: it.filter((a) => a.st === 2).length }; }); }
export function setItem(m, id, patch, by = '') {
  let cid; const pages = m.pages.map((p) => { const i = p.annots.findIndex((a) => a.id === id); if (i < 0) return p; const a = p.annots[i]; cid = a.cid; const o = { ...a, ...patch }; if ('st' in patch && patch.st !== a.st) { o.ct = o.st ? Date.now() : undefined; o.by = o.st ? by : undefined; } const l = [...p.annots]; l[i] = o; return { ...p, annots: l }; }); if (!cid) return;
  const L = lists(pages).find((l) => l.cid === cid), pg = `${L.done}/${L.n}` + (L.ng ? ' ' + tr(`要修正${L.ng}`) : ''); m.commit(pages.map((p) => (p.annots.some((a) => a.cid === cid && a.role === 'title' && a.pg !== pg) ? { ...p, annots: p.annots.map((a) => (a.cid === cid && a.role === 'title' ? { ...a, pg } : a)) } : p)));
}
export const next = (st) => ((st || 0) + 1) % 4;

export class Checks {
  constructor(app) { this.app = app; } get set() { return this.app.set; } get ui() { return this.app.ui; } get m() { return this.app.m; }
  cycle(a) { setItem(this.m, a.id, { st: next(a.st) }, this.set.author); this.ui.panel(); }
  async detail(a) { // 結果と備考をまとめて入力
    const { el } = this.ui.kit, t = el('textarea', { className: 'field', value: a.memo || '', placeholder: '指摘内容など', 'aria-label': '備考' }); let st = a.st || 0; const c = el('div', { className: 'chips' }), draw = () => c.replaceChildren(...S.CKST.map((l, i) => el('button', { type: 'button', className: st === i ? 'on' : '', onclick: () => { st = i; draw(); } }, l))); draw();
    if (await this.ui.dialog(raw(a.text), [c, el('label', { className: 'f' }, '備考', t)], [['やめる', null], ['決定', true, 'primary']])) { setItem(this.m, a.id, { st, memo: t.value.trim() || undefined }, this.set.author); this.ui.panel(); }
  }
  // ---- 追加 ----
  async make(tpl, name, ref) { if (!tpl.file) return { pages: buildPages(tpl, `${name}   ${tr('作成')} ${new Date().toLocaleDateString(locale())}`, ref) }; const b = await DB.getFile(tpl.file); if (!b) throw new Error('登録したPDFが見つかりません'); const src = S.uid(), r = await IO.importPdf(b, src); await DB.putFile(src, r.bytes); return { ...r, src }; }
  async auto(doc, by) { // 開いた図面へ自動で付ける
    const T = this.set.checks.filter((t) => t.auto); if (!T.length || doc.pages.some((p) => p.annots.some((a) => a.type === 'check'))) return; const add = []; for (const t of T) try { const r = await this.make(t, doc.name, doc.pages[0]); add.push(...r.pages); if (r.src) { by[r.src] = r.bytes; doc.sources.push(r.src); Object.assign(doc.assets, r.assets); } } catch (e) { console.error(e); this.ui.toast(`「${t.name}」を付けられませんでした`); } if (add.length) { doc.pages = [...add, ...doc.pages]; doc.clean = false; }
  }
  async add(tpl) {
    try { const d = this.m.doc, v = this.app.v, r = await this.make(tpl, d.name, d.pages.find((p) => p.src && !p.annots.some((a) => a.type === 'check')) || d.pages[0]); if (r.src) { await v.load(r.src, r.bytes); d.sources.push(r.src); Object.assign(d.assets, r.assets); } this.m.commit([...r.pages, ...this.m.pages]); v.cur = 0; v.layout(); v.fit(0); if (this.ui.small()) this.ui.closePanel(); this.ui.toast(`「${tpl.name}」を先頭に追加しました`, '元に戻す', () => this.app.undo()); } catch (e) { this.app.fail(e); }
  }
  // ---- 登録 ----
  async edit(t) {
    const { el } = this.ui.kit, n = el('input', { className: 'field', value: t?.name || '', placeholder: '例: 一般図チェック' }), x = el('textarea', { className: 'field', style: 'min-height:min(300px,38vh)', value: t?.items || '', placeholder: '■ 寸法\n通り芯の寸法は合っているか\nレベルの記載は正しいか' });
    const ok = await this.ui.dialog(t ? 'チェックリストを編集' : 'チェックリストを登録', [el('label', { className: 'f' }, '名前', n), t?.file ? el('p', {}, 'PDFから登録したものです。中身を変えるときは、登録し直してください。') : el('label', { className: 'f' }, '項目(1行に1つ。■で始めると見出し。Excelからの貼り付けもできます)', x)], [['やめる', null], ['決定', () => (n.value.trim() && (t?.file || parseItems(x.value).some((i) => !i.head)) ? true : (this.ui.toast('名前と項目を入力してください'), false)), 'primary']]);
    if (ok) { const o = { name: n.value.trim().slice(0, 60), ...(t?.file ? {} : { items: x.value }) }; if (t?.id) Object.assign(t, o); else this.set.checks.push({ id: S.uid(), ...o }); this.app.saveSet(); } return ok;
  }
  async importFile() {
    const i = this.ui.kit.el('input', { type: 'file', accept: '.pdf,.txt,.csv,application/pdf,text/plain,text/csv' }), f = await this.app.choose(i); if (!f) return; const name = f.name.replace(/\.\w+$/, ''), b = new Uint8Array(await f.arrayBuffer());
    try {
      if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') { const r = await IO.importPdf(b, 'x'), id = S.uid(), file = 'chk-' + id; await DB.putFile(file, b); this.set.checks.push({ id, name, file, n: r.pages.length }); }
      else { let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { t = new TextDecoder('shift_jis').decode(b); } if (/\.csv$/i.test(f.name)) t = t.split(/\r?\n/).map((l) => l.replace(/"((?:[^"]|"")*)"/g, (_, q) => q.replace(/""/g, '"').replace(/,/g, '、')).split(',').map((c) => c.trim()).filter(Boolean).join(' ')).join('\n'); t = t.replace(/^\ufeff/, ''); if (!parseItems(t).some((q) => !q.head)) return this.ui.toast('項目が見つかりませんでした'); this.set.checks.push({ id: S.uid(), name, items: t }); }
      this.app.saveSet(); this.ui.toast(`「${name}」を登録しました`);
    } catch (e) { this.app.fail(e); }
  }
  async remove(t) { if (!await this.ui.confirm('登録から削除', `「${t.name}」を登録から削除します。図面に付けた分は残ります。`, '削除する', true)) return; this.set.checks = this.set.checks.filter((x) => x !== t); if (t.file) await DB.delFile(t.file); this.app.saveSet(); }
  manager(box) { // 登録一覧。図面を開いているときは追加ボタンも出す
    const { el, btn } = this.ui.kit, C = this.set.checks, re = async (p) => { await p; this.manager(box); }, open = !!this.m.doc;
    box.replaceChildren(...(C.length ? C.map((t) => el('div', { className: 'tpl' }, el('div', {}, el('b', {}, raw(t.name)), el('small', {}, t.file ? `PDF ${t.n}ページ` : `${parseItems(t.items).filter((i) => !i.head).length}項目`)), el('div', { className: 'tb' }, ...(open ? [el('button', { type: 'button', className: 'primary', onclick: () => this.add(t) }, '先頭に追加')] : []), btn('edit', t.name + ' を編集', () => re(this.edit(t))), btn('copy', t.name + ' を複製', () => { if (t.file) return this.ui.toast('PDFの登録は複製できません'); C.push({ ...t, id: S.uid(), name: tr(`${t.name} のコピー`), auto: false }); this.app.saveSet(); this.manager(box); }), ...(t.file ? [] : [btn('share', t.name + ' をファイルに書き出す', () => this.app.give(new File([t.items], t.name.replace(/[\\/:*?"<>|]/g, '_') + '.txt', { type: 'text/plain' }), 'ほかの端末へ渡す', '別の端末で「ファイルから登録」を選ぶと、同じチェックリストが使えます。'))]), btn('trash', t.name + ' を削除', () => re(this.remove(t)))), el('label', { className: 'ck' }, el('input', { type: 'checkbox', checked: !!t.auto, onchange: (e) => { t.auto = e.target.checked; this.app.saveSet(); } }), '図面を開いたとき自動で付ける'))) : [el('p', { className: 'empty', style: 'padding:6px 0' }, 'まだ登録がありません')]), el('div', { className: 'chips', style: 'margin-top:10px' }, el('button', { type: 'button', onclick: () => re(this.edit()) }, '新しく作る'), el('button', { type: 'button', onclick: () => re(this.importFile()) }, 'ファイルから登録(PDF・CSV・テキスト)')));
  }
  managerDialog() { const b = this.ui.kit.el('div', { style: 'max-height:62vh;overflow:auto' }); this.manager(b); return this.ui.dialog('チェックリストの登録', ['登録しておくと、図面の先頭にチェック用のページとして付けられます。', b], [['閉じる', true, 'primary']]); }
  panel(P, body) {
    P.append(body); const { el, btn, btnT } = this.ui.kit, L = lists(this.m.pages);
    for (const l of L) {
      const only = this.only, rows = l.rows.filter((a) => !only || (a.role === 'item' && !a.st)); body.append(el('div', { className: 'ckh' }, el('b', {}, raw(l.title)), el('span', {}, `${l.done}/${l.n}` + (l.ng ? '・' + tr(`要修正${l.ng}`) : ''))), el('progress', { max: l.n || 1, value: l.done, 'aria-label': '進み具合' }), el('div', { className: 'chips', style: 'margin:6px 0' }, el('button', { type: 'button', className: only ? 'on' : '', onclick: () => { this.only = !only; this.ui.panel(true); } }, '未チェックだけ'), el('button', { type: 'button', onclick: () => { this.app.v.go(this.m.pages.findIndex((p) => l.pages.has(p.id))); if (this.ui.small()) this.ui.closePanel(); } }, 'ページを開く')),
        ...rows.map((a) => (a.role === 'head' ? el('h3', {}, raw(a.text)) : el('div', { className: 'ckr s' + (a.st || 0) }, el('button', { type: 'button', className: 'st', 'aria-label': raw(`${a.text}: ${tr(S.CKST[a.st || 0])}`), onclick: () => this.cycle(a) }, el('i', {}, ['', '✓', '✕', '－'][a.st || 0]), el('span', {}, raw(a.text), ...(a.memo ? [el('small', {}, raw(a.memo))] : []))), btn('memo', '結果と備考を入力', () => this.detail(a))))), ...(only && !rows.length ? [el('p', { className: 'empty', style: 'padding:6px 0' }, 'すべて確認済みです')] : []));
    }
    const box = el('div'); body.append(el('h3', {}, L.length ? 'チェックリストを追加・登録' : '図面の先頭に付けるチェックリスト'), box); this.manager(box);
  }
}
