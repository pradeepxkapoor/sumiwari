// Exact convex solids. Everything breakable in the game is made of these,
// so a blade can cut any object along any plane at runtime.
// shell = { f: [ { p:[x,y,z,...], n:[x,y,z], c: 0|1 (1 = freshly broken face) } ] }

const EPS = 1e-5;

export function faceNormal(p) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0, n = p.length; i < n; i += 3) {
    const j = (i + 3) % n;
    nx += (p[i + 1] - p[j + 1]) * (p[i + 2] + p[j + 2]);
    ny += (p[i + 2] - p[j + 2]) * (p[i] + p[j]);
    nz += (p[i] - p[j]) * (p[i + 1] + p[j + 1]);
  }
  const l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l];
}

export const shellFromFaces = (faces) => ({ f: faces.map((p) => ({ p, n: faceNormal(p), c: 0 })) });

// 8 corners: bottom ring a b c d (counter clockwise from above), then top ring
export function hexa(v) {
  const q = (...i) => i.flatMap((k) => v[k]);
  return shellFromFaces([q(3, 2, 1, 0), q(4, 5, 6, 7), q(0, 1, 5, 4), q(1, 2, 6, 5), q(2, 3, 7, 6), q(3, 0, 4, 7)]);
}

export function box(w, h, d, x = 0, y = 0, z = 0, taperX = 1, taperZ = taperX) {
  const a = w / 2, b = d / 2, c = h / 2, A = a * taperX, B = b * taperZ;
  return hexa([
    [x - a, y - c, z + b], [x + a, y - c, z + b], [x + a, y - c, z - b], [x - a, y - c, z - b],
    [x - A, y + c, z + B], [x + A, y + c, z + B], [x + A, y + c, z - B], [x - A, y + c, z - B],
  ]);
}

// prism along Y from a ring function; r0 bottom radius, r1 top radius
export function cyl(r0, r1, h, seg = 8, y = 0, rot = 0) {
  const lo = [], hi = [], F = [];
  for (let i = 0; i < seg; i++) {
    const a = rot + (i / seg) * Math.PI * 2;
    lo.push([Math.cos(a) * r0, y - h / 2, -Math.sin(a) * r0]);
    hi.push([Math.cos(a) * r1, y + h / 2, -Math.sin(a) * r1]);
  }
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    if (r1 < 1e-4) F.push([...lo[i], ...lo[j], ...hi[i]]);
    else F.push([...lo[i], ...lo[j], ...hi[j], ...hi[i]]);
  }
  F.push(lo.slice().reverse().flat());
  if (r1 >= 1e-4) F.push(hi.flat());
  return shellFromFaces(F);
}

// extrude a convex polygon [[x,y]...] (counter clockwise seen from +z) along z
export function extrude(poly, z0, z1) {
  const n = poly.length, F = [];
  F.push(poly.flatMap(([x, y]) => [x, y, z1]));
  F.push(poly.slice().reverse().flatMap(([x, y]) => [x, y, z0]));
  for (let i = 0; i < n; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % n];
    F.push([ax, ay, z0, bx, by, z0, bx, by, z1, ax, ay, z1]);
  }
  return shellFromFaces(F);
}

// irregular rock: start from a box and clip it with random planes
export function rock(rand, w, h, d, cuts = 9, bite = 0.62) {
  let s = box(w, h, d);
  for (let i = 0; i < cuts; i++) {
    const u = rand() * 2 - 1, t = rand() * Math.PI * 2, k = Math.sqrt(1 - u * u);
    let nx = k * Math.cos(t) / w, ny = u / h, nz = k * Math.sin(t) / d;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const ext = Math.abs(nx) * w / 2 + Math.abs(ny) * h / 2 + Math.abs(nz) * d / 2;
    const r = clip(s, nx, ny, nz, ext * (bite + rand() * 0.25), 0);
    if (r) s = r;
  }
  return s;
}

export function transform(shell, m) { // m = THREE.Matrix4 elements
  const e = m.elements;
  const T = (p) => {
    const o = new Array(p.length);
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      o[i] = e[0] * x + e[4] * y + e[8] * z + e[12];
      o[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      o[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    return o;
  };
  return { f: shell.f.map((f) => { const p = T(f.p); return { p, n: faceNormal(p), c: f.c, m:f.m }; }) };
}

export function translate(shell, x, y, z) {
  for (const f of shell.f) for (let i = 0; i < f.p.length; i += 3) { f.p[i] += x; f.p[i + 1] += y; f.p[i + 2] += z; }
  return shell;
}

// Keep the part of the shell where n.x <= d. Returns null when nothing is left,
// the same object when untouched. capFlag marks the new face.
export function clip(shell, nx, ny, nz, d, capFlag = 1) {
  let any = false, allIn = true;
  for (const f of shell.f) {
    const p = f.p;
    for (let i = 0; i < p.length; i += 3) {
      const s = p[i] * nx + p[i + 1] * ny + p[i + 2] * nz - d;
      if (s > EPS) allIn = false; else if (s < -EPS) any = true;
    }
  }
  if (allIn) return any ? shell : null;
  if (!any) return null;
  const out = [], cap = [];
  for (const f of shell.f) {
    const p = f.p, q = [], n = p.length;
    let ax = p[n - 3], ay = p[n - 2], az = p[n - 1], as = ax * nx + ay * ny + az * nz - d;
    for (let i = 0; i < n; i += 3) {
      const bx = p[i], by = p[i + 1], bz = p[i + 2], bs = bx * nx + by * ny + bz * nz - d;
      if ((as > EPS && bs < -EPS) || (as < -EPS && bs > EPS)) {
        const t = as / (as - bs), x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
        q.push(x, y, z); cap.push(x, y, z);
      }
      if (bs <= EPS) { q.push(bx, by, bz); if (bs >= -EPS) cap.push(bx, by, bz); }
      ax = bx; ay = by; az = bz; as = bs;
    }
    if (q.length >= 9) out.push({ p: q, n: f.n, c: f.c, m:f.m });
  }
  // order the cap around its centre
  let cx = 0, cy = 0, cz = 0; const m = cap.length / 3;
  if (m < 3) return out.length >= 4 ? { f: out } : null;
  for (let i = 0; i < cap.length; i += 3) { cx += cap[i]; cy += cap[i + 1]; cz += cap[i + 2]; }
  cx /= m; cy /= m; cz /= m;
  let ux, uy, uz;
  if (Math.abs(nx) < 0.8) { ux = 0; uy = nz; uz = -ny; } else { ux = -nz; uy = 0; uz = nx; }
  let l = Math.hypot(ux, uy, uz); ux /= l; uy /= l; uz /= l;
  const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
  const pts = [];
  for (let i = 0; i < cap.length; i += 3) {
    const x = cap[i] - cx, y = cap[i + 1] - cy, z = cap[i + 2] - cz;
    pts.push([Math.atan2(x * vx + y * vy + z * vz, x * ux + y * uy + z * uz), cap[i], cap[i + 1], cap[i + 2]]);
  }
  pts.sort((a, b) => a[0] - b[0]);
  const ring = [];
  for (const q of pts) {
    const k = ring.length;
    if (k && Math.abs(ring[k - 3] - q[1]) + Math.abs(ring[k - 2] - q[2]) + Math.abs(ring[k - 1] - q[3]) < 1e-4) continue;
    ring.push(q[1], q[2], q[3]);
  }
  if (ring.length >= 9) out.push({ p: ring, n: [nx, ny, nz], c: capFlag });
  return out.length >= 4 ? { f: out } : null;
}

export function slice(shell, nx, ny, nz, d) {
  return [clip(shell, nx, ny, nz, d), clip(shell, -nx, -ny, -nz, -d)];
}

// volume + centroid
export function massProps(shells) {
  let V = 0, X = 0, Y = 0, Z = 0;
  const o = shells[0].f[0].p, ox = o[0], oy = o[1], oz = o[2];
  for (const s of shells) for (const f of s.f) {
    const p = f.p, ax = p[0] - ox, ay = p[1] - oy, az = p[2] - oz;
    for (let i = 3; i + 5 < p.length; i += 3) {
      const bx = p[i] - ox, by = p[i + 1] - oy, bz = p[i + 2] - oz, cx = p[i + 3] - ox, cy = p[i + 4] - oy, cz = p[i + 5] - oz;
      const v = (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
      V += v; X += v * (ax + bx + cx) / 4; Y += v * (ay + by + cy) / 4; Z += v * (az + bz + cz) / 4;
    }
  }
  if (V < 1e-9) {
    const b = bounds(shells);
    return { v: 1e-9, c: [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2] };
  }
  return { v: V, c: [ox + X / V, oy + Y / V, oz + Z / V] };
}

export function bounds(shells) {
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (const s of shells) for (const f of s.f) for (let i = 0; i < f.p.length; i += 3)
    for (let k = 0; k < 3; k++) { const v = f.p[i + k]; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; }
  return b;
}

export function points(shells) {
  const seen = new Set(), out = [];
  for (const s of shells) for (const f of s.f) for (let i = 0; i < f.p.length; i += 3) {
    const k = Math.round(f.p[i] * 2000) + '_' + Math.round(f.p[i + 1] * 2000) + '_' + Math.round(f.p[i + 2] * 2000);
    if (seen.has(k)) continue; seen.add(k); out.push(f.p[i], f.p[i + 1], f.p[i + 2]);
  }
  return new Float32Array(out);
}

// Voronoi fracture around the given seeds. aniso stretches cells (wood splinters).
export function voronoi(shells, seeds, aniso = [1, 1, 1]) {
  const cells = [], [ax, ay, az] = aniso;
  for (let i = 0; i < seeds.length; i++) {
    const a = seeds[i]; let cur = shells;
    for (let j = 0; j < seeds.length && cur.length; j++) {
      if (i === j) continue;
      const b = seeds[j];
      let nx = (b[0] - a[0]) * ax * ax, ny = (b[1] - a[1]) * ay * ay, nz = (b[2] - a[2]) * az * az;
      const l = Math.hypot(nx, ny, nz); if (l < 1e-6) continue; nx /= l; ny /= l; nz /= l;
      const d = (nx * (a[0] + b[0]) + ny * (a[1] + b[1]) + nz * (a[2] + b[2])) / 2;
      const nxt = [];
      for (const s of cur) { const r = clip(s, nx, ny, nz, d); if (r) nxt.push(r); }
      cur = nxt;
    }
    if (cur.length) cells.push(cur);
  }
  return cells;
}

// deep copy shells shifted by an offset
export const shifted = (shells, x, y, z) => shells.map((s) => ({
  f: s.f.map((f) => { const p = new Array(f.p.length); for (let i = 0; i < p.length; i += 3) { p[i] = f.p[i] - x; p[i + 1] = f.p[i + 1] - y; p[i + 2] = f.p[i + 2] - z; } return { p, n: f.n, c: f.c, m:f.m }; }),
}));

export function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
