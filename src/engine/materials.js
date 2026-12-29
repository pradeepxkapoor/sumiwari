// Physical character of each material. tough = speed-like resistance to breaking,
// cells = how many pieces a solid break makes, aniso > 1 stretches splinters along the grain.
export const MAT = {
  wood:     { id: 0, tex: 0, dens: 0.55, tough: 5.0, cells: 5, grain: 0.22, fric: 0.6, rest: 0.12, burn: 1, safety: 2.1, snd: 'wood', minV: 0.0045 },
  lacquer:  { id: 1, tex: 0, dens: 0.55, tough: 5.5, cells: 5, grain: 0.22, fric: 0.6, rest: 0.12, burn: 0.9, safety: 2.1, snd: 'wood', minV: 0.0045 },
  tile:     { id: 2, tex: 1, dens: 1.5, tough: 2.0, cells: 4, grain: 0, fric: 0.5, rest: 0.18, burn: 0, safety: 4, snd: 'tile', minV: 0.004 },
  stone:    { id: 3, tex: 1, dens: 2.0, tough: 7.0, cells: 7, grain: 0, fric: 0.75, rest: 0.06, burn: 0, safety: 2.4, snd: 'stone', minV: 0.008 },
  plaster:  { id: 4, tex: 1, dens: 1.1, tough: 2.6, cells: 7, grain: 0, fric: 0.7, rest: 0.05, burn: 0.15, safety: 3, snd: 'stone', minV: 0.008 },
  concrete: { id: 5, tex: 2, dens: 2.1, tough: 7.5, cells: 8, grain: 0, fric: 0.75, rest: 0.05, burn: 0, safety: 1.9, snd: 'stone', minV: 0.02 },
  obsidian: { id: 6, tex: 3, dens: 2.3, tough: 6.0, cells: 9, grain: 0, fric: 0.45, rest: 0.12, burn: 0, safety: 2.2, snd: 'glass', minV: 0.02 },
  bamboo:   { id: 7, tex: 0, dens: 0.35, tough: 3.0, cells: 4, grain: 0.1, fric: 0.5, rest: 0.25, burn: 1.2, safety: 6, snd: 'bamboo', minV: 0.0016 },
  metal:    { id: 8, tex: 3, dens: 4.0, tough: 26, cells: 4, grain: 0, fric: 0.5, rest: 0.15, burn: 0, safety: 4, snd: 'metal', minV: 0.01, conduct: 1 },
  paper:    { id: 9, tex: 3, dens: 0.12, tough: 0.7, cells: 5, grain: 0, fric: 0.6, rest: 0.02, burn: 2.2, safety: 8, snd: 'paper', minV: 0.0008 },
  paving:   { id: 10, tex: 1, dens: 2.0, tough: 6.0, cells: 6, grain: 0, fric: 0.8, rest: 0.04, burn: 0, safety: 9, snd: 'stone', minV: 0.008 },
  straw:    { id: 11, tex: 0, dens: 0.3, tough: 2.2, cells: 6, grain: 0.35, fric: 0.8, rest: 0.03, burn: 2, safety: 5, snd: 'paper', minV: 0.003 },
  spike:    { id: 12, tex: 1, dens: 2.0, tough: 6.5, cells: 6, grain: 0, fric: 0.6, rest: 0.05, burn: 0, safety: 6, snd: 'stone', minV: 0.012 },
  bright:   { id: 13, tex: 3, dens: 0.4, tough: 1.2, cells: 5, grain: 0, fric: 0.6, rest: 0.1, burn: 1, safety: 6, snd: 'paper', minV: 0.001 },
};
export const MATS = Object.values(MAT).sort((a, b) => a.id - b.id);
for (const k in MAT) MAT[k].name = k;
