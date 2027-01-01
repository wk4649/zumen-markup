// 図面の上の中央に出す案内: 次に押す所と、やり直し・終わるのボタン(書式のコピー・中心線)
const $ = (s) => document.querySelector(s);
export function tip(ui, o) { // o: { t: 案内, c: 見本の色, b: [[ボタン名, 動作, 使えない]] }。なしで隠す
  const B = $('#tipbar'), { el } = ui.kit; if (!o) { B.hidden = true; return; }
  B.replaceChildren(el('p', { role: 'status' }, ...(o.c ? [el('i', { style: `background:${o.c}` })] : []), el('span', {}, o.t)), el('div', {}, ...o.b.map(([l, f, off]) => el('button', { type: 'button', onclick: f, disabled: !!off }, l)))); B.hidden = false;
}
