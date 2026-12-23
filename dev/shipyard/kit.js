/* ─────────────────────────────────────────────────────────────────────────
   kit.js: the hard-surface modelling kit dev/shipyard.js builds ships from.

   Nearly everything is one operation, solid(): an outline swept along a profile,
   with every outside corner bevelled and the normals of each bevel taken from the
   flats on either side of it. That is what makes an edge catch the light like
   machined metal. Boxes, tanks, window frames and docking rings are all solids.

   Ships are modelled in hull space: +x ahead, +z up, looked at from -y. A part is
   modelled flat, x right, y up, z out of the surface it sits on, and at(), on(),
   wrap() and fan() put it there, bending it when the surface is round.
   ───────────────────────────────────────────────────────────────────────── */
const { rng, MODEL: M } = require("../../src/hulls.js");

/* The four squares of src/ships/trim.webp, as left, top, right, bottom. */
const Q = 6 / 2048, square = (x, y) => [x + Q, y + Q, x + 0.5 - Q, y + 0.5 - Q];
const TRIMS = { [M.CELLS]: square(0, 0), [M.BLANKET]: square(0.5, 0), [M.DECAL]: square(0, 0.5), [M.WORKS]: square(0.5, 0.5) };

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const TAU = Math.PI * 2;

const GRAIN = 1.3;               // turns of the plating to a unit of ship
const BARE = [0.0488, 0.0488];      // a spot on the plating with nothing on it

/* ── outlines: counter-clockwise, flat ─────────────────────────────────── */

const circle = n => ({ radial: true, p: Array.from({ length: n }, (_, i) =>
  [Math.cos(TAU * (i + 0.5) / n), Math.sin(TAU * (i + 0.5) / n)]) });

/* A rectangle with cut corners. nx columns, so that it can be bent. */
function rect(w, h, c = 0.004, nx = 1) {
  const x = w / 2, y = h / 2, low = [], k = Math.min(c, x * 0.8, y * 0.8);
  if (!c) {
    for (let i = 0; i <= nx; i++) low.push([-x + w * i / nx, -y]);
    return { columns: low.length, p: [...low, ...low.map(([a, b]) => [a, -b]).reverse()] };
  }
  low.push([-x, -y + k]);
  for (let i = 0; i <= nx; i++) low.push([-x + k + (w - 2 * k) * i / nx, -y]);
  low.push([x, -y + k]);
  return { columns: low.length, p: [...low, ...low.map(([a, b]) => [a, -b]).reverse()] };
}

/* Any polygon, its corners cut by c. */
function poly(points, c = 0) {
  if (!c) return { p: points };
  const n = points.length, p = [];
  points.forEach((v, i) => {
    for (const q of [points[(i + n - 1) % n], points[(i + 1) % n]]) {
      const d = Math.hypot(q[0] - v[0], q[1] - v[1]), k = Math.min(c / d, 0.4);
      p.push([v[0] + (q[0] - v[0]) * k, v[1] + (q[1] - v[1]) * k]);
    }
  });
  return { p };
}

/* For each run of edges, the normal at both ends: a bevel borrows from the longer
   flats beside it, a curve is averaged, and a real corner stays a corner. */
function ends(n, len, closed) {
  const N = n.length, out = n.map(v => [v, v]);
  for (let j = 0; j < N; j++) {
    const k = (j + 1) % N;
    if (!closed && k === 0) continue;
    const c = n[j][0] * n[k][0] + n[j][1] * n[k][1];
    let a = n[j], b = n[k];
    if (c > 0.3 && len[k] > 2.2 * len[j]) a = n[k];
    else if (c > 0.3 && len[j] > 2.2 * len[k]) b = n[j];
    else if (c > 0.8) {
      const s = [n[j][0] + n[k][0], n[j][1] + n[k][1]], l = Math.hypot(...s);
      a = b = [s[0] / l, s[1] / l];
    }
    out[j] = [out[j][0], a]; out[k] = [b, out[k][1]];
  }
  return out;
}

/* Cut the outside corners of a profile by b, and split its long runs. */
function dress(profile, b, max, head, tail) {
  const pts = profile.map(q => q.slice());
  if (head) pts.unshift([pts[0][0] - 1, pts[0][1]]);
  if (tail) pts.push([pts.at(-1)[0] - 1, pts.at(-1)[1]]);
  const out = [];
  pts.forEach((q, i) => {
    const a = pts[i - 1], c = pts[i + 1];
    if (!a || !c || !b) return out.push(q);
    const d = [q[0] - a[0], q[1] - a[1]], e = [c[0] - q[0], c[1] - q[1]];
    const L = Math.hypot(...d), W = Math.hypot(...e), turn = (d[0] * e[1] - d[1] * e[0]) / (L * W || 1);
    if (turn < 0.5 && !(turn > 0 && d[0] * e[0] + d[1] * e[1] < 0)) return out.push(q);
    const k = Math.min(b, L * 0.4, W * 0.4);
    out.push([q[0] - d[0] / L * k, q[1] - d[1] / L * k, a[2]], [q[0] + e[0] / W * k, q[1] + e[1] / W * k, q[2]]);
  });
  if (head) out.shift();
  if (tail) out.pop();
  const fine = [];
  out.forEach((q, i) => {
    fine.push(q);
    const c = out[i + 1];
    if (!c) return;
    const n = Math.ceil(Math.hypot(c[0] - q[0], c[1] - q[1]) / max - 1e-6);
    for (let k = 1; k < n; k++) fine.push([q[0] + (c[0] - q[0]) * k / n, q[1] + (c[1] - q[1]) * k / n, q[2]]);
  });
  return fine;
}

/* Corners of a polygon that is not convex, as triangles. */
function ears(p) {
  const left = p.map((_, i) => i), out = [];
  const area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  while (left.length > 3) {
    const n = left.length;
    let at = left.findIndex((_, i) => {
      const [a, b, c] = [left[(i + n - 1) % n], left[i], left[(i + 1) % n]];
      return area(p[a], p[b], p[c]) > 1e-12 && !left.some(q => q !== a && q !== b && q !== c &&
        area(p[a], p[b], p[q]) >= 0 && area(p[b], p[c], p[q]) >= 0 && area(p[c], p[a], p[q]) >= 0);
    });
    if (at < 0) at = 0;
    out.push([left[(at + n - 1) % n], left[at], left[(at + 1) % n]]);
    left.splice(at, 1);
  }
  return [...out, left];
}

class Kit {
  constructor(seed = 1) { this.rows = []; this.windows = []; this.rng = rng(seed); this.place = (p, n) => [p, n]; }

  /* ── placing ─────────────────────────────────────────────────────────── */
  through(f, make) {
    const was = this.place;
    this.place = (p, n) => was(...f(p, n));
    make(this);
    this.place = was;
    return this;
  }
  /* A part standing at o, its z pointing out and its y as near up as can be. */
  on(o, out, up, make) {
    const z = unit(out), x = unit(cross(up, z)), y = cross(z, x);
    const turn = p => [0, 1, 2].map(i => x[i] * p[0] + y[i] * p[1] + z[i] * p[2]);
    return this.through((p, n) => [add(turn(p), o), turn(n)], make);
  }
  at(o, make) { return this.through((p, n) => [add(p, o), n], make); }
  spin(a, make) {
    const c = Math.cos(a), s = Math.sin(a), t = p => [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
    return this.through((p, n) => [t(p), t(n)], make);
  }
  /* Tipped over in the plane that faces the viewer. */
  lean(a, make) {
    if (!a) return make(this);
    const c = Math.cos(a), s = Math.sin(a), t = p => [p[0] * c + p[2] * s, p[1], p[2] * c - p[0] * s];
    return this.through((p, n) => [t(p), t(n)], make);
  }
  scale(k, make) { return this.through((p, n) => [p.map(v => v * k), n], make); }
  mirror(axis, make) {
    const m = p => p.map((v, i) => i === axis ? -v : v);
    return this.through((p, n) => [m(p), m(n)], make);
  }
  both(axis, make) { make(this, 1); return this.mirror(axis, k => make(k, -1)); }
  around(n, make, from = 0) { for (let i = 0; i < n; i++) this.spin(from + TAU * i / n, k => make(k, i)); return this; }
  /* Onto the outside of a cylinder about z, at angle a and height h. */
  wrap(R, a, h, make) {
    return this.through((p, n) => {
      const t = a + p[0] / R, c = Math.cos(t), s = Math.sin(t), r = R + p[2];
      return [[r * c, r * s, h + p[1]], [n[2] * c - n[0] * s, n[2] * s + n[0] * c, n[1]]];
    }, make);
  }
  /* Onto the inside of it. */
  line(R, a, h, make) {
    return this.through((p, n) => {
      const t = a - p[0] / R, c = Math.cos(t), s = Math.sin(t), r = R - p[2];
      return [[r * c, r * s, h + p[1]], [-n[2] * c + n[0] * s, -n[2] * s - n[0] * c, n[1]]];
    }, make);
  }
  /* Onto a flat ring about z: y points at the middle. */
  fan(R, a, h, make) {
    return this.through((p, n) => {
      const t = a + p[0] / R, c = Math.cos(t), s = Math.sin(t), r = R - p[1];
      return [[r * c, r * s, h + p[2]], [-n[1] * c - n[0] * s, -n[1] * s + n[0] * c, n[2]]];
    }, make);
  }
  /* Lying along x instead of standing along z. */
  along(o, make) { return this.on(o, [1, 0, 0], [0, 0, 1], make); }

  /* ── triangles ───────────────────────────────────────────────────────── */
  face(p, n, uv, mat) {
    const lo = !TRIMS[mat] ? [0, 1].map(i => Math.floor(Math.min(...uv.map(q => q[i])))) : [0, 0];
    const v = p.map((q, i) => { const [a, b] = this.place(q, n[i]); return [...a, ...unit(b), mat, uv[i][0] - lo[0], uv[i][1] - lo[1]]; });
    for (let i = 2; i < v.length; i++) {
      const c = cross(sub(v[i - 1], v[0]), sub(v[i], v[0]));
      if (Math.hypot(...c) > 1e-11) this.rows.push(v[0], v[i - 1], v[i]);
    }
  }

  /* An outline swept along a profile of [offset, height, material of the run that
     follows]. Offset is out from the outline, or the radius if it is a circle.
     o.mat covers what no run names; o.cap and o.base close the ends,
     and o.plain leaves off the plating, as anything too thin to be plated does. */
  solid(outline, profile, o = {}) {
    const { mat = M.WHITE, bevel = 0.003, max = 0.14, cap = outline.radial ? null : mat, base = null } = o;
    const P = outline.p, N = P.length, rad = outline.radial;
    const across = rad ? Math.max(...profile.map(q => q[0])) * 0.6 : Math.min(...[0, 1].map(a => Math.max(...P.map(p => p[a])) - Math.min(...P.map(p => p[a]))));
    const { plain = across < 0.032 } = o;
    const edge = P.map((p, i) => { const q = P[(i + 1) % N]; return [q[0] - p[0], q[1] - p[1]]; });
    const len = edge.map(e => Math.hypot(...e)), en = edge.map((e, i) => [e[1] / len[i], -e[0] / len[i]]);
    const eN = ends(en, len, true);
    const miter = P.map((p, i) => {
      if (rad) return p;
      const a = en[(i + N - 1) % N], b = en[i], k = 1 + a[0] * b[0] + a[1] * b[1];
      return [(a[0] + b[0]) / Math.max(k, 0.3), (a[1] + b[1]) / Math.max(k, 0.3)];
    });
    const at = (i, off) => rad ? [P[i][0] * off, P[i][1] * off] : [P[i][0] + miter[i][0] * off, P[i][1] + miter[i][1] * off];

    const loop = profile.length > 2 && Math.hypot(profile[0][0] - profile.at(-1)[0], profile[0][1] - profile.at(-1)[1]) < 1e-9;
    const pro = dress(profile, bevel, max, base !== null, cap !== null);
    const run = pro.slice(1).map((q, i) => [q[0] - pro[i][0], q[1] - pro[i][1]]);
    const rl = run.map(r => Math.hypot(...r)), rn = run.map((r, i) => [r[1] / (rl[i] || 1), -r[0] / (rl[i] || 1)]);
    let pN;
    if (loop) pN = ends(rn, rl, true);
    else pN = ends([[0, -1], ...rn, [0, 1]], [base !== null ? 9 : 0, ...rl, cap !== null ? 9 : 0], false).slice(1, -1);

    const shift = [this.rng(), this.rng()];
    let v = 0;
    for (let i = 0; i < run.length; i++) {
      const [a, b] = [pro[i], pro[i + 1]], m = a[2] === undefined || a[2] === null ? mat : a[2];
      let u = 0;
      const wide = rad ? Math.max(a[0], b[0]) : 1;
      for (let j = 0; j < N; j++) {
        const k = (j + 1) % N, step = len[j] * wide;
        const p = [[...at(j, a[0]), a[1]], [...at(k, a[0]), a[1]], [...at(k, b[0]), b[1]], [...at(j, b[0]), b[1]]];
        const n = (e, r) => [eN[j][e][0] * pN[i][r][0], eN[j][e][1] * pN[i][r][0], pN[i][r][1]];
        const uv = TRIMS[m] ? this.patch(m, j, i, step, rl[i]) : plain ? [BARE, BARE, BARE, BARE]
          : [[u, v], [u + step, v], [u + step, v + rl[i]], [u, v + rl[i]]].map(q => [q[0] * GRAIN + shift[0], q[1] * GRAIN + shift[1]]);
        this.face(p, [n(0, 0), n(1, 0), n(1, 1), n(0, 1)], uv, m);
        u += step;
      }
      v += rl[i];
    }
    const close = (q, m, up) => {
      const pts = P.map((_, i) => at(i, q[0])), z = [0, 0, up];
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      const uv = p => o.region
        ? [o.region[0] + (p[0] - box[0]) / (box[2] - box[0]) * (o.region[2] - o.region[0]),
           o.region[3] + (p[1] - box[1]) / (box[3] - box[1]) * (o.region[1] - o.region[3])]
        : TRIMS[m] ? this.spot(m, (p[0] - box[0]) / (box[2] - box[0]), (p[1] - box[1]) / (box[3] - box[1]))
        : plain ? BARE : [p[0] * GRAIN + shift[0], p[1] * GRAIN + shift[1]];
      const put = c => { if (up < 0) c = c.slice().reverse(); this.face(c.map(p => [...p, q[1]]), c.map(() => z), c.map(uv), m); };
      if (outline.columns) for (let i = 0; i < outline.columns - 1; i++) put([pts[i], pts[i + 1], pts[N - 2 - i], pts[N - 1 - i]]);
      else if (rad) for (let i = 0; i < N; i++) put([[0, 0], pts[i], pts[(i + 1) % N]]);
      else for (const t of ears(pts)) put(t.map(i => pts[i]));
    };
    if (cap !== null) close(pro.at(-1), cap, 1);
    if (base !== null) close(pro[0], base, -1);
    return this;
  }
  /* Where on the trim sheet the j-th face round and i-th along goes, given its size.
     A square is a quarter of a unit of ship; whole faces are fitted to it, and it
     repeats, so the pattern runs on from one face to the next. */
  patch(m, j, i, w, h) {
    const across = Math.max(1, Math.round(0.25 / Math.max(w, 1e-3))), up = Math.max(1, Math.round(0.25 / Math.max(h, 1e-3)));
    const u = q => (j % across + q) / across, v = q => (i % up + q) / up;
    return [this.spot(m, u(0), v(0)), this.spot(m, u(1), v(0)), this.spot(m, u(1), v(1)), this.spot(m, u(0), v(1))];
  }
  spot(m, u, v) {
    const [a, b, c, d] = TRIMS[m];
    return [a + (c - a) * u, d + (b - d) * v];
  }

  /* A round bar through points, its bends rounded. */
  tube(points, r, o = {}) {
    const { mat = M.STEEL, seg = 8, round = r * 3, caps = false } = o, path = [];
    points.forEach((q, i) => {
      const a = points[i - 1], c = points[i + 1];
      if (!a || !c) return path.push(q);
      const L = Math.hypot(...sub(a, q)), W = Math.hypot(...sub(c, q)), k = Math.min(round, L * 0.45, W * 0.45);
      const s = lerp(q, a, k / L), e = lerp(q, c, k / W);
      for (let t = 0; t <= 3; t++) path.push(lerp(lerp(s, q, t / 3), lerp(q, e, t / 3), t / 3));
    });
    let side = null, was = null;
    path.forEach((q, i) => {
      const d = unit(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]));
      side = unit(side ? add(side, d, -dot(side, d)) : cross(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
      const up = cross(d, side);
      const now = Array.from({ length: seg + 1 }, (_, j) => {
        const a = TAU * j / seg, n = add(side.map(x => x * Math.cos(a)), up, Math.sin(a));
        return [add(q, n, r), n];
      });
      if (was) {
        for (let j = 0; j < seg; j++) {
          const c = [was[j], was[j + 1], now[j + 1], now[j]];
          this.face(c.map(x => x[0]), c.map(x => x[1]),
            TRIMS[mat] ? this.patch(mat, j, i, TAU * r / seg, 0.03) : [BARE, BARE, BARE, BARE], mat);
        }
      }
      if (caps && (i === 0 || i === path.length - 1)) {
        const n = d.map(x => i ? x : -x), c = now.slice(0, seg).map(x => x[0]);
        this.face(c, c.map(() => n), c.map(() => BARE), mat);
      }
      was = now;
    });
    return this;
  }

  /* A skin over cross-sections, each a closed loop of as many points, smooth where
     it bends by less than the crease. For shapes no straight sweep makes. */
  loft(sections, o = {}) {
    const { mat = M.WHITE, crease = 0.8, caps = true } = o, N = sections[0].length, quads = [];
    for (let i = 0; i + 1 < sections.length; i++) for (let j = 0; j < N; j++) {
      const k = (j + 1) % N, p = [sections[i][j], sections[i][k], sections[i + 1][k], sections[i + 1][j]];
      quads.push({ p, n: unit(cross(sub(p[2], p[0]), sub(p[3], p[1]))), i, j });
    }
    // whichever way round the loops were given, out is away from the middle
    const heart = sections.map(s => s.reduce((a, b) => add(a, b), [0, 0, 0]).map(v => v / N));
    const out = quads.reduce((a, q) => a + dot(q.n, sub(add(q.p[0], q.p[2]).map(v => v / 2), lerp(heart[q.i], heart[q.i + 1], 0.5))), 0);
    if (out < 0) for (const q of quads) q.n = q.n.map(v => -v);
    const near = new Map(), key = p => p.map(v => Math.round(v * 1e5)).join();
    quads.forEach(q => q.p.forEach(p => { const k = key(p); near.has(k) ? near.get(k).push(q.n) : near.set(k, [q.n]); }));
    const shift = [this.rng(), this.rng()];
    for (const { p, n, i, j } of quads) {
      const ns = p.map(q => unit(near.get(key(q)).filter(m => dot(m, n) > crease).reduce((a, b) => add(a, b), [0, 0, 0])));
      const x = unit(sub(p[3], p[0])), y = cross(n, x), m = typeof mat === "function" ? mat(i, j) : mat;
      this.face(p, ns, TRIMS[m] ? this.patch(m, j, i, 0.06, 0.06) : p.map(q => [dot(q, x) * GRAIN + shift[0], dot(q, y) * GRAIN + shift[1]]), m);
    }
    if (caps) for (const [s, up] of [[sections[0], -1], [sections.at(-1), 1]]) {
      const c = s.reduce((a, b) => add(a, b), [0, 0, 0]).map(v => v / N);
      let n = unit(cross(sub(s[0], c), sub(s[N >> 2], c)));
      const away = sub(heart[up < 0 ? 0 : heart.length - 1], heart[up < 0 ? 1 : heart.length - 2]);
      if (dot(n, away) < 0) n = n.map(v => -v);
      const m = typeof mat === "function" ? mat(up < 0 ? 0 : sections.length - 2, 0) : mat;
      for (let j = 0; j < N; j++) this.face([c, s[j], s[(j + 1) % N]], [n, n, n], [[0.5, 0.5], [0.52, 0.5], [0.5, 0.52]], m);
    }
    return this;
  }
}

module.exports = { Kit, M, circle, rect, poly, sub, add, dot, cross, unit, lerp, TAU };
