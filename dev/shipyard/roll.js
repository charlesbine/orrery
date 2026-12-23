/* roll.js: new ships by chance. Each type's function returns settings for the design
   of that name in ships.js, held to what still looks like one and fits together. */
const { rng } = require("../../src/hulls.js");

const round = v => Math.round(v * 100) / 100;

function dice(r) {
  const pick = (...list) => list[r() * list.length | 0];
  return {
    pick, by: (a, b) => round(a + (b - a) * r()), int: (a, b) => a + (r() * (b - a + 1) | 0), odds: p => r() < p,
    some(n, ...list) { const out = []; while (out.length < n) out.push(...list.splice(r() * list.length | 0, 1)); return out; },
    turn: list => { const i = r() * list.length | 0; return [...list.slice(i), ...list.slice(0, i)]; },
  };
}

const COATS = [
  ["GREY", "WHITE", "YELLOW", "GREY", "ORANGE", "PAINT", "WHITE", "MID"], ["WHITE", "WHITE", "PAINT"], ["PAINT", "MID", "PAINT", "GREY"],
  ["RED", "WHITE", "GREY"], ["YELLOW", "MID"], ["GREY", "MID", "GREY", "ORANGE"], ["ORANGE", "WHITE", "ORANGE", "RED"], ["WHITE", "GREY", "YELLOW", "WHITE"],
];

const roll = {
  ring({ pick, by, int, odds, some }) {
    const rim = pick("rows", "wide", "glass", "glass"), glass = rim === "glass", bays = glass ? pick(16, 20, 24) : pick(16, 20, 24, 28), step = Math.PI * 2 / bays;
    return {
      rim, bays, tall: glass ? by(0.095, 0.13) : by(0.075, 0.10), wide: by(0.23, 0.32), spokes: int(3, 8), hub: by(0.17, 0.25), drum: by(0.08, 0.15), turn: by(0, 1),
      // midway between two frames
      ports: glass ? [] : some(int(2, 5), ...Array.from({ length: bays / 2 }, (_, i) => round((i * 2 + 0.5) * step))),
      roof: some(int(3, 5), "solar", "hatches", "skylight", "tanks", "vents", "name", "garden"),
      ...glass && { halls: pick(["lounge", "garden", "lounge"], ["garden", "lounge"], ["lounge", "lounge", "wall"], ["garden", "wall"], ["lounge", "wall"], ["garden", "garden", "lounge", "wall"]) },
    };
  },
  relay({ pick, by, int, odds }) {
    const twin = odds(0.3), l = by(0.34, 0.60);
    return {
      sides: pick(6, 8, 10), r: by(0.30, 0.36), tall: by(0.15, 0.27), faces: int(0, 4), dish: twin ? by(0.50, 0.62) : by(0.42, 0.64), ribs: pick(8, 12, 16, 20),
      look: [by(-0.5, 0.5), by(-0.5, -0.2), by(0.75, 0.95)], wing: [l, by(0.17, 0.27), Math.round(l / 0.09)], twin, spare: twin ? 0 : int(0, 2),
    };
  },
  stack({ pick, by, int, odds }) {
    const n = int(2, 5), gap = 0.045, part = Array.from({ length: n }, () => by(0.8, 1.3)), sum = part.reduce((a, b) => a + b), line = [];
    let x = -0.94;
    for (let i = 0; i < n; i++) {
      const l = round((1.84 - gap * (n - 1)) * part[i] / sum);
      line.push([round(x), l, i ? (i % 2 ? by(0.22, 0.29) : by(0.28, 0.37)) : by(0.30, 0.38)]);
      x += l + gap;
    }
    const on = i => round(line[i][0] + line[i][1] / 2), pod = n > 2 && odds(0.45) ? int(1, n - 1) : null;
    const free = line.map((_, i) => i).filter(i => i !== pod && i > 0), at = pick(...free), up = pick(...free), R = Math.max(...line.filter(([a, l]) => a < on(at) + 0.2 && a + l > on(at) - 0.2).map(q => q[2]));
    return {
      line, coat: pick(["WHITE"], ["WHITE", "GREY"], ["GREY", "WHITE", "WHITE"], ["WHITE", "WHITE", "GREY"], ["MID", "WHITE"]), dark: int(0, 3), engines: int(3, 6),
      tanks: [on(at), round((R + 0.045) * 0.9), round(-(R + 0.045) * 0.44)], mast: [on(up), line[up][2], pick("crown", "pair", "whip")], ...pod && { pod },
    };
  },
  sensor({ pick, by, int, odds }) {
    return {
      R: by(0.20, 0.27), tall: by(0.55, 0.74), kit: int(0, 4), number: pick("one", "two", "three", "four"), mouth: pick("whips", "lid", "shade"), trackers: int(2, 5), arrays: odds(0.5),
      packs: [[by(-1.65, -1.52), by(-0.05, 0.12), by(0.4, 0.75)], [by(1.48, 1.65), by(-0.05, 0.12), by(0.4, 0.75)], [2.7, 0, 0.7]].slice(int(0, 1)),
    };
  },
  hab({ pick, by, int, odds }) {
    return {
      node: pick("cube", "ball"), home: [by(0.60, 0.95), by(0.19, 0.25), int(3, 5)],
      homes: pick(["back"], ["back", "front"], ["back", "far"], ["back", "near", "far"], ["near", "far"], ["back", "front", "far"], ["back", "front", "near", "far"]), cupola: odds(0.5),
    };
  },
  wing({ pick, by, int, odds }) {
    const bus = pick("box", "drum"), kind = pick("plain", "split", "round", "long"), S = by(0.14, 0.18);
    if (kind === "round") return { bus, S, panel: [0, by(0.55, 0.80), pick(5, 6, 8), 0], round: true };
    const w = kind === "long" ? by(0.75, 1.0) : by(0.42, 0.66), h = kind === "split" ? by(0.24, 0.36) : kind === "long" ? by(0.22, 0.34) : by(0.42, 0.66), cell = pick(0.075, 0.10, 0.13);
    return { bus, S, panel: [w, h, Math.round(w / cell), Math.max(2, Math.round(h / cell))], leaves: int(1, 3), ...kind === "split" && { split: true } };
  },
  radiator({ pick, by, int }) {
    const arm = (s, lean, n, wide) => [s, lean, Array.from({ length: n }, (_, i) => { const h = by(0.17, n > 2 ? 0.28 : 0.42); return [h, round(wide * (1 - 0.13 * i)), Math.round(h / 0.065)]; })];
    const plan = pick("tower", "tower", "vee", "cross", "mast");
    return {
      R: by(0.17, 0.22), splay: by(0, 1.6),
      arms: plan === "tower" ? [arm(1, 0, int(1, 3), by(0.42, 0.72)), arm(-1, 0, int(1, 3), by(0.42, 0.72))]
        : plan === "vee" ? [arm(1, -0.55, 2, 0.34), arm(1, 0.55, 2, 0.34), arm(-1, 0, int(1, 2), by(0.42, 0.6))]
        : plan === "cross" ? [arm(1, -0.6, 2, 0.32), arm(1, 0.6, 2, 0.32), arm(-1, -0.6, 2, 0.32), arm(-1, 0.6, 2, 0.32)]
        : [arm(1, 0, 3, by(0.5, 0.8))],
    };
  },
  truss({ pick, by, int, odds, some }) {
    const long = by(1.55, 2.0), end = long / 2 - 0.16, cargo = [], tint = () => pick("WHITE", "GREY", "ORANGE", "YELLOW", "RED", "PAINT", "MID");
    const wide = { pod: 0.44, house: 0.50, boxes: 0.28, garden: 0.34, sail: 0.48, stub: 0.09, dish: 0.19 };
    // fill the top from one end to the other, never two of a big thing running
    let x = -end, last = null;
    for (const small of ["stub", "dish"]) while (true) {
      const kinds = ["pod", "house", "boxes", "boxes", "garden", "sail", small].filter(q => q !== last && x + wide[q] <= end && !(q === "house" && cargo.some(c => c[0] === "house")));
      if (!kinds.length) break;
      const kind = pick(...kinds), w = wide[kind], c = round(x + w / 2);
      cargo.push(kind === "pod" ? [kind, c, pick("lounge", "works"), 0.42, by(0.23, 0.28), by(0.14, 0.18)] : kind === "boxes" ? [kind, c, ...Array.from({ length: pick(2, 4, 4) }, tint)] : [kind, c]);
      x = round(x + w + 0.03); last = kind;
    }
    const house = cargo.find(c => c[0] === "house"), clear = (c, w) => !house || Math.abs(c - house[1]) > 0.24 + w / 2;
    for (let c = -end + 0.17; c < end - 0.15; c += 0.36) {
      if (odds(0.6) && clear(c, 0.30)) cargo.push(["tank", round(c), pick("BLANKET", "WHITE"), 0.30]);
      if (odds(0.6) && clear(c, 0.34)) { const kind = pick("pack", "tray", "drum"); cargo.push(kind === "tray" ? [kind, round(c)] : [kind, round(c), pick("WHITE", "GREY", kind === "drum" ? "BLANKET" : "MID")]); }
    }
    return { long, bays: Math.round(long / 0.21), cargo };
  },
  tender({ pick, int, odds }) {
    const load = pick("tanks", "spheres", "boxes");
    return { bays: int(1, 3), load, main: pick(1, 3), rig: odds(0.65), arms: odds(0.7), coat: load === "boxes" ? pick(...COATS) : pick(["BLANKET", "WHITE"], ["WHITE"], ["BLANKET"], ["PAINT", "WHITE"], ["WHITE", "RED"], ["GREY", "ORANGE"]) };
  },
  courier({ pick, by, odds }) {
    const y = by(0.44, 0.72), wing = pick("swept", "delta", "forward");
    const lead = wing === "swept" ? by(-0.52, -0.36) : wing === "delta" ? by(-0.60, -0.50) : by(-0.12, 0.02), trail = wing === "delta" ? -0.68 : round(lead - by(0.15, 0.26)), z = by(-0.08, 0.05);
    return {
      nose: by(0.7, 1.25), fat: by(0.85, 1.15), mid: [0.30, wing === "forward" ? by(-0.22, -0.14) : by(-0.18, -0.06), by(-0.62, -0.56), round(z * 0.45)], tip: [y, lead, trail, z],
      fin: [by(0.10, 0.24), by(0, 0.9), by(-0.66, -0.54)], drives: y > 0.5 && wing !== "forward" && odds(0.4) ? 2 : 1, canard: odds(0.5) ? by(0.14, 0.22) : 0,
    };
  },
  freighter({ pick, int, odds }) {
    return {
      bays: int(3, 8), load: pick(["boxes"], ["boxes"], ["tanks"], ["boxes", "tanks"], ["boxes", "boxes", "tanks"], ["boxes", "boxes", "nothing"]), coat: pick(...COATS), engines: pick(1, 3, 4, 6), cool: odds(0.7),
    };
  },
  probe({ pick, by, int }) {
    return {
      dish: by(0.36, 0.66), deep: by(0.24, 0.46), look: [by(-0.2, 0.2), by(-0.2, 0.05)], ribs: pick(8, 12, 16, 24), legs: pick(3, 4, 4), kit: int(0, 3),
      power: pick(1, 2, 3, "sun"), boom: by(0.35, 0.80), bottles: int(3, 6),
    };
  },
  derelict({ by, int }) {
    return { stern: by(0.40, 0.62), bow: by(0.42, 0.75), bend: [by(-0.25, 0.25), by(-0.28, 0.12)], loss: by(-0.12, 0.22), tanks: int(0, 3), engines: int(0, 3), drift: int(3, 9) };
  },
};

module.exports = (family, seed) => ({ seed, ...roll[family](dice(rng(seed))) });
