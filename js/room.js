// ホームの「使用中・残り」: ブラウザが答える目安を表示する(端末の本当の空きとは少し違う)
import { tr } from './i18n.js';
const MB = 1048576;
export const size = (b) => (b >= 1000 * MB ? (b / MB / 1024 >= 9.95 ? Math.round(b / MB / 1024) : (b / MB / 1024).toFixed(1)) + 'GB' : (b > 0 ? Math.max(1, Math.round(b / MB)) : 0) + 'MB');
export async function room() {
  const E = document.querySelector('#room'), e = await navigator.storage?.estimate?.().catch(() => null); if (!e || !(e.quota > 0)) { E.hidden = true; return; }
  const left = Math.max(0, e.quota - (e.usage || 0)), low = left < 300 * MB || left < e.quota * .1; E.hidden = false; E.classList.toggle('low', low); E.querySelector('span').textContent = tr(`使用中 ${size(e.usage || 0)} / 残りの目安 約${size(left)}`); E.querySelector('i').style.width = Math.max(1, Math.min(100, (e.usage || 0) / e.quota * 100)) + '%'; E.querySelector('small').hidden = !low;
}
