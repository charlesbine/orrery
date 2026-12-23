#!/usr/bin/env node
/* ─────────────────────────────────────────────────────────────────────────
   bake.js — turn src/hulls.js and src/ships/ into the atlases the chart samples.

     node dev/bake.js            # write src/hulls-*.png + src/hulls.json
     node dev/bake.js --check    # verify they are up to date, write nothing

   WHY THIS IS A BAKE AND NOT A RUNTIME SHADER

   The chart's camera never moves. Every hull is seen from the same 24° above
   the orbital plane for all time, which is exactly the condition that makes a
   pre-rendered sprite the correct answer rather than a compromise — you are
   not throwing away angles you were ever going to use.

   What is baked is not a picture. It is base colour, a VIEW-SPACE NORMAL,
   occlusion and an emissive mask, so the hull is still lit at runtime by the
   same sun that lights the planets, with the same lighting code as the mesh.

   Structures bake once. Craft point where they are going, so they bake at
   HEADINGS steps around the plane — rotating the finished sprite would be
   wrong, because a hull pointing across the plane is foreshortened by the
   viewing angle and one pointing along it is not.

   Zero dependencies: the rasteriser is below and PNG is zlib, which ships with
   node. Nothing here needs a GPU, so it runs anywhere the other dev tools do.
   ───────────────────────────────────────────────────────────────────────── */
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const { FAMILIES, CRAFT, MODELS, variants, MATERIALS, LIVERY, STRIDE, MODEL, chartMesh, modelMesh } = require("../src/hulls.js");

const OUT = path.join(__dirname, "..", "src");

/* The chart's viewing geometry, and it must agree with orrery.js:
     TILT = 0.40 = sin(24°), the squash applied to the orbital plane. */
const TILT = 0.40;
const COS  = Math.sqrt(1 - TILT * TILT);      // 0.9165

/* 128, because the live mesh takes over at 92 device pixels across (HULL_MESH_PX
   in orrery.js), so a sprite is never shown larger than that. */
const CELL = 128;       // baked pixels per hull
const SS       = 3;     // supersample factor, downsampled for the edges
const HEADINGS = 24;    // heading frames per craft, 15° apart

/* ── projection ─────────────────────────────────────────────────────────── */

/* World → screen, matching orrery.js: +y goes DOWN the screen squashed by
   TILT, +z (out of the plane) goes up. `key` is nearness for the z-buffer:
   both +y and +z point toward the viewer. */
const project = (p) => ({
  x: p[0],
  y: p[1] * TILT - p[2] * COS,
  key: p[1] * COS + p[2] * TILT,
});

/* A normal in the same view basis. z is toward the viewer, which is what the
   fragment shader needs to light it against a screen-space sun. */
const projectN = (n) => {
  const x = n[0], y = n[1] * TILT - n[2] * COS, z = n[1] * COS + n[2] * TILT;
  const L = Math.hypot(x, y, z) || 1;
  return [x / L, y / L, z / L];
};

function rotZ(p, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
}

/* Two materials get their colour from a picture no sprite is big enough to show. */
const SHEET = { [MODEL.CELLS]: [0.045, 0.080, 0.230], [MODEL.WORKS]: [0.180, 0.186, 0.198] };

/* What a corner looks like before any light: colour (stored as its square root,
   which the shader squares back) and how much of it glows. */
function paint(mat, tone, livery) {
  const { emit } = MATERIALS[mat], base = SHEET[mat] || MATERIALS[mat].base;
  const own = (mat >= 10 && mat <= 12) || mat === MODEL.PAINT || mat === MODEL.BEACON;
  const shade = emit ? 1 : 0.3 + 0.7 * tone;
  return { rgb: base.map((v, i) => (own ? livery[i] : Math.sqrt(v)) * Math.sqrt(shade)),
           emit: Math.min(1, emit / 2) };
}

const model = name => modelMesh(new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(OUT, "ships", name + ".bin")))));

/* ── rasteriser ─────────────────────────────────────────────────────────── */

/* Z-buffered and supersampled. The mesh arrives already fitted to the unit box
   by chartMesh, the same one the live pass draws, so sprite and mesh are the
   same size at every heading. */
function raster(mesh, heading, livery) {
  const W = CELL * SS, D = mesh.data;
  const rgb = new Float32Array(W * W * 3), N3 = new Float32Array(W * W * 3);
  const emit = new Float32Array(W * W), cov = new Float32Array(W * W), ao = new Float32Array(W * W);
  const zbuf = new Float32Array(W * W).fill(-1e9);
  const px = v => (v * 0.5 + 0.5) * W;

  // exhaust last: it is see-through, so it is laid over whatever is behind it
  const tris = [];
  for (let o = 0; o < D.length; o += STRIDE * 3) tris.push(o);
  tris.sort((a, b) => (D[a + 6] === 12) - (D[b + 6] === 12));

  for (const o of tris) {
    const made = D[o + 6] > 63;           // modelled, with occlusion packed in the material
    const c = [0, 1, 2].map(j => {
      const i = o + j * STRIDE;
      const p = project(rotZ([D[i], D[i+1], D[i+2]], heading));
      return { X: px(p.x), Y: px(p.y), key: p.key, n: projectN(rotZ([D[i+3], D[i+4], D[i+5]], heading)),
               tone: made ? 1 : D[i+7], ao: made ? Math.floor(D[i+6] / 64) / 63 / 1.25 : D[i+8] };
    });
    const [A, B, C] = c, mat = D[o + 6] % 64;
    if (mat === MODEL.PANE) continue;     // clear, and no sprite is big enough for a reflection
    const look = paint(mat, A.tone, livery), plume = mat === 12;
    const den = (B.Y - C.Y) * (A.X - C.X) + (C.X - B.X) * (A.Y - C.Y);
    if (Math.abs(den) < 1e-12) continue;
    if (plume && A.n[2] + B.n[2] + C.n[2] <= 0) continue;
    const x0 = Math.max(0, Math.floor(Math.min(A.X, B.X, C.X))), x1 = Math.min(W - 1, Math.ceil(Math.max(A.X, B.X, C.X)));
    const y0 = Math.max(0, Math.floor(Math.min(A.Y, B.Y, C.Y))), y1 = Math.min(W - 1, Math.ceil(Math.max(A.Y, B.Y, C.Y)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const w0 = ((B.Y - C.Y) * (x + 0.5 - C.X) + (C.X - B.X) * (y + 0.5 - C.Y)) / den;
      const w1 = ((C.Y - A.Y) * (x + 0.5 - C.X) + (A.X - C.X) * (y + 0.5 - C.Y)) / den;
      const w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const mix = f => w0 * f(A) + w1 * f(B) + w2 * f(C);
      const k = y * W + x, key = mix(v => v.key);
      if (key <= zbuf[k]) continue;                // something nearer is there
      const nz = mix(v => v.n[2]);
      if (plume) {
        if (cov[k]) continue;
        const f = mix(v => v.tone) * Math.max(0, nz) * 0.85;
        cov[k] = f; emit[k] = 1; ao[k] = 1;
        for (let j = 0; j < 3; j++) rgb[k * 3 + j] = look.rgb[j];
        N3[k * 3 + 2] = 1;
        continue;
      }
      zbuf[k] = key; cov[k] = 1; emit[k] = look.emit; ao[k] = Math.min(1, mix(v => v.ao) * 1.25);
      for (let j = 0; j < 3; j++) { rgb[k * 3 + j] = look.rgb[j]; N3[k * 3 + j] = mix(v => v.n[j]); }
    }
  }

  // average down, weighted by coverage so edges keep their colour
  const n = CELL * CELL, out = { rgb: new Float32Array(n * 3), n: new Float32Array(n * 3),
    emit: new Float32Array(n), ao: new Float32Array(n), cov: new Float32Array(n) };
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const k = y * W + x, q = (y / SS | 0) * CELL + (x / SS | 0), w = cov[k];
    if (!w) continue;
    out.cov[q] += w; out.emit[q] += emit[k] * w; out.ao[q] += ao[k] * w;
    for (let j = 0; j < 3; j++) { out.rgb[q * 3 + j] += rgb[k * 3 + j] * w; out.n[q * 3 + j] += N3[k * 3 + j] * w; }
  }
  for (let q = 0; q < n; q++) {
    const w = out.cov[q] || 1, L = Math.hypot(out.n[q*3], out.n[q*3+1], out.n[q*3+2]) || 1;
    out.emit[q] /= w; out.ao[q] /= w; out.cov[q] /= SS * SS;
    for (let j = 0; j < 3; j++) { out.rgb[q * 3 + j] /= w; out.n[q * 3 + j] /= L; }
  }
  return out;
}

/* ── PNG ────────────────────────────────────────────────────────────────── */

function png(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;                     // filter: none
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

let CRCT = null;
function crc32(buf) {
  if (!CRCT) {
    CRCT = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRCT[n] = c;
    }
  }
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRCT[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return c ^ -1;
}

/* ── atlas ──────────────────────────────────────────────────────────────── */

function build() {
  /* Every cell the chart can ask for. Structures get several seeded builds so
     two Ollama stations are siblings rather than the same object twice; craft
     get HEADINGS frames instead, since what varies for them is where they
     point. */
  const cells = [];
  for (const name of Object.keys(FAMILIES)) {
    if (CRAFT.has(name)) {
      for (let h = 0; h < HEADINGS; h++)
        for (let v = 0; v < variants(name); v++) cells.push({ family: name, variant: v, heading: h });
    } else {
      for (let v = 0; v < variants(name); v++)
        cells.push({ family: name, variant: v, heading: 0 });
    }
  }

  const cols = Math.ceil(Math.sqrt(cells.length));
  const rows = Math.ceil(cells.length / cols);
  const W = cols * CELL, H = rows * CELL;
  const albedoBuf = Buffer.alloc(W * H * 4);
  const normalBuf = Buffer.alloc(W * H * 4);

  const built = {};
  cells.forEach((cell, i) => {
    const mesh = built[cell.family + cell.variant] ||=
      MODELS[cell.family] ? model(cell.family + "-" + cell.variant) : chartMesh(cell.family, cell.variant);
    const r = raster(mesh, (cell.heading / HEADINGS) * Math.PI * 2, LIVERY[cell.family]);
    const ox = (i % cols) * CELL, oy = Math.floor(i / cols) * CELL;
    cell.col = i % cols; cell.row = Math.floor(i / cols);

    /* Sheet one: colour (square root of linear), coverage.
       Sheet two: view-space normal x and y (z is what is left, always toward the
       viewer), occlusion, emission. */
    const put = (buf, d, v) => { for (let j = 0; j < 4; j++) buf[d + j] = Math.round(Math.min(1, v[j]) * 255); };
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
      const q = y * CELL + x, d = ((oy + y) * W + (ox + x)) * 4;
      put(albedoBuf, d, [r.rgb[q*3], r.rgb[q*3+1], r.rgb[q*3+2], r.cov[q]]);
      put(normalBuf, d, [r.n[q*3] * 0.5 + 0.5, r.n[q*3+1] * 0.5 + 0.5, r.ao[q], r.emit[q]]);
    }
  });

  const manifest = {
    cell: CELL, cols, rows, width: W, height: H,
    headings: HEADINGS,
    families: Object.keys(FAMILIES),
    craft: [...CRAFT],
    cells: cells.map(c => ({ f: c.family, v: c.variant, h: c.heading, c: c.col, r: c.row })),
  };

  const out = {
    "hulls-albedo.png": png(W, H, albedoBuf),
    "hulls-normal.png": png(W, H, normalBuf),
    "hulls.json": Buffer.from(JSON.stringify(manifest, null, 1) + "\n"),
  };

  /* The manifest again, as a SCRIPT rather than as data to fetch.
     The chart ships two ways — src/index.html and the single-file
     orrery.html at the repo root — and those two sit at different depths, so
     any path the chart fetches at runtime is right for one of them and wrong
     for the other. A script is not fetched: index.html lists it and the
     bundler inlines it, so the layout travels with whichever build you are
     looking at and there is one less thing that can fail after first paint.
     (The PNGs still have to be fetched, and probe both paths.) */
  out["hulls-atlas.js"] = Buffer.from(
    "/* GENERATED by dev/bake.js — do not edit. Layout of the hull atlas.\n" +
    "   See the header there for what the channels mean. */\n" +
    "const HULL_ATLAS = " + JSON.stringify(manifest) + ";\n");
  return out;
}

const files = build();
const check = process.argv.includes("--check");
let stale = false;
for (const [name, data] of Object.entries(files)) {
  const p = path.join(OUT, name);
  const cur = fs.existsSync(p) ? fs.readFileSync(p) : null;
  if (cur && cur.equals(data)) continue;
  if (check) { console.log(`${name} is STALE — run: node dev/bake.js`); stale = true; continue; }
  fs.writeFileSync(p, data);
  console.log(`wrote ${name} · ${(data.length / 1024).toFixed(0)} kB`);
}
if (check) {
  if (stale) process.exit(1);
  console.log("hull atlases are up to date");
}
