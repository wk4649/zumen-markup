// 署名つきの追加の画面。作者の署名があるファイルだけを受け取り、この端末の中だけにしまって開けるようにする(sw.js が extra/ として渡す)
// ファイル: { tf: 'extra', sig, body } / body(文字列) = { name: { ja, vi }, who: この人のときだけ出す, files: { 名前: base64 } }
import { raw, pick } from './i18n.js';
const PUB = 'BHeO1aTMui5DUejSevykS7BPmp7SyI69GfOyWn0TSrnnzanj4FvWdYhAWAGVZX7dEfNHZT7qQMVGcdSbX/YphzM=', C = 'tfextra', AT = new URL('../extra/', import.meta.url), bin = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', png: 'image/png' };
const CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; worker-src 'self' blob:; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
export async function open(j) { // 署名が合えば中身。合わなければ null
  try { const k = await crypto.subtle.importKey('raw', bin(PUB), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']); if (!await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, bin(j.sig), new TextEncoder().encode(j.body))) return null; const b = JSON.parse(j.body); return b.files['index.html'] && b.name?.ja && b.who ? b : null; } catch { return null; }
}
const meta = async () => { try { return await (await caches.match(new URL('meta.json', AT), { cacheName: C }))?.json(); /* 持っていない端末に、空の控えを作らない */ } catch { return null; } };
export async function put(b) { // 前の物と丸ごと入れ替える
  await caches.delete(C); const c = await caches.open(C); for (const [n, v] of Object.entries(b.files)) if (/^[\w.-]+$/.test(n)) await c.put(new URL(n, AT), new Response(bin(v), { headers: { 'Content-Type': TYPE[n.split('.').pop()] || 'application/octet-stream', 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff' } }));
  await c.put(new URL('meta.json', AT), new Response(JSON.stringify({ name: b.name, who: b.who, at: b.at }), { headers: { 'Content-Type': TYPE.json } }));
}
export async function take(app, j) { // ファイルを受け取ったとき
  const { ui } = app, b = await open(j); if (!b) return ui.dialog('読み込めませんでした', 'このアプリの作者が作ったファイルではありません。', [['閉じる', true, 'primary']]);
  const n = pick(b.name.ja, b.name.vi || b.name.ja); if (!await ui.confirm('画面を足す', raw(n), '足す')) return; await put(b); await show(app); ui.toast(document.querySelector('#extra') ? 'ホームにボタンを足しました' : 'この名前では使えません');
}
export async function show(app) { // 決まった人が使っているときだけ、ホームにボタンを出す
  document.querySelector('#extra')?.remove(); const m = await meta(); if (!m || m.who !== app.set.author || document.querySelector('#extra')) return; const b = document.createElement('button'); b.id = 'extra'; b.type = 'button'; b.textContent = pick(m.name.ja, m.name.vi || m.name.ja);
  b.onclick = async () => { if (!navigator.serviceWorker?.controller) return app.ui.toast('アプリを開き直してから、もう一度押してください'); await app.flush(true); location.href = new URL('index.html', AT); }; document.querySelector('.hb').append(b);
}
