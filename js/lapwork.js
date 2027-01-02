// 重ね見の計算を、画面とは別の処理で進める(計算中も図面を動かせる)
import { Engine } from './lapdiff.js';
const E = new Engine();
onmessage = (e) => { const [id, fn, args] = e.data; if (!fn) return postMessage([id, true]); try { const r = E[fn](...args); postMessage([id, r], r?.buf ? [r.buf] : []); } catch (x) { postMessage([id, null, String(x?.message || x)]); } };
