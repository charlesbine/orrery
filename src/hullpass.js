/* ─────────────────────────────────────────────────────────────────────────
   hullpass.js: draws one hull mesh, with its shadow, into a WebGL context.

   Its own file so the chart and dev/forge.html draw hulls with the same code.
   A hull designed under a different renderer looks right there and wrong here.
   ───────────────────────────────────────────────────────────────────────── */

function makeHullPass(gl, compile) {
  gl.getExtension("OES_standard_derivatives");
  const smooth = gl.getExtension("EXT_texture_filter_anisotropic");
  const link = (vs, fs) => {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    ["a_pos", "a_mat", "a_nrm"].forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    return p;
  };
  const prog = link(HULL_VS, HULL_FS), shadowProg = link(SHADOW_VS, SHADOW_FS);
  const HU = {}, SU = {};
  ["u_center","u_res","u_scale","u_head","u_light","u_tint","u_lit","u_sel","u_ghost",
   "u_accent","u_matBase","u_matKind","u_shadow","u_shadowTex","u_shadowPx",
   "u_shadowSpan","u_plate","u_plateN","u_trim","u_trimN","u_fill","u_fillDir","u_time","u_tilt"]
    .forEach(n => HU[n] = gl.getUniformLocation(prog, n));
  ["u_head","u_shadow","u_tilt"].forEach(n => SU[n] = gl.getUniformLocation(shadowProg, n));

  /* One shadow map, reused by every hull in turn. A small hull only uses a
     corner of it, so twenty stations on screen do not cost twenty full clears. */
  const SIZE = 2048;
  const tex = gl.createTexture(), fbo = gl.createFramebuffer(), depth = gl.createRenderbuffer();
  gl.activeTexture(gl.TEXTURE6);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SIZE, SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
                        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
    gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, SIZE, SIZE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  gl.useProgram(prog);
  gl.uniform3fv(HU.u_matBase, HULLS.MATERIALS.flatMap(m => m.base));
  gl.uniform3fv(HU.u_matKind, HULLS.MATERIALS.flatMap(m => [m.metal, m.rough, m.emit]));
  gl.uniform1i(HU.u_shadowTex, 6);
  /* The sheets every modelled hull shares, a grey dot until they load. WebGL promises
     only eight texture units, so these take 2 to 5, which the worlds use as well:
     each side binds its own again before it draws. */
  const SHEETS = ["plate", "plate-n", "trim", "trim-n"];
  const sheets = SHEETS.map((name, i) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE2 + i);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
      new Uint8Array(i % 2 ? [128, 128, 255, 255] : [235, 235, 235, 128]));
    gl.uniform1i(HU["u_" + name.replace("-n", "N")], 2 + i);
    return t;
  });
  gl.activeTexture(gl.TEXTURE0);
  const dressed = {};              // directory -> the sheets on their way from it
  gl.uniform1f(HU.u_shadowPx, 1 / SIZE);

  const S = HULLS.STRIDE * 4, sunFrame = new Float32Array(9);

  const upload = ({ data, count }) => {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return { buf, count };
  };

  const get = async (file) => {
    const res = await fetch(file);
    if (!res.ok) throw new Error(`${file}: ${res.status}`);
    return res;
  };
  // decoded off the main thread, and to the bytes as stored: alpha is polish, not cover
  const dress = (at) => Promise.all(SHEETS.map(async (name, i) => {
    const blob = await (await get(`${at}ships/${name}.webp`)).blob();
    const img = await createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
    gl.activeTexture(gl.TEXTURE2 + i);
    gl.bindTexture(gl.TEXTURE_2D, sheets[i]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    img.close();
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (smooth) gl.texParameteri(gl.TEXTURE_2D, smooth.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    gl.activeTexture(gl.TEXTURE0);
  }));

  return {
    upload,

    /* A modelled hull, from the directory `at`, once the sheets it wears are there
       too. Rejects when any is missing, and the caller builds the hull instead. */
    async model(name, at) {
      const bin = get(`${at}ships/${name}.bin`).then(r => new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
      dressed[at] ||= dress(at).catch(e => { dressed[at] = null; throw e; });
      return upload(HULLS.modelMesh(new Uint8Array((await Promise.all([bin, dressed[at]]))[0])));
    },

    drop(mesh) { gl.deleteBuffer(mesh.buf); },

    /* x, y, r in device pixels; w, h the canvas; tilt the sine of the viewing
       angle above the plane, the chart's own unless given. Leaves its own program and
       buffer bound, the depth test off, and only attribute 0 enabled. */
    draw(mesh, o) {
      const tilt = o.tilt === undefined ? 0.40 : o.tilt, flat = Math.sqrt(1 - tilt * tilt);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
      [0, 24, 12].forEach((at, i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 3, gl.FLOAT, false, S, at);
      });
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);

      /* The sun's own axes, in view space: across, up, and toward it. Divided
         by 1.5, which is as far as a turning hull reaches from its centre. */
      const n = Math.hypot(o.lx, o.ly, 0.42), k = 1 / 1.5;
      const L = [o.lx / n, o.ly / n, 0.42 / n], h = Math.hypot(L[0], L[1]) || 1;
      const X = [-L[1] / h, L[0] / h, 0];
      const Y = [L[1] * X[2] - L[2] * X[1], L[2] * X[0] - L[0] * X[2], L[0] * X[1] - L[1] * X[0]];
      for (let i = 0; i < 3; i++) {
        sunFrame[i * 3] = X[i] * k; sunFrame[i * 3 + 1] = Y[i] * k; sunFrame[i * 3 + 2] = L[i] * k;
      }
      const span = o.r < 90 ? 0.25 : o.r < 180 ? 0.5 : 1;

      gl.useProgram(shadowProg);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, SIZE * span, SIZE * span);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, 0, SIZE * span, SIZE * span);
      gl.disable(gl.BLEND);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(SU.u_head, o.head);
      gl.uniform2f(SU.u_tilt, tilt, flat);
      gl.uniformMatrix3fv(SU.u_shadow, false, sunFrame);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
      gl.enable(gl.BLEND);
      gl.disable(gl.SCISSOR_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, o.w, o.h);

      /* Depth is cleared PER HULL. Two stations that overlap on screen must not
         depth-test against each other: they are separate objects at separate
         distances, and the chart has already decided their order. */
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(prog);
      sheets.forEach((t, i) => { gl.activeTexture(gl.TEXTURE2 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1f(HU.u_shadowSpan, span);
      gl.uniformMatrix3fv(HU.u_shadow, false, sunFrame);
      gl.uniform2f(HU.u_center, o.x, o.y);
      gl.uniform2f(HU.u_res, o.w, o.h);
      gl.uniform1f(HU.u_scale, o.r);
      gl.uniform1f(HU.u_head, o.head);
      gl.uniform2f(HU.u_tilt, tilt, flat);
      gl.uniform2f(HU.u_light, o.lx, o.ly);
      gl.uniform3fv(HU.u_tint, o.tint);
      gl.uniform3fv(HU.u_accent, o.accent);
      gl.uniform3fv(HU.u_fill, o.fill);
      gl.uniform2f(HU.u_fillDir, o.fx, o.fy);
      gl.uniform1f(HU.u_time, o.time);
      gl.uniform1f(HU.u_lit, o.lit);
      gl.uniform1f(HU.u_sel, o.sel);
      gl.uniform1f(HU.u_ghost, o.ghost);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);

      gl.disable(gl.DEPTH_TEST);
      gl.disableVertexAttribArray(1);
      gl.disableVertexAttribArray(2);
    },
  };
}
