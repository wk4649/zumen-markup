// 入口のパスワード画面。照合用の値(key.js)だけを持ち、パスワードは保存しない。
// 公開ページなので、プログラムを書き換えられる人まで防ぐものではない(図面は端末の中だけにあり、ここには無い)
import { KEY } from './key.js';
import { tr, lang, use } from './i18n.js';
const K = 'zumen-key', b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))), un = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), box = (n) => { try { return window[n]; } catch { return null; } };
const ok = async (t) => { try { return b64(await crypto.subtle.digest('SHA-256', un(t))) === KEY.v; } catch { return false; } };
const derive = async (pw) => { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw.normalize('NFKC').trim()), 'PBKDF2', false, ['deriveBits']); return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: un(KEY.s), iterations: KEY.n }, k, 256)); };
export function relock() { for (const n of ['sessionStorage', 'localStorage']) try { box(n)?.removeItem(K); } catch { /* 使えない環境 */ } location.reload(); }
export async function gate(setLang) { // 正しいパスワードが入るまで待つ
  const L = document.querySelector('#lock'), home = document.querySelector('#home'), open = () => { L.remove(); home.inert = false; };
  for (const n of ['sessionStorage', 'localStorage']) { let t = null; try { t = box(n)?.getItem(K); } catch { /* 使えない環境 */ } if (t && await ok(t)) return open(); }
  await new Promise((done) => {
    let miss = 0; const draw = () => {
      L.innerHTML = '<form><img src="icons/icon-192.png" alt="" width="56" height="56"><h1></h1><label class="f"><span></span><input class="field" type="password" name="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go" required></label><label class="ck"><input type="checkbox" id="lshow"><span></span></label><label class="ck"><input type="checkbox" id="lkeep"><span></span></label><p role="alert"></p><button class="primary" type="submit"></button><div class="chips lang"><button type="button" lang="ja">日本語</button><button type="button" lang="vi">Tiếng Việt</button></div></form>';
      const q = (s) => L.querySelector(s), T = [['h1', 'TF steelmark'], ['.f span', 'パスワード'], ['.ck span', '文字を表示する'], ['.ck + .ck span', 'この端末では次回から入力を省く'], ['.primary', '入る']], i = q('input[name]'), msg = q('p'), b = q('.primary'); for (const [s, t] of T) q(s).textContent = tr(t); document.title = tr('TF steelmark');
      q('#lshow').onchange = (e) => { i.type = e.target.checked ? 'text' : 'password'; }; for (const c of L.querySelectorAll('.lang button')) { c.classList.toggle('on', c.lang === lang()); c.onclick = () => { use(c.lang); setLang(c.lang); draw(); }; }
      q('form').onsubmit = async (e) => {
        e.preventDefault(); if (b.disabled) return; b.disabled = true; msg.textContent = tr('確認しています'); let t; try { t = await derive(i.value); } catch { msg.textContent = tr('この開き方ではパスワードを確認できません。https のアドレスで開いてください'); b.disabled = false; return; }
        if (await ok(t)) { try { box(q('#lkeep').checked ? 'localStorage' : 'sessionStorage').setItem(K, t); } catch { /* 記憶できなくても入れる */ } open(); done(); return; }
        miss++; if (miss > 2) await new Promise((r) => setTimeout(r, Math.min(10, miss - 1) * 1000)); msg.textContent = tr('パスワードが違います'); b.disabled = false; i.select(); i.focus();
      }; i.focus();
    }; draw(); document.documentElement.dataset.lock = 1;
  });
}
