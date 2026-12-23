/* parts.js: what ships are fitted with. Each part sits flat at the origin, x right,
   y up, z out, unless it says otherwise, and the ship puts it where it goes. */
const { Kit, M, circle, rect, poly, sub, add, unit, cross, TAU } = require("./kit.js");

const D = (x, y, w, h) => {        // a piece of the decal square, in 1024ths
  const at = v => 6 / 2048 + v / 1024 * (0.5 - 12 / 2048);
  return [at(x), 0.5 + at(y), at(x + w), 0.5 + at(y + h)];
};
const DECALS = {
  hazard: D(0, 0, 1024, 96), name: D(0, 112, 512, 96), caution: D(512, 112, 256, 96), arrows: D(768, 112, 256, 96),
  one: D(0, 224, 128, 160), two: D(128, 224, 128, 160), three: D(256, 224, 128, 160), four: D(384, 224, 128, 160),
  nostep: D(512, 224, 256, 64), rescue: D(768, 224, 256, 64), grid: D(512, 304, 256, 80), code: D(768, 304, 256, 80),
  dials: D(0, 400, 512, 256), louvre: D(512, 400, 256, 256), warning: D(768, 400, 256, 256),
};

const parts = {
  box(w, h, t, o = {}) { return this.solid(rect(w, h, o.corner ?? (Math.min(w, h) > 0.045 ? 0.005 : 0), o.nx ?? 1), [[0, 0], [0, t]], { bevel: 0.0025, ...o }); },
  disc(r, t, o = {}) { return this.solid(circle(o.seg ?? 18), [[r, 0], [r, t], [0, t]], { bevel: 0.0025, ...o }); },
  bolt(r = 0.003) { return this.solid(circle(6), [[r, 0], [r * 0.86, r * 0.9], [0, r * 0.9]], { mat: M.STEEL, bevel: 0 }); },
  bolts(n, R, r) { return this.around(n, k => k.at([R, 0, 0], k => k.bolt(r))); },
  decal(name, w, h) {
    return this.solid(rect(w, h, 0), [[0, 0], [0, 0.0014]], { mat: M.GREY, cap: M.DECAL, bevel: 0, region: DECALS[name] });
  },

  /* A window: a raised frame, a deep reveal and the pane at the bottom of it. */
  window(w, h, o = {}) {
    const { lit = true, frame = 0.006, mat = M.GREY, nx = 1 } = o, c = Math.min(w, h) * 0.28, from = this.rows.length;
    this.solid(rect(w + frame * 2, h + frame * 2, c + frame * 0.6, nx),
      [[0, 0], [0, 0.006], [-frame, 0.006, M.DARK], [-frame, 0.0012]],
      { mat, bevel: 0.0018, cap: lit ? M.LAMP : M.GLASS });
    this.windows.push(this.rows.slice(from).filter(v => v[6] === M.LAMP || v[6] === M.GLASS));    // for dev/shipyard.js to see that nothing hides it
    return this;
  },
  /* A sheet of clear glass to put in front of something. No two hang quite true, so
     a row of them does not all catch the sun at once. */
  pane(w, h, nx = 1) {
    const n = [(this.rng() - 0.5) * 0.05, (this.rng() - 0.5) * 0.05, 1];
    for (let i = 0; i < nx; i++) {
      const a = -w / 2 + w * i / nx, b = a + w / nx;
      this.face([[a, -h / 2, 0], [b, -h / 2, 0], [b, h / 2, 0], [a, h / 2, 0]], [n, n, n, n], [[0, 0], [0, 0], [0, 0], [0, 0]], M.PANE);
    }
    return this;
  },
  /* A glass dome on gilt ribs. */
  dome(R, h, ribs = 8) {
    const arc = Array.from({ length: 9 }, (_, j) => { const t = Math.PI / 2 * j / 8; return [R * Math.cos(t), h * Math.sin(t)]; });
    this.solid(circle(32), arc, { mat: M.PANE, bevel: 0 });
    return this.around(ribs, k => k.tube(arc.map(([x, z]) => [x, 0, z]), 0.0013 * R / 0.073, { mat: M.COPPER, seg: 5, round: 0 }));
  },
  /* A tree h tall, standing on z. */
  tree(h, n = 7) {
    this.solid(circle(6), [[h * 0.05, 0], [h * 0.03, h * 0.55], [0, h * 0.55]], { mat: M.COPPER, bevel: 0 });
    for (let i = 0; i < n; i++) {
      const top = i === n - 1, r = h * (0.13 + 0.06 * this.rng()), a = i * TAU / (n - 1) + this.rng(), q = top ? 0 : h * 0.17;
      this.at([q * Math.cos(a), q * Math.sin(a), h * (top ? 0.83 : 0.52 + 0.22 * this.rng())], k =>
        k.solid(circle(10), [-1, -0.6, 0.1, 0.7, 1].map(t => [r * Math.sqrt(1 - t * t), r * t]), { mat: M.LEAF, bevel: 0 }));
    }
    return this;
  },
  porthole(r, lit = true) {
    this.solid(circle(16), [[r * 1.4, 0], [r * 1.4, 0.006], [r, 0.006, M.DARK], [r, 0.0015, lit ? M.LAMP : M.GLASS], [0, 0.0015]], { mat: M.STEEL, bevel: 0.0015 });
    return this.around(6, k => k.at([r * 1.2, 0, 0.006], k => k.bolt(0.0016)));
  },
  /* Slats in a frame. */
  vent(w, h, o = {}) {
    const { mat = M.MID, frame = 0.006, n = Math.max(3, Math.round(h / 0.012)) } = o;
    this.solid(rect(w + frame * 2, h + frame * 2, 0.004), [[0, 0], [0, 0.007], [-frame, 0.007, M.BLACK], [-frame, 0.001]], { mat, cap: M.BLACK, bevel: 0.0018 });
    for (let i = 0; i < n; i++)
      this.on([0, -h / 2 + h * (i + 0.5) / n, 0.0015], [0, -0.55, 0.83], [0, 1, 0], k => k.box(w, h / n * 0.72, 0.0028, { mat, corner: 0, bevel: 0.0008 }));
    return this;
  },
  hatch(w, h, o = {}) {
    const { mat = M.WHITE } = o;
    this.solid(rect(w, h, 0.012, 2), [[0, 0], [0, 0.004], [-0.004, 0.004], [-0.004, 0.0025], [-0.007, 0.0025], [-0.007, 0.006]], { mat, bevel: 0.0014 });
    this.at([w * 0.3, 0, 0.006], k => k.box(0.007, h * 0.3, 0.004, { mat: M.STEEL }));
    for (const s of [-1, 1]) this.at([-w / 2 + 0.004, s * h * 0.28, 0], k => k.box(0.011, 0.016, 0.009, { mat: M.STEEL }));
    return this;
  },
  rail(w, h = 0.014, o = {}) {
    return this.tube([[-w / 2, 0, 0], [-w / 2, 0, h], [w / 2, 0, h], [w / 2, 0, 0]], 0.0022, { mat: M.STEEL, seg: 5, round: 0.006, ...o });
  },
  /* An equipment box: lid, vents, feet, a plug. */
  unit(w, h, t, o = {}) {
    const { mat = M.WHITE } = o, r = this.rng();
    for (const x of [-1, 1]) for (const y of [-1, 1]) this.at([x * w * 0.4, y * h * 0.4, 0], k => k.box(0.012, 0.012, 0.005, { mat: M.STEEL }));
    this.at([0, 0, 0.004], k => k.box(w, h, t, { mat }));
    this.at([0, 0, 0.004 + t], k => {
      k.box(w * 0.82, h * 0.82, 0.003, { mat: r < 0.4 ? M.GREY : mat, bevel: 0.0012 });
      k.at([0, 0, 0.003], k => {
        if (r < 0.35) k.vent(w * 0.5, h * 0.5);
        else if (r < 0.65) { k.at([-w * 0.2, 0, 0], k => k.disc(Math.min(w, h) * 0.17, 0.006, { mat: M.DARK })); k.at([w * 0.2, 0, 0], k => k.box(w * 0.22, h * 0.45, 0.004, { mat: M.MID })); }
        else k.decal(r < 0.8 ? "caution" : "code", w * 0.5, w * 0.5 * 0.34);
      });
      for (const x of [-1, 1]) for (const y of [-1, 1]) k.at([x * w * 0.36, y * h * 0.36, 0.003], k => k.bolt(0.002));
    });
    return this;
  },

  /* A docking port: flange, collar, guide petals, and a hatch down the tunnel. */
  port(r, o = {}) {
    const { mat = M.WHITE, tall = 0.05, lit = false } = o, s = 32;
    this.solid(circle(s), [[r * 1.32, 0], [r * 1.32, 0.010], [r * 1.16, 0.010], [r * 1.10, tall * 0.55, M.MID], [r * 1.10, tall * 0.68, mat],
      [r * 1.18, tall * 0.68], [r * 1.18, tall, M.STEEL], [r * 0.92, tall, M.DARK], [r * 0.92, tall * 0.62, M.STEEL], [r * 0.80, tall * 0.62, M.DARK],
      [r * 0.80, 0.008, M.MID], [r * 0.3, 0.008], [r * 0.3, 0.013], [0, 0.013]], { mat, bevel: 0.0022 });
    this.around(16, k => k.at([r * 1.24, 0, 0.010], k => k.bolt(0.0028)));
    this.around(12, k => k.at([r * 1.05, 0, tall], k => k.box(0.006, 0.010, 0.0035, { mat: M.DARK })));
    this.around(3, k => k.on([r * 0.86, 0, tall * 0.62], [-0.28, 0, 1], [0, 1, 0], k =>
      k.solid(poly([[-0.006, -r * 0.30], [0.006, -r * 0.30], [0.006, r * 0.30], [-0.006, r * 0.30]], 0), [[0, 0], [0, tall * 0.4], [-0.003, tall * 0.62]], { mat: M.STEEL, bevel: 0.001 })), 0.5);
    this.around(4, k => k.at([r * 0.55, 0, 0.008], k => k.box(r * 0.3, 0.008, 0.004, { mat: M.STEEL })), 0.4);
    if (lit) this.around(4, k => k.at([r * 1.27, 0, 0.010], k => k.disc(0.005, 0.004, { mat: M.BEACON, seg: 10 })), 0.16);
    return this;
  },

  /* A four-way thruster pack. */
  thrusters(s) {
    this.box(s * 1.5, s * 1.5, s * 0.9, { mat: M.WHITE, corner: s * 0.35 });
    return this.around(4, k => k.on([s * 0.7, 0, s * 0.5], [1, 0, 0.35], [0, 1, 0], k => k.bell(s * 0.42, s * 0.8)));
  },
  bell(r, l, o = {}) {
    const { mat = M.SCORCHED, seg = 12, hot = false } = o;
    const out = [0, 0.18, 0.4, 0.7, 1].map(t => [r * (0.36 + 0.64 * Math.pow(t, 0.62)), l * t]);
    const back = out.slice().reverse().map(([a, b]) => [a - r * 0.07, b, hot ? M.HOT : mat]);
    return this.solid(circle(seg), [...out, ...back, [0, 0]], { mat, bevel: r * 0.02 });
  },
  /* A main engine: a bell with its throat, bands and feed lines. */
  engine(r, l, o = {}) {
    this.solid(circle(24), [[r * 0.62, -l * 0.28], [r * 0.62, -l * 0.05], [r * 0.42, 0], [0, 0]], { mat: M.STEEL });
    this.bell(r, l, { seg: 32, ...o });
    for (const t of [0.35, 0.62, 0.9]) {
      const q = r * (0.36 + 0.64 * Math.pow(t, 0.62));
      this.solid(circle(32), [[q - 0.002, l * t - 0.003], [q + 0.004, l * t - 0.003], [q + 0.004, l * t + 0.003], [q - 0.002, l * t + 0.003]], { mat: M.STEEL, bevel: 0.001 });
    }
    return this.around(3, k => k.tube([[r * 0.55, 0, -l * 0.2], [r * 0.8, 0, -l * 0.05], [r * 0.62, 0, l * 0.18]], r * 0.05, { mat: M.COPPER }));
  },

  mast(l, r = 0.003, o = {}) {
    this.solid(circle(10), [[r * 3, 0], [r * 3, 0.008], [r * 1.6, 0.016], [r * 1.6, l * 0.4], [r, l * 0.42], [r * 0.7, l], [0, l]], { mat: M.STEEL, bevel: 0.0008, ...o });
    return this;
  },
  /* A dish that looks along z, focal length f in radii. */
  dish(R, o = {}) {
    const { deep = 0.34, ribs = 12, mat = M.WHITE, seg = 48, n = 10 } = o, z = r => deep * R * (r / R) * (r / R);
    const front = Array.from({ length: n + 1 }, (_, i) => { const r = R * (1 - i / n) ; return [r, z(r)]; });
    const back = Array.from({ length: n + 1 }, (_, i) => { const r = R * i / n; return [r, z(r) - 0.006 - R * 0.015, M.GREY]; });
    this.solid(circle(seg), [...back, [R * 1.012, z(R) - 0.004, M.STEEL], [R * 1.012, z(R) + 0.004, M.STEEL], ...front], { mat, bevel: 0.0015, max: 9, plain: true });
    this.solid(circle(seg), [[R * 0.56, z(R * 0.56) + 0.0004], [R * 0.56, z(R * 0.56) + 0.003], [R * 0.54, z(R * 0.54) + 0.003], [R * 0.54, z(R * 0.54) + 0.0004]], { mat: M.GREY, bevel: 0 });
    const curve = (lift, k = 1) => Array.from({ length: 9 }, (_, i) => { const r = R * (0.12 + 0.88 * i / 8) * k; return [r, 0, z(r) + lift]; });
    this.around(ribs, k => { k.tube(curve(0.0015), R * 0.0075, { mat: M.MID, seg: 6, round: 0 }); k.tube(curve(-0.008 - R * 0.015), R * 0.011, { mat: M.STEEL, seg: 6, round: 0 }); });
    this.solid(circle(24), [[R * 0.2, -0.05 * R], [R * 0.2, 0.02 * R], [R * 0.13, 0.06 * R], [R * 0.09, 0.30 * R], [R * 0.11, 0.30 * R], [R * 0.11, 0.38 * R, M.STEEL], [R * 0.06, 0.42 * R], [0, 0.42 * R]], { mat, bevel: 0.002 });
    const f = R * 0.72;
    this.around(3, k => k.tube([[R * 0.62, 0, z(R * 0.62)], [R * 0.07, 0, f]], R * 0.011, { mat: M.STEEL, seg: 6 }), 0.3);
    return this.solid(circle(24), [[0, f - R * 0.05], [R * 0.10, f - R * 0.05, M.STEEL], [R * 0.13, f, M.WHITE], [R * 0.13, f + R * 0.03], [R * 0.07, f + R * 0.10], [0, f + R * 0.10]], { mat: M.DARK, bevel: 0.002 });
  },

  /* A square lattice along x, s across, in n bays. */
  truss(l, s, n, o = {}) {
    const { r = s * 0.055, mat = M.GREY } = o, h = s / 2, b = l / n;
    const c = [[-h, -h], [h, -h], [h, h], [-h, h]], bar = (p, q, w = r) => this.beam(p, q, w, mat);
    for (const [y, z] of c) bar([-l / 2, y, z], [l / 2, y, z], r * 1.25);
    for (let i = 0; i <= n; i++) {
      const x = -l / 2 + i * b;
      c.forEach(([y, z], j) => {
        const [Y, Z] = c[(j + 1) % 4];
        bar([x, y, z], [x, Y, Z]);
        if (i < n) (i + j) % 2 ? bar([x, y, z], [x + b, Y, Z], r * 0.7) : bar([x, Y, Z], [x + b, y, z], r * 0.7);
        this.on([x, y, z], [0, Math.sign(y), Math.sign(z)], [1, 0, 0], k => k.at([0, 0, r * 0.7], k => k.box(r * 4.4, r * 3, r * 0.9, { mat: M.STEEL, bevel: 0.0012 })));
      });
    }
    return this;
  },
  beam(p, q, w, mat = M.GREY) {
    const d = sub(q, p), up = Math.abs(unit(d)[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
    return this.on(p, d, up, k => k.solid(rect(w * 2, w * 2, w * 0.35), [[0, 0], [0, Math.hypot(...d)]], { mat, bevel: 0, max: 0.2 }));
  },

  /* A solar wing standing in the xy plane, middle at the origin: nx by ny panels. */
  solar(w, h, nx, ny, o = {}) {
    const f = 0.006, W = w / nx, L = h / ny;
    this.at([0, 0, -0.008], k => k.box(w + f * 2, h + f * 2, 0.007, { mat: M.GREY, bevel: 0.0015, base: M.GREY }));
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) this.at([-w / 2 + W * (i + 0.5), -h / 2 + L * (j + 0.5), -0.001], k => {
      const a = 6 / 2048, s = 0.5 - 2 * a, u = Math.min(1, W / L), v = Math.min(1, L / W);
      k.solid(rect(W - 0.005, L - 0.005, 0), [[0, 0], [0, 0.0025]], { mat: M.STEEL, cap: M.CELLS, bevel: 0.0008, region: [a, a, a + s * u, a + s * v] });
    });
    for (let i = 0; i <= nx; i++) this.at([-w / 2 + W * i, 0, -0.001], k => k.box(0.004, h + f, 0.005, { mat: M.STEEL, corner: 0, bevel: 0.001 }));
    for (const y of [-1, 1]) this.tube([[-w / 2, y * h * 0.3, -0.016], [w / 2, y * h * 0.3, -0.016]], 0.005, { mat: M.STEEL });
    for (let i = 0; i <= nx; i++) this.at([-w / 2 + W * i, 0, -0.018], k => k.box(0.007, h * 0.94, 0.009, { mat: M.MID, corner: 0, base: M.MID }));
    return this;
  },
  /* A round solar array, in n gores. */
  rondel(R, n) {
    this.solid(circle(n * 4), [[0, -0.008], [R, -0.008], [R + 0.008, -0.004], [R + 0.008, 0.005], [R, 0.005], [R, 0]], { mat: M.GREY, bevel: 0.001 });
    const a = 6 / 2048, s = 0.5 - 2 * a, uv = p => [a + (p[0] / R + 1) / 2 * s, a + (p[1] / R + 1) / 2 * s];
    for (let i = 0; i < n * 4; i++) {
      const p = [i, i + 1].map(q => [R * Math.cos(TAU * q / n / 4), R * Math.sin(TAU * q / n / 4), 0.001]);
      this.face([[0, 0, 0.001], ...p], p.concat([0]).map(() => [0, 0, 1]), [[0, 0], ...p].map(uv), M.CELLS);
    }
    this.around(n, k => k.beam([0.05, 0, 0.002], [R, 0, 0.002], 0.0030, M.STEEL));
    this.around(n, k => k.beam([0.05, 0, -0.012], [R * 0.96, 0, -0.012], 0.006, M.MID));
    return this.disc(0.06, 0.02, { mat: M.WHITE });
  },
  /* A heat radiator: hot pipes across a white panel. */
  radiator(w, h, n, o = {}) {
    this.at([0, 0, -0.004], k => k.box(w, h, 0.004, { mat: M.MID, base: M.MID, bevel: 0.001 }));
    const p = h / n;
    for (let i = 0; i < n; i++) this.on([-w / 2 + 0.004, -h / 2 + p * (i + 0.5), 0.004], [1, 0, 0], [0, 0, 1], k =>
      k.solid(circle(12), [[0, 0], [p * 0.34, 0], [p * 0.34, w - 0.008], [0, w - 0.008]], { mat: o.pipe ?? M.HOT, bevel: 0.002, max: 0.1 }));
    for (const x of [-0.5, -0.17, 0.17, 0.5]) this.at([x * (w - 0.006), 0, 0], k => k.box(0.007, h + 0.010, p * 0.34 + 0.007, { mat: M.GREY, corner: 0, bevel: 0.0015 }));
    for (const y of [-1, 1]) this.tube([[-w / 2, y * (h / 2 + 0.004), 0.004], [w / 2, y * (h / 2 + 0.004), 0.004]], 0.0045, { mat: M.STEEL });
    return this;
  },
  /* A capsule standing on z, its middle at the origin. */
  tank(r, l, o = {}) {
    const { mat = M.BLANKET, seg = 22, bands = 2 } = o, c = Math.max(0, l / 2 - r), a = 4;
    const top = Array.from({ length: a + 1 }, (_, i) => { const t = Math.PI / 2 * i / a; return [r * Math.cos(t), c + r * Math.sin(t)]; });
    this.solid(circle(seg), [...top.map(([x, z]) => [x, -z]).reverse(), ...top], { mat, bevel: 0, max: 0.09 });
    for (let i = 0; i < bands; i++) {
      const z = bands === 1 ? 0 : -c * 0.8 + 1.6 * c * i / (bands - 1);
      this.solid(circle(seg), [[r, z - 0.006], [r + 0.005, z - 0.006], [r + 0.005, z + 0.006], [r, z + 0.006]], { mat: M.STEEL, bevel: 0.0015 });
    }
    for (const s of [-1, 1]) this.on([0, 0, s * (c + r - 0.004)], [0, 0, s], [0, 1, 0], k => k.solid(circle(12), [[r * 0.24, 0], [r * 0.24, 0.008], [r * 0.1, 0.008], [r * 0.1, 0.018], [0, 0.018]], { mat: M.STEEL, bevel: 0.001 }));
    return this;
  },
  /* A run of pipes side by side, following a path. */
  pipes(points, side, n, r = 0.004, mats = [M.STEEL, M.COPPER, M.WHITE, M.MID]) {
    for (let i = 0; i < n; i++) this.tube(points.map(p => add(p, side, (i - (n - 1) / 2) * r * 2.6)), r, { mat: mats[i % mats.length], seg: 8 });
    return this;
  },
  strobe(r = 0.006) {
    this.disc(r * 1.6, r * 0.8, { mat: M.DARK, seg: 12 });
    return this.at([0, 0, r * 0.8], k => k.solid(circle(12), [[r, 0], [r, r], [r * 0.6, r * 1.6], [0, r * 1.8]], { mat: M.BEACON, bevel: 0 }));
  },
  /* Against the side of a cylinder that lies along x: angle a from straight up,
     toward the viewer, at x along it. Up is up and the text reads forward. */
  side(R, a, x, make) {
    return this.wrap(R, Math.PI / 2 + a, x, k => k.spin(Math.PI / 2, make));
  },
  /* A pressure module along x, from x to x + l: shell, end cones, hoops and seams,
     then a grid of fittings between the hoops, over the half that shows. */
  module(x, l, R, o = {}) {
    const { mat = M.WHITE, cone = 0.05, neck = R * 0.7, seg = 48, hoops = 3, rows = 5, fill = 0.75, bits = null, band = null } = o;
    return this.along([x, 0, 0], k => {
      k.solid(circle(seg), [[0, 0], [neck, 0, M.MID], [neck, 0.008, mat], [R - 0.012, cone], [R, cone + 0.02], [R, l - cone - 0.02], [R - 0.012, l - cone], [neck, l - 0.008, M.MID], [neck, l], [0, l]], { mat, max: 0.12 });
      const at = i => cone + 0.03 + (l - 2 * cone - 0.06) * i / (hoops - 1);
      for (let i = 0; i < hoops; i++) {
        k.solid(circle(seg), [[R, at(i) - 0.010], [R + 0.007, at(i) - 0.010], [R + 0.007, at(i) + 0.010], [R, at(i) + 0.010]], { mat: band === i ? M.PAINT : M.GREY, bevel: 0.002 });
        k.around(seg / 2, k => k.on([R + 0.007, 0, at(i)], [1, 0, 0], [0, 0, 1], k => k.bolt(0.0024)), 0.07);
      }
      const gap = at(1) - at(0) - 0.022, per = Math.max(1, Math.round(gap / 0.095)), w = gap / per;
      for (let i = 0; i < per * (hoops - 1); i++) for (let j = 0; j < rows; j++)
        k.side(R, -0.75 + 2.7 * (j + 0.5) / rows, at(Math.floor(i / per)) + 0.011 + w * (i % per + 0.5), k => {
          if (bits && bits(k, i, j, at(Math.floor(i / per)) + 0.011 + w * (i % per + 0.5)) !== undefined) return;
          if (k.rng() < fill) k.bit(Math.min(1.15, w / 0.062, 2.7 * R / rows / 0.055));
        });
      for (const a of [2.35, 2.75, 3.15]) k.tube([0, 1].map(t => [Math.cos(Math.PI / 2 + a) * (R + 0.010), Math.sin(Math.PI / 2 + a) * (R + 0.010), cone + 0.01 + t * (l - 2 * cone - 0.02)]), 0.006, { mat: M.COPPER });
    });
  },
  /* A shipping container, w along x, its foot at the origin. */
  container(w, d, h, mat) {
    const n = Math.round(w / 0.022), p = w / n, e = 0.004, x = -w / 2, top = [];
    for (let i = 0; i < n; i++) top.push([x + p * (i + 0.12), -d / 2], [x + p * (i + 0.38), -d / 2 + e], [x + p * (i + 0.62), -d / 2 + e], [x + p * (i + 0.88), -d / 2]);
    const wall = [...top, ...top.map(([a, b]) => [-a, -b])];
    this.solid({ p: wall, columns: 0 }, [[0, 0.006], [0, h - 0.006]], { mat, bevel: 0, cap: null, max: 1 });
    for (const z of [0, h - 0.009]) this.at([0, 0, z], k => k.box(w + 0.003, d + 0.003, 0.009, { mat, corner: 0, bevel: 0.0015, base: mat }));
    for (const a of [-1, 1]) for (const b of [-1, 1]) this.at([a * (w / 2 - 0.003), b * (d / 2 - 0.003), 0], k => k.box(0.011, 0.011, h, { mat, corner: 0, bevel: 0.0015 }));
    for (let i = 0; i < 5; i++) this.at([x + w * (i + 0.5) / 5, 0, h], k => k.box(w * 0.12, d * 0.86, 0.002, { mat, corner: 0, bevel: 0.0008 }));
    return this;
  },
  /* Exhaust down -z from the origin: two cones of light, fading as they go. */
  plume(r, l) {
    for (const [a, b] of [[0.55, 0.62], [0.9, 1]]) {
      const at = Array.from({ length: 6 }, (_, i) => { const t = i / 5; return [r * a * (1 + 0.35 * t), -l * b * t, (1 - t) * (1 - t)]; });
      for (let i = 0; i < 5; i++) for (let j = 0; j < 14; j++) {
        const c = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([q, e]) => {
          const t = TAU * e / 14, n = [Math.cos(t), Math.sin(t), 0];
          const [p, m] = this.place([n[0] * at[q][0], n[1] * at[q][0], at[q][1]], n);
          return [...p, ...unit(m), 12, at[q][2], 1];
        });
        this.rows.push(c[0], c[1], c[2], c[0], c[2], c[3]);
      }
    }
    return this;
  },
  /* One small fitting, whichever comes up. */
  bit(s = 1) {
    const r = this.rng(), q = [M.WHITE, M.GREY, M.MID, M.DARK][this.rng() * 4 | 0];
    if (r < 0.18) this.unit(0.05 * s, 0.036 * s, 0.014 * s, { mat: q });
    else if (r < 0.32) this.vent(0.036 * s, 0.03 * s, { mat: q });
    else if (r < 0.46) this.hatch(0.05 * s, 0.05 * s, { mat: q });
    else if (r < 0.58) { this.disc(0.014 * s, 0.008 * s, { mat: q }); this.at([0, 0, 0.008 * s], k => k.disc(0.008 * s, 0.006 * s, { mat: M.DARK })); }
    else if (r < 0.70) this.rail(0.05 * s);
    else if (r < 0.82) this.box(0.04 * s, 0.022 * s, 0.006, { mat: q });
    else if (r < 0.90) this.decal("caution", 0.045 * s, 0.017 * s);
    else this.bolts(8, 0.014 * s, 0.002);
    return this;
  },
};
for (const [name, f] of Object.entries(parts)) Kit.prototype[name] = f;

module.exports = { ...require("./kit.js"), DECALS };
