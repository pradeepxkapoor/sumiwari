// Run from the game folder after npm ci. Accepts a portable HTML path and an
// optional Chrome or Edge executable path. Nothing is uploaded or written.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';

const file = pathToFileURL(resolve(process.argv[2] || 'Play Sumiwari.html'));
file.searchParams.set('manual', '1');
const launch = process.argv[3] ? {executablePath: resolve(process.argv[3])} : {channel: 'chrome'};
const browser = await chromium.launch({...launch, headless:true, args:['--mute-audio']});
try {
  const page = await browser.newPage({offline:true, viewport:{width:720, height:405}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', req => {if (/^https?:/.test(req.url())) errors.push('Remote dependency '+req.url())});
  await page.goto(file.href);
  await page.waitForFunction(() => window.READY || document.body.innerText.includes('could not'),null,{timeout:45000});
  const cases = await page.evaluate(() => {
    if (!window.READY) throw Error(document.body.innerText.slice(-220));
    const g = window.G, h = g.hero, b = h.bones, V = h.pos.constructor;
    const a = new V(), z = new V(), p = new V(), old = new V();
    const r = n => +n.toFixed(3);
    const line = (L,R) => {
      b[L].getWorldPosition(a); b[R].getWorldPosition(z);
      return Math.atan2(z.z-a.z,z.x-a.x);
    };
    const patterns = [[1/120],[1/144,1/60,1/83,1/50,.008,.012,.016,1/72,.01,.022,.012,.01]];
    const output = [];
    let seed = 13113;
    Math.random = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    g.audio.silent = true;
    g.opt.flash = false;
    // Advance the real game loop, skipping only the GPU submission. This is
    // a pose and collision test. It does not benchmark game performance.
    g.stage.render = () => {};
    for (const world of ['temple','bamboo','city','obsidian']) {
      g.keys.clear(); g.stopT = 0; g.load(world);
      for (const weapon of ['katana','greatsword','hammer','fire']) {
        for (const frames of patterns) {
          const attack = frames.length !== 1;
          g.keys.clear(); g.powers.select(weapon); g.slow = g.slowTo = 1;
          g.stopT = 0; g.cam.mode = 'play'; g.cam.script = null;
          h.spawn(g.def.spawn,g.def.look || 0);
          g.cam.yaw = Math.PI - (g.def.look || 0); g.cam.pitch = -.05; g.cam.snap();
          for(let i=0;i<54;i++) g.tick(1/60,true);
          let last = -1, ground = h.grounded, land = 0, doubled = false, count = 0;
          // The capsule can touch down again on the substrate when the hammer
          // breaks the tile. Count actual landing reactions, including any
          // spurious ones, rather than all the little support changes.
          const landEffect = h._land;
          h._land = v => {land++;return landEffect.call(h,v)};
          let peak = 0, twist = 0, active = 0;
          for (let t = 0; t < 3.1;) {
            const dt = frames[count%frames.length], at = cue => last<cue && t>=cue;
            if (at(.12)) g.keys.add('KeyW');
            if (at(.37) || at(.69) || at(1.97)) h.jump();
            if (at(.88)) {g.keys.clear();g.keys.add('KeyD')}
            if (at(1.14)) g.keys.clear();
            if (attack && (at(.45) || at(2.03))) g.powers.press(false);
            if (attack && (at(.50) || at(2.10))) g.powers.up(false);
            g.tick(dt,true);
            if (h.move) active++;
            if (!h.grounded && h.jumps===2) doubled=true;
            ground = h.grounded;
            b.Head.getWorldPosition(p).sub(h.render);
            if(count) peak = Math.max(peak,p.distanceTo(old));
            const yaw = line('LeftArm','RightArm') - line('LeftUpLeg','RightUpLeg');
            twist=Math.max(twist,Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw)))*180/Math.PI);
            old.copy(p); last=t; t+=dt; count++;
          }
          h._land=landEffect;
          g.powers.release();
          output.push({world,weapon,mode:attack?'mixed':'120 Hz',land,doubled,active,ground,
            headStep:r(peak),bodyTurn:r(twist),frames:count});
        }
      }
    }
    return output;
  });
  console.table(cases);
  assert.deepEqual(errors,[]);
  assert.equal(cases.length,32);
  for (const row of cases) {
    const label = row.world + ', ' + row.weapon + ', ' + row.mode;
    assert.ok(row.doubled && row.land===2 && row.ground, 'Unexpected flight or landing in '+label);
    // Old double application moved the head more than half a metre relative
    // to the capsule and could turn the shoulders over 110 degrees from the waist.
    assert.ok(row.headStep >= 0 && row.headStep < (row.mode==='mixed' ? .20 : .10),'Pose jump in '+label);
    assert.ok(row.bodyTurn >= 0 && row.bodyTurn < 85,'Torso twist in '+label);
  }
  console.log('All movement checks passed.');
} finally {
  await browser.close();
}
