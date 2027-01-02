// ホームの「残り・使用中」。残りは、ブラウザが答える「このアプリが使える量」の目安で、端末そのものの空きとは違う(Chrome・Edge はいつも約10GBと答える)
import { tr, locale } from './i18n.js';
const MB = 1048576; let now = null;
export const size = (b) => (b >= 1000 * MB ? (b / MB / 1024 >= 9.95 ? Math.round(b / MB / 1024) : (b / MB / 1024).toFixed(1)) + 'GB' : (b > 0 ? Math.max(1, Math.round(b / MB)) : 0) + 'MB');
export const roomText = () => now && [tr(`残り 約${size(now.left)}(このアプリが使える目安)`), tr(`使用中 ${size(now.used)}(スマホの写真 約${Math.max(1, Math.round(now.used / MB / 3)).toLocaleString(locale())}枚分)`)]; // 写真は1枚3MBとして
export async function room() {
  const E = document.querySelector('#room'), $ = (s) => E.querySelector(s), e = await navigator.storage?.estimate?.().catch(() => null); if (!e || !(e.quota > 0)) { now = null; E.hidden = true; return; }
  const used = e.usage || 0, left = Math.max(0, e.quota - used), low = left < 300 * MB || left < e.quota * .1; now = { used, left }; E.hidden = false; E.classList.toggle('low', low); [$('b').textContent, $('span').textContent] = roomText(); $('i').style.width = Math.max(1, Math.min(100, used / e.quota * 100)) + '%'; $('small').hidden = !low;
}
