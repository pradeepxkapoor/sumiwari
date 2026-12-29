import * as THREE from 'three/webgpu';
import {groveLife,shore,study} from './grove.js';
import {sprig} from '../engine/boughs.js';
import {finish} from './gate.js';
import {gallery,railPost,lanternCap} from './lake-house.js';
import {ridgeRoof} from './fittings.js';
import {carve} from '../engine/carving.js';
import {mirror,POND,surface,inPond} from './pond.js';
import * as C from '../engine/convex.js';
const M = (o) => { const a = []; for (const k in o) a[k] = o[k]; return a; };
export const bamboo = {
  id: 'bamboo', name: 'The Quiet Grove', kanji: '竹', music: 'bamboo', seed: 31, tol: 0.05,
  palette: {realm:2,glowK:.42,air:.00038,airTint:'#d8d7c3',
    ink: '#10121f', shade: '#2c3437', haze: '#f4ead6', rim: '#d61f3a', glow: '#e2253f', bone: '#f3ead8', impact: '#d61f3a', hazeNear:42,hazeFar:74, sunDir: [-0.42, 0.62, -0.42],
    sky: { top: '#efe6d4', low: '#e9e0cc', sunC: '#da172c', disc: [-.174,.325,-1],sunR:.248, cloudA: '#d9d0bd', cloudB: '#e6ddca', cloudC: '#c6beac', cloudH: 0.2, cloudY: 0.02, ridge: '#a9b0a6', ridge2: '#cbccbd', ridgeH: 0.17, halo:.15, haloC:'#fff2dd' },rays:.081,raysC:'#fff0cf',
    mats: M({
      0: ['#191a23', '#8f7a60', '#e8b48a', 0, 0.5, 1, 0.1], 1: ['#221622', '#792434', '#f0b090', 0, 0.42, 0.6, 0.1], 2: ['#111325', '#4c5553', '#d8cdb8', 1, 0.8, 0.6, 0.2], 3: ['#6e7871', '#d3d0bf', '#f3ead8', 1, 0.36, 0.95, 0.1],
      4: ['#b9ae99', '#f6eedd', '#ffffff', 1, 0.3, 0.4, 0], 5: ['#7d7f78', '#d8d1bf', '#f3ead8', 2, 0.25, 0.8, 0.1], 6: ['#22242e', '#7a8a86', '#d6243f', 3, 1, 0, 0.6], 7: ['#111421','#4b6959', '#f1dcae', 0, 0.55, 0.35, 0.05], 8: ['#2a2c36', '#9a9486', '#e8c49a', 1, 0.5, 0.45, 0.5], 9: ['#cfc4ae', '#fbf5e8', '#ffffff', 3, 1, 0, 0],
      10: ['#464344', '#ada994', '#f3ead8', 1, 0.3, 0.8, 0], 11: ['#6b6350', '#d8c69a', '#f0dfb0', 0, 1.6, 1, 0.1], 12: ['#23252f', '#b8223a', '#e8505a', 1, 0.4, 0.9, 0.5], 13: ['#e8b04a', '#fff3cf', '#fff3cf', 3, 1, 0, 0],
    }),
  },
  fx: { dustA: '#cfc6b3', dustB: '#f4ecdc', dustC: '#8d8c84', smokeA: '#2a2d38', smokeB: '#5b5f66', smokeC: '#10121f', fA: '#d9541a', fB: '#ff9a2b', fC: '#fff3cf', slash: '#d61f3a' },
  lamp: .47, water: (x, z) => (inPond(x, z, 0.96) ? surface : false),
  leaves: { dark: '#141b26', light: '#4a5f58', tip:'#8fa68b' }, flecks: ['#d61f3a', '#10121f'],
  ground: { mid: '#a8a294', lit: '#efe6d3', tex: 1, scale: 0.1, line: 0.22, rake: [0, 6], patch:'#a7ac94', patchAmt:.203 },
  spawn:[-.776,.211,19.62],look:-.117,pitch:.091, bounds: 58,
  height: (x, z) => { const p = ((x - POND[0]) / POND[2]) ** 2 + ((z - POND[1]) / POND[3]) ** 2, r = Math.max(Math.hypot(x, z) - 34, 0); return -0.08 - Math.max(0, 1 - p) * .866 + Math.min(r, 26) * 0.09 * (0.6 + 0.4 * Math.sin(x * 0.13) * Math.cos(z * 0.11)); },
  grass: { n: 1500, inner: 12, tint: ['#10121f', '#3f5450', '#8a9c80'], size: [0.5, 1.25] },
  noGrass: (x, z) => (Math.abs(x - Math.sin(z * 0.16) * 2) < 3.2 && z > -16) || inPond(x, z, 1.15) || (Math.hypot(x, z - 6) < 13) || (Math.abs(x + 2) < 8 && z < -10 && z > -26),
  build(k) {
    const R = (a, b) => k.rnd(a, b), P = [];
    // stepping stones winding to the tea house
    for (let i = 0; i < 17; i++) { const z = 30 - i * 2.55, x = Math.sin(z * 0.16) * 2 + R(-0.2, 0.2); const w = R(1.5, 2.3), n = 7, poly = []; for (let j = 0; j < n; j++) { const a = (j / n) * 6.283; poly.push([Math.cos(a) * w * R(0.42, 0.55) * 1.25, Math.sin(a) * w * R(0.4, 0.5)]); } hull(poly); k.put(C.extrude(poly, -0.22, 0.02), 'paving', x, R(0, 0.05), z, R(-0.3, 0.3), -Math.PI / 2, 0, { ground: true, tag: { loose: true } }); }
    k.object('Tea house',()=>teahouse(k,-1.5,-17.5));
    k.object('Footbridge',()=>bridge(k,POND[0]+.234,POND[1]));
    // bamboo: dense walls to both sides, thinning toward the light
    const free = (x, z) => !(z<-15&&Math.abs(x+5.62)<8.87)&&!(Math.abs(x - Math.sin(z * 0.16) * 2) < 4.6 && z > -14) && !inPond(x, z, 1.2) && !(Math.abs(x + 1.5) < 9 && z < -9 && z > -27) && !P.some(([a, b]) => Math.hypot(a - x, b - z) < 1.25) && !(Math.hypot(x, z - 6) < 9.5);
    let n = 0; for (let t = 0; t < 3000 && n < 150; t++) { const a = R(0, 6.28), r = 9 + Math.pow(k.r(), 0.7) * 34, x = Math.cos(a) * r, z = Math.sin(a) * r * 0.95; if (!free(x, z)) continue; const dens = Math.sin(x * 0.32 + 2) + Math.cos(z * 0.27); if (dens < -0.2 && k.r() < 0.7) continue; P.push([x, z]); stalk(k, x, z, R(11, 19), R(0.13, 0.26)); n++; }
    for (const [x, z, s] of [[-5.6, 21, 0.95], [5.4, 9, 0.9], [7.4, -14.5, 1.1], [-7.8, -8.5, 1]]) k.lantern(x, z, s, R(0, 6), R(-0.03, 0.03));
    for (const [x, z, a, b, c] of [[4.6, 17, 2.6, 1.5, 2], [-6.4, 12, 3, 1.7, 2.2], [-9, 2, 2.2, 1.1, 1.6], [7, 1.2, 3.6, 1.9, 2.6], [22, -1, 3, 1.6, 2.4], [25.4, -14, 2.8, 2, 2], [7.2, -17.6, 2, 1.2, 1.7], [13, -18.6, 3.4, 1.8, 2.2], [-12, -20, 2.4, 1.4, 2]]) k.rock(x, z, a, b, c, 'stone', { cuts: 13, bite: 0.6, sink: 0.26 });
    k.torii(-12.651,6.48,1.19,.841,0,'lacquer');
    // Leaning stands at the entry, with a break in the right bank to see the water.
    for(const [x,z,H,r,lean] of [
      [-3.575,19.44,12.86,.216,-.124],[-3.791,18.39,14.9,.298,.087],[-4.94,18.77,17.66,.195,.185],
      [-3.74,15.47,16.12,.169,-.06],[-4.58,14.66,10.39,.239,-.145],[-5.97,11.87,12.93,.109,.169],
      [2.882,18.961,14.71,.232,-.072],[3.446,18.227,13.14,.218,.17],[4.33,18.169,16.546,.186,-.162],
      [5.71,15.942,11.737,.148,.036],[6.221,14.92,9.12,.138,.091],[4.883,13.22,13.876,.105,.064]
    ])stalk(k,x,z,H,r,lean,true);
    shore(k,bamboo);
    // bamboo fence
    for (const [x0, z0, x1, z1] of [[-10, -9.8, -10, -26], [-10, -26, 6, -26.4]]) { const L = Math.hypot(x1 - x0, z1 - z0), m = Math.round(L / 0.62); for (let i = 0; i <= m; i++) { if (k.r() < 0.06) continue; const x = x0 + (x1 - x0) * i / m, z = z0 + (z1 - z0) * i / m; k.put(C.cyl(0.075, 0.07, 1.9, 6), 'bamboo', x, 0.85, z, 0, 0, 0, { ground: true }); } for (const y of [0.55, 1.35]) { const s = Math.round(L / 2.5); for (let i = 0; i < s; i++) { const f = i / s, g = (i + 1) / s; k.beam([x0 + (x1 - x0) * f, y, z0 + (z1 - z0) * f + 0.11], [x0 + (x1 - x0) * g, y, z0 + (z1 - z0) * g + 0.11], 0.09, 0.09, 'bamboo'); } } }
  },
  extras:(stage,g)=>[mirror(stage,g),...groveLife(stage)],
};
function hull(p) { p.sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0])); return p; }
// a stalk is a chain of hollow-looking culms with raised nodes, leaves pinned to the top third
export function stalk(k,x,z,H,r,lean=0,close=false) {
  let stem;
  const accent=C.mulberry((x*4387+z*31489)|0);
  const seg = Math.max(5, Math.round(H / 1.75)), L = H / seg, lx = k.rnd(-0.012, 0.012), lz = k.rnd(-0.012, 0.012), y0 = Math.max(-0.15, 0); let px = x, pz = z, ang = k.rnd(0, 0.05), dir = k.rnd(0, 6.28); let py = bamboo.height(x, z) - 0.1;
  for (let i = 0; i < seg; i++) {
    const t = i / seg, b = 0.012 + t * t * 0.13, dx = Math.cos(dir) * b + lx+lean, dz = Math.sin(dir) * b + lz, r0 = r * (1 - t * 0.62), r1 = r * (1 - (i + 1) / seg * 0.62), l = L * (1 - t * 0.15);
    const qx = px + dx * l, qz = pz + dz * l, qy = py + l * Math.sqrt(Math.max(0.2, 1 - dx * dx - dz * dz)); const len = Math.hypot(qx - px, qy - py, qz - pz);
    const sh = [C.cyl(r0*.967,r1,len-.064,close?11:7,.023),C.cyl(r0*1.129,r0*1.067,.104,close?11:7,-len/2+.052)];
    if(close||i<4){
      const lip=finish(C.cyl(r0*1.075,r0*1.119,.028,close?11:7,-len/2+.102),9);
      sh.push(lip);
      if(close)sh.push(finish(C.cyl(r0*1.026,r0*1.008,.017,10,-len/2+.161),11));
    }
    const p = k.put(sh, 'bamboo', (px + qx) / 2, (py + qy) / 2, (pz + qz) / 2, 0, Math.atan2(qz - pz, qy - py), -Math.asin((qx - px) / len), { ground: i === 0, grain: 1, off: [k.r() * 9, k.r() * 9, 0], rand: 0.5 + (k.r() - 0.5) * 0.8 });
    if(!p)break;
    if(!stem)stem=p.id;
    p.tag={stem,section:i};
    // Use the same random stream for stem placement as the original
    // garden. A separate stream draws the foliage on each stem.
    if(i>=(close?1:2)&&i<=seg-2&&(close||i%2===0)){
      const branches=close?3:1;
      for(let j=0;j<branches;j++){
        const a=2.4*i+dir+j*1.933,s=(close?1.18:1.09)+(1.42-t)*k.r();
        if(close&&(i===1&&j!==0||j===2||(i<3&&Math.cos(a)*px<0)))continue;
        const A=[px,py+.052,pz],length=(close?.417:.54)*s;
        const B=[px+Math.cos(a)*length,py+length*.427,pz+Math.sin(a)*length];
        const bough=k.beam(A,B,.031,.027,'bamboo',{tag:{stem,branch:true},ext:.021});
        if(bough){
          k.w.bond(p,bough,k.worldPoint(...A));
          sprig(k,bough,k.worldPoint(...B),'cane',(close?.723:1.112)*(.74+accent()*.37),-a,.36+accent()*.47,.09+accent()*.191);
        }
      }
    }
    if(t>(close?.257:.361)){
      const n=t>.7?7:4;
      for(let j=0;j<n;j++){
        const size=k.rnd(1.5,2.9)*(1.15-t*.35),a=k.rnd(0,6.28);
        const h=k.rnd(-.6,.7)*L*.6;k.r();k.r();const tint=k.r();
        if(j>(close?(i>3?2:0):(t>.7?2:1)))continue;
        if(close&&i<4&&Math.cos(a)*px<0)continue;
        const start=k.worldPoint((px+qx)*.5,(py+qy)*.5+h,(pz+qz)*.5);
        sprig(k,p,start,'cane',size*(close?.52:.65),-a,tint,accent()*.54-.248);
      }
    }
    if(i>=seg-2){
      for(let j=0;j<3;j++){
        const a=2.44*j+i+dir;
        sprig(k,p,k.worldPoint(qx,qy-.13,qz),'cane',1.12+accent()*.72,a,accent(),.18+accent()*.57);
      }
    }
    if(close&&i===1&&px>1&&px<4.75&&pz>=18){
      sprig(k,p,k.worldPoint(px,py+len*.82,pz),'cane',1.23+accent()*.351,Math.PI+accent()*.61,.34+accent()*.5,-.16);
    }
    px = qx; py = qy; pz = qz;
  }
}
function teahouse(k, x, z) {
  k.push(x, 0, z); const W = 5.4, D = 4.2, y = 0.75; for (const sx of [-1, -0.33, 0.33, 1]) for (const sz of [-1, 0, 1]) { k.put(C.cyl(0.36, 0.3, 0.4, 7), 'stone', sx * W, 0.12, sz * D, 0, 0, 0, { ground: true }); k.box(0.24, y - 0.32, 0.24, 'wood', sx * W, (y + 0.28) / 2, sz * D); }
  for (const sz of [-1, 0, 1]) for (let i = 0; i < 3; i++) k.beam([-W + (2 * W * i) / 3, y + 0.06, sz * D], [-W + (2 * W * (i + 1)) / 3, y + 0.06, sz * D], 0.2, 0.2, 'wood');
  for (let i = 0; i < 14; i++) for (let j = 0; j < 2; j++) k.box(0.84, 0.1, D + 0.65, 'wood', -5.55 + i * 0.855, y + 0.21, (j - 0.5) * (D + 0.67));
  const y1 = y + 0.26, h = 2.9; for (const sx of [-1, -0.33, 0.33, 1]) for (const sz of [-1, 1]) k.box(0.2, h, 0.2, 'wood', sx * W, y1 + h / 2, sz * D); for (const sx of [-1, 1]) k.box(0.2, h, 0.2, 'wood', sx * W, y1 + h / 2, 0);
  // paper screens
  const shoji = (px, pz, w, ry) => { k.push(px, y1, pz, ry); for (const s of [-1, 1]) { const pw = w / 2 - 0.02, sh = [C.box(pw, 0.07, 0.06, 0, -1.2, 0), C.box(pw, 0.07, 0.06, 0, 1.2, 0), C.box(0.06, 2.45, 0.06, -pw / 2 + 0.03, 0, 0), C.box(0.06, 2.45, 0.06, pw / 2 - 0.03, 0, 0)]; for (let i = 1; i < 4; i++) sh.push(C.box(0.03, 2.36, 0.035, -pw / 2 + pw * i / 4, 0, 0)); for (let j = 1; j < 6; j++) sh.push(C.box(pw, 0.03, 0.035, 0, -1.2 + 2.4 * j / 6, 0)); k.put(sh,'wood',s*w/4,1.26,0,0,0,0,{vis:carve('lattice',[pw,2.461,.713])}); k.box(pw - 0.08, 2.34, 0.014, 'paper', s * w / 4, 1.26, -0.035); } k.box(w, 0.4, 0.09, 'plaster', 0, 2.7, 0); k.pop(); };
  for (const i of [-1, 1]) { shoji(i * W * 0.665, -D, W * 0.66 - 0.24, 0); } for (const i of [-1, 1]) shoji(i * W * 0.665, D, W * 0.66 - 0.24, 0); for (const s of [-1, 1]) for (const j of [-0.5, 0.5]) shoji(s * W, j * D, D - 0.22, Math.PI / 2);
  const yt = y1 + h + 0.12; for (const sz of [-1, 1]) for (let i = 0; i < 3; i++) k.beam([-W + (2 * W * i) / 3, yt, sz * D], [-W + (2 * W * (i + 1)) / 3, yt, sz * D], 0.24, 0.26, 'wood'); for (const sx of [-1, -0.33, 0.33, 1]) { k.beam([sx * W, yt + 0.24, -D - 0.3], [sx * W, yt + 0.24, 0], 0.22, 0.24, 'wood'); k.beam([sx * W, yt + 0.24, 0], [sx * W, yt + 0.24, D + 0.3], 0.22, 0.24, 'wood'); }
  const H = 3, y0 = yt - 0.06; for (const sx of [-0.33, 0.33]) k.box(0.22, H - 0.75, 0.22, 'wood', sx * W, yt + 0.36 + (H - 0.75) / 2, 0); k.beam([-2.6, y0 + H - 0.42, 0], [2.6, y0 + H - 0.42, 0], 0.26, 0.3, 'wood');
  ridgeRoof(k,W+1.667,D+1.41,H,y0+.05);study(k,W,D,yt);gallery(k,W,D,yt);
  k.box(1.5, 0.12, 0.9, 'lacquer', 0, y1 + 0.42, 0.6); for (const s of [-1, 1]) k.box(0.1, 0.34, 0.7, 'lacquer', s * 0.6, y1 + 0.2, 0.6); k.put([C.cyl(0.13, 0.19, 0.12, 8, -0.05), C.cyl(0.19, 0.1, 0.12, 8, 0.07)], 'metal', 0, y1 + 0.6, 0.6);
  k.lamps.push(k.worldPoint(0,y1+1.4,0));
  for (let i = 0; i < 2; i++) k.box(2.6, 0.3, 0.7, 'stone', 0, 0.12 + (1 - i) * 0.24, D + 0.7 + i * 0.6, 0, { ground: true }); k.pop();
}
function bridge(k, x, z) {
  const n = 11, L = 25, P = (i) => { const t = i / n * 2 - 1; return [x + t * L / 2, 0.1 + 2 * (1 - t * t), z]; };
  for (let i = 0; i < n; i++) { const a = P(i), b = P(i + 1); for (const s of [-1, 1]) k.beam([a[0], a[1], z + s * 1.05], [b[0], b[1], z + s * 1.05], 0.24, 0.32, 'lacquer', { ext: 0.03, ground: i === 0 || i === n - 1 }); for (let j = 0; j < 4; j++) { const t = (j + 0.5) / 4; k.box(0.55, 0.1, 2.7, 'wood', a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 0.23, z, 0, { rz: Math.atan2(b[1] - a[1], b[0] - a[0]), grain: 2 }); }
    for (const s of [-1, 1]) { railPost(k,a[0],a[1],z+s*1.22,i===0); k.beam([a[0], a[1] + 1.28, z + s * 1.22], [b[0], b[1] + 1.28, z + s * 1.22], 0.15, 0.13, 'lacquer', { ext: 0.03 }); k.beam([a[0], a[1] + 0.82, z + s * 1.22], [b[0], b[1] + 0.82, z + s * 1.22], 0.08, 0.08, 'lacquer', { ext: 0.02 }); } }
  for(const s of [-1,1])railPost(k,P(n)[0],P(n)[1],z+s*1.22,true);
  for(const i of [2,5,8]){const a=P(i),b=P(i+1);for(const s of [-1,1])lanternCap(k,a[0],a[1],z+s*1.22);}
  for (const i of [3, 8]) { const p = P(i); for (const s of [-1, 1]) k.put(C.cyl(0.17, 0.15, p[1] + 1.6, 8), 'lacquer', p[0], (p[1] - 1.75) / 2, z + s * 1.02, 0, 0, 0, { ground: true }); }
}
