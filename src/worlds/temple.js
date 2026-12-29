import * as C from '../engine/convex.js';

import {carve} from '../engine/carving.js';
import {pagoda,pineTree,rope,banner,votive,ridgeRoof} from './fittings.js';
import {sprig} from '../engine/boughs.js';
import {processionGate} from './gate.js';
import {stairRail,wallLights,galleryTile,lamp} from './hall.js';
import {roofBearings} from '../engine/eaves.js';
const stations=[-9,-5.4,-1.9,1.9,5.4,9];
import {garden} from './garden.js';

// materials: [mid, lit, fresh cut, texture (0 wood 1 stone 2 concrete 3 none), scale, line strength, rim]
const M = (o) => { const a = []; for (const k in o) a[k] = o[k]; return a; };
export const temple = {
  id: 'temple', name: 'The Hollow Temple', kanji: '寺', music: 'temple',
  palette: {
    ink:'#100d1c',shade:'#291d38',haze:'#976288',rim:'#ff9742',glow:'#ff5118',bone:'#fff1cc',impact:'#d41436',hazeNear:49,hazeFar:165,sunDir:[-.48,.744,-.685],glowK:.355,
    sky:{top:'#970d45',low:'#f71342',sunC:'#ffe5ad',disc:[-.041,.299,-1],sunR:.215,cloudA:'#ff753b',cloudB:'#ff9e4b',cloudC:'#c92742',cloudH:.201,cloudY:.028,ridge:'#241c35',ridge2:'#744467',ridgeH:.112,stripes:0,stripeC:'#110b12',peaks:1,halo:.12,haloC:'#ff9d5c',soft:.24,shift:-.105},rays:.136,raysC:'#ffb27a',
    mats: M({
      0: ['#7e3227','#e67f42', '#ffb066', 0, 0.42, 0.95, 0.5], 1: ['#cd1821','#ff4b21', '#ffb066', 0, 0.42, 0.7, 0.6], 2: ['#262039','#5e4157', '#e2a184', 1, 0.8, 0.55, 0.8], 3: ['#784b59','#c2987e', '#f7c9a2', 1, 0.36, 0.9, 0.4],
      4: ['#a85a62', '#f6cfa8', '#fbe3c0', 1, 0.3, 0.55, 0.1], 5: ['#7d4a5c', '#eaa487', '#f7c9a2', 2, 0.25, 0.8, 0.4], 6: ['#3a2038', '#e8514a', '#ff7a40', 3, 1, 0, 1], 7: ['#5a3a44', '#f09050', '#ffd090', 0, 0.8, 0.6, 0.4], 8: ['#b05d23', '#ffba44', '#ffc070', 1, 0.5, 0.45, 1], 9: ['#d98a6a', '#f6e3bd', '#f6e3bd', 3, 1, 0, 0],
      10: ['#ac6855','#e8a879', '#f7c9a2', 1, 0.3, 0.8, 0], 11: ['#a05a3c', '#f6b45c', '#ffd890', 0, 1.2, 1, 0.2], 12: ['#3a2038', '#c8405a', '#ff7a40', 1, 0.4, 0.9, 1], 13: ['#ff9a3c', '#ffe2a0', '#ffe2a0', 3, 1, 0, 0],
    }),
  },
  ground:{mid:'#512b31',lit:'#98503c',tex:1,scale:.27,line:.83,patch:'#3b2230',patchAmt:.66},
  leaves:{dark:'#0e0b18',light:'#a61b26',tip:'#ff6627'},flecks:['#f99d45','#b3211c'],
  fx:{dustA:'#c08a68',dustB:'#ecc59c',dustC:'#8a5552',smokeA:'#2b1a2c',smokeB:'#5c3a4a',smokeC:'#120b18'},
  beds:[[-14.4,-14.1,14.35,3.8,.35],[-5.2,3.7,5.2,11.6,.35]],
  veils:{n:40,near:37,far:82,at:[0,-6],y:[.5,7.4],size:[38,4.65],tint:'#9b6190',tint2:'#ffad8c',alpha:.147,speed:.8},
  woods:{n:1950,inner:49,outer:148,size:[5,14.6],dark:'#170e24',warm:'#6a2e4c',cell:[0,0]},
  supports(g){roofBearings(g,[...g.lab.catalog.values()].find(i=>i.name==='Great hall'),stations)},
  extras(stage,g){return garden(stage,g)},
  spawn: [0, 0.2, 33], pitch:-.034, look: 0, bounds: 74,
  height:(x,z)=>{
    const r=Math.max(Math.abs(x)-39,Math.abs(z)-50,0);
    const a=Math.sin(x*.071+z*.097)+Math.cos(z*.124-x*.062)*.44;
    const dune=.47*Math.sin(x*.334+z*.172)+.36*Math.cos(x*.269-z*.312);
    return -.12+Math.min(14,r*r*.012)*(.91+.254*a)+Math.min(1,r*.13)*dune+Math.max(0,r-25)*.032;
  },
  grass:{n:4800,inner:12,tint:['#160e17','#53202b','#b63924'],size:[.58,1.41]},
  noGrass: (x, z) => (Math.abs(x) < 4.4 && z > -14) || (Math.abs(x) < 15.5 && z < 6),
  build(k, game) {
    const R = (a, b) => k.rnd(a, b),spr=C.mulberry(7266);
    // The tree-framed causeway leads into two courtyards, with a raised cloister
    // crossing them. The small dishes and rope knots have individual break points.
    k.paving(-3.9,13.9,3.84,48,1.46,0,0);
    k.paving(-5.4,3.8,5.4,11.7,1.48,.61,0,'paving',.255);
    k.paving(-14.65,-14.28,14.55,3.81,1.69,.61,.034,'paving',.255);
    for(let j=0;j<4;j++)for(let i=-3;i<=3;i++)k.box(1.427,.306+j*.148,.584,'stone',i*1.44,.01+j*.074,13.65-j*.56,0,{ground:true});
    for(const d of [-1,1]){
      for(let i=0;i<11;i++){
        const z=15.62+i*2.216;
        const ledge=k.box(.32,.26,2.18,'stone',d*4.118,.055,z,0,{ground:true});
        for(let j=0;j<6;j++){
          const R=spr(),root=k.worldPoint(d*(4.247+spr()*.229),-.062,z+spr()*2-1);
          sprig(k,ledge,root,R>.927?'lily':R>.768?'feather':'iris',.409+spr()*.66,j,spr());
        }
        if(i%3===1){
          for(let j=0;j<3;j++)sprig(k,ledge,k.worldPoint(d*3.964,.003,z+1.068+spr()*.159),'iris',.18+spr()*.29,j,spr());
        }
      }
      k.box(.62,.43,2.89,'stone',d*5.16,.381,12.826,0,{ground:true,rx:.239});
      k.box(.44,.14,3.06,'wood',d*5.16,.657,12.826,0,{rx:.239});
      k.push(d*16.2,0,-3.22,d*-.16);k.object('Cloister',()=>gallery(k,d,7));k.pop();
      k.push(d*20.15,0,-23.53,-d*1.571);k.object('Cloister',()=>gallery(k,d,5));k.pop();
      k.push(d*13.12,0,16.25,d*.015);k.object('Cloister',()=>gallery(k,d,4));k.pop();
      k.push(d*14.72,0,-16.76,0);k.lantern(0,0,1.22);k.pop();
      for(let j=0;j<7;j++){
        const z=15.72+j*3.115;
        k.col(.097,.092,.794,'lacquer',d*6.51,0,z,8,{ground:true});
        k.col(.123,.067,.155,'metal',d*6.51,.79,z,8);
        if(j>0)for(const y of [.279,.701])k.beam([d*6.51,y,z-3.115],[d*6.51,y,z],.096,.091,'wood');
      }
      for(const [z,r] of [[28.16,.985],[15.51,.828],[37.02,.83]])k.lantern(d*4.45,z,r,-d*.23,R(-.019,.018));
      for(const [x,z,r] of [[5.73,3.34,.84],[5.8,-6.9,1.069],[11.59,-12.45,1.16]]){k.push(0,.61,0);k.lantern(d*x,z,r,-d*.1);k.pop();}
      k.push(0,.61,0);votive(k,d*3.65,-.001,-11.64,.93,-d*.13);k.pop();
      votive(k,d*4.78,0,26.15,.82,-d*.16);
      for(let i=0;i<21;i++){
        const z=R(14,38),x=d*R(4.58,6.11),r=R(.39,1.26);
        if(Math.min(Math.abs(z-28.16),Math.abs(z-15.51),Math.abs(z-26.15))<.71)continue;
        const anchor=k.rock(x,z,r,r*R(.48,1.03),r*.82,'stone',{cuts:7});
        for(let j=0;j<7;j++){
          const a=spr()*Math.PI*2,rr=r*(.38+spr()*.22);
          const base=k.worldPoint(x+rr*Math.cos(a),-.137,z+rr*Math.sin(a));
          const what=j===2&&spr()>.64?'lily':j===5?'feather':'iris';
          sprig(k,anchor,base,what,(.46+spr()*.72)*(.68+r*.37),a,spr());
        }
        for(let j=0;j<3;j++)k.leaf(anchor,[R(-.34,.34),R(.02,.27),R(-.31,.38)],R(.43,1.11),2,R(-.17,.15),R(.51,.99));
      }
    }
    k.push(0,.61,-26);k.object('Great hall',()=>hall(k));k.pop();
    processionGate(k);
    k.torii(21.4,15.7,-.35,1,.032);k.torii(23.34,10,-.30,.946,-.055);k.torii(25.05,4.67,-.24,.883,.064);k.torii(26.4,-.84,-.16,.868,-.016);
    k.push(-23.4,0,9.4,.283);k.object('Bell tower',()=>bellTower(k));k.pop();
    for(const [x,z,s,d,rot,bare] of [[-10.74,24.96,.946,1,.561],[12.36,25.46,1.063,-1,-.276],[-10.82,9.6,.75,1,.455],[10.54,7.87,.592,-1,-.54],[-16.76,33.7,.99,1,.68,true],[19.12,34.6,1.6,-1,-.2],[-27,20.12,.9,1,.33,true],[28.4,-21.06,1.27,-1,.4],[26.05,-29.58,1.65,-1,-.2,true]])pineTree(k,x,z,s,d,rot,bare);
    // boundary walls, half fallen
    for (const [x, z, w, ry, h] of [[-34, -8, 13, 1.57, 2.6], [-34, 8, 10, 1.57, 1.8], [34, -12, 14, 1.57, 2.6], [34, 6, 9, 1.57, 1.7], [-24, -38, 16, 0, 2.7], [24, -38, 15, 0, 2.7]]) { k.wall(w, h, 0.55, 'plaster', x, 0, z, ry, { bw: 2.1, bh: 0.95 }); if (h > 2) cap(k, w, h, x, z, ry); }
    for (let i = 0; i < 26; i++) { const a = R(0, 6.28), r = R(24, 42), x = Math.cos(a) * r, z = Math.sin(a) * r * 0.95; if (Math.abs(x) < 9 || (z < -12 && Math.abs(x) < 20)) continue; const s = R(0.7, 2.6); k.rock(x, z, s * R(0.9, 1.5), s * R(0.7, 1.2), s, 'stone'); }
    for (const s of [-1, 1]) k.object('Stone guardian',()=>game?.statue?.(k,'guardian',s * 7.6, .612, -13.6, s < 0 ? -Math.PI / 2 : -Math.PI / 2));
    // The back boundary is a second approach rather than an empty horizon.
    pagoda(k,-1.84,-.067,52.24,1.21,2.998,4);
    pagoda(k,27.27,-.043,-35.422,.97,-.576,3);
    for(const d of [-1,1]){
      for(const [x,z,a,r] of [[9.84,41.46,1.73,.76],[17.82,44.09,.97,1.25],[28.32,37.69,2.2,.91]])pineTree(k,d*x,z,r,-d,a,d>0&&r<1);
      for(let j=0;j<4;j++) {
        const w=5.73,jog=3.9+w*.5+w*j,x=d*jog,h=R(1.48,2.75),z=42.17+Math.sin(x)*.095;
        k.wall(w,h,.66,'plaster',x,-.059,z,0,{bw:1.88,bh:.945,jitter:.023});
        if(j!==1||d>0)cap(k,w,h-.064,x,z,0);
        k.col(.283,.216,h+.33,'wood',d*(jog+w*.5),-.071,z,8,{ground:true});
      }
      for(let i=0;i<18;i++){
        const x=R(4.03,23.61)*d,z=R(35.4,42.2),r=R(.6,2.35);
        k.rock(x,z,r,r*R(.47,.89),r*R(.71,1.133),'stone',{cuts:10,bite:.71});
      }
      for(let i=0;i<14;i++){
        const x=R(1.08,32.05)*d,z=R(-45,-38.96),r=R(2.97,6.96);
        k.rock(x,z,r,r*R(.52,1.28),r,'stone',{cuts:12,bite:.692});
      }
    }
    for(const d of [-1,1]){
      pineTree(k,d*6.98,49.92,1.14,-d,d*-.136);
      pineTree(k,d*13.41,51.3,1.618,-d,d*.545);
      k.wall(14.8,1.44,.915,'stone',d*11.28,-.24,56.3,.022*d,{bw:2.25,bh:.73,jitter:.064});
      for(let i=0;i<16;i++){
        const x=R(4.68,18.7)*d,z=R(47.81,55.1);
        const a=k.rock(x,z,1.74,R(.7,1.78),1.63,'stone',{cuts:6,bite:.73});
        for(let f=0;f<6;f++)k.leaf(a,[R(-.82,.75),R(.11,.633),R(-.54,.64)],R(.96,2.71),2,R(-.275,.375),R(.51,.95));
      }
    }
    // offering stand and jars before the steps
    k.push(0,.61,0);for (const x of [-8.6, 8.6]) { k.box(1.6, 0.9, 1.1, 'stone', x, 0.45, -6.4, 0, { ground: true }); k.box(1.9, 0.18, 1.3, 'stone', x, 0.99, -6.4); for (let i = 0; i < 3; i++) k.put([C.cyl(0.13, 0.2, 0.26, 8), C.cyl(0.2, 0.11, 0.2, 8, 0.23)], 'plaster', x - 0.5 + i * 0.5, 1.21, -6.4 + R(-0.2, 0.2)); } k.pop();
  },
};
function cap(k, w, h, x, z, ry) { k.push(x, h, z, ry); const n = Math.round(w / 1.6); for (let i = 0; i < n; i++) k.put([C.box(w / n - 0.02, 0.16, 1.05, 0, 0.08, 0), C.box(w / n - 0.02, 0.3, 1.1, 0, 0.3, 0, 1, 0.2)], 'tile', -w / 2 + (i + 0.5) * w / n, 0, 0); k.pop(); }

function hall(k) {
  const R = (a, b) => k.rnd(a, b), bx = stations, bz = [-6, -2, 2, 6], P = 1.5, h1 = 4.3, fl = P + 0.18;
  // stone podium
  for (const [w, d, y0, y1, mt] of [[24.4, 18.4, 0, 0.5, 1], [23.4, 17.4, 0.5, P, 0]]) {
    const nx = 10, nz = 7; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const edge = i === 0 || j === 0 || i === nx - 1 || j === nz - 1; if (!edge && y0 === 0) continue; k.box(w / nx - 0.02, y1 - y0 - 0.01, d / nz - 0.02, 'stone', -w / 2 + (i + 0.5) * w / nx, (y0 + y1) / 2, -d / 2 + (j + 0.5) * d / nz, 0, { ground: true }); }
  }
  // steps
  for (let s = 0; s < 6; s++) for (let i = 0; i < 5; i++) k.box(1.78, 0.26, 0.9 + s * 0.02, 'stone', -3.6 + i * 1.8, P - 0.13 - s * 0.25, 9.05 + s * 0.52, R(-0.01, 0.01), { ground: true });
  for (const x of [-4.9, 4.9]) k.put(C.extrude([[0, 0], [3.7, 0], [3.7, 0.35], [0, P + 0.3]], -0.3, 0.3), 'stone', x, 0, 8.7, -Math.PI / 2, 0, 0, { ground: true });
  stairRail(k,P);
  // columns, footing stones, tie beams, brackets
  const at = (i, j) => !(i > 0 && i < 5 && j > 0 && j < 3 && (i === 2 || i === 3));
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
    if (!at(i, j)) continue; const x = bx[i], z = bz[j];
    const seat=n=>j===3?{tag:{station:i,seat:n}}:{};
    k.put(C.cyl(0.55, 0.42, 0.24, 8), 'stone', x, P + 0.12, z, 0, 0, 0, { ground: true,...seat(0) });
    k.col(0.35, 0.33, h1 / 2, 'lacquer', x, P + 0.24, z, 12,seat(1)); k.col(0.33, 0.3, h1 / 2, 'lacquer', x, P + 0.24 + h1 / 2, z, 12,seat(2));
    bracket(k, x, P + 0.24 + h1 + 0.36, z);
  }
  const yT = P + 0.24 + h1;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) { if (!at(i, j) || !at(i + 1, j)) continue; const a = bx[i], b = bx[i + 1]; k.beam([a, yT + 0.17, bz[j]], [b, yT + 0.17, bz[j]], 0.3, 0.34, 'lacquer'); if (j === 0 || j === 3) { k.beam([a + 0.3, yT - 0.75, bz[j]], [b - 0.3, yT - 0.75, bz[j]], 0.16, 0.26, 'wood'); } }
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { if (!at(i, j) || !at(i, j + 1)) continue; k.beam([bx[i], yT + 0.17, bz[j]], [bx[i], yT + 0.17, bz[j + 1]], 0.3, 0.34, 'lacquer'); if (i === 0 || i === 5) k.beam([bx[i], yT - 0.75, bz[j] + 0.3], [bx[i], yT - 0.75, bz[j + 1] - 0.3], 0.16, 0.26, 'wood'); }
  // floor boards
  for (let i = 0; i < 22; i++) for (let j = 0; j < 3; j++) k.box(0.9, 0.12, 4.6, 'wood', -10 + i * 0.95, P + 0.07, -5.4 + j * 5, 0, { ground: true });
  // back and side walls: plaster in timber frames, some already lost
  for (let i = 0; i < 5; i++) panel(k, (bx[i] + bx[i + 1]) / 2, bz[0], bx[i + 1] - bx[i] - 0.66, P + 0.2, h1 - 0.75, 0);
  for (const s of [0, 5]) for (let j = 0; j < 3; j++) if (!(s === 5 && j === 2)) panel(k, bx[s], (bz[j] + bz[j + 1]) / 2, bz[j + 1] - bz[j] - 0.66, P + 0.2, h1 - 0.75, Math.PI / 2);
  // front lattice doors
  for (const i of [0, 1, 3, 4]) lattice(k, (bx[i] + bx[i + 1]) / 2, bz[3], bx[i + 1] - bx[i] - 0.7, P + 0.2, h1 - 0.8);
  // skirt roof
  const y1 = yT + 0.95;
  ringBeams(k, 10.4, 7.3, y1 + 0.02, 0.3, 'wood'); skirt(k, 13.4, 10.4, 8.4, 5.5, y1 - 0.35, 1.85, 0.75);
  // upper storey
  const y2 = y1 + 0.17; for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) k.beam([-8.4 + i * 3.36, y2, -5.4 + j * 5.4], [-8.4 + i * 3.36, y2, j * 5.4], 0.3, 0.34, 'wood');
  for (let i = 0; i < 10; i++) for (let j = 0; j < 2; j++) k.box(1.72, 0.14, 5.4, 'wood', -7.75 + i * 1.72, y2 + 0.24, -2.72 + j * 5.44);
  const ux = [-7.4, -3.7, 0, 3.7, 7.4], uz = [-4.4, 0, 4.4], y3 = y2 + 0.31, h2 = 3.1;
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { if (j === 1 && i > 0 && i < 4) continue; k.col(0.28, 0.25, h2, 'lacquer', ux[i], y3, uz[j], 10); bracket(k, ux[i], y3 + h2 + 0.34, uz[j], 0.85); }
  const yU = y3 + h2; for (const j of [0, 2]) for (let i = 0; i < 4; i++) { k.beam([ux[i], yU + 0.15, uz[j]], [ux[i + 1], yU + 0.15, uz[j]], 0.26, 0.3, 'lacquer'); panel(k, (ux[i] + ux[i + 1]) / 2, uz[j], 3.16, y3, h2 - 0.02, 0, 0.5); }
  for (const i of [0, 4]) for (let j = 0; j < 2; j++) { k.beam([ux[i], yU + 0.15, uz[j]], [ux[i], yU + 0.15, uz[j + 1]], 0.26, 0.3, 'lacquer'); panel(k, ux[i], (uz[j] + uz[j + 1]) / 2, 3.86, y3, h2 - 0.02, Math.PI / 2, 0.5); }
  rail(k, 8.5, 5.4, y3);
  // great roof with its frame
  const yr = yU + 0.98; ringBeams(k, 8.7, 5.7, yr, 0.32, 'wood');
  for (const z of [-2.9, 0, 2.9]) for (let i = 0; i < 4; i++) k.beam([ux[i], yr + 0.33, z], [ux[i + 1], yr + 0.33, z], 0.3, 0.34, 'wood');
  for (const x of ux) { k.beam([x, yr + 0.02, -5.7], [x, yr + 0.02, 0], 0.3, 0.32, 'wood'); k.beam([x, yr + 0.02, 0], [x, yr + 0.02, 5.7], 0.3, 0.32, 'wood'); }
  const H = 5.6, y0 = yr - 0.55, W = 12.6, D = 9.6, rd = 4.6;
  const prof = (v) => H * (v * 0.5 + 0.5 * v * v), sl = (z) => 1 - z / D;
  for (const x of [-3.7, 0, 3.7]) { k.box(0.3, y0 + prof(1) - 0.75 - yr - 0.18, 0.3, 'wood', x, (y0 + prof(1) - 0.75 + yr + 0.18) / 2, 0); for (const z of [-2.9, 2.9]) { const top = y0 + prof(sl(2.9)) - 0.5; k.box(0.26, top - yr - 0.5, 0.26, 'wood', x, (top + yr + 0.5) / 2, z); } }
  for (const [a, b] of [[-4.6, 0], [0, 4.6]]) { k.beam([a, y0 + prof(1) - 0.55, 0], [b, y0 + prof(1) - 0.55, 0], 0.32, 0.42, 'wood'); for (const z of [-2.9, 2.9]) k.beam([a * 1.35, y0 + prof(sl(2.9)) - 0.34, z], [b * 1.35, y0 + prof(sl(2.9)) - 0.34, z], 0.28, 0.32, 'wood'); }
  ridgeRoof(k,W,D,H+.68,y0);
  rope(k,0,yT-.71,6.44,.942);
  for(const d of [-1,1]){
    banner(k,d*4.53,yT-.145,6.49,1.18,-.095*d);
    banner(k,d*8.06,yT-.145,6.46,1.24,-.063*d,true);
    votive(k,d*1.17,P+.142,-2.17,1.04);
    for(let j=0;j<5;j++)k.box(.094,.109,3.61,'wood',d*(2.74+j*.735),yT+.716,1.68);
    for(const x of [1.9,5.4,9]){
      k.put(C.cyl(.334,.326,.36,10),'metal',d*x,P+.522,6,0,0,0,{vis:carve('collar',1.164)});
      k.put(C.box(1.26,.412,.51),'wood',d*x,yT+.473,6.37,0,0,0,{vis:carve('scroll',1.25)});
    }
  }
  wallLights(k,yT);
  // bell rope beam ornament, central plaque, altar
  k.box(2.1, 1.1, 0.16, 'metal', 0, yT + 0.95, 6.6, 0, { rx: 0.18 });
  k.box(3.6, 1.1, 1.5, 'lacquer', 0, P + 0.68, -3.6); k.put([C.cyl(0.62, 0.5, 0.5, 10), C.cyl(0.5, 0.62, 0.5, 10, 0.5), C.cyl(0.3, 0.36, 0.4, 10, 0.95)], 'metal', 0, P + 1.49, -3.6);
}
function bracket(k, x, y, z, s = 1) {
  k.put([C.box(0.62 * s, 0.3 * s, 0.62 * s, 0, -0.03 * s, 0, 1.25)], 'wood', x, y + 0.02, z);
  k.put([C.box(1.9 * s, 0.22 * s, 0.26 * s), C.box(0.26 * s, 0.22 * s, 1.9 * s)], 'wood', x, y + 0.27 * s, z);
  k.put([C.box(0.4 * s, 0.24 * s, 0.4 * s, -0.78 * s, 0, 0, 1.2), C.box(0.4 * s, 0.24 * s, 0.4 * s, 0.78 * s, 0, 0, 1.2), C.box(0.4 * s, 0.24 * s, 0.4 * s, 0, 0, -0.78 * s, 1.2), C.box(0.4 * s, 0.24 * s, 0.4 * s, 0, 0, 0.78 * s, 1.2), C.box(0.4 * s, 0.24 * s, 0.4 * s, 0, 0, 0, 1.2)], 'wood', x, y + 0.5 * s, z);
}
function panel(k, x, z, w, y, h, ry, dmg = 0.1) {
  k.push(x, y, z, ry); const n = 2;
  k.box(0.14, h, 0.2, 'wood', 0, h / 2, 0, 0);
  for (let i = 0; i < n; i++) { const pw = w / 2 - 0.09; if (k.r() < dmg * 0.5) continue; for (let j = 0; j < 2; j++) k.box(pw, h / 2 - 0.02, 0.12, 'plaster', (i ? 1 : -1) * (pw / 2 + 0.08), h * (0.25 + 0.5 * j), 0); }
  k.pop();
}
function lattice(k, x, z, w, y, h) {
  k.push(x, y, z); for (const s of [-1, 1]) { const pw = w / 2 - 0.03, sh = [C.box(pw, 0.9, 0.09, 0, -h / 2 + 0.45, 0)];
    for (let i = 0; i <= 5; i++) sh.push(C.box(0.06, h - 0.9, 0.07, -pw / 2 + 0.03 + i * (pw - 0.06) / 5, 0.45, 0)); for (let j = 0; j < 5; j++) sh.push(C.box(pw, 0.05, 0.06, 0, -h / 2 + 1.25 + j * (h - 1.3) / 4, 0));
    k.put(sh, 'wood', s * w / 4, h / 2, 0); k.box(pw - 0.1, h - 0.95, 0.025, 'paper', s * w / 4, h / 2 + 0.45, -0.05); } k.pop();
}
function ringBeams(k, W, D, y, t, m) { const n = 4, d = 3; for (const s of [-1, 1]) { for (let i = 0; i < n; i++) k.beam([-W + (2 * W * i) / n, y, s * D], [-W + (2 * W * (i + 1)) / n, y, s * D], t, t, m); for (let i = 0; i < d; i++) k.beam([s * W, y, -D + (2 * D * i) / d], [s * W, y, -D + (2 * D * (i + 1)) / d], t, t, m); } }
function rail(k, W, D, y) {
  const side = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 1.75); for (let i = 0; i < n; i++) { const x0 = ax + (bx - ax) * i / n, z0 = az + (bz - az) * i / n, x1 = ax + (bx - ax) * (i + 1) / n, z1 = az + (bz - az) * (i + 1) / n; if (k.r() < 0.08) continue; k.box(0.12, 0.95, 0.12, 'lacquer', x0, y + 0.47, z0); k.beam([x0, y + 0.98, z0], [x1, y + 0.98, z1], 0.13, 0.11, 'lacquer'); k.beam([x0, y + 0.55, z0], [x1, y + 0.55, z1], 0.08, 0.07, 'lacquer'); } };
  side(-W, D, W, D); side(W, D, W, -D); side(W, -D, -W, -D); side(-W, -D, -W, D);
}
// lower roof ring around the first storey
function skirt(k, W, D, w, d, y, H, lift) {
  const pt = (s, u, v) => { const X = W + (w - W) * v, Z = D + (d - D) * v, yy = y + H * (0.65 * v + 0.35 * v * v) + lift * Math.pow(Math.abs(u), 3.2) * (1 - v) * (1 - v); return s === 0 ? [u * X, yy, Z] : s === 1 ? [X, yy, -u * Z] : s === 2 ? [-u * X, yy, -Z] : [-X, yy, u * Z]; };
  k.roofRing(pt, W, D, 10, 2,{eaves:true});
}
function bellTower(k) {
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) k.box(1.38, 0.9, 1.38, 'stone', -2.1 + i * 1.4, 0.45, -2.1 + j * 1.4, 0, { ground: true });
  const h = 4.1, y = 0.9; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.beam([sx * 2.1, y, sz * 2.1], [sx * 1.98, y + h / 2, sz * 1.98], 0.34, 0.34, 'wood'); k.beam([sx * 1.98, y + h / 2, sz * 1.98], [sx * 1.86, y + h, sz * 1.86], 0.32, 0.32, 'wood'); }
  for (const s of [-1, 1]) { k.beam([-2.5, y + h + 0.16, s * 1.86], [2.5, y + h + 0.16, s * 1.86], 0.3, 0.32, 'wood'); k.beam([s * 1.86, y + h + 0.44, -2.5], [s * 1.86, y + h + 0.44, 2.5], 0.28, 0.28, 'wood'); k.beam([-1.95, y + 1.2, s * 2.03], [1.95, y + 1.2, s * 2.03], 0.12, 0.24, 'wood'); k.beam([s * 2.03, y + 1.5, -1.95], [s * 2.03, y + 1.5, 1.95], 0.12, 0.24, 'wood'); }
  k.beam([0, y + h + 0.42, -1.75], [0, y + h + 0.42, 1.75], 0.4, 0.42, 'wood');
  k.put([C.cyl(0.9, 0.86, 0.5, 14, -0.85), C.cyl(0.84, 0.78, 0.7, 14, -0.25), C.cyl(0.78, 0.66, 0.5, 14, 0.35), C.cyl(0.66, 0.28, 0.26, 14, 0.73), C.box(0.16, 0.5, 0.3, 0, 1.0, 0)], 'metal', 0, y + h - 1.02, 0, 0, 0, 0, { tag:{bell:true},vis:carve('templeBell')});
  k.roof({ W: 3.9, D: 3.9, H: 2.5, y: y + h + 0.45, ridge: 0.7, lift: 0.7, nu: 6, nv: 3, tile: 0.4 }); k.box(0.3, 1.5, 0.3, 'wood', 0, y + h + 1.4, 0); k.beam([-1.86, y + h + 0.66, 0], [1.86, y + h + 0.66, 0], 0.26, 0.24, 'wood');
}
export function pine(k,x,z,s,dir){return pineTree(k,x,z,s,dir);}
function gallery(k,d,n){
  const w=3.21;
  for(let i=0;i<=n;i++){
    const z=(i-n*.5)*w;
    for(let sign of [-1,1]){
      const x=sign*1.84;
      k.box(.54,.92,.54,'stone',x,.362,z,0,{ground:true});
      k.col(.197,.164,3.05,'lacquer',x,.777,z,8);
      if(i<n){k.beam([x,3.83,z],[x,3.83,z+w],.225,.261,'wood');
        if(i%2===0&&sign===d)panel(k,x,z+w*.5,w-.309,.895,2.71,1.571,.25);
        if(sign!==d&&i%3===0)banner(k,x,3.647,z+w*.5,.823,-d*1.57,i%2===0);
      }
    }
    k.beam([-2.318,4.023,z],[2.318,4.023,z],.21,.215,'wood');
    if(i===n)continue;
    for(let a of [-1,1]){
      k.box(1.833,.18,w-.026,'wood',a*.926,.736,z+w*.5);
      galleryTile(k,a,z+w*.5,w);
      if(a===-d&&i%2===0){
        k.col(.036,.036,.473,'straw',a*2.115,3.54,z,6);
        lamp(k,a*2.115,3.244,z,.766,false);
      }
      k.box(.153,.166,w-.002,'lacquer',a*2.601,4.037,z+w*.5);
      k.box(.078,.098,w-.002,'metal',a*2.661,4.166,z+w*.5);
    }
    k.box(.231,.159,w,'tile',0,4.828,z+w*.5);
    if(i%3===1)for(let j=1;j<4;j++)k.box(.503,j*.21,1.988,'stone',-d*(3.158-j*.487),j*.105,z+w*.5,0,{ground:true});
  }
}
