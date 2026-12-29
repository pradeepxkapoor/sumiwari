import { Game } from './game/game.js';
import { UI } from './ui/ui.js';
const q = new URLSearchParams(location.search);
(async () => {
  const g = (window.G = new Game(document.getElementById('view'))), ui = new UI(g);
  if (!navigator.gpu) { ui.fail('Sumiwari draws with WebGPU, which this browser does not offer. Please open it in a current version of Chrome or Edge on a computer.'); return; }
  try { await g.init((v) => ui.progress(v)); } catch (e) { console.error(e.stack || e); ui.fail(e.message === 'webgpu' ? 'WebGPU could not start on this graphics card. Updating the browser or the graphics driver usually fixes it.' : 'The game could not finish loading. Please reload the page.'); return; }
  g.load(q.get('world') || 'temple'); ui.progress(1); ui.apply();
  if (q.has('manual')) { ui.set('play'); ui.slot(g.powers.cur); window.READY = true; return; }
  ui.toTitle();
  let last=performance.now(),lastTitle=0;
  const loop=t=>{
    requestAnimationFrame(loop);
    const elapsed=Math.max(0,(t-last)/1000);
    ui.input.frame(Math.min(.05,elapsed));
    if(document.hidden||g.paused){last=t;return}
    // Keep the book at zero redraw cost. The idle courtyard can use a
    // slower cadence without affecting the controller or the play camera.
    if(ui.mode==='title'){
      if(lastTitle&&t-lastTitle<31.5)return;
      lastTitle=t;
    }else lastTitle=0;
    const dt=Math.min(.05,elapsed);last=t;
    if(ui.mode==='photo')ui.photoMove(dt);
    g.tick(dt);ui.tick();
    g.ms=g.ms*.95+elapsed*50;
  };
  g.ms=16;requestAnimationFrame(loop);window.READY=true;
})();
