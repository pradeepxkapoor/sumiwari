import {loadFile} from '../files.js';
import LIST from './sounds.json';
import {Acoustics} from './acoustics.js';
const KIND = { wood: ['wood_a', 'wood_b', 'wood_c'], stone: ['stone_a', 'stone_b', 'stone_c'], tile: ['tile_a', 'tile_b'], glass: ['glass_a', 'glass_b'], bamboo: ['bamboo_a', 'bamboo_b'], metal: ['metal_a'], paper: ['paper_a'], slice: ['slice'] };
const GAIN = { draw:.834,silk:.37,grip:.426,check:.71,skitter:.49,column:.831,steel:.438,charge_iron:.816,vacuum:.859,front:.566,brush:.461,leaf:.35,vault:.773,surf:.526, whoosh_light: 0.45, whoosh_heavy: 0.6, cut: 0.7, wave: 0.85, slam: 1.15, bell: 0.55, gong: 0.8, blast: 1, thunder: 1.1, implode: 1.25, holeopen: 0.9, rumble: 0.9, spike: 0.55, creak: 0.5, groan: 0.9, step_stone_a: 0.42, step_stone_b: 0.42, step_wood_a: 0.46, step_wood_b: 0.46, step_grit_a: 0.4, step_grit_b: 0.4, step_water: 0.4, land_stone: 0.6, land_wood: 0.65, scrape: 0.4, jump: 0.35, dash: 0.6, land: 0.45, select: 0.4, charge: 0.4, click: 0.35, tear: 0.6, restore: 0.8, slowin: 0.8, slowout: 0.6, slice: 0.45 };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

const spacing={skitter:.317,column:.219,steel:.428,charge_iron:.281,silk:.212,grip:.174,surf:.339,leaf:.161,brush:.236,groan:.454,creak:.283,tear:.183,bell:.137};
const background=/^(tile|wood|glass|bamboo|stone|paper|metal)_|^(creak|skitter|column|groan|tear|steel)$/;
const protectedCue=/^(slam|draw|thunder|blast|brush|implode|holeopen|bell|shutter|win|fail|wave|check|charge_iron|whoosh_|cut)/;
export class Audio {
  constructor(game) { this.g = game; this.rate = 1; this.buf = {}; this.loops = {}; this.vol = { music: 0.6, sfx: 0.9 }; this.voices = []; this.last={};this.nextCue={};this.intensity=0;this.rec=null;this.queue=[]; }
  // browsers only allow sound after the first press
  async start() {
    if (this.ctx) { this.ctx.resume(); return; } const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' })); this.master = c.createGain(); this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -15; this.comp.ratio.value = 5; this.comp.attack.value = 0.003; this.comp.release.value = 0.18; this.master.connect(this.comp).connect(c.destination); this.sfx = c.createGain(); this.mus = c.createGain(); this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.duck = c.createGain(); this.sfx.connect(this.master);
    this.amb=c.createGain();this.amb.connect(this.master);
    this.space=new Acoustics(c,this.sfx); this.mus.connect(this.lp).connect(this.duck).connect(this.master); this.setVol();
    const names=Object.keys(LIST).filter(n=>n!=='m_trailer');
    const first=['click','draw','grip','silk','leaf','brush','select','whoosh_light','cut','slice','grab'];
    await Promise.all(first.map(n=>this._get(n)));
    this.ready=true;
    if(this.g.def)this.scene(this.g.def);
    const waiting=this.queue.splice(0);
    for(const pending of waiting)if(this.g.real-pending.time<.45)this.play(...pending.args);
    for(const n of names)if(!first.includes(n))this._get(n).then(()=>{
      if(this.pending&&/^[ml]_/.test(n))this.scene(this.pending);
    });
  }
  async _get(n) { try { const r = await loadFile(`./audio/${n}.ogg`); this.buf[n] = await this.ctx.decodeAudioData(await r.arrayBuffer()); } catch (e) { console.warn('sound', n, e.message); } }
  setVol() { if (!this.ctx) return; const now=this.ctx.currentTime;
    this.sfx.gain.setTargetAtTime(this.vol.sfx,now,.031);
    this.amb.gain.setTargetAtTime(this.vol.ambient??this.vol.sfx,now,.03);
    this.mus.gain.setTargetAtTime(this.vol.music,now,.032); }
  play(name, pos = null, gain = 1, rate = 1) {
    if(!Object.hasOwn(LIST,name))return;
    if(!this.ready&&this.ctx&&!this.rec&&this.queue.length<8){
      this.queue.push({time:this.g.real,args:[name,pos?.clone?.()||pos,gain,rate]});return;
    }
    let g=gain*(GAIN[name]??.8),pan=0,far=0;
    const time=this.g.real;
    const frequent=background.test(name);
    if(time<(this.nextCue[name]??-999)&&time>(this.nextCue[name]??0)-2)return;
    if(pos){
      const cam=this.g.cam,c=cam.pos,e=cam.c.matrixWorld.elements;
      const dx=pos.x-c.x,dy=pos.y-c.y,dz=pos.z-c.z;
      far=Math.hypot(dx,dy,dz);
      const k=frequent?.074:.046;
      g*=clamp(1.29/(1+far*k),.047,1.103);
      pan=clamp((e[0]*dx+e[1]*dy+e[2]*dz)/(far+1.85),-.882,.882);
    }
    if(frequent)g*=1/(1+.19*this.intensity);
    if(g<.018)return;
    const pace=pos&&this.rate<.84?.421+.579*this.rate:1;
    const r=clamp(rate*pace,.25,2.4);
    this.nextCue[name]=time+(spacing[name]??(frequent?.083:.027));
    if(frequent)this.intensity=Math.min(20,this.intensity+1.38);
    if(this.rec)this.rec.push({t:time,n:name,g,r,p:pan,far});
    if(!this.ready||!this.buf[name]||this.silent)return;
    const c=this.ctx,now=c.currentTime,critical=protectedCue.test(name);
    if(this.voices.length>38){
      const discard=this.voices.findIndex(s=>!s.strong&&(critical||s.level<g));
      if(discard<0&&!critical)return;
      const v=this.voices.splice(Math.max(0,discard),1)[0];v.levelNode.gain.setTargetAtTime(0,now,.007);
      v.stop(now+.038);
    }
    const s=c.createBufferSource(),level=c.createGain(),P=c.createStereoPanner();
    s.buffer=this.buf[name];s.playbackRate.value=r;
    level.gain.value=g;P.pan.value=pan;
    s.strong=critical;s.level=g;s.levelNode=level;
    let stream=s.connect(level).connect(P);
    if(far>12){
      const f=c.createBiquadFilter();f.type='lowpass';
      f.frequency.value=clamp(17900-far*282,1540,17600);
      stream=stream.connect(f);
    }
    stream.connect(this.sfx);
    if(pos&&this.space)stream.connect(this.space.room);
    const latency=pos&&far>7&&!critical?Math.min(.235,(far-7)/338):0;
    s.start(now+latency);this.voices.push(s);
    s.onended=()=>{this.voices=this.voices.filter(v=>v!==s);s.disconnect();stream.disconnect()};
    if(/^(slam|implode|thunder|blast|wave)$/.test(name)&&this.duck){
      const t=this.duck.gain;t.cancelScheduledValues(now);t.setValueAtTime(t.value,now);
      t.linearRampToValueAtTime(name==='wave'?.612:.331,now+.029);
      t.setTargetAtTime(1,now+.263,.32);
    }
  }
  hush(on){
    if(!this.master||!!this.hushed===!!on)return;
    this.hushed=!!on;
    this.master.gain.setTargetAtTime(on?.079:1,this.ctx.currentTime,on?.037:.007);
  }
  gesture(m){
    const now=m.t,h=this.g.hero,heavy=/^(h|g)_/.test(m.name);
    if(!m.breathed&&now>m.m.hit-(heavy?.188:.092)){
      m.breathed=true;this.whoosh(m.name);
      if(!m.name.startsWith('c_'))this.play('silk',h.chest(),heavy?.86:.577,heavy?.895:1.278);
    }
    if(!m.checked&&m.physical&&now>m.m.hit+.137){
      m.checked=true;
      if(!m.hit)this.play(heavy?'check':'grip',h.handPos(),heavy?.72:.56,heavy?.891:1.12);
    }
  }
  hit(kind, pos, size = 0.5, power = 1) {
    if(kind==='tile'&&power>.545)this.play('skitter',pos,.41+size*.44,.821+Math.random()*.327);
    const L = KIND[kind] || KIND.stone, big = size > 0.75, n = kind === 'wood' || kind === 'stone' ? (big ? 0 : size > 0.35 ? 1 : 2) : (Math.random() * L.length) | 0; this.play(L[Math.min(n, L.length - 1)], pos, clamp(0.25 + size * 0.55 + power * 0.12, 0.2, 1.05), clamp(1.28 - size * 0.42, 0.6, 1.35) * (0.92 + Math.random() * 0.16)); }
  whoosh(move) { this.play(/^k_|^c_/.test(move) ? 'whoosh_light' : 'whoosh_heavy', this.g.hero.pos, /^c_/.test(move) ? 0.5 : 1, 0.92 + Math.random() * 0.16); }
  step(pos,power,on='grit'){
    if(on==='water'&&power>.43)this.play('surf',pos,.59+power*.49,.936+Math.random()*.144);
    const n = on === 'water' ? 'step_water' : `step_${on}_${Math.random() < 0.5 ? 'a' : 'b'}`; this.play(n, pos, 0.4 + power * 0.7, 0.9 + Math.random() * 0.18); }
  loop(name, on, vol = 0.7) { if (this.rec) this.rec.push({ t: this.g.real, loop: name, on, g: vol }); if (!this.ready) return; const k = 'l_' + name, L = this.loops[k]; const now = this.ctx.currentTime; if (on) { if (L && L.on) { L.g.gain.setTargetAtTime(vol, now, 0.12); return; } if (!this.buf[k]) return; const s = this.ctx.createBufferSource(); s.buffer = this.buf[k]; s.loop = true; const g = this.ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(vol, now, 0.12); s.connect(g).connect(this.sfx); s.start(); this.loops[k] = { s, g, on: true }; } else if (L && L.on) { L.on = false; L.g.gain.setTargetAtTime(0, now, 0.15); L.s.stop(now + 0.9); } }
  scene(def) { if (!this.ready) return; if(this.space?.id!==def.id){this.space.configure(def.id);this.nextCue={};this.hush(false)}this.pending = def; const now = this.ctx.currentTime, id = def.music; for (const [n, out, v] of [['m_' + id, this.mus, 0.62], ['l_'+id,this.amb,.449]]) { const key = n[0]; const cur = this['bed_' + key]; if (cur && cur.n === n) continue; if (!this.buf[n]) continue; if (cur) { cur.g.gain.setTargetAtTime(0, now, 0.5); cur.s.stop(now + 3); } const s = this.ctx.createBufferSource(); s.buffer = this.buf[n]; s.loop = true; if (key === 'm') { s.loopStart = 0.05; s.loopEnd = s.buffer.duration - 0.15; } const g = this.ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(v, now, 1.1); s.connect(g).connect(out); s.start(); this['bed_' + key] = { n, s, g }; } }
  update(dt=.0167) {
    this.intensity*=Math.exp(-dt*6.14);
    if(this.ready)this.space.update(this.g);
    const b = this.g.world.burning.size, on = b > 1; if (on !== this.fireOn || on) { this.fireOn = on; const v = clamp(b / 60, 0.15, 0.95); if (!on) this.loop('fire', false); else if (!this.ready || !this.loops.l_fire?.on || Math.abs((this.fv || 0) - v) > 0.06) { this.fv = v; this.loop('fire', true, v); } } if (!this.ready) return; this.lp.frequency.setTargetAtTime(this.g.paused?1570:this.rate<.8?805:20000, this.ctx.currentTime, 0.12); if (this.bed_m) this.bed_m.s.playbackRate.setTargetAtTime(this.rate < 0.8 ? 0.72 : 1, this.ctx.currentTime, 0.18); }
}
