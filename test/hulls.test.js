const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const { FAMILIES, MODELS, MATERIALS, STRIDE, chartMesh, modelMesh } = require("../src/hulls.js");

function drawable({ data, count }) {
  assert.ok(count > 0 && count % 3 === 0);
  assert.equal(data.length, count * STRIDE);
  for (let i = 0; i < data.length; i += STRIDE) {
    const v = data.subarray(i, i + STRIDE), at = `vertex ${i / STRIDE}`;
    assert.ok(v.every(Number.isFinite), `${at} is not finite`);
    // hullpass.js frames the shadow map on a hull that never reaches past 1.5
    assert.ok(Math.hypot(v[0], v[1], v[2]) <= 1.5, `${at} is outside the shadow map`);
    assert.ok(Math.abs(Math.hypot(v[3], v[4], v[5]) - 1) < 1e-3, `${at} has no unit normal`);
    assert.ok(MATERIALS[v[6] % 64], `${at} has no material`);
  }
}

for (const family of Object.keys(FAMILIES))
  test(`${family} builds a mesh the hull shader can draw`, () => drawable(chartMesh(family, 0)));

test("the chart knows how many ships of each type there are", () =>
  assert.deepEqual(MODELS, Object.fromEntries(Object.keys(MODELS).map(f => [f, require("../dev/shipyard/fleet.js")[f].length]))));

for (const [family, n] of Object.entries(MODELS)) for (let i = 0; i < n; i++)
  test(`the modelled ${family}-${i} unpacks to a mesh the hull shader can draw`, () => {
    const file = fs.readFileSync(path.join(__dirname, "../src/ships", `${family}-${i}.bin`));
    const mesh = modelMesh(new Uint8Array(zlib.gunzipSync(file)));
    drawable(mesh);
    assert.ok(FAMILIES[family], "a model needs a generator to fall back to");
  });
