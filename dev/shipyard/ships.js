/* ships.js: the ships themselves, one function a type. Each takes its settings, and
   the ones given here are what a ship gets when its line in fleet.js does not say. */
const { M, circle, rect, poly, TAU } = require("./parts.js");

module.exports = {
  /* A wheel that turns for gravity: a pressurised rim, spokes and a despun hub.
     rim     rows, two rows of small windows; wide, one of larger; glass, floor to ceiling
     bays    in fours, since the thrusters are spaced by them
     roof    what is on top of each bay, in turn
     halls   and behind the glass of each, when there is glass */
  ring(k, { rim = "rows", bays: n = 24, tall: H = 0.085, wide: W = 0.27, spokes = 6, hub = 0.215, drum: h = 0.10, turn = 0.26,
            ports = [], roof = ["solar", "hatches", "skylight", "tanks", "vents", "name"], halls = ["lounge", "garden", "lounge"] }) {
    const liner = rim === "glass", few = rim === "wide";
    const R = 1, I = R - W, step = TAU / n;
    const DEEP = 0.095, G = H * 0.74, back = R - DEEP;      // the gallery behind glass: how far in, and half its height
    // the rim, its section run round once: outer wall, deck, inner wall, keel
    const wall = [[R, 0], [R, H * 0.55], [R - 0.010, H * 0.62], [R - 0.010, H * 0.74], [R, H * 0.80], [R - 0.012, H], [R - 0.05, H + 0.012]];
    const deck = [[R - 0.056, H + 0.006], [R - 0.064, H + 0.012], [I + 0.064, H + 0.012], [I + 0.056, H + 0.006], [I + 0.05, H + 0.012], [I + 0.012, H]];
    const inner = [[I, H * 0.8], [I, -H * 0.8], [I + 0.012, -H], [I + 0.05, -H - 0.010]];
    const keel = [[R - 0.05, -H - 0.010], [R - 0.012, -H], [R, -H * 0.80], [R - 0.010, -H * 0.74], [R - 0.010, -H * 0.62], [R, -H * 0.55], [R, 0]];
    if (liner) {
      wall.splice(0, 4, [back, 0, M.ROOM], [back, G, M.ROOM], [R, G]);
      keel.splice(3, 4, [R, -G, M.ROOM], [back, -G, M.ROOM], [back, 0]);
    }
    const paint = (list, m) => list.map(q => [q[0], q[1], q[2] ?? m]);
    k.solid(circle(n * 6), [...paint(wall, M.WHITE), ...paint(deck, M.WHITE), ...paint(inner, M.GREY), ...paint(keel, M.GREY)], { bevel: 0.003 });

    // where a spoke, or the stays beside it, meets a wall of radius r
    const spoked = (a, r) => { const d = Math.abs(((a - turn) * spokes / TAU % 1 + 1.5) % 1 - 0.5) * TAU / spokes * r; return d < 0.08 || r === I && Math.abs(d - 0.12) < 0.025; };
    const busy = a => ports.some(p => Math.abs(Math.atan2(Math.sin(a - p), Math.cos(a - p))) < 0.085);

    /* Behind the glass: a lounge with a mezzanine, or a garden the full height
       of the rim. x runs along the rim, y up, z out from the back wall to the glass. */
    const person = k => k.solid(circle(6), [[0.0022, 0], [0.0030, 0.008], [0.0030, 0.011], [0.0012, 0.0125], [0.0020, 0.015], [0, 0.0175]], { mat: M.DARK, bevel: 0 });
    const gallery = (i, half) => {
      if (halls[i % halls.length] === "wall") return k.wrap(R, half, 0, k => {
        k.solid(rect(step * R, 2 * G + 0.004, 0, 6), [[0, -0.03], [0, 0.002]], { mat: M.WHITE });
        for (const x of [-0.3, 0, 0.3]) for (const y of [-0.42, 0.42]) k.at([x * step, y * G, 0.002], k => k.window(0.040, 0.026, { nx: 2 }));
      });
      const w = step * back, stand = (x, y, z, make) => k.wrap(back, half, 0, k => k.on([x, y, z], [0, 1, 0], [0, 0, -1], make));
      k.wrap(back, half, 0, k => {
        for (let j = 0; j < 7; j++) k.at([(j - 3) * w * 0.14, 0, 0], k => k.box(0.004, G * 1.96, 0.004, { mat: M.COPPER }));
        for (const x of [-0.25, 0.25]) k.at([x * w, G - 0.004, DEEP * 0.55], k => k.box(w * 0.4, 0.005, 0.012, { mat: M.LAMP, nx: 3 }));
      });
      if (halls[i % halls.length] === "garden") {
        for (const [x, z, h] of [[-0.33, 0.5, 0.105], [-0.05, 0.42, 0.125], [0.27, 0.55, 0.10]]) {
          stand(x * w, -G, z * DEEP, k => { k.solid(circle(14), [[0.020, 0], [0.022, 0.009], [0.018, 0.009], [0.018, 0.007], [0, 0.007]], { mat: M.WHITE }); k.at([0, 0, 0.006], k => k.tree(h)); });
        }
        for (let j = 0; j < 9; j++) stand((k.rng() - 0.5) * w * 0.85, -G, DEEP * (0.62 + 0.25 * k.rng()), k => k.solid(circle(6), [[0.007, 0], [0.009, 0.005], [0.004, 0.011], [0, 0.012]], { mat: M.LEAF, bevel: 0 }));
      } else {
        k.wrap(back, half, 0.004, k => {
          k.box(w, 0.006, DEEP * 0.58, { mat: M.WHITE, nx: 6 });
          k.at([0, 0.013, DEEP * 0.57], k => k.box(w, 0.002, 0.002, { mat: M.COPPER, nx: 6 }));
          for (let j = 0; j < 12; j++) k.at([(j - 5.5) * w / 12, 0.007, DEEP * 0.57], k => k.box(0.0014, 0.012, 0.0014, { mat: M.STEEL }));
          for (const x of [-0.3, 0, 0.3]) k.at([x * w, -0.0045, DEEP * 0.30], k => k.box(w * 0.2, 0.003, 0.008, { mat: M.LAMP, nx: 2 }));
        });
        for (const x of [-0.26, 0.20]) {
          stand(x * w, -G, DEEP * 0.55, k => {
            k.box(0.075, 0.050, 0.0012, { mat: i % 2 ? M.RED : M.DARK });
            for (const s of [-1, 1]) k.at([s * 0.026, 0, 0], k => { k.box(0.013, 0.034, 0.007, { mat: M.WHITE }); k.at([s * 0.005, 0, 0], k => k.box(0.004, 0.034, 0.014, { mat: M.WHITE })); });
            k.solid(circle(12), [[0.004, 0], [0.0015, 0.002], [0.0015, 0.006], [0.010, 0.006], [0.010, 0.0075], [0, 0.0075]], { mat: M.COPPER, bevel: 0 });
          });
          k.wrap(back, half, 0, k => k.on([x * w, -0.004, DEEP * 0.70], [0, -1, 0], [0, 0, 1], k => { k.beam([0, 0, -0.002], [0, 0, 0.016], 0.0006, M.DARK); k.at([0, 0, 0.020], k => k.solid(circle(8), [-1, -0.6, 0, 0.6, 1].map(t => [0.0055 * Math.sqrt(1 - t * t), 0.0055 * t]), { mat: M.LAMP, bevel: 0 })); }));
        }
        stand((k.rng() - 0.5) * w * 0.8, 0.008, DEEP * 0.42, person);
        stand(w * 0.42, -G, DEEP * 0.5, k => k.tree(0.045, 5));
      }
      for (let j = 0; j < 3; j++) stand((k.rng() - 0.5) * w * 0.85, -G, DEEP * (0.70 + 0.2 * k.rng()), person);
      // and the glass: two panes a bay, each in a thin gilt frame
      for (const s of [-1, 1]) k.wrap(R, half + s * step / 4, 0, k => {
        const pw = step / 2 - 0.010, ph = 2 * G - 0.012, f = 0.0045;
        k.solid(rect(pw + 2 * f, ph + 2 * f, 0, 4), [[0, -0.010], [0, 0.004], [-f, 0.004], [-f, -0.010]], { mat: M.COPPER, cap: null, bevel: 0.0012, plain: true });
        k.at([0, 0, -0.003], k => k.pane(pw, ph, 4));
      });
    };
    /* A roof garden, under a dome. */
    const garden = k => {
      k.solid(circle(32), [[0.078, 0], [0.078, 0.010], [0.070, 0.010], [0.070, 0.004, M.LEAF], [0, 0.004]], { mat: M.WHITE });
      for (let j = 0; j < 6; j++) k.at([0.043 * Math.cos(j * 1.05), 0.043 * Math.sin(j * 1.05), 0.004], k => k.tree(0.030 + 0.012 * k.rng(), 4));
      k.at([0, 0, 0.004], k => k.solid(circle(16), [[0.020, 0], [0.020, 0.003], [0.017, 0.003, M.GLASS], [0, 0.0025]], { mat: M.WHITE, bevel: 0.0008 }));
      k.at([0, 0, 0.010], k => k.dome(0.073, 0.052));
    };

    for (let i = 0; i < n; i++) {
      const a = i * step, half = a + step / 2;
      // a frame at every joint, all the way round the section
      k.wrap(R, a, 0, k => {
        k.box(liner ? 0.018 : 0.026, H * 1.80, 0.007, { nx: 2 });
        for (const y of [-0.8, -0.3, 0.3, 0.8]) k.at([0, y * H, 0.007], k => k.bolt(0.0026));
        // on four of the frames, clear of the glass, the thrusters that keep it turning
        if (i % (n / 4) === n / 4 - 2) k.at([0, 0, 0.007], k => k.thrusters(liner ? 0.0042 : 0.0055));
      });
      k.fan(R - W / 2, a, H + 0.012, k => { k.box(0.024, W * 0.9, 0.006, { mat: M.GREY, nx: 1 }); for (const y of [-0.42, -0.2, 0.2, 0.42]) k.at([0, y * W, 0.006], k => k.bolt(0.0026)); });
      k.line(I, a, 0, k => k.box(0.030, H * 1.7, 0.010, { mat: M.MID, nx: 2 }));
      if (liner) gallery(i, half);
      // two rows of windows a bay
      else for (let j = 0, per = Math.floor(step / 0.065); j < per; j++) {
        const t = half + (j - (per - 1) / 2) * step * 0.82 / per;
        if (busy(t)) continue;
        const r = k.rng();
        for (const y of few ? [0] : [-0.24, 0.24])
          k.wrap(R, t, y * H * 1.05, k => k.window(few ? 0.034 : 0.026, few ? 0.030 : 0.017, { lit: r > 0.12, nx: 2, mat: M.GREY }));
      }
      // the deck: hatches, skylights, tanks and rails, a different bay each time
      k.fan(R - W / 2, half, H + 0.012, k => {
        const kind = roof[i % roof.length], w = step * (R - W / 2);
        k.at([0, 0, 0], k => k.box(w * 0.80, W * 0.60, 0.005, { mat: M.WHITE, nx: 6, corner: 0.012 }));
        k.at([0, 0, 0.005], k => {
          if (kind === "garden") garden(k);
          else if (kind === "solar") k.solar(w * 0.62, W * 0.42, 4, 2, {});
          else if (kind === "hatches") { k.at([-w * 0.18, 0, 0], k => k.hatch(0.066, 0.066)); k.at([w * 0.18, 0.02, 0], k => k.unit(0.055, 0.075, 0.016)); k.at([w * 0.18, -0.055, 0], k => k.decal("nostep", 0.05, 0.0125)); }
          else if (kind === "skylight") for (const x of [-1, 0, 1]) k.at([x * w * 0.22, 0, 0], k => k.window(0.024, 0.078));
          else if (kind === "tanks") { for (const y of [-1, 1]) k.on([-w * 0.26, y * 0.032, 0.022], [1, 0, 0], [0, 0, 1], k => k.at([0, 0, w * 0.26], k => k.tank(0.021, w * 0.52, { mat: y > 0 ? M.BLANKET : M.WHITE, seg: 20, bands: 3 }))); }
          else if (kind === "vents") { k.at([-w * 0.15, 0, 0], k => k.vent(0.055, 0.10)); k.at([w * 0.17, 0, 0], k => k.vent(0.055, 0.10)); }
          else { k.at([0, 0.03, 0], k => k.decal("name", 0.13, 0.0244)); k.at([-0.04, -0.035, 0], k => k.unit(0.05, 0.05, 0.014)); k.at([0.045, -0.035, 0], k => k.disc(0.022, 0.010, { mat: M.GREY })); }
          for (const y of [-1, 1]) k.at([0, y * W * 0.335, -0.005], k => k.rail(w * 0.55, 0.013));
        });
      });
      // the inside wall, where the plumbing is
      k.line(I, half, 0, k => {
        const w = step * I;
        if (liner) { for (let j = 0; j < 4; j++) if (!spoked(half - (j - 1.5) * step * 0.19, I)) k.at([(j - 1.5) * w * 0.19, 0, 0.002], k => k.window(w * 0.14, H * 1.15, { mat: M.COPPER })); return; }
        k.at([0, H * 0.35, 0], k => k.box(w * 0.7, H * 0.5, 0.010, { mat: M.GREY, nx: 4 }));
        k.at([-w * 0.2, -H * 0.40, 0], k => k.vent(w * 0.26, H * 0.46));
        k.at([w * 0.2, -H * 0.40, 0], k => k.unit(w * 0.28, H * 0.5, 0.012, { mat: M.WHITE }));
        if (!spoked(half, I)) k.at([0, H * 0.35, 0.010], k => k.window(0.03, 0.018, { lit: i % 3 !== 0 }));
      });
      // underneath, seen only from below
      k.fan(R - W / 2, half, -H - 0.010, k => k.mirror(2, k => { k.box(step * 0.7, W * 0.5, 0.012, { mat: M.MID, nx: 4 }); k.at([0, 0, 0.012], k => k.vent(0.07, 0.07)); }));
    }
    for (const [r, z, q] of [[I - 0.012, H * 0.80, 0.0055], [I - 0.012, -H * 0.02, 0.005], [I - 0.012, -H * 0.86, 0.0065]]) if (!liner || Math.abs(z) > H * 0.5)
      k.solid(circle(n * 4), Array.from({ length: 11 }, (_, i) => [r + q * Math.cos(TAU * i / 10), z + q * Math.sin(TAU * i / 10)]), { mat: q > 0.006 ? M.COPPER : M.STEEL, bevel: 0 });

    ports.forEach((a, i) => k.wrap(R, a, 0, k => {
      k.box(0.150, H * 1.7, 0.012, { mat: M.GREY, nx: 6, corner: 0.016 });
      k.through((p, n) => [[p[0], p[1], p[2] + 0.012 + p[0] * p[0] / 2], n], k => k.port(0.046, { tall: 0.052, lit: true }));
      for (const x of [-1, 1]) k.at([x * 0.093, 0, 0.002], k => { k.decal(i % 2 ? "arrows" : "caution", 0.034, 0.013); });
    }));

    // spokes: a pressurised tube, ribbed, between a collar at each end
    k.around(spokes, (k, i) => {
      const from = hub - 0.02, l = I - from;
      k.along([from, 0, 0], k => {
        k.solid(circle(20), [[0.056, 0], [0.056, 0.03], [0.044, 0.045], [0.034, 0.05], [0.034, l - 0.06], [0.050, l - 0.045], [0.062, l - 0.02], [0.062, l + 0.004]], { mat: M.WHITE });
        for (let t = 0.09; t < l - 0.08; t += 0.036)
          k.solid(circle(20), [[0.034, t], [0.0385, t], [0.0385, t + 0.012], [0.034, t + 0.012]], { mat: t < 0.12 || t > l - 0.13 ? M.PAINT : M.GREY, bevel: 0.0012 });
        for (const s of [-1, 1]) {
          k.tube([[0.02, s * 0.052, 0.02], [0.02, s * 0.052, l - 0.02]], 0.006, { mat: s > 0 ? M.COPPER : M.STEEL });
          for (let t = 0.10; t < l - 0.06; t += 0.10) k.beam([0.02, s * 0.03, t], [0.02, s * 0.056, t], 0.004, M.DARK);
        }
      });
      for (const s of [-1, 1]) k.beam([hub, s * 0.07, 0.03], [I + 0.004, s * 0.12, 0.045], 0.006, M.GREY);
    }, turn);

    // the hub: a drum with a dome above, bays all round, and a port on top
    const r = hub;
    k.solid(circle(48), [[0, -h - 0.075], [r * 0.42, -h - 0.075, M.STEEL], [r * 0.42, -h - 0.05, M.GREY], [r * 0.80, -h, M.WHITE], [r, -h * 0.72], [r, -h * 0.34], [r - 0.008, -h * 0.30, M.DARK], [r - 0.008, h * 0.30], [r, h * 0.34, M.WHITE],
      [r, h * 0.72], [r * 0.90, h, M.WHITE], [r * 0.62, h + 0.035, M.GREY], [r * 0.62, h + 0.055, M.WHITE], [r * 0.5, h + 0.055], [r * 0.5, h + 0.075], [0, h + 0.075]], { bevel: 0.004, max: 0.06 });
    k.at([0, 0, h + 0.075], k => k.port(r * 0.34, { tall: 0.05, lit: true }));
    k.around(12, (k, i) => {
      if (!spoked(0.13 + TAU * i / 12, r)) k.on([r, 0, h * 0.53], [1, 0, 0], [0, 0, 1], k => k.at([0, 0, -0.0015], k => i % 3 === 2 ? k.vent(0.036, 0.022) : k.window(0.032, 0.020, { lit: true })));
      k.on([r, 0, -h * 0.53], [1, 0, 0], [0, 0, 1], k => k.at([0, 0, -0.001], k => k.box(0.06, 0.03, 0.008, { mat: i % 2 ? M.GREY : M.WHITE })));
      k.on([r * 0.76, 0, h + 0.0175], [0.4, 0, 1], [-1, 0, 0.4], k => i % 2 ? k.unit(0.040, 0.030, 0.010) : k.rail(0.045));
      k.at([r * 0.56, 0, h + 0.055], k => k.bolt(0.004));
    }, 0.13);
    k.solid(circle(40), [[r * 0.16, -h - 0.075], [r * 0.16, -h - 0.16], [0, -h - 0.16]], { mat: M.STEEL });
    k.at([r * 0.72, r * 0.30, h + 0.02], k => k.mast(0.22, 0.0035));
    k.at([-r * 0.55, r * 0.55, h + 0.02], k => { k.mast(0.09, 0.005); k.on([0, 0, 0.09], [-0.5, -0.5, 0.7], [0, 0, 1], k => k.dish(0.055, { seg: 28, ribs: 6, n: 6 })); });
  },

  /* A dish on a yoke, over a faceted bus with a wing on either hand.
     sides  of the bus: 6, 8 or 10          faces  which fitting the first side gets
     wing   length, width, cells along      twin   two dishes on a crossbar
     spare  small dishes besides, up to 2 */
  relay(k, { sides: n = 8, r = 0.34, tall: h = 0.19, faces = 2, dish: Rd = 0.54, ribs = 12, look = [-0.45, -0.36, 0.82], wing = [0.48, 0.21, 5], twin = false, spare = 0 }) {
    const flat = r * Math.cos(Math.PI / n), side = 2 * r * Math.sin(Math.PI / n);
    const ring = s => poly(Array.from({ length: n }, (_, i) => [s * Math.cos(TAU * (i + 0.5) / n), s * Math.sin(TAU * (i + 0.5) / n)]), 0.010);
    k.solid(ring(r), [[-0.02, -h - 0.02], [-0.02, -h, M.WHITE], [0, -h], [0, h, M.GREY], [-0.03, h + 0.012, M.WHITE], [-0.03, h + 0.03]], { mat: M.DARK, cap: M.WHITE, base: M.DARK, bevel: 0.004 });
    k.solid(ring(r), [[0.001, h - 0.03], [0.010, h - 0.03], [0.010, h - 0.012], [0.001, h - 0.012]], { mat: M.GREY });
    k.solid(ring(r), [[0.001, -h + 0.012], [0.010, -h + 0.012], [0.010, -h + 0.03], [0.001, -h + 0.03]], { mat: M.PAINT });
    for (let i = 0; i < n; i++) {
      const a = TAU * i / n, w = side - 0.03, t = 2 * h - 0.075;
      k.on([flat * Math.cos(a), flat * Math.sin(a), 0], [Math.cos(a), Math.sin(a), 0], [0, 0, 1], k => {
        const kind = (i * 3 + faces) % 5;
        k.box(w, t, 0.008, { mat: kind === 1 ? M.MID : M.WHITE, corner: 0.010 });
        k.at([0, 0, 0.008], k => {
          if (kind === 0) { k.at([0, t * 0.22, 0], k => k.unit(w * 0.7, t * 0.32, 0.018)); k.at([-w * 0.2, -t * 0.22, 0], k => k.porthole(0.022, false)); k.at([w * 0.2, -t * 0.22, 0], k => k.vent(w * 0.26, t * 0.3)); }
          if (kind === 1) { k.solid(rect(w * 0.84, t * 0.84, 0.006), [[0, 0], [0, 0.008], [-0.007, 0.008, M.BLACK], [-0.007, -0.004]], { mat: M.STEEL, cap: M.WORKS }); k.pipes([[-w * 0.3, -t * 0.4, 0.006], [-w * 0.3, 0, 0.006], [w * 0.28, 0.02, 0.006], [w * 0.28, t * 0.4, 0.006]], [0.7, 0.7, 0], 3, 0.005, [M.RED, M.COPPER, M.STEEL]); k.at([w * 0.12, -t * 0.22, 0], k => k.decal("dials", w * 0.44, w * 0.22)); k.at([-w * 0.05, t * 0.24, 0], k => k.box(w * 0.3, t * 0.16, 0.014, { mat: M.YELLOW })); }
          if (kind === 2) { k.hatch(w * 0.72, t * 0.62); k.at([0, -t * 0.40, 0], k => k.decal("caution", w * 0.5, w * 0.19)); }
          if (kind === 3) { k.at([0, t * 0.18, 0], k => k.vent(w * 0.66, t * 0.42)); k.at([0, -t * 0.26, 0], k => k.decal("code", w * 0.6, w * 0.19)); }
          if (kind === 4) { for (const x of [-1, 1]) for (const y of [-1, 0, 1]) k.at([x * w * 0.2, y * t * 0.28, 0], k => k.bit(0.95)); }
        });
      });
      const b = a + Math.PI / n;
      k.on([(r - 0.012) * Math.cos(b), (r - 0.012) * Math.sin(b), -h - 0.02], [0, 0, -1], [Math.cos(b), Math.sin(b), 0], k => i % 2 ? k.bell(0.022, 0.035) : k.disc(0.015, 0.02, { mat: M.STEEL }));
    }
    k.on([0, 0, -h - 0.02], [0, 0, -1], [0, 1, 0], k => { k.disc(0.17, 0.02, { mat: M.MID, seg: 32 }); k.at([0, 0, 0.055], k => k.engine(0.075, 0.09)); });
    // the yoke, and the dish in it
    const top = h + 0.03, head = k => {
    k.at([0, 0, top], k => {
      k.solid(circle(36), [[0.15, 0], [0.15, 0.02], [0.12, 0.03], [0.12, 0.05], [0.10, 0.06], [0, 0.06]], { mat: M.GREY });
      k.around(12, k => k.at([0.135, 0, 0.022], k => k.bolt(0.005)));
      for (const s of [-1, 1]) k.on([s * 0.085, 0, 0.05], [s * 0.10, 0.05, 1], [0, 1, 0], k => { k.box(0.045, 0.10, 0.25, { corner: 0.01 }); k.at([0, 0, 0.25], k => k.on([0, 0, 0.0], [s, 0, 0], [0, 0, 1], k => k.disc(0.045, 0.03, { mat: M.STEEL }))); });
      k.pipes([[0.04, 0.06, 0.05], [0.05, 0.10, 0.12], [0.02, 0.08, 0.2]], [1, 0, 0], 3, 0.005);
    });
    const l = Math.hypot(...look), d = look.map(q => q / l), hinge = [0, 0.02, top + 0.29];
    k.on(hinge, d, [0, 0, 1], k => {
      k.solid(circle(28), [[0.055, -0.06], [0.075, -0.05], [0.075, 0.0], [0.13, 0.05], [0.13, 0.065]], { mat: M.GREY, bevel: 0.004 });
      k.around(6, k => k.beam([0.10, 0, 0.03], [Rd * 0.55, 0, 0.055 + Rd * 0.06], 0.007, M.STEEL));
      k.at([0, 0, 0.075], k => k.dish(Rd, { ribs, seg: 72, n: 14 }));
    });
    };
    if (!twin) head(k);
    else {
      k.at([0, 0, top], k => k.box(0.20, 0.16, 0.05, { mat: M.GREY, corner: 0.02 }));
      k.along([-0.54, 0, top + 0.035], k => k.solid(rect(0.05, 0.09, 0.012), [[0, 0], [0, 1.08]], { mat: M.WHITE, base: M.GREY, cap: M.GREY }));
      for (const s of [-1, 1]) k.at([s * 0.44, 0, top * 0.36 + 0.055], k => k.scale(0.64, head));
    }
    for (let i = 0; i < spare; i++) k.at([i ? -0.24 : 0.23, i ? -0.08 : -0.02, top], k => { k.mast(0.12, 0.006); k.on([0, 0, 0.12], [i ? -0.5 : 0.6, -0.6, 0.5], [0, 0, 1], k => k.dish(0.075, { seg: 28, ribs: 6, n: 6 })); });
    k.both(0, (k, s) => {
      k.along([flat, 0, -0.03], k => k.solid(circle(16), [[0.032, 0], [0.032, 0.025], [0.014, 0.035], [0.014, 0.12], [0.022, 0.125], [0.022, 0.145], [0, 0.145]], { mat: M.STEEL }));
      k.on([flat + 0.155 + wing[0] / 2, 0, -0.03], [0, -0.62, 0.78], [0, 1, 0], k => k.solar(wing[0], wing[1], wing[2], 2));
    });
    k.at([-0.19, 0.12, top], k => k.mast(0.26, 0.004));
    k.at([0.20, 0.12, top], k => k.unit(0.08, 0.08, 0.05));
    k.at([0.17, -0.14, top], k => k.strobe());
  },

  /* Pressure modules bolted end to end along a keel.
     line     each module's start, length and radius, from the engines forward
     coat     and its colour            pod  the module with one more out either side
     mast     where, on what radius, and crown, pair or whip */
  stack(k, { line = [[-0.95, 0.40, 0.37], [-0.51, 0.50, 0.27], [0.03, 0.40, 0.31], [0.47, 0.34, 0.25]], coat = ["WHITE"], dark = 0,
             engines = 4, tanks = [-0.10, 0.31, -0.13], mast = [-0.22, 0.27, "crown"], pod = null }) {
    const lamp = (k, i, j) => { if (j === 3) return 1; if (j === 2) { k.window(0.044, 0.028, { lit: (i * 5 + dark) % 4 !== 0 }); return 1; } };
    line.forEach(([x, l, R], i) => {
      k.module(x, l, R, { bits: (k, a, b) => i === 0 && b < 2 || i === pod && b > 2 ? 1 : lamp(k, a, b), hoops: 3, band: i % 2 ? 1 : null, mat: M[coat[i % coat.length]], neck: R * 0.8 });
      if (i === pod) for (const s of [-1, 1]) k.at([x + l / 2, 0, 0], k => k.spin(s * Math.PI / 2, k => {
        const q = Math.min(0.17, l / 2 - 0.05);
        k.along([R - 0.04, 0, 0], k => k.solid(circle(32), [[q * 0.8, 0], [q * 0.8, 0.07]], { mat: M.DARK }));
        k.module(R + 0.02, 0.36, q, { hoops: 3, bits: lamp, neck: q * 0.8, band: 1 });
        k.along([R + 0.38, 0, 0], k => k.port(q * 0.5, { tall: 0.05, lit: true }));
      }));
      const next = line[i + 1];
      if (next) k.along([x + l - 0.005, 0, 0], k => {
        const g = next[0] - x - l + 0.01, q = Math.min(R, next[2]) * 0.72;
        k.solid(circle(40), [[q, 0], [q, g]], { mat: M.DARK });
        k.around(10, k => k.tube([[q + 0.012, 0, -0.03], [q + 0.03, 0, g / 2], [q + 0.012, 0, g + 0.03]], 0.008, { mat: M.COPPER }), 0.1);
      });
    });
    const [x0, , R0] = line[0], end = line.at(-1), xe = end[0] + end[1];
    // what faces forward: a port in a ring of bolts
    k.along([xe, 0, 0], k => { k.port(end[2] * 0.42, { tall: 0.07, lit: true }); k.around(6, k => k.at([end[2] * 0.62, 0, 0], k => k.box(0.04, 0.05, 0.012, { mat: M.GREY })), 0.2); });
    k.on([x0, 0, 0], [-1, 0, 0], [0, 0, 1], k => { k.solid(circle(40), [[R0 * 0.78, 0], [R0 * 0.78, 0.02], [R0 * 0.5, 0.05], [0, 0.05]], { mat: M.GREY }); const e = Math.min(0.06, R0 * 0.306 * Math.sin(Math.PI / engines)); k.around(engines, k => k.at([R0 * 0.36, 0, 0.05], k => k.engine(e, e * 1.5))); });
    // the first module's crown of louvres
    for (let i = 0; i < 4; i++) for (const q of [0.29, 0.71]) k.along([x0, 0, 0], k => k.side(R0, -0.62 + i * 0.27, 0.08 + (line[0][1] - 0.16) * q, k => k.vent(0.075 + (line[0][1] - 0.40) * 0.35, 0.066)));
    // keel, feet and service lines
    const low = -Math.max(...line.map(q => q[2])) - 0.035, L = xe - x0 - 0.06, cx = (x0 + xe) / 2;
    for (const y of [-0.15, 0.15]) k.beam([x0 + 0.03, y, low], [xe - 0.03, y, low], 0.020, M.DARK);
    for (let i = 0; i <= 8; i++) k.beam([x0 + 0.05 + (L - 0.04) * i / 8, -0.15, low], [x0 + 0.05 + (L - 0.04) * i / 8, 0.15, low], 0.011, M.MID);
    for (const [x, l, R] of line) for (const q of [0.18, 0.82]) for (const s of [-1, 1]) k.beam([x + l * q, s * 0.15, low], [x + l * q, s * R * 0.62, -R * 0.77], 0.013, M.MID);
    k.pipes([[x0 + 0.1, -0.19, low + 0.02], [cx, -0.19, low + 0.02], [cx + 0.05, -0.23, low + 0.06], [xe - 0.1, -0.23, low + 0.06]], [0, 0.6, 0.8], 4, 0.007);
    // a tank slung on the near side, and one on the far
    for (const s of [-1, 1]) k.along([tanks[0], s * tanks[1], tanks[2]], k => k.tank(0.065, 0.34, { mat: s < 0 ? M.WHITE : M.BLANKET, bands: 3 }));
    // the mast
    const [mx, mz, top] = mast;
    k.at([mx, 0, mz - 0.01], k => {
      k.solid(circle(24), [[0.055, 0], [0.055, 0.02], [0.030, 0.035], [0.024, 0.05], [0.024, 0.26], [0.034, 0.265], [0.034, 0.285], [0, 0.285]], { mat: M.GREY });
      k.at([0, 0, 0.285], k => {
        if (top === "whip") for (const [x, l] of [[-0.02, 0.30], [0, 0.42], [0.02, 0.24]]) k.at([x, 0, 0], k => k.mast(l, 0.004));
        else if (top === "pair") { for (const s of [-1, 1]) k.on([0, 0, 0.02], [s * 0.8, -0.5, 0.35], [0, 0, 1], k => k.dish(0.085, { seg: 32, ribs: 6, n: 6 })); k.mast(0.42, 0.005); }
        else { k.around(6, (k, i) => { k.beam([0, 0, 0.01], [0.10, 0, 0.02], 0.004, M.STEEL); k.on([0.10, 0, 0.02], [1, 0, 0.6], [0, 0, 1], k => i % 2 ? k.dish(0.038, { seg: 20, ribs: 0, n: 4 }) : k.box(0.03, 0.03, 0.012, { mat: M.WHITE })); }); k.disc(0.03, 0.03, { mat: M.WHITE }); k.at([0, 0, 0.03], k => k.mast(0.14, 0.004)); }
      });
    });
    for (const x of [x0 + 0.08, xe - 0.10]) k.at([x, 0, (x < 0 ? R0 : end[2]) + 0.004], k => k.strobe(0.008));
    if (pod !== 1) k.along([line[1][0] + 0.02, 0, 0], k => k.side(line[1][2], 1.12, line[1][1] * 0.67, k => k.decal("name", 0.125, 0.0238)));
  },

  /* A telescope standing on its service module, looking up.
     mouth   whips round the rim, a lid swung open, or a sunshade
     packs   angle round from the viewer, height and length of each
     arrays  solar panels either side       kit  which fitting goes first */
  sensor(k, { R = 0.25, tall: h1 = 0.66, kit = 0, number = "one", packs = [[-1.30, 0.10, 0.60], [1.35, -0.02, 0.72], [2.7, 0, 0.7]], mouth = "whips", trackers = 4, arrays = false }) {
    const h0 = -0.52;
    const tube = [[R + 0.02, h0], [R + 0.02, h0 + 0.03], [R, h0 + 0.045], [R, -0.02], [R + 0.012, -0.015, M.BEACON], [R + 0.012, 0.015, M.WHITE], [R, 0.02], [R, h1 - 0.12], [R + 0.022, h1 - 0.10, M.GREY], [R + 0.022, h1 - 0.02, M.WHITE], [R + 0.010, h1], [R - 0.018, h1, M.DARK]];
    // down inside: baffles, then the mirror
    const bore = [];
    for (let i = 0; i < 7; i++) { const z = h1 - 0.06 - i * 0.075; bore.push([R - 0.018, z, M.MID], [R - 0.040, z, M.MID], [R - 0.040, z - 0.006, M.DARK], [R - 0.018, z - 0.010, M.DARK]); }
    k.solid(circle(64), [...tube, ...bore, [R - 0.018, 0.06, M.STEEL], [R - 0.05, 0.055, M.STEEL], [0.05, 0.035, M.BLACK], [0, 0.035]], { mat: M.WHITE, max: 0.12 });
    k.at([0, 0, h1 - 0.10], k => {
      k.solid(circle(28), [[0, -0.05], [0.050, -0.05], [0.050, 0.03], [0.036, 0.045], [0, 0.045]], { mat: M.GREY });
      k.around(4, k => k.beam([0.045, 0, 0], [R - 0.016, 0, 0.02], 0.006, M.MID), 0.4);
      k.at([0, 0, 0.045], k => k.disc(0.018, 0.012, { mat: M.COPPER }));
    });
    for (const z of [h0 + 0.16, -0.18, 0.18, 0.40]) {
      k.solid(circle(64), [[R, z - 0.008], [R + 0.006, z - 0.008], [R + 0.006, z + 0.008], [R, z + 0.008]], { mat: M.GREY, bevel: 0.002 });
      k.around(32, k => k.on([R + 0.006, 0, z], [1, 0, 0], [0, 0, 1], k => k.bolt(0.0024)), 0.05);
    }
    k.around(24, k => k.at([R - 0.004, 0, h1], k => k.box(0.010, 0.022, 0.006, { mat: M.STEEL })));
    // panels, packs and doors down the outside; a is measured round from the viewer
    const near = -Math.PI / 2, out = (a, z, make) => k.wrap(R, near + a, z, make);
    const doors = [[-0.9, 0.29, 0.16, 0.17], [-0.15, 0.29, 0.17, 0.17], [0.62, 0.29, 0.17, 0.17], [-0.62, 0.10, 0.15, 0.10], [0.25, 0.10, 0.18, 0.10], [0.1, -0.10, 0.17, 0.11], [0.92, -0.10, 0.13, 0.11], [-0.75, -0.10, 0.15, 0.11]];
    doors.forEach(([a, z, wide, t], i) => out(a, z, k => {
      const w = wide * R / 0.25;
      k.box(w, t, 0.006, { nx: 5, mat: (i + kit) % 3 === 1 ? M.GREY : M.WHITE, corner: 0.010 });
      k.at([0, 0, 0.006], k => {
        const q = (i * 2 + kit) % 5;
        if (q === 0) k.vent(w * 0.5, t * 0.5); else if (q === 1) { k.at([-w * 0.2, 0, 0], k => k.window(0.034, 0.045)); k.at([w * 0.2, 0, 0], k => k.window(0.034, 0.045, { lit: false })); }
        else if (q === 2) k.decal(number, t * 0.5, t * 0.62); else if (q === 3) k.unit(w * 0.5, t * 0.5, 0.014); else k.rail(w * 0.5);
      });
    }));
    // long equipment packs either side
    for (const [a, z, l] of packs) out(a, z, k => {
      k.box(0.12, l, 0.055, { mat: M.GREY, corner: 0.02 });
      k.at([0, 0, 0.055], k => { k.box(0.095, l * 0.94, 0.012, { mat: M.WHITE, corner: 0.012 }); for (let i = 0; i < 5; i++) k.at([0, l * (i - 2) * 0.18, 0.012], k => i % 2 ? k.vent(0.055, 0.06) : k.bit(1.1)); });
    });
    for (const a of [-0.38, 0.5]) k.pipes([0, 1, 2, 3].map(i => { const t = near + a, q = R + (i === 0 || i === 3 ? 0 : 0.016); return [q * Math.cos(t), q * Math.sin(t), [h0 + 0.05, h0 + 0.07, 0.16, 0.18][i]]; }), [Math.cos(near + a + 1.57), Math.sin(near + a + 1.57), 0], 3, 0.0055);
    // star trackers and sensors under the sun shade
    k.around(trackers, (k, i) => k.on([R + 0.02, 0, h1 - 0.17], [1, 0, 0.5], [0, 0, 1], k => { k.box(0.045, 0.045, 0.03); k.at([0, 0, 0.03], k => k.solid(circle(18), [[0.018, 0], [0.018, 0.04], [0.013, 0.04, M.BLACK], [0.013, 0.01]], { mat: M.DARK })); }), -1.2);
    if (arrays) k.both(0, k => {
      for (const z of [-0.16, 0.20]) k.beam([R - 0.01, 0, z], [R + 0.13, 0, z], 0.010, M.STEEL);
      k.on([R + 0.24, 0, 0.02], [0, -0.98, 0.2], [0, 0, 1], k => k.solar(0.22, 0.70, 2, 6));
    });
    if (mouth === "shade") {
      k.solid(circle(64), [[R + 0.004, h1 - 0.012], [R + 0.10, h1 + 0.15, M.STEEL], [R + 0.094, h1 + 0.155, M.DARK], [R - 0.004, h1 - 0.004]], { mat: M.BLANKET, bevel: 0, max: 0.06 });
      k.around(8, k => k.beam([R + 0.022, 0, h1 - 0.06], [R + 0.095, 0, h1 + 0.13], 0.004, M.STEEL), 0.2);
    } else if (mouth === "lid") {
      // the lid, swung open, and a dish on the rim
      k.on([-0.02, R + 0.03, h1 + 0.01], [0, -1, 0.12], [0, 0.12, 1], k => k.at([0, 0.23, 0], k => { k.solid(circle(48), [[R * 0.96, 0], [R * 0.96, 0.016], [R * 0.88, 0.020], [0, 0.020]], { mat: M.GREY, cap: null, base: M.WHITE }); k.around(6, k => k.at([R * 0.45, 0, 0.020], k => k.box(R * 0.78, 0.010, 0.006, { mat: M.MID }))); k.at([0, -0.235, -0.01], k => k.box(0.10, 0.03, 0.035, { mat: M.STEEL })); }));
      k.at([R * 0.8, -R * 0.62, h1], k => { k.mast(0.09, 0.006); k.on([0, 0, 0.09], [0.4, -0.7, 0.6], [0, 0, 1], k => k.dish(0.085, { seg: 32, ribs: 6, n: 6 })); });
    } else k.around(6, (k, i) => k.on([R + 0.012, 0, h1 - 0.03], [0.55, 0, 1], [0, 1, 0], k => { k.mast(0.22 + 0.04 * (i % 3), 0.004); k.at([0, 0, 0.22 + 0.04 * (i % 3)], k => k.on([0, 0, 0], [-0.4, 0, 1], [0, 1, 0], k => k.disc(0.026, 0.006, { mat: M.WHITE }))); }), 0.4);
    // the service module
    const oct = s => poly(Array.from({ length: 8 }, (_, i) => [s * Math.cos(TAU * (i + 0.5) / 8), s * Math.sin(TAU * (i + 0.5) / 8)]), 0.012), Rb = 0.36, flat = Rb * Math.cos(Math.PI / 8);
    k.solid(oct(Rb), [[-0.02, -0.90], [0, -0.88], [0, -0.60], [-0.07, h0, M.GREY], [-0.09, h0 + 0.012]], { mat: M.WHITE, cap: M.GREY, base: M.DARK, bevel: 0.005 });
    for (const z of [-0.865, -0.615]) k.solid(oct(Rb), [[0.001, z - 0.012], [0.010, z - 0.012], [0.010, z + 0.012], [0.001, z + 0.012]], { mat: z < -0.7 ? M.MID : M.PAINT });
    for (let i = 0; i < 8; i++) k.on([flat * Math.cos(TAU * i / 8), flat * Math.sin(TAU * i / 8), -0.74], [Math.cos(TAU * i / 8), Math.sin(TAU * i / 8), 0], [0, 0, 1], k => {
      const q = (i + kit) % 4;
      if (q === 0) k.unit(0.19, 0.16, 0.045); else if (q === 1) { k.box(0.22, 0.17, 0.007, { corner: 0.012 }); k.at([0, 0.01, 0.007], k => k.vent(0.15, 0.10)); }
      else if (q === 2) { k.hatch(0.14, 0.16); k.at([0.10, 0, 0], k => k.rail(0.02)); } else { k.at([0, 0, 0], k => k.thrusters(0.05)); }
    });
    k.around(4, k => k.on([0.22, 0, -0.90], [0, 0, -1], [1, 0, 0], k => k.engine(0.055, 0.08)), 0.785);
    k.both(0, k => k.on([Rb - 0.02, 0, -0.74], [1, 0, 0], [0, 0, 1], k => { k.disc(0.05, 0.03, { mat: M.STEEL }); }));
  },

  /* A docking node: berths on every side, and the modules people live in.
     node    a cube with its edges planed, or a ball
     home    length, radius and hoops of a living module, and homes, which sides have one
     cupola  a glass dome in place of the top berth */
  hab(k, { node = "cube", home = [0.82, 0.235, 4], homes = ["back"], cupola = false }) {
    const c = 0.30, R = 0.36, hub = [0.30, 0, 0], ball = node === "ball", taken = { front: [1, 0, 0], near: [0, -1, 0], far: [0, 1, 0] };
    k.at(hub, k => {
      if (ball) {
        k.solid(circle(16), [[0, -R], [R * 0.42, -R * 0.92], [R * 0.80, -R * 0.62], [R, -R * 0.22], [R, R * 0.22], [R * 0.80, R * 0.62], [R * 0.42, R * 0.92], [0, R]], { mat: M.GREY, bevel: 0.006, max: 0.12 });
        k.around(16, (k, i) => { k.on([R * 0.905, 0, R * 0.42], [0.42, 0, 0.21], [0, 0, 1], k => { k.box(0.105, 0.12, 0.010, { corner: 0.012, mat: i % 3 ? M.WHITE : M.MID }); k.at([0, 0, 0.010], k => i % 2 ? k.window(0.05, 0.034, { lit: i % 4 !== 3 }) : k.bit(1.2)); });
          k.on([R * 0.905, 0, -R * 0.42], [0.42, 0, -0.21], [0, 0, 1], k => { k.box(0.105, 0.12, 0.010, { corner: 0.012, mat: i % 3 === 1 ? M.MID : M.WHITE }); k.at([0, 0, 0.010], k => i % 2 ? k.bit(1.2) : k.vent(0.06, 0.05)); }); }, Math.PI / 16);
      } else {
        // a cube with every edge planed off
        const plan = poly([[-c, -c], [c, -c], [c, c], [-c, c]], 0.10);
        k.solid(plan, [[-0.09, -c], [0, -c + 0.09], [0, c - 0.09], [-0.09, c]], { mat: M.WHITE, base: M.GREY, bevel: 0.006 });
        for (let i = 0; i < 4; i++) k.spin(TAU * i / 4, k => {
          for (const s of [-1, 1]) for (const z of [-1, 1]) k.on([c, s * 0.155, z * 0.155], [1, 0, 0], [0, 0, 1], k => { k.box(0.075, 0.075, 0.008, { mat: (i + s + z) % 3 ? M.GREY : M.WHITE }); k.at([0, 0, 0.008], k => k.bit(0.95)); });
          k.on([c - 0.05, c - 0.05, 0], [1, 1, 0], [0, 0, 1], k => { k.box(0.09, 0.30, 0.008, { mat: M.GREY, corner: 0.01 }); for (const y of [-0.09, 0, 0.09]) k.at([0, y, 0.008], k => y ? k.vent(0.05, 0.04) : k.window(0.045, 0.03)); });
          k.on([c - 0.045, 0, c - 0.045], [1, 0, 1], [0, 1, 0], k => { for (const x of [-0.1, 0.1]) k.at([0, x, 0], k => { k.box(0.07, 0.10, 0.008, { mat: M.GREY }); k.at([0, 0, 0.008], k => k.bit(0.9)); }); k.rail(0.05); });
        });
      }
      const face = ball ? R * 0.96 : c, port = ball ? 0.135 : 0.15;
      for (const d of [[1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]].filter(d => !homes.some(s => `${taken[s]}` === `${d}`))) k.on(d.map(q => q * face), d, d[2] ? [0, 1, 0] : [0, 0, 1], k => {
        k.solid(circle(40), [[port * 1.5, -0.05], [port * 1.5, 0.006], [port * 1.42, 0.016], [port * 1.2, 0.022], [port * 1.2, 0.05], [0, 0.05]], { mat: M.GREY, bevel: 0.004 });
        k.around(8, k => k.at([port * 1.36, 0, 0.012], k => k.box(0.028, 0.020, 0.018, { mat: M.WHITE })), 0.39);
        if (cupola && d[2] === 1) return k.at([0, 0, 0.05], k => {
          k.solid(circle(32), [[port * 1.2, 0], [port * 1.2, 0.012], [port * 1.1, 0.012], [port * 1.1, 0.004, M.ROOM], [0, 0.004]], { mat: M.COPPER });
          k.around(5, k => k.at([port * 0.62, 0, 0.004], k => { k.box(0.030, 0.045, 0.014, { mat: M.WHITE }); k.at([0.013, 0, 0], k => k.box(0.008, 0.045, 0.034, { mat: M.WHITE })); }));
          k.at([0, 0, 0.004], k => k.tree(0.13));
          k.at([0, 0, 0.012], k => k.dome(port * 1.13, port * 1.05));
        });
        k.at([0, 0, 0.05], k => k.port(port * 0.9, { tall: 0.09, lit: true }));
        k.on([0, -port * 1.32, 0.02], [0, -0.3, 1], [0, 1, 0], k => k.decal(d[2] ? "nostep" : "arrows", 0.07, 0.024));
      });
    });
    // a living module, on its own neck: built pointing back, and turned about the node
    const [l, q, hoops] = home, x0 = -0.10 - l, name = l / 2 + 0.01;
    const live = (k, named = true) => {
      k.along([-0.12, 0, 0], k => k.solid(circle(40), [[0.17, 0], [0.17, 0.05], [0.19, 0.06], [0.19, 0.08], [0.17, 0.09], [0.17, 0.16]], { mat: M.DARK, max: 0.05 }));
      k.module(x0, l, q, { hoops, band: hoops - 2, bits: (k, i, j, x) => { if (j === 2 && Math.abs(x - name) < 0.1) return 1; if (j === 2) { k.window(0.05, 0.036, { lit: i !== 4 }); return 1; } } });
      k.on([x0, 0, 0], [-1, 0, 0], [0, 0, 1], k => { k.solid(circle(36), [[q - 0.07, 0], [q - 0.07, 0.012], [q - 0.115, 0.03], [0, 0.03]], { mat: M.GREY }); k.at([0, 0, 0.03], k => k.port(0.075, { tall: 0.05 })); });
      if (named) k.along([x0 + name, 0, 0], k => k.side(q, 0.62, -0.01, k => k.decal("name", 0.17, 0.032)));
      k.on([x0 + 0.30, 0, q + 0.005], [0, 0, 1], [0, 1, 0], k => { k.solid(circle(20), [[0.03, 0], [0.03, 0.02], [0.012, 0.03], [0.012, 0.12], [0, 0.12]], { mat: M.STEEL }); k.on([0, 0, 0.13], [0.2, -0.6, 0.75], [1, 0, 0], k => k.radiator(0.40, 0.12, 5, { pipe: M.WHITE })); });
      k.at([x0 + l - 0.15, 0.05, q - 0.01], k => k.mast(0.30, 0.004));
      k.at([x0 + 0.12, 0, q], k => k.strobe(0.008));
    };
    for (const s of homes) if (s === "back") live(k);
      else if (s === "front") k.at([0.60, 0, 0], k => k.mirror(0, k => live(k, false)));      // a reflection, so that its windows face out too
      else k.at(hub, k => k.spin(s === "near" ? Math.PI / 2 : -Math.PI / 2, k => k.at([-0.30, 0, 0], k => live(k))));
  },

  /* A small bus between two great arrays.
     bus     box or drum, S its size       panel  width, height, cells each way
     leaves  sheets one behind another     split  an upper and a lower array each side
     round   arrays that open like a fan */
  wing(k, { bus = "box", S = 0.155, panel = [0.60, 0.52, 6, 4], leaves = 2, split = false, round = false }) {
    const L = 0.21, v = bus === "drum";
    // the bus, along x: a box with its long edges planed, or a six-sided drum
    k.along([-L, 0, 0], k => {
      const plan = v ? poly(Array.from({ length: 6 }, (_, i) => [S * 1.12 * Math.cos(TAU * i / 6), S * 1.12 * Math.sin(TAU * i / 6)]), 0.012) : poly([[-S, -S], [S, -S], [S, S], [-S, S]], 0.045);
      k.solid(plan, [[-0.03, 0], [0, 0.03], [0, 2 * L - 0.03], [-0.03, 2 * L]], { mat: M.WHITE, base: M.GREY, cap: M.GREY, bevel: 0.004 });
      for (const z of [0.07, 2 * L - 0.07]) k.solid(plan, [[0.001, z - 0.010], [0.008, z - 0.010], [0.008, z + 0.010], [0.001, z + 0.010]], { mat: z < L ? M.PAINT : M.GREY });
    });
    const q = v ? S * 1.12 * 0.866 : S, faces = v ? [[0, -0.5, 0.866], [0, 0.5, 0.866], [0, -1, 0], [0, -0.5, -0.866], [0, 1, 0]] : [[0, -1, 0], [0, 0, 1], [0, 1, 0], [0, 0, -1]];
    faces.forEach((d, i) => k.on(d.map(x => x * q), d, Math.abs(d[2]) > 0.95 ? [0, 1, 0] : [0, 0, 1], k => {
      const w = v ? 0.15 : 0.19;
      k.box(0.23, w, 0.008, { corner: 0.012, mat: M.WHITE });
      k.at([0, 0, 0.008], k => {
        if (i % 3 === 0) { k.at([-0.055, 0, 0], k => k.unit(0.085, w * 0.72, 0.022)); if (!v || i) k.at([0.055, w * 0.17, 0], k => k.window(0.062, 0.036)); k.at([0.055, -w * 0.21, 0], k => k.vent(0.062, 0.042)); }
        else if (i % 3 === 1) { k.at([-0.05, 0, 0], k => k.port(0.042, { tall: 0.05, lit: true })); k.at([0.066, 0, 0], k => k.unit(0.055, w * 0.6, 0.03)); }
        else { k.at([-0.055, 0, 0], k => k.vent(0.075, w * 0.6)); k.at([0.055, 0.02, 0], k => k.decal("two", 0.05, 0.062)); k.at([0.055, -w * 0.32, 0], k => k.rail(0.07)); }
      });
    }));
    if (v) k.at([0.02, 0, q * 1.15], k => { k.solid(circle(28), [[0.07, -0.05], [0.07, 0.02], [0.055, 0.035], [0.055, 0.05], [0, 0.05]], { mat: M.GREY }); k.at([0, 0, 0.05], k => k.port(0.038, { tall: 0.045 })); });
    k.at([-0.13, 0.08, q * (v ? 0.95 : 1)], k => k.mast(0.24, 0.004));
    k.at([0.15, 0.06, q * (v ? 1.0 : 1)], k => { k.mast(0.07, 0.006); k.on([0, 0, 0.07], [0.3, -0.75, 0.6], [0, 0, 1], k => k.dish(0.07, { seg: 28, ribs: 6, n: 6 })); });
    k.on([0, 0, -q], [0, 0, -1], [0, 1, 0], k => { k.around(2, k => k.at([0.13, 0, 0], k => k.thrusters(0.026))); k.strobe(0.008); });
    // booms, and the arrays: two leaves, one behind the other
    const [W, T, nx, ny] = panel, high = split ? T * 2 + 0.08 : T;
    k.both(0, k => {
      k.along([L, 0, 0], k => {
        k.solid(circle(28), [[0.075, -0.01], [0.075, 0.02], [0.05, 0.035], [0.05, 0.06], [0.026, 0.07], [0.026, 0.19], [0.045, 0.20], [0.045, 0.23], [0, 0.23]], { mat: M.GREY });
        k.around(8, k => k.at([0.062, 0, 0.026], k => k.bolt(0.004)));
        k.around(3, k => k.tube([[0.04, 0, 0.05], [0.036, 0, 0.12], [0.04, 0, 0.21]], 0.005, { mat: M.COPPER }), 0.4);
      });
      if (round) return k.on([L + 0.22 + T / 2, 0, 0], [0, -0.985, 0.17], [0, 0, 1], k => k.rondel(T / 2, nx * 2));
      for (const c of split ? [-T / 2 - 0.04, T / 2 + 0.04] : [0]) for (let i = 0; i < leaves; i++)
        k.on([L + 0.22 + W / 2, 0.075 * i, 0.02 * i + c], [0, -0.985, 0.17], [0, 0, 1], k => k.solar(W, T, nx, ny));
      for (const z of [-0.2, 0, 0.2]) k.beam([L + 0.225, 0.01, z * high / 0.52], [L + 0.225, 0.015 + 0.075 * Math.max(1, leaves - 1), z * high / 0.52 + 0.02], 0.008, M.STEEL);
      k.beam([L + 0.215, 0.04, -high / 2], [L + 0.215, 0.04, high / 2 + 0.02], 0.012, M.GREY);
    });
  },

  /* A hot machine, and the panels that cool it.
     arms   1 up or -1 down, how far it leans, then each panel's height, width and pipes
     splay  how far the panels on an arm are turned from one another */
  radiator(k, { R = 0.20, arms = [[1, 0, [[0.34, 0.60, 5], [0.28, 0.60, 4]]], [-1, 0, [[0.40, 0.60, 6], [0.20, 0.46, 3]]]], splay = 1 }) {
    k.module(-0.20, 0.44, R, { hoops: 3, rows: 5, band: 1, bits: (k, i, j) => { if (j === 2 && i % 3 === 0) { k.porthole(0.022, true); return 1; } } });
    k.on([-0.20, 0, 0], [-1, 0, 0], [0, 0, 1], k => {
      k.solid(circle(40), [[0.13, -0.01], [0.13, 0.03], [0.115, 0.04], [0.115, 0.19], [0.13, 0.20], [0.13, 0.225], [0.10, 0.24], [0, 0.24]], { mat: M.GREY, max: 0.05 });
      k.around(20, k => k.on([0.115, 0, 0.115], [1, 0, 0], [0, 0, 1], k => k.box(0.012, 0.135, 0.014, { mat: M.WHITE, corner: 0 })));
      k.at([0, 0, 0.24], k => { k.disc(0.05, 0.02, { mat: M.STEEL }); k.around(5, k => k.at([0.072, 0, 0], k => k.bell(0.018, 0.03))); });
    });
    k.along([0.24, 0, 0], k => { k.solid(circle(40), [[0.13, 0], [0.13, 0.03], [0.15, 0.04], [0.15, 0.07], [0.125, 0.07, M.DARK], [0.125, 0.02, M.BLACK], [0, 0.02]], { mat: M.GREY }); k.around(8, k => k.at([0.08, 0, 0.02], k => k.disc(0.022, 0.02, { mat: M.COPPER }))); k.at([0, 0, 0.02], k => k.disc(0.04, 0.03, { mat: M.HOT })); });
    // manifold round the waist, then a mast each way with its panels
    k.along([0.02, 0, 0], k => k.solid(circle(40), Array.from({ length: 13 }, (_, i) => [R + 0.028 + 0.013 * Math.cos(TAU * i / 12), 0.013 * Math.sin(TAU * i / 12)]), { mat: M.COPPER, bevel: 0 }));
    for (const [s, lean, list] of arms) k.lean(lean, k => {
      let z = R;
      k.on([0.02, 0, s * z], [0, 0, s], [0, 1, 0], k => {
        k.box(0.13, 0.13, 0.03, { mat: M.GREY, corner: 0.02 });
        k.solid(circle(24), [[0.045, 0.03], [0.045, 0.06], [0.03, 0.07], [0.03, 0.10], [0, 0.10]], { mat: M.STEEL });
        k.around(4, k => k.beam([0.05, 0, 0.03], [0.02, 0, 0.12], 0.007, M.STEEL), 0.785);
      });
      z += 0.10;
      const total = list.reduce((a, [h]) => a + h + 0.045, 0);
      k.beam([0.02, 0.055, s * (z - 0.06)], [0.02, 0.055, s * (z + total - 0.05)], 0.014, M.GREY);
      for (const x of [-0.012, 0.012]) k.tube([[0.02 + x * 2.6, 0.055, s * (z - 0.05)], [0.02 + x * 2.6, 0.055, s * (z + total - 0.08)]], 0.006, { mat: M.COPPER });
      list.forEach(([h, w, n], i) => {
        k.on([0.02, 0, s * (z + h / 2)], [0, -1, (i % 2 ? 0.16 : -0.10) * splay], [0, 0, 1], k => k.radiator(w, h - 0.01, n));
        k.on([0.02, 0.055, s * (z + h / 2)], [0, -1, 0], [0, 0, 1], k => k.box(0.06, 0.05, 0.045, { mat: M.STEEL }));
        z += h + 0.045;
      });
      k.on([0.02, 0.055, s * (z - 0.045)], [0, 0, s], [0, 1, 0], k => k.strobe(0.009));
    });
  },

  /* An open truss with whatever needs carrying bolted on. Each piece of cargo is its
     kind, how far along it is, and whatever else that kind can be told; the kinds are
     in load, below. */
  truss(k, { long: L = 1.80, bays = 9, cargo = [["pod", -0.42, "lounge", 0.44, 0.27, 0.17], ["pod", 0.22, "works", 0.40, 0.25, 0.16], ["tank", -0.04, "BLANKET", 0.34],
              ["tank", 0.62, "WHITE", 0.26, 0.07, 2], ["stub", -0.11], ["tray", -0.02], ["dish", 0.55]] }) {
    const S = 0.22, end = L / 2;
    k.truss(L, S, bays, { r: 0.011, mat: M.GREY });
    k.both(0, (k, s) => k.along([L / 2, 0, 0], k => {
      k.box(S * 1.25, S * 1.25, 0.03, { mat: M.MID, corner: 0.02 });
      for (const x of [-0.075, 0.075]) for (const y of [-0.075, 0.075]) k.at([x, y, 0.03], k => k.solid(circle(16), [[0.022, 0], [0.022, 0.02], [0.014, 0.024], [0.014, 0.05], [0, 0.05]], { mat: M.STEEL }));
      k.at([0, 0, 0.075], k => { k.box(S * 1.5, S * 1.5, 0.028, { mat: M.YELLOW, corner: 0, base: M.YELLOW }); k.at([0, 0, 0.028], k => { for (const y of [-0.08, 0, 0.08]) k.at([0, y, 0], k => k.box(S * 1.25, 0.03, 0.012, { mat: M.DARK })); }); });
      k.at([0, 0, 0.014], k => { for (const o of [[-1, 0, 0], [1, 0, 0], [0, 1, 0]]) k.on(o.map(q => q * S * 0.752), o, [0, 0, 1], k => k.decal("hazard", S * 1.35, 0.024)); });
    }));
    const pod = (x, w, d, h, make) => k.on([x, 0, S / 2 + 0.013], [0, 0, 1], [0, 1, 0], k => {
      for (const a of [-1, 1]) for (const b of [-1, 1]) k.at([a * w * 0.38, b * S * 0.42, 0], k => k.box(0.03, 0.03, 0.02, { mat: M.STEEL }));
      k.at([0, 0, 0.02], k => {
        k.solid(rect(w, d, 0.022), [[0, 0], [0, h - 0.02], [-0.02, h]], { mat: M.WHITE, bevel: 0.004 });
        k.solid(rect(w, d, 0.022), [[0.001, 0.016], [0.007, 0.016], [0.007, 0.034], [0.001, 0.034]], { mat: M.GREY });
        k.at([0, 0, h], k => { k.at([-w * 0.24, 0, 0], k => k.box(w * 0.36, d * 0.62, 0.014, { mat: M.GREY })); k.at([-w * 0.24, 0, 0.014], k => k.vent(w * 0.26, d * 0.42)); k.at([w * 0.2, 0, 0], k => k.hatch(d * 0.42, d * 0.42)); });
        k.on([0, -d / 2, h * 0.5], [0, -1, 0], [0, 0, 1], make);
        k.on([w / 2, 0, h * 0.5], [1, 0, 0], [0, 0, 1], k => { k.solid(circle(24), [[0.05, 0], [0.05, 0.015], [0.04, 0.02], [0.04, 0.045, M.DARK], [0.030, 0.045, M.BLACK], [0.030, 0.01], [0, 0.01]], { mat: M.STEEL }); });
        k.on([-w / 2, 0, h * 0.5], [-1, 0, 0], [0, 0, 1], k => k.vent(d * 0.5, h * 0.5));
      });
    });
    const load = {
      // on top
      pod(x, fit, w = 0.40, d = 0.25, h = 0.16) {
        pod(x, w, d, h, fit === "lounge" ? k => { k.at([-0.13, 0, 0], k => k.window(0.06, 0.05)); k.at([-0.03, 0, 0], k => k.window(0.06, 0.05)); k.at([0.11, 0, 0], k => k.decal("name", 0.15, 0.028)); }
          : k => { k.at([-0.10, 0, 0], k => k.hatch(0.09, 0.11)); k.at([0.02, 0.01, 0], k => k.window(0.06, 0.04)); k.at([0.12, 0, 0], k => k.vent(0.07, 0.09)); });
      },
      stub(x) { k.at([x, 0.02, S / 2 + 0.012], k => { k.solid(circle(20), [[0.035, 0], [0.035, 0.06], [0.026, 0.07], [0.026, 0.22, M.DARK], [0.018, 0.22], [0.018, 0.2], [0, 0.2]], { mat: M.GREY }); }); },
      dish(x, r = 0.085) { k.at([x, 0, S / 2 + 0.012], k => { k.mast(r + 0.015, 0.006); k.on([0, 0, r + 0.015], [0.3, -0.7, 0.6], [0, 0, 1], k => k.dish(r, { seg: 32, ribs: 6, n: 6 })); }); },
      garden(x) {
        k.on([x, 0, S / 2 + 0.013], [0, 0, 1], [0, 1, 0], k => {
          k.solid(circle(32), [[0.15, 0], [0.16, 0.02], [0.16, 0.06], [0.15, 0.07], [0.142, 0.07], [0.142, 0.055, M.LEAF], [0, 0.055]], { mat: M.WHITE });
          for (let i = 0; i < 6; i++) k.at([0.088 * Math.cos(i * 1.05), 0.088 * Math.sin(i * 1.05), 0.055], k => k.tree(0.060 + 0.024 * k.rng(), 4));
          k.at([0, 0, 0.07], k => k.dome(0.146, 0.115));
        });
      },
      boxes(x, ...coats) { coats.forEach((c, i) => k.at([x, (i % 2 - 0.5) * 0.13, S / 2 + 0.013 + (i >> 1) * 0.127], k => k.container(0.26, 0.125, 0.125, M[c]))); },
      sail(x) {
        k.at([x, 0.04, S / 2 + 0.012], k => {
          k.solid(circle(18), [[0.04, 0], [0.04, 0.02], [0.02, 0.03], [0.02, 0.10], [0, 0.10]], { mat: M.STEEL });
          k.on([0, -0.01, 0.30], [0, -0.96, 0.28], [0, 0, 1], k => k.solar(0.46, 0.38, 5, 4));
        });
      },
      // astride it: a power house with bottles on its roof
      house(x) {
        k.at([x, 0, -0.17], k => {
          k.solid(rect(0.46, 0.36, 0.03), [[-0.02, 0], [0, 0.02], [0, 0.32], [-0.025, 0.345]], { mat: M.WHITE, base: M.GREY, bevel: 0.005 });
          for (const z of [0.06, 0.29]) k.solid(rect(0.46, 0.36, 0.03), [[0.001, z - 0.01], [0.008, z - 0.01], [0.008, z + 0.01], [0.001, z + 0.01]], { mat: z < 0.1 ? M.PAINT : M.GREY });
          for (const s of [-1, 1]) k.on([0, s * 0.18, 0.175], [0, s, 0], [0, 0, 1], k => { k.at([-0.13, 0, 0], k => k.vent(0.13, 0.15)); k.at([0.03, 0.03, 0], k => k.window(0.09, 0.045)); k.at([0.03, -0.05, 0], k => k.decal("caution", 0.09, 0.034)); k.at([0.16, 0, 0], k => k.unit(0.085, 0.14, 0.035)); });
          k.at([0, 0, 0.345], k => { k.box(0.34, 0.22, 0.014, { mat: M.GREY, corner: 0.02 }); for (const x of [-0.10, 0, 0.10]) k.at([x, 0.02, 0.10], k => k.tank(0.045, 0.19, { mat: x ? M.WHITE : M.BLANKET, bands: 2, seg: 22 })); k.pipes([[-0.14, -0.06, 0.014], [-0.14, -0.06, 0.05], [0.14, -0.06, 0.05], [0.14, -0.06, 0.014]], [0, 1, 0], 2, 0.007); });
        });
      },
      // inside it
      tank(x, mat, l = 0.28, r = 0.075, bands = 3) { k.along([x, 0, 0], k => k.tank(r, l, { mat: M[mat], bands })); },
      // hung below
      pack(x, mat) { k.on([x, 0, -S / 2 - 0.012], [0, 0, -1], [0, -1, 0], k => { k.box(0.30, 0.26, 0.17, { mat: M[mat], corner: 0.02, base: M.GREY, bevel: 0.005 }); k.on([0, 0.13, 0.085], [0, 1, 0], [0, 0, -1], k => { k.at([-0.07, 0, 0], k => k.vent(0.10, 0.10)); k.at([0.075, 0, 0], k => k.unit(0.09, 0.09, 0.02)); }); }); },
      tray(x) { k.on([x, 0, -S / 2 - 0.012], [0, 0, -1], [0, -1, 0], k => { k.box(0.24, 0.20, 0.12, { mat: M.GREY, corner: 0.02 }); k.on([0, 0.10, 0.06], [0, 1, 0], [0, 0, -1], k => k.vent(0.15, 0.07)); }); },
      drum(x, mat) { k.along([x, 0, -S / 2 - 0.105], k => k.tank(0.09, 0.34, { mat: M[mat], bands: 3 })); },
    };
    for (const [kind, ...rest] of cargo) load[kind](...rest);
    k.pipes([[0.05 - end, -S / 2 - 0.026, 0.05], [end - 0.05, -S / 2 - 0.026, 0.05]], [0, 0, 1], 3, 0.007);
    for (const x of [0.10 - end, end - 0.10]) k.on([x, 0, S / 2 + 0.012], [0, 0, 1], [0, 1, 0], k => { k.box(0.07, 0.07, 0.02, { mat: M.MID }); k.at([0, 0, 0.02], k => k.strobe(0.010)); });
    for (const x of [0.20 - end, end - 0.18]) k.on([x, -S / 2 - 0.012, -0.03], [0, -1, 0], [0, 0, 1], k => k.thrusters(0.036));
  },

  /* ── craft: these travel, so they are modelled all the way round ───────── */

  /* A tug: a round cabin with arms, a cage of cargo, engines on outriggers.
     bays    of the cage, 1 to 3           load   tanks, spheres or boxes
     main    engines at the back, 1 or 3   rig    the outriggers     arms   the arms */
  tender(k, { bays = 2, load = "tanks", main = 1, rig = true, arms = true, coat = ["BLANKET", "WHITE"] }) {
    const R = 0.25, dx = (bays - 2) * 0.29, hoops = [-0.36, ...Array.from({ length: bays - 1 }, (_, i) => -0.075 + 0.29 * i), 0.22 + dx];
    k.along([0.28 + dx, 0, 0], k => {
      k.solid(circle(48), [[0.12, -0.04], [0.20, -0.02], [R, 0.05], [R, 0.16], [R - 0.008, 0.165, M.PAINT], [R - 0.008, 0.195, M.WHITE], [R, 0.20], [R * 0.97, 0.26], [R * 0.80, 0.36], [R * 0.56, 0.43, M.GREY], [R * 0.56, 0.45], [R * 0.50, 0.45, M.DARK], [R * 0.46, 0.425, M.GLASS], [0, 0.44]], { mat: M.WHITE, max: 0.07 });
      k.around(6, k => k.on([R * 0.51, 0, 0.445], [0, 0, 1], [0, 1, 0], k => k.box(0.022, 0.03, 0.012, { mat: M.STEEL })));
      k.around(3, k => k.beam([0.02, 0, 0.438], [R * 0.48, 0, 0.432], 0.004, M.GREY));
      k.around(9, (k, i) => k.on([R * 0.885, 0, 0.31], [0.86, 0, 0.51], [0, 1, 0], k => i % 3 === 0 ? k.window(0.06, 0.04) : i % 3 === 1 ? k.bit(0.95) : k.unit(0.055, 0.04, 0.012)), 0.52);
      k.around(10, (k, i) => k.on([R, 0, 0.10], [1, 0, 0], [0, 0, 1], k => i % 2 ? k.bit(1.05) : k.hatch(0.08, 0.075)), 0.2);
    });
    // spine, cage and tanks
    k.along([-0.42, 0, 0], k => k.solid(circle(24), [[0.075, 0], [0.075, 0.70 + dx]], { mat: M.GREY, max: 0.1 }));
    for (const x of hoops) k.along([x, 0, 0], k => k.solid(circle(40), [[0.245, -0.010], [0.262, -0.010], [0.262, 0.010], [0.245, 0.010], [0.245, -0.010]], { mat: M.STEEL, bevel: 0.002 }));
    for (let i = 0; i < 8; i++) { const a = TAU * (i + 0.5) / 8, p = [0.254 * Math.cos(a), 0.254 * Math.sin(a)]; k.beam([-0.38, ...p], [0.26 + dx, ...p], 0.008, M.STEEL); for (const x of hoops) k.beam([x, p[0] * 0.28, p[1] * 0.28], [x, ...p], 0.006, M.GREY); }
    const hold = Array.from({ length: bays }, (_, i) => -0.215 + 0.29 * i);
    if (load === "boxes") for (const [i, x] of hold.entries()) for (const y of [-1, 1]) for (const z of [0, 1]) k.at([x, y * 0.084, z ? 0.003 : -0.133], k => k.container(0.245, 0.155, 0.13, M[coat[(i * 3 + z * 2 + (y > 0 ? 1 : 0)) % coat.length]]));
    else if (load === "spheres") for (const [j, x] of hold.entries()) k.along([x, 0, 0], k => k.around(3, (k, i) => k.at([0.142, 0, 0], k => k.tank(0.112, 0.224, { mat: M[coat[(i + j) % coat.length]], bands: 1, seg: 28 })), 0.5 + j * 1.05));
    else for (let i = 0; i < 4; i++) { const a = TAU * (i + 0.5) / 4; for (const x of hold) k.along([x, 0.155 * Math.cos(a), 0.155 * Math.sin(a)], k => k.tank(0.092, 0.255, { mat: M[coat[i % coat.length]], bands: 2 })); }
    k.pipes([[-0.38, -0.02, 0.10], [-0.30, -0.02, 0.235], [0.20 + dx, -0.02, 0.235], [0.30 + dx, -0.02, 0.20]], [0, 1, 0], 3, 0.007);
    // the engine room
    k.module(-0.66, 0.28, 0.215, { hoops: 2, rows: 8, cone: 0.035, mat: M.GREY });
    k.on([-0.66, 0, 0], [-1, 0, 0], [0, 0, 1], k => { k.disc(0.15, 0.02, { mat: M.MID, seg: 32 }); if (main === 1) { k.at([0, 0, 0.05], k => k.engine(0.105, 0.15, { hot: true })); k.on([0, 0, 0.17], [0, 0, -1], [0, 1, 0], k => k.plume(0.085, 0.34)); } else k.around(main, k => k.at([0.086, 0, 0], k => { k.at([0, 0, 0.04], k => k.engine(0.062, 0.10, { hot: true })); k.on([0, 0, 0.12], [0, 0, -1], [0, 1, 0], k => k.plume(0.05, 0.28)); }), Math.PI / 6); });
    if (rig) k.both(1, k => {
      k.beam([-0.54, 0.19, 0], [-0.54, 0.36, -0.02], 0.022, M.GREY); k.beam([-0.42, 0.19, 0], [-0.46, 0.36, -0.02], 0.012, M.GREY);
      k.along([-0.50, 0.40, -0.02], k => {
        k.solid(circle(28), [[0, -0.17], [0.05, -0.17, M.MID], [0.05, -0.14, M.WHITE], [0.070, -0.10], [0.070, 0.10], [0.055, 0.17], [0.032, 0.22, M.RED], [0.012, 0.26], [0, 0.265]], { mat: M.WHITE, max: 0.06 });
        k.solid(circle(28), [[0.070, 0.03], [0.074, 0.03], [0.074, 0.055], [0.070, 0.055]], { mat: M.PAINT, bevel: 0.001 });
        k.on([0, 0, -0.17], [0, 0, -1], [0, 1, 0], k => { k.engine(0.045, 0.07, { hot: true }); k.on([0, 0, 0.055], [0, 0, -1], [0, 1, 0], k => k.plume(0.036, 0.22)); });
      });
    });
    // an arm either side, folded forward
    if (arms) k.at([dx, 0, 0], k => k.both(1, k => {
      k.on([0.42, 0.235, -0.05], [0, 1, -0.2], [1, 0, 0], k => { k.disc(0.045, 0.03, { mat: M.STEEL }); });
      const j = [[0.42, 0.275, -0.06], [0.62, 0.34, -0.10], [0.86, 0.22, -0.06]];
      k.tube([j[0], j[1]], 0.020, { mat: M.WHITE, seg: 12 }); k.tube([j[1], j[2]], 0.016, { mat: M.WHITE, seg: 12 });
      k.tube([[0.44, 0.30, -0.04], [0.61, 0.362, -0.075]], 0.006, { mat: M.COPPER });
      for (const [p, q] of [[j[0], 0.034], [j[1], 0.030], [j[2], 0.024]]) k.at(p, k => k.solid(circle(18), [[0, -q], [q, -q], [q, q], [0, q]], { mat: M.GREY, bevel: 0.004 }));
      k.on(j[2], [0.9, -0.3, 0], [0, 0, 1], k => { k.at([0, 0, 0.02], k => k.disc(0.018, 0.025, { mat: M.YELLOW })); k.around(3, k => k.tube([[0.012, 0, 0.04], [0.032, 0, 0.065], [0.020, 0, 0.105]], 0.005, { mat: M.YELLOW, caps: true })); });
    }));
    k.at([0.40 + dx, 0, R - 0.004], k => { k.mast(0.10, 0.006); k.on([0, 0, 0.10], [0.7, 0, 0.7], [0, 1, 0], k => k.dish(0.075, { seg: 28, ribs: 6, n: 6 })); });
    k.at([-0.52, 0, 0.215], k => k.strobe(0.010));
    for (const s of [-1, 1]) k.on([0.34 + dx, 0, s * 0.245], [0, 0, s], [0, 1, 0], k => k.at([-0.0, 0.10, -0.02], k => k.thrusters(0.026)));
  },

  /* The fast one: a dart with swept wings and long ion drives.
     nose, fat   how long and how wide, against the first one
     mid, tip    of the wing: how far out, its leading and trailing edge, how high
     fin         how tall, how far it leans, where its tip is
     drives      on each side       canard   how far out the little wings reach, or 0 */
  courier(k, { nose = 1, fat = 1, mid = [0.30, -0.10, -0.60, -0.010], tip = [0.52, -0.42, -0.66, -0.022], fin = [0.16, 0.35, -0.60], drives = 1, canard = 0 }) {
    // a section through the hull: flat belly, hard chine, domed back
    const cut = (x, w, up, down, z = 0) => [[-0.30, -1], [0.30, -1], [0.72, -0.82], [1, -0.10], [1, 0.10], [0.80, 0.50], [0.46, 0.86], [0.16, 1], [-0.16, 1], [-0.46, 0.86], [-0.80, 0.50], [-1, 0.10], [-1, -0.10], [-0.72, -0.82]]
      .map(([y, h]) => [x, y * w, z + (h > 0 ? h * up : -h * -down)]);
    const hull = [[1.0, 0.006, 0.005, 0.005, -0.012], [0.90, 0.022, 0.016, 0.014, -0.010], [0.70, 0.052, 0.038, 0.030, -0.006], [0.45, 0.088, 0.070, 0.046, 0], [0.20, 0.125, 0.100, 0.060, 0], [-0.10, 0.165, 0.115, 0.070, 0], [-0.40, 0.175, 0.110, 0.070, 0], [-0.62, 0.150, 0.092, 0.060, 0], [-0.72, 0.120, 0.075, 0.050, 0]].map(([x, w, ...q]) => [x > 0.6 ? 0.6 + (x - 0.6) * nose : x, w * fat, ...q]);
    k.loft(hull.map(h => cut(...h)), { mat: (i, j) => j === 3 || j === 11 ? M.PAINT : j < 2 || j === 13 || j === 2 ? M.GREY : i < 1 ? M.MID : M.WHITE, crease: 0.86 });
    k.along([0.58 + 0.4 * nose, 0, -0.012], k => k.mast(0.10, 0.0028));
    // canopy
    const pane = (x, w, h, z) => [[1, 0], [0.86, 0.55], [0.5, 0.9], [0, 1], [-0.5, 0.9], [-0.86, 0.55], [-1, 0], [0, -0.4]].map(([y, q]) => [x, y * w, z + q * h]);
    const can = [[0.50, 0.016, 0.006, 0.060], [0.42, 0.045, 0.034, 0.066], [0.30, 0.060, 0.052, 0.078], [0.16, 0.058, 0.042, 0.094], [0.02, 0.030, 0.012, 0.108]];
    k.loft(can.map(c => pane(...c)), { mat: M.GLASS, crease: 0.7 });
    for (const [x, w, h, z] of can.slice(1, 4)) k.tube(pane(x, w * 1.015, h * 1.02, z).slice(0, 7), 0.0042, { mat: M.WHITE, seg: 6, round: 0 });
    k.tube(can.map(([x, , h, z]) => [x, 0, z + h * 1.02]), 0.004, { mat: M.WHITE, seg: 6, round: 0 });
    k.both(1, k => {
      // the wing, thin and swept, with its flap line and tip rail
      const foil = (y, lead, trail, t, z) => { const c = lead - trail, p = [[lead, 0], [lead - c * 0.16, t], [lead - c * 0.55, t], [trail, 0.002], [trail, -0.002], [lead - c * 0.55, -t * 0.7], [lead - c * 0.16, -t * 0.7]]; return p.map(([x, h]) => [x, y, z + h]); };
      k.loft([foil(0.10, 0.22, -0.56, 0.024, 0), foil(mid[0], mid[1], mid[2], 0.016, mid[3]), foil(tip[0], tip[1], tip[2], 0.009, tip[3])], { mat: (i, j) => j === 0 || j === 6 ? M.PAINT : M.WHITE, crease: 0.9 });
      if (canard) k.loft([foil(0.03, 0.62, 0.42, 0.010, 0.004), foil(canard, 0.50, 0.41, 0.005, 0.010)], { mat: (i, j) => j === 0 || j === 6 ? M.PAINT : M.WHITE, crease: 0.9 });
      k.along([tip[2] - 0.04, tip[0] + 0.005, tip[3]], k => k.solid(circle(20), [[0, 0], [0.012, 0, M.STEEL], [0.016, 0.02, M.WHITE], [0.016, 0.26], [0.004, 0.36], [0, 0.36]], { mat: M.WHITE, max: 0.08 }));
      k.on([-0.36, 0.24, 0.0145], [0, 0.05, 1], [0, 1, 0], k => { k.box(0.17, 0.07, 0.004, { mat: M.GREY, corner: 0.01 }); k.at([0, 0, 0.004], k => k.vent(0.10, 0.04)); });
      // the drive under the wing root
      for (let d = 0; d < drives; d++) k.along(d ? [-0.86, 0.365, -0.058] : [-0.98, 0.215, -0.055], k => k.scale(d ? 0.72 : 1, k => {
        k.solid(circle(36), [[0.030, 0.10, M.DARK], [0.045, 0.045, M.STEEL], [0.052, 0.045, M.MID], [0.056, 0.10, M.WHITE], [0.062, 0.18], [0.062, 0.52], [0.054, 0.64, M.GREY], [0.047, 0.66, M.DARK], [0.040, 0.64, M.BLACK], [0, 0.62]], { mat: M.WHITE, max: 0.08 });
        k.solid(circle(24), [[0, 0.655], [0.020, 0.66, M.STEEL], [0.012, 0.70], [0, 0.72]], { mat: M.STEEL });
        k.at([0, 0, 0.06], k => { k.disc(0.036, 0.002, { mat: M.BEACON }); for (const q of [0.012, 0.024]) k.solid(circle(24), [[q - 0.0015, 0], [q + 0.0015, 0], [q + 0.0015, 0.006], [q - 0.0015, 0.006]], { mat: M.DARK, bevel: 0 }); });
        for (const h of [0.20, 0.34, 0.50]) k.solid(circle(36), [[0.062, h], [0.0655, h], [0.0655, h + 0.014], [0.062, h + 0.014]], { mat: h === 0.34 ? M.PAINT : M.GREY, bevel: 0.001 });
        for (const a of [-1.2, -0.4, 0.4, 1.2]) k.side(0.062, a, 0.265, k => k.bit(0.55));
        k.at([0, 0, 0.05], k => k.plume(0.042, 0.30));
      }));
      // a canted fin
      const blade = (h, lead, trail, t) => [[lead, 0], [lead - (lead - trail) * 0.4, t], [trail, 0], [lead - (lead - trail) * 0.4, -t]].map(([x, y]) => [x, 0.135 + y + h * fin[1], 0.055 + h]);
      k.loft([blade(0, -0.38, -0.70, 0.010), blade(fin[0], fin[2], fin[2] - 0.16, 0.005)], { mat: M.PAINT, crease: 0.95 });
      for (const [x, y, z] of [[0.10, 0.075, 0.092], [-0.12, 0.10, 0.098], [-0.34, 0.10, 0.096]]) k.on([x, y, z], [0, 0.62, 0.78], [0, 1, 0], k => k.bit(0.8));
      k.on([0.62, 0.052, 0.012], [0.12, 0.9, 0.45], [0, 0, 1], k => k.disc(0.009, 0.004, { mat: M.DARK, seg: 12 }));
    });
    // the spine
    k.on([-0.26, 0, 0.113], [0, 0, 1], [0, 1, 0], k => { k.box(0.40, 0.07, 0.012, { mat: M.GREY, corner: 0.015 }); k.at([0, 0, 0.012], k => { k.at([-0.13, 0, 0], k => k.vent(0.08, 0.04)); k.at([0.0, 0, 0], k => k.hatch(0.05, 0.05)); k.at([0.13, 0, 0], k => k.unit(0.07, 0.04, 0.012)); }); });
    k.on([-0.72, 0, 0.01], [-1, 0, 0], [0, 0, 1], k => { k.solid(rect(0.17, 0.085, 0.02), [[0, 0], [0, 0.015], [-0.012, 0.015, M.BLACK], [-0.012, 0]], { mat: M.MID, cap: M.WORKS }); });
    k.on([-0.50, 0, 0.10], [0, 0, 1], [0, 1, 0], k => k.strobe(0.008));
    for (const x of [-0.45, 0.15]) k.on([x, 0, -0.068], [0, 0, -1], [0, 1, 0], k => { k.box(0.20, 0.12, 0.006, { mat: M.MID, corner: 0.012 }); k.at([0, 0, 0.006], k => k.bit(1.1)); });
  },

  /* Boxes, and a ship at each end of them.
     bays   how many boxes long      load   what is in each, in turn: boxes, tanks or nothing
     coat   the colours they come in, picked over at random      cool   the radiators */
  freighter(k, { bays: n = 6, load = ["boxes"], coat = ["GREY", "WHITE", "YELLOW", "GREY", "ORANGE", "PAINT", "WHITE", "MID"], engines = 4, cool = true }) {
    const w = 0.205, d = 0.125, h = 0.125, gap = 0.010;
    k.truss(n * (w + gap) + 0.12, 0.085, Math.round(n * 10 / 6), { r: 0.007 });
    for (let i = 0; i < n; i++) for (const y of [-1, 1]) for (const z of [0, 1]) {
      const x = -((n - 1) / 2) * (w + gap) + i * (w + gap), m = M[coat[(i * 3 + (y > 0 ? 2 : 0) + z * 5 + (i * i) % 5) % coat.length]], what = load[i % load.length];
      if (what === "tanks") k.along([x, y * 0.112, z ? 0.076 : -0.076], k => k.tank(0.060, w, { mat: m, bands: 2, seg: 24 }));
      else if (what === "boxes") k.at([x, y * 0.112, z ? 0.012 : -h - 0.012], k => k.container(w, d, h, m));
    }
    for (let i = 0; i <= n; i++) { const x = -n / 2 * (w + gap) + i * (w + gap); for (const y of [-1, 1]) for (const z of [-1, 1]) k.beam([x, y * 0.035, z * 0.035], [x, y * 0.182, z * 0.146], 0.0045, M.STEEL); for (const y of [-1, 1]) k.beam([x, y * 0.181, -0.142], [x, y * 0.181, 0.142], 0.005, M.STEEL); for (const z of [-1, 1]) k.beam([x, -0.181, z * 0.146], [x, 0.181, z * 0.146], 0.005, M.STEEL); }
    const e = n / 2 * (w + gap);
    // the bow: a crew cabin
    k.along([e + 0.02, 0, 0], k => {
      k.solid(circle(40), [[0.06, 0], [0.12, 0.01], [0.135, 0.04], [0.135, 0.16], [0.128, 0.165, M.PAINT], [0.128, 0.185, M.WHITE], [0.135, 0.19], [0.120, 0.25], [0.080, 0.29, M.GREY], [0.080, 0.31], [0.07, 0.31, M.DARK], [0.066, 0.30, M.GLASS], [0, 0.305]], { mat: M.WHITE, max: 0.06 });
      k.around(8, (k, i) => { k.on([0.127, 0, 0.222], [0.95, 0, 0.3], [0, 0, 1], k => k.window(0.045, 0.026)); k.on([0.135, 0, 0.10], [1, 0, 0], [0, 0, 1], k => i % 2 ? k.unit(0.06, 0.07, 0.014) : k.hatch(0.06, 0.08)); }, 0.39);
    });
    k.at([e + 0.12, 0, 0.13], k => { k.mast(0.09, 0.005); k.on([0, 0, 0.09], [0.8, 0, 0.6], [0, 1, 0], k => k.dish(0.06, { seg: 24, ribs: 6, n: 5 })); });
    // the stern: tanks, a reactor and four engines
    k.along([-e - 0.30, 0, 0], k => {
      k.solid(circle(40), [[0, 0], [0.16, 0, M.MID], [0.19, 0.02, M.GREY], [0.19, 0.11], [0.180, 0.115, M.PAINT], [0.180, 0.135, M.WHITE], [0.19, 0.14], [0.19, 0.24], [0.14, 0.275], [0.08, 0.28]], { mat: M.GREY, max: 0.06 });
      k.around(16, (k, i) => k.on([0.19, 0, 0.065], [1, 0, 0], [0, 0, 1], k => i % 2 ? k.vent(0.036, 0.055) : k.box(0.05, 0.075, 0.012, { mat: M.WHITE })));
      k.around(8, (k, i) => k.on([0.19, 0, 0.19], [1, 0, 0], [0, 0, 1], k => i % 2 ? k.bit(1.1) : k.unit(0.075, 0.06, 0.02)), 0.2);
    });
    const nozzles = engines === 4 ? [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(q => q.map(v => v * 0.085)) : engines === 1 ? [[0, 0]] : Array.from({ length: engines }, (_, i) => [0.105 * Math.cos(TAU * i / engines), 0.105 * Math.sin(TAU * i / engines)]);
    const size = engines === 1 ? 2 : engines > 4 ? 0.8 : 1;
    for (const [y, z] of nozzles) k.on([-e - 0.30, y, z], [-1, 0, 0], [0, 0, 1], k => k.scale(size, k => { k.at([0, 0, 0.025], k => k.engine(0.062, 0.09, { hot: true })); k.on([0, 0, 0.09], [0, 0, -1], [0, 1, 0], k => k.plume(0.052, 0.26)); }));
    if (cool) k.both(2, k => { k.beam([-e - 0.17, 0, 0.17], [-e - 0.17, 0, 0.56], 0.012, M.STEEL); k.on([-e - 0.17, -0.016, 0.40], [0, -1, 0], [0, 0, 1], k => k.radiator(0.16, 0.30, 7)); k.on([-e - 0.17, 0.016, 0.40], [0, 1, 0], [0, 0, 1], k => k.radiator(0.16, 0.30, 7)); });
    k.both(1, k => k.on([-e - 0.12, 0.19, 0], [0, 1, 0], [0, 0, 1], k => k.thrusters(0.032)));
    k.at([e - 0.02, 0, 0.155], k => k.strobe(0.008));
  },

  /* A deep-space explorer: mostly dish, on a foil-wrapped box with legs.
     dish, deep   its radius, and how deep a bowl       look   which way it leans
     power        generators on the boom, 1 to 3, or sun for a panel
     boom         how far out the instruments are       kit    which fitting goes first */
  probe(k, { dish = 0.62, deep = 0.36, look = [0.16, -0.12], ribs = 12, legs = 4, kit = 0, power = 2, boom = 0.52, bottles = 4 }) {
    const n = 8, r = 0.23, flat = r * Math.cos(Math.PI / n);
    const oct = s => poly(Array.from({ length: n }, (_, i) => [s * Math.cos(TAU * (i + 0.5) / n), s * Math.sin(TAU * (i + 0.5) / n)]), 0.010);
    k.solid(oct(r), [[-0.03, -0.38], [0, -0.36], [0, -0.17], [-0.03, -0.15]], { mat: M.BLANKET, cap: M.BLANKET, base: M.BLANKET, bevel: 0, max: 0.06 });
    for (const z of [-0.355, -0.175]) k.solid(oct(r), [[0.001, z - 0.010], [0.008, z - 0.010], [0.008, z + 0.010], [0.001, z + 0.010]], { mat: M.GREY });
    for (let i = 0; i < n; i++) { const a = TAU * i / n; k.on([flat * Math.cos(a), flat * Math.sin(a), -0.265], [Math.cos(a), Math.sin(a), 0], [0, 0, 1], k => {
      const q = (i + kit) % 4;
      if (q === 0) { k.box(0.13, 0.12, 0.02, { mat: M.WHITE }); k.at([0, 0, 0.02], k => { k.at([-0.03, 0, 0], k => k.vent(0.045, 0.07)); k.at([0.035, 0, 0], k => k.decal("four", 0.04, 0.05)); }); }
      else if (q === 1) { k.at([0, 0.02, 0], k => k.box(0.10, 0.07, 0.03, { mat: M.GREY })); for (const x of [-0.025, 0.025]) k.at([x, 0.02, 0.03], k => k.solid(circle(18), [[0.02, 0], [0.02, 0.05], [0.015, 0.05, M.BLACK], [0.015, 0.015], [0, 0.015, M.GLASS]], { mat: M.DARK })); }
      else if (q === 2) k.unit(0.11, 0.10, 0.03, { mat: M.WHITE }); else k.thrusters(0.034);
    }); }
    // legs
    k.around(legs, k => {
      const foot = [0.50, 0, -0.62];
      for (const s of [-1, 1]) k.tube([[0.20, s * 0.10, -0.34], foot], 0.011, { mat: M.STEEL });
      k.tube([[0.19, 0, -0.18], [0.36, 0, -0.40]], 0.015, { mat: M.WHITE, seg: 12 }); k.tube([[0.36, 0, -0.40], foot], 0.009, { mat: M.STEEL });
      k.at([0.36, 0, -0.40], k => k.solid(circle(16), [[0, -0.02], [0.02, -0.02], [0.02, 0.02], [0, 0.02]], { mat: M.BLANKET, bevel: 0.003 }));
      k.at([0.50, 0, -0.645], k => k.solid(circle(24), [[0, 0], [0.05, 0], [0.055, 0.008], [0.02, 0.022], [0.014, 0.035], [0, 0.035]], { mat: M.GREY }));
    }, legs === 3 ? Math.PI / 6 : Math.PI / 4);
    k.on([0, 0, -0.38], [0, 0, -1], [0, 1, 0], k => { k.at([0, 0, 0.03], k => k.engine(0.085, 0.11)); k.around(bottles, k => k.at([0.15, 0, 0], k => k.tank(0.042, 0.10, { mat: M.WHITE, bands: 1, seg: 18 })), 0); });
    // the dish and what holds it up
    k.at([0, 0, -0.15], k => { k.solid(circle(32), [[0.12, 0], [0.12, 0.02], [0.10, 0.03], [0.10, 0.07], [0.13, 0.12], [0, 0.12]], { mat: M.GREY }); k.around(8, k => k.beam([0.17, 0, 0], [0.34 + (dish - 0.62) * 0.55, 0, 0.19 + (dish * deep - 0.2232) * 0.3], 0.008, M.STEEL)); });
    k.at([0, 0, 0.02], k => k.on([0, 0, 0], [...look, 1], [0, 1, 0], k => k.dish(dish, { ribs, seg: 72, n: 14, deep })));
    // power on one boom, instruments on the other
    k.on([flat, 0, -0.26], [1, 0, -0.05], [0, 0, 1], k => {
      k.solid(circle(16), [[0.03, 0], [0.03, 0.03], [0.016, 0.04], [0.016, 0.14], [0.05, 0.15], [0.05, 0.17], [0, 0.17]], { mat: M.STEEL });
      if (power === "sun") k.on([0, 0.02, 0.18 + 0.21], [0, 0.94, -0.34], [0, 0, 1], k => k.spin(Math.PI, k => k.solar(0.30, 0.42, 3, 4)));
      else for (let i = 0; i < power; i++) k.at([0, 0, 0.18 + 0.165 * i], k => { k.solid(circle(24), [[0, 0], [0.045, 0], [0.045, 0.145], [0, 0.145]], { mat: M.DARK }); k.around(8, k => k.on([0.045, 0, 0.0725], [1, 0, 0], [0, 0, 1], k => k.box(0.006, 0.135, 0.040, { mat: M.MID, corner: 0 }))); });
    });
    k.on([-flat, 0, -0.26], [-1, 0, 0.03], [0, 0, 1], k => { k.disc(0.035, 0.03, { mat: M.STEEL }); for (let i = 0; i < 3; i++) { const a = TAU * i / 3; k.tube([[0.018 * Math.cos(a), 0.018 * Math.sin(a), 0.02], [0.018 * Math.cos(a), 0.018 * Math.sin(a), boom]], 0.0035, { mat: M.WHITE, seg: 6 }); for (let j = 0; j < Math.floor(boom / 0.0525); j++) { const b = a + TAU / 3, z = 0.04 + j * 0.052; k.tube([[0.018 * Math.cos(a), 0.018 * Math.sin(a), z], [0.018 * Math.cos(b), 0.018 * Math.sin(b), z + 0.052]], 0.002, { mat: M.WHITE, seg: 5 }); } } k.at([0, 0, boom], k => { k.box(0.05, 0.05, 0.05, { mat: M.BLANKET, base: M.BLANKET, bevel: 0 }); k.at([0, 0, 0.05], k => k.solid(circle(16), [[0.014, 0], [0.014, 0.05], [0, 0.05]], { mat: M.DARK })); }); });
    k.on([0.13, 0.13, -0.15], [0.2, 0.2, 1], [0, 1, 0], k => k.strobe(0.008));
  },

  /* A wreck. Its back is broken, half its plates are gone, and nothing is lit.
     stern, bow   how much is left of each half     bend    how far out of line the bow is
     loss         plates gone, over the usual       drift   and how many still hang there */
  derelict(k, { stern = 0.52, bow = 0.60, bend = [0.10, -0.12], loss = 0, tanks = 3, engines = 2, drift = 6 }) {
    const R = 0.20, r = () => k.rng();
    const dead = (k, i, j) => { if (j % 3 === 1) { k.window(0.04, 0.03, { lit: false }); return 1; } };
    k.at([-0.04, 0, 0], k => {
      k.module(-0.34 - stern, stern, R, { hoops: 3, rows: 7, bits: dead, mat: M.GREY, fill: 0.85 });
      k.on([-0.34 - stern, 0, 0], [-1, 0, 0], [0, 0, 1], k => { k.solid(circle(36), [[0.17, -0.02], [0.17, 0.03], [0.13, 0.05], [0, 0.05]], { mat: M.SCORCHED }); k.around(3, (k, i) => k.at([0.085, 0, 0.05], k => { if (i < engines) k.engine(0.055, 0.09); else k.solid(circle(16), [[0.03, 0], [0.03, 0.02], [0.02, 0.02, M.BLACK], [0.02, 0], [0, 0]], { mat: M.SCORCHED }); }), 0.5); });
      for (const [y, z] of [[-0.21, 0.05], [0.21, -0.03], [-0.12, -0.19]].slice(0, tanks)) k.along([-0.52, y, z], k => k.tank(0.062, 0.24, { mat: M.WHITE, bands: 2 }));
      // the torn end
      k.along([-0.34, 0, 0], k => { k.solid(circle(36), [[R * 0.70, -0.02], [R * 0.70, 0.03], [R * 0.62, 0.03, M.BLACK], [R * 0.62, -0.06], [0, -0.06]], { mat: M.SCORCHED });
        for (let i = 0; i < 18; i++) { const a = TAU * i / 18, l = 0.02 + r() * 0.07; k.wrap(R * 0.70, a, 0.025 + l / 2, k => k.box(0.030, l, 0.004, { mat: i % 3 ? M.SCORCHED : M.GREY, corner: 0 })); } });
    });
    // what still joins the halves: one bent spar and a tangle of line
    k.beam([-0.42, 0.05, 0.02], [-0.18, 0.03, 0.06], 0.020, M.MID); k.beam([-0.18, 0.03, 0.06], [0.06, 0.02, 0.02], 0.020, M.MID);
    k.beam([-0.40, -0.06, -0.05], [-0.20, -0.10, -0.12], 0.013, M.SCORCHED); k.beam([0.10, -0.05, -0.02], [-0.10, -0.02, -0.10], 0.011, M.SCORCHED);
    for (let i = 0; i < 9; i++) { const a = r() * TAU, b = r() * TAU, s = 0.12; k.tube([[-0.40, s * Math.cos(a), s * Math.sin(a)], [-0.26, s * 1.5 * Math.cos(a), s * 1.5 * Math.sin(a) - 0.03], [-0.10, s * 1.4 * Math.cos(b), s * 1.4 * Math.sin(b) - 0.06], [0.08, s * Math.cos(b), s * Math.sin(b)]].slice(0, i % 3 ? 4 : 3), 0.0055, { mat: [M.COPPER, M.RED, M.DARK][i % 3], round: 0.06 }); }
    // the bow, knocked out of line
    k.on([0.02, 0, 0.01], [1, ...bend], [0, 0, 1], k => {
      const L = bow, rows = Math.round((L - 0.04) / 0.07);
      k.solid(circle(24), [[R * 0.50, 0], [R * 0.50, L]], { mat: M.WORKS, max: 0.1, cap: M.WORKS, base: M.WORKS });
      for (let i = 0; i < Math.floor(L / 0.15 + 0.01); i++) k.solid(circle(24), [[R * 0.5, 0.05 + i * 0.15], [R * 0.58, 0.05 + i * 0.15], [R * 0.58, 0.09 + i * 0.15], [R * 0.5, 0.09 + i * 0.15]], { mat: M.STEEL });
      for (let i = 0; i <= rows; i++) k.solid(circle(40), [[R - 0.020, 0.02 + i * 0.07], [R, 0.02 + i * 0.07], [R, 0.032 + i * 0.07], [R - 0.020, 0.032 + i * 0.07], [R - 0.020, 0.02 + i * 0.07]], { mat: i % 4 === 2 ? M.COPPER : M.MID, bevel: 0.0015 });
      for (let i = 0; i < 14; i++) { const a = TAU * i / 14, to = (0.25 + r() * 0.36) * L / 0.6; k.beam([(R - 0.012) * Math.cos(a), (R - 0.012) * Math.sin(a), L], [(R - 0.012) * Math.cos(a), (R - 0.012) * Math.sin(a), L - to], 0.006, M.MID); }
      k.around(5, k => k.tube([[R * 0.66, 0, 0.02], [R * 0.66, 0, 0.3], [R * 0.74, 0.02, L]], 0.008, { mat: M.COPPER }), 0.3);
      for (let i = 0; i < rows; i++) for (let j = 0; j < 14; j++) if (r() < 0.16 + i * 0.68 / rows - loss) k.wrap(R, TAU * (j + 0.5) / 14, 0.061 + i * 0.07, k => { k.box(TAU * R / 14 - 0.004, 0.066, 0.006, { nx: 2, mat: [M.WHITE, M.WHITE, M.GREY, M.PAINT][r() * 4 | 0] }); if (r() < 0.4) k.at([0, 0, 0.006], k => k.bit(0.8)); });
      k.at([0, 0, L], k => {
        k.solid(circle(40), [[R * 0.5, -0.02], [R, -0.02, M.GREY], [R + 0.006, 0], [R + 0.006, 0.03, M.WHITE], [R, 0.04], [R * 0.94, 0.14], [R * 0.78, 0.23, M.PAINT], [R * 0.70, 0.26, M.GREY], [R * 0.62, 0.29], [R * 0.50, 0.29, M.BLACK], [R * 0.46, 0.25], [0, 0.25]], { mat: M.WHITE, max: 0.06 });
        k.around(9, (k, i) => k.on([R * 0.955, 0, 0.09], [0.98, 0, 0.12], [0, 0, 1], k => i % 2 ? k.window(0.045, 0.032, { lit: false }) : k.bit(0.95)), 0.3);
        k.around(6, k => k.at([R * 0.56, 0, 0.29], k => k.bolt(0.005)));
      });
    });
    // and a few plates that have not drifted off yet
    for (let i = 0; i < drift; i++) k.on([-0.24 + r() * 0.3, -0.16 - r() * 0.16, -0.10 + r() * 0.36], [r() - 0.5, r() - 0.5, r() - 0.5], [0, 0.3, 1], k => k.box(0.05 + r() * 0.04, 0.045, 0.005, { mat: i % 2 ? M.WHITE : M.GREY, base: M.MID }));
  },
};
