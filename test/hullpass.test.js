const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const HULLS = require("../src/hulls.js");

const read = f => fs.readFileSync(path.join(__dirname, "../src", f));
const source = ["shaders.js", "hullpass.js"].map(read).join("\n;\n");
const later = (ms, f) => new Promise((res, rej) => setTimeout(() => { try { res(f()); } catch (e) { rej(e); } }, ms));

/* A hull pass on a context that draws nothing and notes which texture units it is
   asked for. `fetch` stands in for the server. */
function hullPass(fetch) {
  const units = new Set(), names = {};
  const gl = new Proxy({}, { get: (_, k) =>
    /^TEXTURE\d+$/.test(k) ? 1000 + Number(k.slice(7)) :
    /^[A-Z]/.test(k) ? names[k] ||= Object.keys(names).length + 1 :
    k === "activeTexture" ? u => units.add(u - 1000) :
    k === "getExtension" ? () => null : () => ({}) });
  const bitmap = async () => ({ close() {} });
  const make = new Function("HULLS", "fetch", "createImageBitmap", `${source}\nreturn makeHullPass;`);
  return { pass: make(HULLS, fetch, bitmap)(gl, () => ({})), units };
}
const found = file => new Response(read(file));

test("models load from the second directory when the first fails late and out of order", async () => {
  const { pass } = hullPass(file => file.startsWith("src/")
    ? later(1, () => found(file.slice(4)))
    : later(file.endsWith(".bin") ? 1 : 60, () => new Response(null, { status: 404 })));
  const load = name => pass.model(name, "").catch(() => pass.model(name, "src/"));
  for (const mesh of await Promise.all([load("truss-0"), load("wing-0")])) assert.ok(mesh.count > 0);
});

test("a model whose files are nowhere is refused, so the chart can build the simple hull", async () => {
  const { pass } = hullPass(async () => new Response(null, { status: 404 }));
  await assert.rejects(pass.model("truss-0", "").catch(() => pass.model("truss-0", "src/")));
});

test("the hull pass keeps to the eight texture units WebGL promises", async () => {
  const { pass, units } = hullPass(async file => found(file));
  await pass.model("truss-0", "");
  pass.draw(pass.upload(HULLS.chartMesh("truss", 0)), { x: 0, y: 0, r: 50, w: 100, h: 100, head: 0, lx: 1, ly: 0 });
  assert.ok(Math.max(...units) < 8, `used unit ${Math.max(...units)}`);
});
