// ホームの「使用中」: このアプリが端末の中で使っている大きさ。ブラウザの答える「残り」は、端末の本当の空きではない(Chromeはいつも約10GB)ので出さない
import { tr, locale } from './i18n.js';
const MB = 1048576; let used = null;
export const size = (b) => (b >= 1000 * MB ? (b / MB / 1024 >= 9.95 ? Math.round(b / MB / 1024) : (b / MB / 1024).toFixed(1)) + 'GB' : (b > 0 ? Math.max(1, Math.round(b / MB)) : 0) + 'MB');
export const usedText = () => (used == null ? '' : tr(`このアプリの使用中 ${size(used)}(スマホの写真 約${Math.max(1, Math.round(used / MB / 3)).toLocaleString(locale())}枚分)`)); // 写真は1枚3MBとして
export async function room() {
  const E = document.querySelector('#room'), e = await navigator.storage?.estimate?.().catch(() => null); if (!e || !(e.quota > 0)) { used = null; E.hidden = true; return; }
  used = e.usage || 0; const left = Math.max(0, e.quota - used), low = left < 300 * MB || left < e.quota * .1; E.hidden = false; E.classList.toggle('low', low); E.querySelector('span').textContent = usedText(); E.querySelector('small').hidden = !low;
}
