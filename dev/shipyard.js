#!/usr/bin/env node
/* ─────────────────────────────────────────────────────────────────────────
   shipyard.js: build the ships the chart flies up close.

     node dev/shipyard.js                 # all of them, into src/ships/
     node dev/shipyard.js ring-0 probe-0  # just these
     node dev/shipyard.js --check         # is what is there what would be built?
     node dev/shipyard.js --roll wing 5   # five new wings by chance, for fleet.js

   dev/shipyard/fleet.js lists the ships, and ships.js there has the designs, modelled
   with kit.js and parts.js. Run node dev/bake.js afterwards to redraw the sprites, and look
   at the result in dev/viewer.html.
   ───────────────────────────────────────────────────────────────────────── */
const fs = require("fs"), path = require("path"), os = require("os"), { spawn } = require("child_process");
const { gzipSync, gunzipSync } = require("zlib");
const { CRAFT, MODEL, packModel } = require("../src/hulls.js");
const { Kit } = require("./shipyard/parts.js");
const ships = require("./shipyard/ships.js"), fleet = require("./shipyard/fleet.js"), roll = require("./shipyard/roll.js");
const OUT = path.join(__dirname, "../src/ships");
const TILT = 0.40, COS = Math.sqrt(1 - TILT * TILT), PLUME = 12;
const clear = v => v[6] === PLUME || v[6] === MODEL.PANE;

/* Turn y over, since the chart sees hull space in a mirror, and fit the unit box
   in its projection: from every side for a craft, which turns. Nothing may reach past
   1.5 from the middle, which is as far as the shadow map in hullpass.js goes. */
function fit(rows, craft) {
  const solid = rows.filter(v => v[6] !== PLUME), lo = [1e9, 1e9], hi = [-1e9, -1e9];
  for (const v of rows) { v[1] = -v[1]; v[4] = -v[4]; }
  for (const v of craft ? rows : solid) {
    const s = [v[0], v[1] * TILT - v[2] * COS];
    for (const i of [0, 1]) { lo[i] = Math.min(lo[i], s[i]); hi[i] = Math.max(hi[i], s[i]); }
  }
  const cx = (lo[0] + hi[0]) / 2, cz = -(lo[1] + hi[1]) / 2 / COS;
  let half = Math.max(hi[0] - lo[0], hi[1] - lo[1]) / 2;
  for (const v of rows) half = Math.max(half, craft ? Math.hypot(v[0] - cx, v[1]) : 0, Math.hypot(v[0] - cx, v[1], v[2] - cz) / 1.5);
  const k = 1 / (half * 1.04);
  for (const v of rows) { v[0] = (v[0] - cx) * k; v[1] *= k; v[2] = (v[2] - cz) * k; }
  return k;
}

/* How much of the sky each corner sees, by casting rays at the rest of the ship. */
function occlusion(rows, windows, scale) {
  const walls = rows.filter(v => v[6] !== MODEL.PANE), n = walls.length / 3, T = new Float32Array(n * 9);
  walls.forEach((v, i) => { T[i * 3] = v[0]; T[i * 3 + 1] = v[1]; T[i * 3 + 2] = v[2]; });
  const order = Uint32Array.from({ length: n }, (_, i) => i), nodes = [];
  const mid = (t, a) => T[t * 9 + a] + T[t * 9 + 3 + a] + T[t * 9 + 6 + a];
  (function split(from, to) {
    const box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], me = nodes.length;
    for (let i = from; i < to; i++) for (let c = 0; c < 9; c++) {
      const v = T[order[i] * 9 + c], a = c % 3;
      if (v < box[a]) box[a] = v; if (v > box[a + 3]) box[a + 3] = v;
    }
    nodes.push({ box, from, to, skip: 0, leaf: to - from <= 6 });
    if (!nodes[me].leaf) {
      const a = [0, 1, 2].reduce((p, q) => box[q + 3] - box[q] > box[p + 3] - box[p] ? q : p);
      order.subarray(from, to).sort((p, q) => mid(p, a) - mid(q, a));
      split(from, (from + to) >> 1); split((from + to) >> 1, to);
    }
    nodes[me].skip = nodes.length;
  })(0, n);
  const B = new Float32Array(nodes.length * 6), meta = new Int32Array(nodes.length * 4);
  nodes.forEach((q, i) => { B.set(q.box, i * 6); meta.set([q.skip, q.leaf ? 1 : 0, q.from, q.to], i * 4); });

  const REACH = 0.32, RAYS = 24;
  const dirs = Array.from({ length: RAYS }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / RAYS), a = i * 2.39996;
    return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)];
  });
  function hit(o, d) {
    let near = REACH;
    const ix = 1 / d[0], iy = 1 / d[1], iz = 1 / d[2];
    for (let q = 0; q < nodes.length;) {
      const b = q * 6, m = q * 4;
      const x0 = (B[b] - o[0]) * ix, x1 = (B[b + 3] - o[0]) * ix, y0 = (B[b + 1] - o[1]) * iy, y1 = (B[b + 4] - o[1]) * iy;
      const z0 = (B[b + 2] - o[2]) * iz, z1 = (B[b + 5] - o[2]) * iz;
      const a = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0), c = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), near);
      if (!(a <= c)) { q = meta[m]; continue; }
      if (meta[m + 1]) for (let i = meta[m + 2]; i < meta[m + 3]; i++) {
        const t = order[i] * 9;
        const ax = T[t + 3] - T[t], ay = T[t + 4] - T[t + 1], az = T[t + 5] - T[t + 2];
        const bx = T[t + 6] - T[t], by = T[t + 7] - T[t + 1], bz = T[t + 8] - T[t + 2];
        const px = d[1] * bz - d[2] * by, py = d[2] * bx - d[0] * bz, pz = d[0] * by - d[1] * bx;
        const det = ax * px + ay * py + az * pz;
        if (Math.abs(det) < 1e-14) continue;
        const sx = o[0] - T[t], sy = o[1] - T[t + 1], sz = o[2] - T[t + 2];
        const u = (sx * px + sy * py + sz * pz) / det;
        if (u < 0 || u > 1) continue;
        const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax;
        const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
        if (v < 0 || u + v > 1) continue;
        const s = (bx * qx + by * qy + bz * qz) / det;
        if (s > 1e-5 && s < near) near = s;
      }
      q++;
    }
    return near / REACH;
  }
  /* Windows with something right in front of them, where nothing should be built. */
  const covered = windows.map(pane => {
    const N = rows[pane[0]].slice(3, 6), o = [0, 1, 2].map(a => pane.reduce((sum, i) => sum + rows[i][a], 0) / pane.length + N[a] * 0.002);
    return hit(o, N) * REACH < 0.03 * scale && o.map(v => v.toFixed(2)).join();
  }).filter(Boolean);
  const seen = new Map();
  return { covered, open: rows.map(v => {
    const key = v.slice(0, 6).map(x => Math.round(x * 2000)).join();
    if (seen.has(key)) return seen.get(key);
    const N = v.slice(3, 6), h = Math.abs(N[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const X = [N[1] * h[2] - N[2] * h[1], N[2] * h[0] - N[0] * h[2], N[0] * h[1] - N[1] * h[0]], L = Math.hypot(...X);
    for (let i = 0; i < 3; i++) X[i] /= L;
    const Y = [N[1] * X[2] - N[2] * X[1], N[2] * X[0] - N[0] * X[2], N[0] * X[1] - N[1] * X[0]];
    const o = [0, 1, 2].map(i => v[i] + N[i] * 0.0012);
    let open = 0;
    for (const d of dirs) open += Math.sqrt(hit(o, [0, 1, 2].map(i => X[i] * d[0] + Y[i] * d[1] + N[i] * d[2])));
    seen.set(key, open / RAYS);
    return open / RAYS;
  }) };
}

function build(name) {
  const [family, variant] = name.split("-");
  const { seed, ...settings } = fleet[family][variant], kit = new Kit(seed);
  ships[family](kit, settings);
  // exhaust and glass are see-through, so they go last, over what is behind them
  const order = [false, true].flatMap(last => kit.rows.filter(v => clear(v) === last)), rows = order.map(v => v.slice());
  const place = new Map(order.map((v, i) => [v, i])), windows = kit.windows.map(pane => pane.map(v => place.get(v)));
  const scale = fit(rows, CRAFT.has(family));
  const { open, covered } = occlusion(rows, windows, scale), verts = new Map(), index = [];
  rows.forEach((v, i) => {
    const m = clear(v) ? v[6] : v[6] + 64 * Math.max(1, Math.round(open[i] * 63));
    const q = v.map((x, c) => c === 6 ? m : Math.max(-32767, Math.min(32767, Math.round(x * 16384)))), key = q.join();
    if (!verts.has(key)) verts.set(key, verts.size);
    index.push(verts.get(key));
  });
  const out = gzipSync(packModel([...verts.keys()].map(q => q.split(",").map(Number)), index), { level: 9 });
  return { out, note: `${(index.length / 3).toLocaleString()} triangles, ${verts.size.toLocaleString()} vertices, ${out.length >> 10} kB${covered.length ? `; ${covered.length} windows covered, at ${covered.slice(0, 4).join("  ")}` : ""}` };
}

const check = process.argv.includes("--check"), asked = process.argv.slice(2).filter(a => a[0] !== "-");
const all = Object.entries(fleet).flatMap(([f, list]) => list.map((_, v) => `${f}-${v}`));
if (process.argv.includes("--roll")) {
  const [family, n = 1] = asked;
  for (let i = 0; i < n; i++) console.log("    " + JSON.stringify(roll(family, Math.random() * 1e6 | 0)).replace(/"(\w+)":/g, "$1: ").replace(/,/g, ", ").replace(/^{/, "{ ").replace(/}$/, " },"));
} else if (asked.length === 1) {
  const file = path.join(OUT, asked[0] + ".bin"), { out, note } = build(asked[0]);
  if (!check) fs.writeFileSync(file, out);
  else if (!fs.existsSync(file) || !gunzipSync(fs.readFileSync(file)).equals(gunzipSync(out))) { console.log(`${asked[0]} is STALE, run: node dev/shipyard.js`); process.exit(1); }
  if (!check) console.log(`${asked[0]}: ${note}`);
} else {
  const queue = asked.length ? asked : all;
  let failed = false;
  const next = () => queue.length && spawn(process.execPath, [__filename, queue.shift(), ...(check ? ["--check"] : [])], { stdio: "inherit" })
    .on("exit", code => { failed ||= code !== 0; process.exitCode = failed ? 1 : 0; next(); });
  for (let i = 0; i < Math.max(2, os.cpus().length >> 1); i++) next();
}
