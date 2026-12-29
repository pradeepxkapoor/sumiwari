import * as C from '../engine/convex.js';
import {bridges} from '../engine/cables.js';
import {district,beyond} from './district.js';
const M = (o) => { const a = []; for (const k in o) a[k] = o[k]; return a; };
export const city = {
  id: 'city', name: 'The Emptied City', kanji: '都', music: 'city', seed: 23,
  palette: {realm:1,air:.00123,airTint:'#ffb366',
    ink:'#0d111e',shade:'#1b2435',haze:'#ecc392',rim:'#ff8a3c',glow:'#ff4e14',bone:'#fff1d9',impact:'#fb5216',hazeNear:48,hazeFar:185,rays:.381,raysC:'#fff0ce',sunDir:[-.898,.394,.398],
    sky: { top:'#3b6072', low:'#f9cf9c', sunC: '#fff2cd', disc:[-.251,.241,-1],sunR:.159, cloudA: '#efc299', cloudB: '#ffedca', cloudC: '#c69976', cloudH: 0.218, cloudY: -0.03, ridge: '#7d7a78', ridge2: '#b59d88', ridgeH: 0.05, stripes: 0, veins: 0,soft:.51,shift:-.1,halo:.534,haloC:'#ffe0a8' },
    mats: M({
      0: ['#6a3a22', '#ff8a3a', '#ffc27a', 0, 0.42, 0.9, 0.4], 1: ['#5b3a86', '#8a63c4', '#ffc27a', 0, 0.5, 0.4, 0.3], 2: ['#8a4a20', '#ff9240', '#f0c898', 1, 0.8, 0.5, 0.4], 3: ['#a8501a', '#ff7a1c', '#f3dcb8', 1, 0.3, 0.85, 0.3],
      4: ['#a89c88', '#efe4d0', '#fff6e6', 1, 0.3, 0.5, 0.1], 5: ['#685040','#e4c7a2','#ee8f3b',2,.346,.811, 0.35], 6: ['#3a2a30', '#e86a2c', '#ff9a50', 3, 1, 0, 1], 7: ['#5a4634', '#f09050', '#ffd090', 0, 0.8, 0.6, 0.4], 8: ['#3a3440', '#b3a695', '#ffb870', 1, 0.6, 0.4, 1], 9: ['#8d6bc0', '#b494e0', '#f1e8d6', 3, 1, 0, 0],
      10: ['#682f1d','#ff6914','#fca336',2,.309,.64, 0], 11: ['#a05a3c', '#f6b45c', '#ffd890', 0, 1.2, 1, 0.2], 12: ['#4b3a5a', '#e8702c', '#ffb070', 1, 0.4, 0.9, 1], 13: ['#fff0d0', '#fffaf0', '#ffffff', 3, 1, 0, 0],
    }),
  },
  veils:{n:41,near:15,far:63,at:[6,-32],y:[.2,10],size:[38,5.41],tint:'#edaa60',tint2:'#ffebca',alpha:.177,speed:1.5,seed:91},wind:[2.1,-.22,.7],
  fx: { dustA: '#b3977a', dustB: '#e6cfab', dustC: '#776458', smokeA: '#2b2530', smokeB: '#574c58', smokeC: '#0d0b14', slash: '#7a4fd0', fA: '#d8360a' },
  leaves: { light: '#3a2a4a' }, flecks: ['#e9d3ae', '#ff6a13'],
  ground:{mid:'#82443d',lit:'#da6a32',tex:2,scale:.167,line:.66,patch:'#4d282d',patchAmt:.238},
  spawn:[1.54,.224,36.58],look:-.272,pitch:.114, bounds: 84, height: (x, z) => { const r = Math.max(Math.abs(x) - 62, Math.abs(z) - 62, 0); return Math.min(r, 30) * 0.05 * Math.sin(x * 0.2 + z * 0.15) - 0.1; },
  build:k=>district(k,arch),supports:bridges,extras:beyond,
};
// one bay of an arcade: pier, voussoirs, spandrel, cornice
export function arch(k, x, z, ry, W, H, T, decay = 0, full = 1, y0 = 0, mat = 'concrete') {
  k.push(x, y0, z, ry); const p = W * 0.2, r = (W - p) / 2, sp = H - r - 1.15, g = y0 === 0, R = () => k.r() > decay;
  for (const s of [-1]) { const n = Math.max(2, Math.round(sp / 2.1)); for (let i = 0; i < n; i++) k.box(p, sp / n - 0.01, T, mat, s * W / 2, sp * (i + 0.5) / n, 0, 0, { ground: g && i === 0 }); k.put([C.box(p + 0.35, 0.3, T + 0.3, 0, 0, 0, 0.86)], mat, s * W / 2, sp + 0.15, 0, 0, 0, Math.PI); }
  if (full === 0) { k.pop(); return; }
  if(full===1){ const n = Math.max(2, Math.round(sp / 2.1)); for (let i = 0; i < n; i++) k.box(p - 0.02, sp / n - 0.01, T - 0.02, mat, W / 2, sp * (i + 0.5) / n, 0, 0, { ground: g && i === 0 }); k.put([C.box(p + 0.35, 0.3, T + 0.3, 0, 0, 0, 0.86)], mat, W / 2, sp + 0.15, 0, 0, 0, Math.PI); }
  const N = 7, cy = sp + 0.3, top = H - 0.42 - cy; for (let i = 0; i < N; i++) { // ring stones reach up to the flat top so the bay reads as one wall
    if (!R()) continue; const a0 = Math.PI * (1 - i / N), a1 = Math.PI * (1 - (i + 1) / N), P = (a) => { const c = Math.cos(a), s = Math.sin(a), k1 = Math.min(Math.abs(c) > 1e-3 ? (W / 2) / Math.abs(c) : 1e9, s > 1e-3 ? top / s : 1e9); return [c * k1, s * k1]; };
    const A = [Math.cos(a0) * r, Math.sin(a0) * r], B = [Math.cos(a1) * r, Math.sin(a1) * r], O0 = P(a0), O1 = P(a1), poly = [A, B, O1]; if (Math.abs(O0[0] - O1[0]) > 1e-3 && Math.abs(O0[1] - O1[1]) > 1e-3) poly.push([Math.sign(O0[0] + O1[0]) * W / 2, top]); poly.push(O0);
    k.put(C.extrude(poly.map(([u, v]) => [u * 0.998, v]), -T / 2, T / 2), mat, 0, cy, 0, 0, 0, 0, { grain: 1 }); }
  if (decay < 0.5) for (const s of [-0.5, 0.5]) if (R()) k.put([C.box(W / 2 - 0.01, 0.4, T + 0.5, 0, 0, 0, 1, 0.86)], mat, s * W / 2, H - 0.2, 0, 0, 0, 0);
  k.pop();
}
