// 囲んで選んだ物の上に出す「グループにする」「グループを解除」
import * as G from './geom.js';
import { tr } from './i18n.js';
export const isGroup = (l) => l.length > 1 && !!l[0].gid && l.every((a) => a.gid === l[0].gid);
export class GroupBar {
  constructor(t) { this.t = t; }
  paint(g) {
    const B = document.querySelector('#groupbar'), T = this.t, V = T.v, f = !g && ['select', 'lasso'].includes(T.tool) && T.m.sel.size > 1 ? T.frame() : null; if (!f || f.l.length < 2 || !V.rectOf(f.p.id)?.on) { B.hidden = true; return; }
    const on = isGroup(f.l.map((x) => x.a)), n = f.l.length, k = [on, n, tr('グループにする')].join();
    if (B.dataset.k !== k) { B.dataset.k = k; const { el, btnT } = T.ui.kit; B.replaceChildren(...(on ? [el('span', {}, `グループ(${n}個)`), btnT('ungroup', 'グループを解除', () => T.group(false))] : [btnT('group', `グループにする(${n}個)`, () => T.group(true), { className: 'primary' })])); }
    const H = T.handles(f), b = G.bboxOf([...H.box, ...H.H.map((h) => h.s)]), c = G.bboxOf(H.box); B.hidden = c[2] < 0 || c[0] > V.W || c[3] < 0 || c[1] > V.H; if (B.hidden) return; // 回すつまみもふさがない
    const w = B.offsetWidth, h = B.offsetHeight, y = b[1] - h - 14 >= 6 ? b[1] - h - 14 : b[3] + h + 14 <= V.H - 6 ? b[3] + 14 : Math.max(6, c[1] + 18); B.style.left = G.clamp((c[0] + c[2] - w) / 2, 6, Math.max(6, V.W - w - 6)) + 'px'; B.style.top = y + 'px';
  }
}
