/* ─────────────────────────────────────────────────────────────────────────
   shaders.js — body surface programs.

   Shared with dev/contact.html so the tuning rig renders with EXACTLY the
   shader that ships, never a copy that drifts.

   Two uniforms drive appearance beyond colour:
     u_kind    what the thing IS       — star / gas / ice / rock / station / …
     u_style   how its surface behaves — cratered / sulfur / grooved / …

   Before this split every rocky body was the same mottled sphere with a
   different tint, which is exactly what the first contact sheet showed:
   Ganymede, Ceres, Vesta, Pallas, Deimos and Charon were
   indistinguishable. Kind alone was never going to carry that.
   ───────────────────────────────────────────────────────────────────────── */

const VS = `
  attribute vec2 a_quad;
  uniform vec2  u_center, u_res;
  uniform float u_radius;
  uniform float u_kind;     // KIND_ID from fleet.js; glyph kinds need quad margin
  uniform float u_atmo;     // 0 airless .. 1 thick; the halo needs room too
  varying vec2  v_uv;
  void main(){
    /* Worlds are discs: the quad is exactly the disc's bounding box and every
       fragment outside it is thrown away, so ±1 is the right size.

       Glyphs (stations, craft) are not. Their silhouette is an SDF, and the
       antialias band around it is 1.0/u_radius wide in uv units — at the 2.5px
       station floor that is 0.4, nearly half the quad again. Without margin the
       soft edge has no fragments to land on and gets cut off square, which puts
       a hard aliased edge back on the exact glyphs the antialiasing was added
       to steady. Grow the quad by that band so the gradient has somewhere to go.
       At a zoomed-in 128px hull this is a 0.8% margin, so it costs nothing where
       it is not needed. */
    float m = 1.0;
    if (u_kind > 5.5) m += 1.0 / max(u_radius, 1.0) + 0.02;
    else              m += 0.175 * u_atmo;   // room for the atmospheric shell
    v_uv = a_quad * m;
    vec2 p = u_center + a_quad * m * u_radius;
    vec2 c = (p / u_res) * 2.0 - 1.0;
    gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
  }`;

/* ─────────────────────────────────────────────────────────────────────────
   THE HULL PASS — real geometry, for when a sprite is not enough.

   The atlas is the right answer for a station three pixels across and the
   wrong one the moment the chart FRAMES a body, because selecting one fills
   the screen with it. No fixed sprite survives that: 256px magnified to 900
   is soft, 512 would be soft one zoom step later, and the atlas is already
   six megabytes. Past a certain size the only thing that stays sharp is the
   mesh itself.

   So the same meshes the baker uses are built in the browser and drawn as
   actual triangles when a hull is big, and sampled from the atlas when it is
   small. Impostors far, geometry near — and the geometry costs 45 kB of
   JavaScript rather than megabytes of PNG.

   The projection is the chart's own axonometric, matching dev/bake.js exactly
   so a hull does not jump when it crosses the threshold between the two.
   ───────────────────────────────────────────────────────────────────────── */

/* ── hull lighting ─────────────────────────────────────────────────────────
   Shared by the live mesh (HULL_FS) and the baked sprite (FS), so a station
   does not change as you zoom through the threshold between them.

   Metal reads as metal because it reflects something, and there is nothing in
   an empty sky to reflect. So the sky here is a small studio written as a
   function: the sun, a cool softbox overhead, a faint band where the dust of
   the plane would be, and the world the station orbits. */
const HULL_LIGHT = `
  uniform vec3 u_fill;      // light from the parent world: its colour, dimmed
  uniform vec2 u_fillDir;   // and the way to it on screen

  vec3 studio(vec3 R, vec3 L, float rough){
    float g = 1.0 - rough;
    vec3 c = vec3(0.020, 0.027, 0.042);
    c += vec3(1.00, 0.90, 0.76) * pow(max(dot(R, L), 0.0), 3.0 + 40.0 * g * g) * (0.35 + 1.8 * g * g);
    c += vec3(0.30, 0.42, 0.62) * smoothstep(0.05 - rough * 0.5, 0.95, -R.y) * 0.75;
    float band = dot(R, vec3(0.0, -0.9165, 0.40));
    c += vec3(0.42, 0.36, 0.32) * exp(-band * band * (3.0 + 22.0 * g)) * 0.30;
    c += u_fill * pow(max(dot(R, normalize(vec3(u_fillDir, 0.25))), 0.0), 1.5 + 7.0 * g) * 1.6;
    return c;
  }

  vec3 hullLight(vec3 base, float metal, float rough, vec3 n, vec3 L, float ao, float sun){
    vec3  V  = vec3(0.0, 0.0, 1.0);
    vec3  H  = normalize(L + V);
    float nl = max(dot(n, L), 0.0), nv = max(n.z, 0.06), nh = max(dot(n, H), 0.0);
    vec3  f0 = mix(vec3(0.04), base, metal);
    float a  = rough * rough, d = nh * nh * (a * a - 1.0) + 1.0;
    float spec = a * a / (3.1416 * d * d) * 0.25 / mix(nl * nv, 1.0, 0.35 + 0.4 * rough);
    vec3  fr = f0 + (1.0 - f0) * pow(1.0 - max(dot(H, V), 0.0), 5.0);
    vec3  key = vec3(1.00, 0.94, 0.84) * 3.4 * nl * sun;
    vec3  col = key * (base * (1.0 - 0.75 * metal) + fr * min(spec, 6.0));

    // the sky, which occlusion blocks; it never blocks the sun
    vec3 amb = vec3(0.135, 0.17, 0.235) * (0.55 - 0.45 * n.y)
             + u_fill * max(dot(n, normalize(vec3(u_fillDir, 0.25))), 0.0) * 0.9;
    col += base * (1.0 - 0.6 * metal) * amb * ao;
    vec3 fe = f0 + (max(vec3(1.0 - rough), f0) - f0) * pow(1.0 - nv, 5.0);
    col += studio(reflect(-V, n), L, rough) * fe * ao * (0.45 + 0.55 * sun);
    return col;
  }

  /* Filmic, then display gamma: hulls are lit in linear light. */
  vec3 develop(vec3 c){
    c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14);
    return pow(clamp(c, 0.0, 1.0), vec3(0.4545));
  }`;

/* The view of a hull: heading about the plane's normal, then the tilt, which is
   24 degrees everywhere but dev/viewer.html. x right, y DOWN the screen, z toward
   the viewer. */
const HULL_TURN = `
  uniform float u_head;
  uniform vec2  u_tilt;          // sine and cosine of the height it is seen from
  vec3 turn(vec3 p){
    float c = cos(u_head), s = sin(u_head);
    return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
  }
  vec3 toView(vec3 p){ return vec3(p.x, p.y * u_tilt.x - p.z * u_tilt.y, p.y * u_tilt.y + p.z * u_tilt.x); }`;

const HULL_VIEW = `
  attribute vec3 a_pos;
  attribute vec3 a_mat;      // material, plate tone, occlusion; or both packed, then u, v
  float clear(){ return abs(a_mat.x - 12.0) < 0.5 || abs(a_mat.x - 34.0) < 0.5 ? 1.0 : 0.0; }   // exhaust, or glass
${HULL_TURN}`;

const HULL_VS = `${HULL_VIEW}
  attribute vec3 a_nrm;
  uniform vec2  u_center, u_res;
  uniform float u_scale;
  uniform vec3  u_accent;
  uniform vec3  u_matBase[37];   // HULLS.MATERIALS, unpacked
  uniform vec3  u_matKind[37];   // metalness, roughness, emission
  uniform mat3  u_shadow;        // view space to the sun's, scaled to clip range
  varying vec3  v_n, v_obj, v_objN, v_base, v_kind, v_sun, v_view;
  varying vec3  v_mat;
  varying float v_sheet;
  void main(){
    vec3 p = toView(turn(a_pos)), n = toView(turn(a_nrm));
    float k = a_mat.x + 0.5, id = mod(k, 64.0);
    int  m = int(id);
    v_n = n; v_view = p; v_obj = a_pos; v_objN = a_nrm; v_mat = a_mat;
    v_sheet = 0.0;
    if (k > 64.0) {              // off a sheet: plating, nothing, or the trim
      v_mat.x = floor(k / 64.0) / 63.0;                       // occlusion
      v_sheet = id < 26.0 ? 1.0 : id < 30.0 || id > 34.0 ? 2.0 : 3.0;
    }
    v_base = u_matBase[m]; v_kind = u_matKind[m];
    if (m == 35) v_kind.z *= 0.35 + 0.65 * v_mat.x;          // a room is dimmer in its corners
    if (m == 10 || m == 11 || m == 12 || m == 23 || m == 27) v_base = u_accent * u_accent;   // livery, to linear
    v_sun = u_shadow * (p + n * 0.012) * 0.5 + 0.5;

    vec2 cc = (u_center + p.xy * u_scale) / u_res * 2.0 - 1.0;
    gl_Position = vec4(cc.x, -cc.y, clamp(-p.z * 0.25, -0.99, 0.99), 1.0);
  }`;

const HULL_FS = `#extension GL_OES_standard_derivatives : enable
  precision highp float;
  varying vec3  v_n, v_obj, v_objN, v_base, v_kind, v_sun, v_view;
  varying vec3  v_mat;
  varying float v_sheet;
  uniform vec2  u_light;
  uniform vec3  u_tint;
  uniform float u_lit, u_sel, u_ghost, u_scale, u_time;
  uniform sampler2D u_shadowTex;
  uniform float u_shadowPx;      // one shadow texel
  uniform float u_shadowSpan;    // the part of the shadow map in use
  uniform sampler2D u_plate, u_plateN, u_trim, u_trimN;   // drawn by dev/shipyard/sheets.py
${HULL_LIGHT}
${HULL_TURN}

  float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  float lit(vec2 texel, float z){
    vec4 d = texture2D(u_shadowTex, (texel + 0.5) * u_shadowPx);
    return step(dot(d, vec4(1.0, 1.0/255.0, 1.0/65025.0, 1.0/16581375.0)), z);
  }

  /* Sixteen taps, the outer ones weighted by how far into its texel the point
     is, so an edge slides from texel to texel instead of stepping. */
  float sunlight(float facing){
    float z = v_sun.z + 0.003 + 0.010 * (1.0 - facing);      // grazing light needs more, or stripes
    vec2 q = v_sun.xy * u_shadowSpan / u_shadowPx - 0.5, b = floor(q), f = q - b;
    float s = 0.0;
    for (int i = -1; i <= 2; i++) for (int j = -1; j <= 2; j++) {
      float w = (i == -1 ? 1.0 - f.x : i == 2 ? f.x : 1.0) * (j == -1 ? 1.0 - f.y : j == 2 ? f.y : 1.0);
      s += w * lit(b + vec2(float(i), float(j)), z);
    }
    return s / 9.0;
  }

  /* Tilt n by a texel of a normal map. There are no tangents in the mesh: which
     way the sheet runs across the surface is read off the screen instead. */
  vec3 dent(vec3 n, vec2 t){
  #ifdef GL_OES_standard_derivatives
    vec3 px = dFdx(v_view), py = dFdy(v_view);
    vec2 ux = dFdx(v_mat.yz), uy = dFdy(v_mat.yz);
    vec3 a = cross(py, n), b = cross(n, px);
    vec3 T = a * ux.x + b * uy.x, B = a * ux.y + b * uy.y;
    float k = max(dot(T, T), dot(B, B));
    if (k > 0.0) n = normalize(n + (T * t.x + B * t.y) / sqrt(k) * sign(dot(cross(px, py), n)));
  #endif
    return n;
  }

  /* Plating, the tier below the geometry: courses of plates of uneven length,
     each a shade and a polish of its own, with a fine seam between. Projected
     along whichever axis the face points, and faded out while a plate is under a
     few pixels. Quiet on purpose; loud plating is brickwork. */
  float plating(vec2 uv, float per, float dark, inout float rough){
    float px = u_scale / per;
    float on = smoothstep(6.0, 18.0, px);
    if (on <= 0.0) return 1.0;
    uv *= per;
    float row = floor(uv.y), len = 0.22 + 0.5 * hash2(vec2(row, 8.0));
    uv.x = uv.x * len + hash2(vec2(row, 3.0)) * 7.0;
    float h = hash2(vec2(floor(uv.x), row));
    vec2  f = fract(uv), e = min(f, 1.0 - f) * vec2(px / len, px);
    float seam = smoothstep(0.3, 1.3, min(e.x, e.y));
    rough = clamp(rough + (h - 0.5) * 0.16 * on, 0.08, 1.0);
    return mix(1.0, (0.92 + 0.16 * h) * mix(dark, 1.0, seam), on);
  }

  void main(){
    float m = v_mat.x;
    vec3 n = normalize(v_n);
    if (v_sheet < 0.5 && m > 11.5 && m < 12.5) {
      /* Exhaust. Nothing shades it; it is brightest where you look through the
         most of it, which is the middle, and gone by the end of its ramp. */
      if (n.z <= 0.0) discard;                 // the far side, seen through the near
      float f = clamp(v_mat.y, 0.0, 1.0) * smoothstep(0.0, 0.85, n.z);
      f *= 0.90 + 0.10 * sin(u_time * 31.0 + v_obj.x * 40.0);
      vec3 c = mix(v_base, vec3(1.0), f * f * 0.7);
      gl_FragColor = vec4(develop(c * 1.6) * u_lit * u_ghost, f * 0.85 * u_lit * u_ghost);
      return;
    }
    if (v_sheet < 0.5 && m > 33.5) {
      /* A window pane: nothing but what it reflects, over what is behind it. */
      if (n.z <= 0.0) discard;
      vec3  r = hullLight(v_base, v_kind.x, v_kind.y, n, normalize(vec3(u_light, 0.42)), 1.0, 1.0);
      float a = clamp(0.07 + 1.6 * max(r.r, max(r.g, r.b)), 0.0, 0.92);
      gl_FragColor = vec4(develop(r / a) * u_lit * u_ghost, a * u_ghost);
      return;
    }

    vec3  base = v_base * mix(vec3(1.0), u_tint * 1.25, 0.40);
    float metal = v_kind.x, rough = v_kind.y, emit = v_kind.z;
    float ao = clamp(v_mat.z * 1.25, 0.08, 1.0);
    vec3  glow = v_base * emit;
    bool  sheet = v_sheet > 0.5;
    if (sheet) {
      ao = v_mat.x;
      vec4 c = vec4(1.0, 1.0, 1.0, 0.5), d = vec4(0.5, 0.5, 1.0, 1.0);
      if (v_sheet < 1.5) {
        c = texture2D(u_plate, v_mat.yz); d = texture2D(u_plateN, v_mat.yz);
        c.rgb *= 0.90 + 0.16 * texture2D(u_plate, v_mat.yz * 0.13 + 0.37).a;    // no two plates alike
      } else if (v_sheet > 2.5) { c = texture2D(u_trim, v_mat.yz); d = texture2D(u_trimN, v_mat.yz); }
      base *= c.rgb * c.rgb;
      rough = clamp(rough + (c.a - 0.5) * 0.5, 0.12, 1.0);
      n = dent(n, (d.rg * 2.0 - 1.0) * 1.2);
      ao *= d.b;
    } else base *= mix(1.0, v_mat.y, 0.7);

    vec3 an = abs(v_objN);
    vec2 uv = an.z > an.x && an.z > an.y ? v_obj.xy : an.y > an.x ? v_obj.xz : v_obj.yz;
    if (emit <= 0.0 && !sheet) {
      if (m > 5.5 && m < 6.5) {
        // photovoltaic: fine cells with silver fingers between them
        vec2 e = abs(fract(uv * 34.0) - 0.5);
        float on = smoothstep(4.0, 12.0, u_scale / 34.0);
        base = mix(base, vec3(0.10, 0.12, 0.17), on * smoothstep(0.43, 0.48, max(e.x, e.y)));
      } else if (m > 12.5) {
        // blanket: crinkled, so the highlight breaks into glints
        vec2 q = uv * 60.0;
        float a = hash2(floor(q)), b = hash2(floor(q.yx * 0.7 + 9.0));
        n = normalize(n + (vec3(a, b, 0.5) - 0.5) * 0.55 * smoothstep(1.5, 5.0, u_scale / 60.0));
      } else {
        base *= plating(uv, 9.0, 0.60, rough) * plating(uv + 3.7, 38.0, 0.82, rough);
      }
    }

    vec3  L = normalize(vec3(u_light, 0.42));
    float sun = sunlight(max(dot(n, L), 0.0));
    vec3  col = hullLight(base, metal, rough, n, L, ao, sun);
    col += glow;
    col = develop(col) * u_lit;
    col += vec3(0.22, 0.74, 0.97) * u_sel * 0.10 * (1.0 - n.z);   // selection rims the hull
    gl_FragColor = vec4(col * u_ghost, u_ghost);
  }`;

/* The same hull seen from the sun, depth only, packed into RGBA because WebGL1
   promises no depth textures. */
const SHADOW_VS = `${HULL_VIEW}
  uniform mat3 u_shadow;
  varying float v_depth;
  varying float v_skip;
  void main(){
    vec3 q = u_shadow * toView(turn(a_pos));
    v_depth = q.z * 0.5 + 0.5;
    v_skip = clear();          // casts nothing
    gl_Position = vec4(q.xy, -q.z, 1.0);
  }`;

const SHADOW_FS = `
  precision highp float;
  varying float v_depth;
  varying float v_skip;
  void main(){
    if (v_skip > 0.5) discard;
    vec4 e = fract(min(v_depth, 0.9999) * vec4(1.0, 255.0, 65025.0, 16581375.0));
    gl_FragColor = e - e.yzww * vec4(1.0/255.0, 1.0/255.0, 1.0/255.0, 0.0);
  }`;

const FS = `
  precision highp float;
  varying vec2  v_uv;
  uniform vec2  u_light;
  uniform vec3  u_tint;
  uniform float u_kind, u_lit, u_seed, u_sel, u_ghost, u_focusAlpha;
  uniform float u_style;    // SURFACE_ID from fleet.js
  uniform float u_atmo;     // 0 = airless, 1 = thick atmosphere
  uniform float u_detail;   // screen coverage 0..1 — more surface detail up close
  uniform float u_arch;     // station archetype, ARCH_ID from fleet.js
  uniform float u_craft;    // craft hull, CRAFT_ID from fleet.js
  uniform float u_angle;    // heading, from the body's own velocity

  /* The body's own frame, spin included: rows are the direction of longitude
     90 east, the north pole, and longitude 0. View space is x right, y DOWN,
     z toward the viewer, so this is also where the flip to north-up happens. */
  uniform mat3  u_body;

  /* ── surface maps ────────────────────────────────────────────────────────
     Worlds somebody has photographed wear the photograph (src/maps/, listed in
     fleet.js MAPS). The procedural surfaces below are the fallback, the only
     answer for a host with a name of its own, and the fine detail a 2048px map
     runs out of when a body fills the screen. */
  uniform float u_map;      // 0 = no map, or not loaded yet
  uniform float u_aux;      // 1 = u_mapAux holds lights / cloud / water
  uniform float u_bump;     // how much of the map's shading to believe as relief
  uniform float u_cloud;    // cloud deck drift, in turns
  uniform sampler2D u_mapTex, u_mapAux;
  uniform vec2  u_ring;     // inner and outer radius in body radii; 0 = no ring
  uniform sampler2D u_ringTex;

  /* The longitude seam. fract() jumps from 1 to 0 there, the GPU reads that
     jump as extreme minification and samples the smallest mip, which draws a
     one-pixel meridian down the planet. So read twice with the jump on opposite
     sides of the world and keep whichever is far from its own. */
  vec4 globe(sampler2D s, vec2 uv){
    float a = fract(uv.x), b = fract(uv.x + 0.5) - 0.5;
    return mix(texture2D(s, vec2(b, uv.y)), texture2D(s, vec2(a, uv.y)),
               step(0.25, a) * step(a, 0.75));
  }

  /* ── the baked hull atlas ────────────────────────────────────────────────
     Stations and craft are rendered from sprites baked by dev/bake.js out of
     the meshes in dev/hulls.js, rather than from the signed distance fields
     below. The SDFs stay as the fallback: the atlas is two PNGs that arrive
     over the network some frames after the first paint, and a chart that draws
     nothing until its textures land is worse than one that draws a simpler
     glyph and sharpens.

     It is not a picture of a lit ship. One sheet is base colour, the other the
     view-space normal, so the chart's own sun lights every hull; bake a lit
     sprite and two stations either side of the star are lit from the same way. */
  uniform sampler2D u_alb, u_nrm;
  uniform vec4  u_cell;     // xy = cell origin in uv, zw = cell size in uv
  uniform float u_hull;     // 0 = atlas not ready for this body, use the SDF
  /* Also declared in the vertex shader, which is where it sizes the quad. The
     two stages share one uniform namespace, so re-declaring it here binds the
     same value — the glyph branches need it to know how big a screen pixel is
     in UV units, for antialiasing. */
  uniform float u_radius;

${HULL_LIGHT}

  float sdBox(vec2 p, vec2 b){ vec2 q = abs(p) - b;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
  #define ADD(dd, pp)      { float _d = (dd); if (_d < d) { d = _d; part = (pp); } }
  #define ADDB(pp2, bb, pp) ADD(sdBox(pp2, bb), pp)

  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453123); }
  float vnoise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), u.x),
               mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
  }
  /* Octave budget, set once per fragment from u_detail (screen coverage).
     u_detail used to be uploaded every draw and never read, so a body eight
     pixels across paid for six octaves of noise it could not possibly show.
     Dropping them when the body is small is not just cheaper, it is BETTER —
     an octave finer than a pixel is aliasing, not detail. */
  float gOct = 6.0;

  float fbm(vec2 p){
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 6; i++){
      if (float(i) >= gOct) break;
      v += a * vnoise(p); p *= 2.03; a *= 0.5;
    }
    return v;
  }
  float ridged(vec2 p){
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++){
      if (float(i) >= gOct) break;
      v += a * (1.0 - abs(vnoise(p) * 2.0 - 1.0)); p *= 2.07; a *= 0.5;
    }
    return v;
  }
  /* Domain warping: sample noise at coordinates that are themselves displaced
     by noise. This is the difference between "grey mottling" and a surface. */
  vec2 warp(vec2 p, float amt){
    return p + amt * vec2(fbm(p + vec2(1.7, 9.2)), fbm(p + vec2(8.3, 2.8)));
  }

  float hash31(vec3 p){
    return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453123);
  }

  /* Value noise on a 3D lattice that also returns its own GRADIENT.

     Finite-differencing a noise field costs three evaluations of it; the
     derivative of the interpolation is exact and costs a few multiplies on the
     eight corner samples already fetched. That difference is what makes it
     affordable to shade the terrain BETWEEN the craters, which is most of a
     body's surface and was until now perfectly smooth — one broad fbm on
     albedo and no relief at all, so it lit as a flat wash. */
  vec4 vnoised3(vec3 p){
    vec3 i = floor(p), f = fract(p);
    vec3 u  = f * f * (3.0 - 2.0 * f);
    vec3 du = 6.0 * f * (1.0 - f);
    float a = hash31(i + vec3(0,0,0)), b = hash31(i + vec3(1,0,0));
    float c = hash31(i + vec3(0,1,0)), d = hash31(i + vec3(1,1,0));
    float e = hash31(i + vec3(0,0,1)), g = hash31(i + vec3(1,0,1));
    float h = hash31(i + vec3(0,1,1)), k = hash31(i + vec3(1,1,1));
    float k0 = a,         k1 = b - a,     k2 = c - a,     k3 = e - a;
    float k4 = a - b - c + d;
    float k5 = a - b - e + g;
    float k6 = a - c - e + h;
    float k7 = -a + b + c - d + e - g - h + k;
    float v = k0 + k1*u.x + k2*u.y + k3*u.z
            + k4*u.x*u.y + k5*u.x*u.z + k6*u.y*u.z + k7*u.x*u.y*u.z;
    vec3 gr = vec3(
      du.x * (k1 + k4*u.y + k5*u.z + k7*u.y*u.z),
      du.y * (k2 + k4*u.x + k6*u.z + k7*u.x*u.z),
      du.z * (k3 + k5*u.x + k6*u.y + k7*u.x*u.y));
    return vec4(v, gr);
  }

  /* Ridged multifractal terrain on the sphere, value and gradient together.
     Octaves come off the same u_detail budget as everything else, so a body
     eight pixels across does not pay for relief it cannot show. */
  vec4 terrain3(vec3 dir, float freq, float seed, float oct){
    vec4 acc = vec4(0.0);
    float amp = 0.5, f = freq;
    for (int i = 0; i < 4; i++){
      if (float(i) >= oct) break;
      vec4 n = vnoised3(dir * f + seed);
      acc.x   += amp * n.x;
      acc.yzw += amp * n.yzw * f;      // chain rule through the frequency
      f *= 2.17; amp *= 0.5;
    }
    return acc;
  }

  vec3 hash33(vec3 p){
    p = vec3(dot(p, vec3(127.1, 311.7,  74.7)),
             dot(p, vec3(269.5, 183.3, 246.1)),
             dot(p, vec3(113.5, 271.9, 124.6)));
    return fract(sin(p) * 43758.5453123);
  }
  /* d/dx of smoothstep, for the analytic crater gradient below. */
  float dsmooth(float a, float b, float x){
    float t = clamp((x - a) / (b - a), 0.0, 1.0);
    return 6.0 * t * (1.0 - t) / (b - a);
  }

  /* Jittered impact craters, placed IN 3D ON THE SPHERE.

     This used to run on a (lon, lat) sheet, which is an equirectangular map
     wrapped round a ball: cells converge at the poles, so craters smeared into
     wide arcs across the top and bottom of every body, and the field slid in
     longitude as a flat texture behind a circular mask rather than turning with
     a solid. A 3D cell grid has no poles and no seam — a crater centre is just a
     point in space, and one whose cell sits off the shell falls outside its own
     radius and is skipped.

     Returns (height, rim mask) and writes the field's GRADIENT, because the
     height is worthless for shading unless it becomes a normal. A crater is a
     bowl with a raised rim; both terms are radial, so their slope is exact and
     accumulates in this same loop — no extra taps, no finite differences. */
  vec2 craters3(vec3 dir, float density, float seed, out vec3 grad){
    vec3 p = dir * density;
    vec3 ip = floor(p), f = fract(p);
    float h = 0.0, rim = 0.0;
    grad = vec3(0.0);
    for (int z = -1; z <= 1; z++){
      for (int y = -1; y <= 1; y++){
        for (int x = -1; x <= 1; x++){
          vec3 g = vec3(float(x), float(y), float(z));
          vec3 o = hash33(ip + g + seed);
          if (o.z < 0.42) continue;                  // not every cell is cratered
          float rad = 0.06 + 0.62 * pow(o.x, 3.0); // power law: many small, few huge
          vec3  rel = g + o - f;                     // sample → centre, in cells
          float len = length(rel);
          float d   = len / rad;
          if (d < 1.25 && len > 1e-5) {
            float dm   = min(d, 1.0);
            float bowl = -0.55 * (1.0 - dm * dm);
            float rm   = smoothstep(0.70, 0.96, d) * (1.0 - smoothstep(0.96, 1.25, d));
            h   += bowl + rm * 0.85;
            rim  = max(rim, rm);

            /* dh/dd for the two terms, then chain onto d(d)/d(dir). The sample
               moves away from the centre, so the radial unit vector is -rel. */
            float dBowl = (d < 1.0) ? 1.1 * dm : 0.0;
            float dRim  = dsmooth(0.70, 0.96, d) * (1.0 - smoothstep(0.96, 1.25, d))
                        - smoothstep(0.70, 0.96, d) * dsmooth(0.96, 1.25, d);
            grad += (dBowl + dRim * 0.85) * (-rel / len) * (density / rad);
          }
        }
      }
    }
    return vec2(h, rim);
  }

  void main(){
    /* Two octaves for a speck, six for a body filling the screen. The ramp is
       deliberately steep at the bottom: almost every body on a zoomed-out
       chart is tiny, and that is the case worth making cheap. */
    gOct = clamp(2.0 + 26.0 * u_detail, 2.0, 6.0);

    float rr = dot(v_uv, v_uv);
    float r = sqrt(rr);
    float z = sqrt(max(0.0, 1.0 - rr));
    vec3  N = vec3(v_uv.x, v_uv.y, z);
    /* Leaning toward the viewer, so a world shows more day than night. Edge-on
       light put exactly half of every surface in the dark. */
    vec3  L = normalize(vec3(u_light, 0.34));

    /* ── hulls, from the atlas ─────────────────────────────────────────
       Everything a station or craft needs is in two texture reads. Craft are
       baked at 24 headings and the right frame is chosen on the CPU, so there
       is no rotation to do here — a sprite rotated in the shader would rotate
       its baked lighting with it, which is exactly the sticker problem the
       view-space normals exist to avoid. */
    if (u_kind > 5.5 && u_hull > 0.5) {
      /* v_uv.y runs DOWN the screen, and the baker writes its rows the same
         way, so the sprite maps straight across with no flip. */
      vec2 q = v_uv * 0.5 + 0.5;
      if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) discard;
      vec2 uv = u_cell.xy + q * u_cell.zw;

      /* Colour and coverage in one sheet; view-space normal, occlusion and
         emission in the other. Same lighting as the live mesh, less its shadows. */
      vec4 A = texture2D(u_alb, uv);
      float cov = A.a;
      if (cov <= 0.02) discard;
      vec4  Nt = texture2D(u_nrm, uv);
      vec3  n  = vec3(Nt.xy * 2.0 - 1.0, 0.0);
      n.z = sqrt(max(0.02, 1.0 - dot(n.xy, n.xy)));
      vec3  base = A.rgb * A.rgb;
      vec3  L    = normalize(vec3(u_light, 0.42));
      vec3  col  = hullLight(base * mix(vec3(1.0), u_tint * 1.25, 0.40), 0.55, 0.45,
                             normalize(n), L, Nt.b, 1.0);
      col = develop(col + base * Nt.a * 2.0) * u_lit;
      col += vec3(0.22, 0.74, 0.97) * u_sel * 0.10 * (1.0 - n.z);
      gl_FragColor = vec4(col * u_ghost, cov * u_ghost);
      return;
    }

    /* ── craft ─────────────────────────────────────────────────────────
       A machine named for something that is not a celestial body has no
       business being drawn as a world. These ride the same orbits as vessels,
       and unlike a station a craft POINTS WHERE IT IS GOING — the hull is
       rotated into the body's own velocity, which is most of what makes it
       read as a ship rather than a box. */
    if (u_kind > 6.5) {
      float ca = cos(u_angle), sa = sin(u_angle);
      vec2 p = vec2(v_uv.x * ca + v_uv.y * sa, -v_uv.x * sa + v_uv.y * ca);
      float d = 1e9, part = 0.0;

      if (u_craft < 0.5) {              /* tender — blunt working hull */
        ADDB(p - vec2( 0.05, 0.00), vec2(0.42, 0.17), 0.0)
        ADDB(p - vec2( 0.52, 0.00), vec2(0.14, 0.08), 0.0)
        ADDB(p - vec2(-0.34, 0.00), vec2(0.13, 0.22), 2.0)
        ADDB(p - vec2(-0.05, 0.31), vec2(0.26, 0.05), 1.0)
        ADDB(p - vec2(-0.05,-0.31), vec2(0.26, 0.05), 1.0)
        ADD(length(p - vec2(0.24, -0.27)) - 0.10, 3.0)
      } else if (u_craft < 1.5) {       /* courier — slender and quick */
        ADDB(p, vec2(0.54, 0.085), 0.0)
        ADDB(p - vec2( 0.64, 0.00), vec2(0.16, 0.042), 0.0)
        ADDB(p - vec2(-0.28, 0.17), vec2(0.24, 0.032), 1.0)
        ADDB(p - vec2(-0.28,-0.17), vec2(0.24, 0.032), 1.0)
        ADDB(p - vec2(-0.56, 0.00), vec2(0.10, 0.13), 2.0)
      } else {                          /* derelict — holed, canted, one spar */
        ADDB(p - vec2( 0.02, 0.00), vec2(0.36, 0.14), 0.0)
        ADDB(p - vec2(-0.40, 0.07), vec2(0.11, 0.09), 2.0)
        ADDB(p - vec2( 0.12, 0.28), vec2(0.30, 0.032), 1.0)
      }
      // same pixel-size antialiasing as the stations, and for the same reason:
      // minor craft hulls are ~3.8px at zoom 100
      float px  = 1.0 / max(u_radius, 1.0);
      float cov = 1.0 - smoothstep(-px, px, d);
      /* a hole punched clean through the derelict's hull */
      if (u_craft > 1.5)
        cov *= smoothstep(0.11 - px, 0.11 + px, length(p - vec2(0.15, -0.02)));
      if (cov <= 0.004) discard;

      float side = dot(vec2(ca, sa), u_light);
      float lit  = 0.30 + 0.70 * smoothstep(-0.65, 0.85, side);
      vec3  col  = u_tint * lit;
      if (part > 0.5 && part < 1.5) col *= 0.62;
      if (part > 1.5 && part < 2.5) col *= 0.78;
      if (part > 2.5)               col *= 1.14;
      col += vec3(0.80, 0.86, 0.95) * smoothstep(0.05, 0.0, abs(d)) * (0.20 + 0.40 * lit);
      col += vec3(0.22, 0.74, 0.97) * u_sel * 0.55;
      gl_FragColor = vec4(col * u_lit * u_ghost, cov);
      return;
    }

    /* ── stations ──────────────────────────────────────────────────────
       Off-the-shelf services keep their product names, so they render as
       structures, not bodies. Each compose shell gets its own ARCHETYPE, so
       the silhouette tells you what kind of thing it is before you read a
       label: relays at the edge, sensor booms for monitoring, radiator farms
       for AI, a docking ring for home/gateway services. Built from signed distance fields so
       the edges antialias and the hull can carry a rim highlight. */
    if (u_kind > 5.5) {
      vec2 p = v_uv;
      float d = 1e9, part = 0.0;
      float v1 = fract(u_seed * 0.0137), v2 = fract(u_seed * 0.0291);
      float a = u_arch;

      if (a < 0.5) {                       /* truss — the generic hull */
        ADDB(p, vec2(0.24, 0.34), 0.0)
        ADDB(p, vec2(0.44, 0.05), 2.0)
        ADDB(p - vec2( 0.66, 0.0), vec2(0.28, 0.11), 1.0)
        ADDB(p - vec2(-0.66, 0.0), vec2(0.28, 0.11), 1.0)
      } else if (a < 1.5) {                /* relay — mast and dish, the edge */
        ADDB(p, vec2(0.17, 0.22), 0.0)
        ADDB(p - vec2(0.0, 0.34), vec2(0.035, 0.34), 2.0)
        float dish = length((p - vec2(0.0, -0.52)) * vec2(1.0, 1.7)) - 0.30;
        float cut  = length((p - vec2(0.0, -0.62)) * vec2(1.0, 1.7)) - 0.30;
        ADD(max(dish, -cut), 3.0)
        ADDB(p - vec2(0.0, 0.16), vec2(0.40, 0.028), 2.0)
      } else if (a < 2.5) {                /* stack — ops modules on a spine */
        ADDB(p - vec2(0.0,-0.44), vec2(0.30, 0.16), 0.0)
        ADDB(p,                    vec2(0.24, 0.15), 0.0)
        ADDB(p - vec2(0.0, 0.42), vec2(0.18 + 0.06 * v1, 0.13), 0.0)
        ADDB(p, vec2(0.045, 0.70), 2.0)
        ADDB(p - vec2( 0.44, 0.0), vec2(0.16, 0.05), 1.0)
      } else if (a < 3.5) {                /* sensor — booms and instrument pods */
        ADDB(p, vec2(0.19, 0.19), 0.0)
        ADDB(p, vec2(0.86, 0.022), 2.0)
        ADDB(p, vec2(0.022, 0.62), 2.0)
        ADD(length(p - vec2( 0.84, 0.0)) - 0.10, 3.0)
        ADD(length(p - vec2(-0.84, 0.0)) - 0.08, 3.0)
        ADD(length(p - vec2( 0.0, -0.60)) - 0.09, 3.0)
      } else if (a < 4.5) {                /* hab — compact pressurised drum */
        ADD(length(max(abs(p * vec2(1.0, 1.55)) - vec2(0.24, 0.20), 0.0)) - 0.16, 0.0)
        ADDB(p - vec2( 0.54, 0.0), vec2(0.20, 0.07), 1.0)
        ADDB(p - vec2(-0.54, 0.0), vec2(0.20, 0.07), 1.0)
      } else if (a < 5.5) {                /* wing — big solar arrays, the apps */
        ADDB(p, vec2(0.15, 0.26), 0.0)
        ADDB(p, vec2(0.30, 0.035), 2.0)
        ADDB(p - vec2( 0.62, 0.0), vec2(0.34, 0.26 + 0.06 * v2), 1.0)
        ADDB(p - vec2(-0.62, 0.0), vec2(0.34, 0.26 + 0.06 * v2), 1.0)
      } else if (a < 6.5) {                /* radiator — heat rejection = compute */
        ADDB(p, vec2(0.16, 0.20), 0.0)
        ADDB(p, vec2(0.86, 0.018), 2.0)
        for (int i = 0; i < 4; i++) {
          float fy = (float(i) - 1.5) * 0.30;
          ADDB(p - vec2(0.0, fy), vec2(0.72, 0.045), 1.0)
        }
      } else {                             /* ring — rotating habitat / gateway wheel */
        float ring = abs(length(p) - 0.66) - 0.10;
        ADD(ring, 1.0)
        ADDB(p, vec2(0.19, 0.19), 0.0)
        ADDB(p, vec2(0.66, 0.030), 2.0)
        ADDB(p, vec2(0.030, 0.66), 2.0)
      }

      /* Antialias the silhouette against its OWN pixel size.

         A hard discard is fine on a 40px hull and is noise on a 2px one: the
         station first draws at ~1px radius, so as it orbits, sub-pixel motion
         flips each pixel in and out of the glyph and the whole thing crawls.
         u_radius is in device pixels and v_uv spans ±1 across it, so one pixel
         is exactly 1.0/u_radius in these units — no derivatives extension
         needed, and it is exact rather than estimated. */
      float px  = 1.0 / max(u_radius, 1.0);
      float cov = 1.0 - smoothstep(-px, px, d);
      if (cov <= 0.004) discard;

      vec2  n2   = p / max(length(p), 0.001);
      float side = dot(n2, u_light);
      float lit  = 0.24 + 0.76 * smoothstep(-0.60, 0.85, side);
      vec3  base = u_tint;
      if (part > 0.5 && part < 1.5) base *= 0.58;              // panels/fins darker
      if (part > 1.5 && part < 2.5) base *= 0.74;              // structure
      if (part > 2.5)               base *= 1.12;              // dishes and pods
      vec3 col = base * lit * u_lit;

      /* a bright edge picks the silhouette out against a lit planet */
      col += vec3(0.80, 0.86, 0.95) * smoothstep(0.045, 0.0, abs(d)) * (0.18 + 0.42 * lit);
      /* sun glint off a panel face */
      if (part > 0.5 && part < 1.5 && side > 0.45)
        col += vec3(0.95, 0.88, 0.70) * pow(side, 6.0) * 0.55;
      col += vec3(0.22, 0.74, 0.97) * u_sel * 0.55;
      col *= u_ghost;
      gl_FragColor = vec4(col, cov);
      return;
    }

    /* Everything below is drawn as a DISC, so the unit circle is its silhouette
       and clipping to it is what gives the shape its edge. Stations and craft
       returned above precisely because that is not true of them: their edge is
       the SDF's, and cutting it to this circle was shaving the antialias band
       off the smallest glyphs — 13% of a truss and 17% of a wing at the 2.5px
       station floor, on the outermost pixels, which is where a soft edge has to
       be soft. Kept low in the function rather than deleted: a world with no
       clip is a square. */
    /* ── the air OUTSIDE the body ──────────────────────────────────────
       An atmosphere does not stop at the silhouette; that is the one place you
       are guaranteed to be looking through the most of it. This used to be a
       thin rim drawn INSIDE the disc — pow(1-z, 3.2) is a hairline, which is
       why six bodies were carrying atmo 1.0 and none of them looked like it.
       The quad already has room (the vertex shader grows it by u_atmo), so the
       shell is drawn out here where it belongs, brightest where the sunlight
       is coming towards you through it. */
    float shell = 0.17 * u_atmo;
    if (rr > 1.0) {
      if (u_atmo < 0.02 || r > 1.0 + shell) discard;
      float t    = (r - 1.0) / max(shell, 1e-4);
      float dens = exp(-t * 2.6) * (1.0 - t);       // falls off, and ends clean
      vec2  outw = v_uv / r;
      float side = dot(outw, normalize(u_light));
      // forward scattering: the limb you are looking through toward the sun
      /* Steeply asymmetric on purpose. Air is only bright where it is being lit
         THROUGH, so the halo belongs on the sunward limb and should all but
         vanish round the night side — a ring of even brightness reads as a glow
         effect stuck on the body rather than as atmosphere. */
      float fwd  = 0.04 + 0.96 * pow(smoothstep(-0.55, 0.95, side), 1.7);
      vec3  sky  = mix(vec3(0.42, 0.60, 0.95), u_tint, 0.60);
      vec3  warm = vec3(1.00, 0.62, 0.36);
      // and it reddens where the light is grazing, which is what a sunset is
      sky = mix(sky, warm, smoothstep(0.55, -0.1, side) * 0.55);
      gl_FragColor = vec4(sky * fwd * u_lit * u_ghost,
                          dens * fwd * u_atmo * 0.62 * u_ghost * u_focusAlpha);
      return;
    }

    /* reserved / unallocated — dashed outline, no body */
    if (u_kind > 4.5) {
      float ring = smoothstep(0.80, 0.96, r) * (1.0 - smoothstep(0.96, 1.0, r));
      float ang  = atan(v_uv.y, v_uv.x);
      float dash = step(0.42, fract(ang * 2.8));
      float a = ring * dash * (0.42 + u_sel * 0.5) * u_ghost;
      if (a < 0.01) discard;
      gl_FragColor = vec4(u_tint, a);
      return;
    }

    /* stars — emissive, no terminator */
    if (u_kind < 0.5) {
      if (u_map > 0.5) {
        /* A photosphere: granulation from the map, darkened toward the limb as
           a ball of gas is, with the corona outside it. It never takes light,
           and never shows a terminator. */
        const float DISC = 0.66;
        float q = r / DISC;
        float corona = pow(clamp((1.0 - r) / (1.0 - DISC), 0.0, 1.0), 2.4);
        vec3  halo = mix(u_tint, vec3(1.0, 0.93, 0.80), corona);
        float edge = 1.0 - smoothstep(0.985, 1.0 + 1.5 / max(u_radius, 1.0), q);
        float mu = sqrt(max(0.0, 1.0 - q * q));
        vec3  d  = u_body * vec3(v_uv / DISC, mu);
        vec2  uv = vec2(atan(d.x, d.z) / 6.2831853 + 0.5,
                        0.5 - asin(clamp(d.y, -1.0, 1.0)) / 3.1415927);
        vec3  g  = globe(u_mapTex, uv).rgb;
        // two decks sliding past each other, so the surface churns in place
        g = mix(g, globe(u_mapTex, uv + vec2(0.37 + u_cloud * 3.0, 0.0)).rgb, 0.5);
        float heat = dot(g, vec3(0.45, 0.40, 0.15));
        vec3  sun  = mix(vec3(0.98, 0.55, 0.18), vec3(1.0, 0.93, 0.74), heat);
        sun = mix(vec3(0.93, 0.42, 0.10), sun, 0.25 + 0.75 * mu) * (0.80 + 0.28 * mu);
        gl_FragColor = vec4(mix(halo, sun, edge),
                            max(edge, corona * 0.55) * u_focusAlpha);
        return;
      }
      float core = smoothstep(1.0, 0.0, r);
      vec3  c = mix(u_tint, vec3(1.0), pow(core, 2.6));
      gl_FragColor = vec4(c, min(1.0, pow(core, 1.35) * 1.7) * u_focusAlpha);
      return;
    }

    /* The surface point as a direction in the body's own frame. Everything
       below, painted or photographed, is addressed through this, so a tilted
       pole tilts the bands, the craters and the coastlines together. */
    vec3  dir = u_body * N;
    float lon = atan(dir.x, dir.z);
    float lat = asin(clamp(dir.y, -1.0, 1.0));
    float sd  = u_seed;
    vec3  surf;
    float rough = 1.0;      // how hard the terminator falls
    float gloss = 0.0;      // specular strength
    float cityl = 0.0;      // lights on the night side, terra's map only

    /* Surface relief, in body space, accumulated by whichever branch runs. It
       becomes a normal at the end — that is the whole point of computing a
       height field at all. */
    vec3  relief = vec3(0.0);
    float bump   = 0.0;     // how much of it to believe, per surface type

    /* How much of a crater is PAINTED rather than lit. The albedo terms below
       were written when nothing else could suggest depth, so they had to carry
       the whole illusion — a dark bowl and a bright rim, drawn on. Now the
       normal does that work, and running both at full strength counts the
       depth twice: the shading darkens the far wall and the albedo darkens it
       again, which is what made the field shout. Held low and left in, because
       a little painted contrast is real — crater floors and fresh ejecta do
       differ in albedo, they just do not differ THAT much. */
    const float PAINT = 0.42;

    /* Terrain between the craters. Craters are the loud feature but they cover
       a fraction of a surface; everything around them was a single broad fbm on
       albedo with no relief, which lights as one flat tone and is what made the
       bodies read as painted balls once the craters stopped shouting. Two or
       three octaves of relief, gradient included, so the whole surface takes
       the light and not just the holes in it. */
    float tOct = clamp(1.0 + 22.0 * u_detail, 1.0, 3.0);
    vec4  terr = vec4(0.0);
    if (u_kind > 0.5 && u_kind < 1.5) {
      terr = vec4(0.0);                       // gas giants get theirs from bands
    } else if (u_kind < 4.5 && u_map < 0.5) {
      terr = terrain3(dir, 3.4, sd, tOct);
    }
    float tval = terr.x;                      // 0..1-ish, for albedo

    if (u_map > 0.5) {
      vec2 uv = vec2(lon / 6.2831853 + 0.5, 0.5 - lat / 3.1415927);
      surf = globe(u_mapTex, uv).rgb;
      rough = u_kind < 1.5 ? 0.55 : 1.0;
      if (u_kind < 1.5) surf *= 0.84;        // published near white; leave headroom

      /* Relief. The map is a photograph, so its brightness already carries the
         terrain; reading its slope as a height makes that terrain answer THIS
         chart's sun instead of the one it was photographed under. */
      vec3 east  = normalize(vec3(dir.z, 0.0, -dir.x) + vec3(1e-5, 0.0, 0.0));
      vec3 north = cross(dir, east);
      if (u_bump > 0.0) {
        const vec3 LUM = vec3(0.30, 0.59, 0.11);
        vec2 e = vec2(1.0 / 1024.0, 1.0 / 512.0);
        float here = dot(surf, LUM);
        float de = dot(globe(u_mapTex, uv + vec2(e.x, 0.0)).rgb, LUM) - here;
        float dn = dot(globe(u_mapTex, uv - vec2(0.0, e.y)).rgb, LUM) - here;
        relief = (east * de + north * dn) * 90.0;
        bump = u_bump;
      }

      /* Past the map's own resolution, carry on with invented detail finer than
         anything it holds: grit on rock, filaments along a gas giant's bands. */
      float near = smoothstep(0.18, 0.75, u_detail);
      if (near > 0.0) {
        if (u_kind < 1.5) {
          surf *= 1.0 + near * 0.16 * (fbm(vec2(lon * 9.0 + sd, lat * 95.0)) - 0.5);
        } else if (u_bump > 0.0) {
          /* Low over a world, with a station framed, one texel of the map covers
             a patch of screen. Its slope is then only the shape of the filter, so
             let it go and shade ground finer than the map instead: the same grit
             at a higher pitch, and dimmed, because it is the backdrop now. */
          float low = smoothstep(4.0, 16.0, u_radius * 6.2831853 / 2048.0);
          vec4 grit = terrain3(dir, low > 0.5 ? 330.0 : 46.0, sd, 2.0);
          float seen = low > 0.5 ? smoothstep(0.5, 1.0, low) : near * (1.0 - smoothstep(0.0, 0.5, low));
          surf  *= 1.0 + seen * 0.20 * (grit.x - 0.5);
          surf  *= 1.0 - 0.62 * low;
          relief = relief * (1.0 - 0.9 * low) + grit.yzw * seen * (low > 0.5 ? 0.065 : 0.55);
        }
      }
      terr = vec4(0.0);

      if (u_aux > 0.5) {
        vec3  aux   = globe(u_mapAux, uv).rgb;
        float cloud = globe(u_mapAux, uv + vec2(u_cloud, 0.0)).g;
        cloud = smoothstep(0.10, 0.85, cloud);
        // the day map's sea is a poster blue; from orbit it is nearly black
        surf  = mix(surf, surf * vec3(0.42, 0.46, 0.50), aux.b);
        surf  = mix(surf, vec3(0.95, 0.96, 0.98), cloud * 0.88);
        gloss = aux.b * (1.0 - cloud) * 0.60;
        bump *= (1.0 - aux.b) * (1.0 - cloud);
        cityl = aux.r * (1.0 - cloud * 0.75);
      }
      if (u_style > 1.5 && u_style < 2.5) gloss = 0.16;       // ice
    } else if (u_kind < 1.5) {
      /* ── gas giant ── bands from latitude, curdled by domain warping, with
         vortex chains riding the shear lines rather than one stamped oval */
      /* What makes a gas giant read is SHEAR, not stripes. Neighbouring bands
         run in opposite directions at different speeds, and the turbulence
         between them is dragged out into filaments parallel to the equator —
         so the noise has to be advected along longitude by an amount that
         varies with latitude. This was a plain sine in latitude with a gentle
         warp, which is why it came out as a soft cream wash.

         Bands are also not evenly spaced. Their edges come from a warped
         latitude coordinate, so belts and zones differ in width the way real
         ones do, and the boundaries wander instead of ruling straight lines. */
      float latw = lat + 0.10 * fbm(vec2(lon * 0.7 + sd, lat * 1.6));
      float jet  = sin(latw * 8.5);                 // alternating band direction
      float shear = 2.4 * jet * (1.0 - 0.45 * abs(sin(lat)));

      // turbulence, smeared along the band it belongs to
      vec2  q = vec2(lon * 1.25 + sd + shear, latw * 7.0);
      float turb = fbm(warp(q, 0.85));
      float band = sin(latw * 8.5 + turb * 2.8);

      /* Belts dark, zones bright, and a wider spread than before — the old
         range spanned barely a third of the tint and read as one colour. */
      float v = 0.5 + 0.34 * band + 0.16 * (turb - 0.5);
      surf = mix(u_tint * 0.44, u_tint * 1.38, clamp(v, 0.0, 1.0));

      // fine filaments, stretched hard in longitude and only along the flow
      float fil = fbm(vec2(lon * 5.5 + shear * 1.6, latw * 22.0));
      surf *= 0.93 + 0.14 * fil;

      /* Vortices ride the band BOUNDARIES, where the shear is greatest, rather
         than being sprinkled anywhere. Elongated in longitude, as they are when
         the flow is stretching them. */
      float edge = 1.0 - abs(jet);                  // 1 at a band boundary
      float ov = fbm(vec2(lon * 2.6 - sd * 0.3, latw * 9.0) + 4.0);
      float storms = smoothstep(0.60, 0.84, ov) * smoothstep(0.35, 0.85, edge);
      surf = mix(surf, u_tint * 1.34, storms * 0.42);

      /* The Great Red Spot belongs to JUPITER. It was drawn on every gas giant,
         which put a salmon oval on Neptune — so it is behind a surface style
         now, the same mechanism that tells a rock from an ice moon. An oval
         with a bright collar and an internal swirl; a stamped ellipse reads as
         a decal. */
      if (u_style > 5.5) {
        vec2  sp = vec2(lon - 0.85, (lat + 0.30) * 2.4);
        float sd2 = length(vec2(sp.x * 0.62, sp.y));
        float swirl = fbm(vec2(atan(sp.y, sp.x * 0.62) * 1.9 + sd2 * 5.0, sd2 * 6.0));
        vec3  spot  = mix(vec3(0.70, 0.30, 0.20), vec3(0.85, 0.48, 0.30), swirl);
        surf = mix(surf, spot, smoothstep(0.42, 0.08, sd2) * 0.86);
        surf = mix(surf, u_tint * 1.30, smoothstep(0.52, 0.40, sd2) * 0.30);
      }

      /* Cloud tops get a little form. Not terrain — there is no ground — but
         the band structure does have depth, and lighting it stops the giants
         reading as flat next to the rocks. */
      relief = vec3(band * 0.55 + fil * 0.30, turb - 0.5, jet * 0.35);
      bump   = 0.5;
      rough  = 0.55;
    } else if (u_style > 1.5 && u_style < 2.5) {
      /* ── icy (Europa) ── high albedo, long curved lineae, chaos terrain ── */
      vec2 w = warp(vec2(lon * 1.5 + sd, lat * 2.0), 0.85);
      float base = 0.86 + 0.14 * fbm(w * 2.0);
      float lineae = smoothstep(0.72, 0.98, ridged(w * 2.6));
      float chaos  = smoothstep(0.66, 0.90, fbm(vec2(lon * 4.0 + sd, lat * 5.0)));
      surf = u_tint * base;
      surf = mix(surf, vec3(0.52, 0.31, 0.24), lineae * 0.55);
      surf = mix(surf, u_tint * 0.78, chaos * 0.30);
      gloss = 0.55; rough = 0.8;
    } else if (u_style > 2.5 && u_style < 3.5) {
      /* ── sulfur / volcanic (Io) ── paterae, lava floors, sulfur plains ── */
      vec2 w = warp(vec2(lon * 1.3 + sd, lat * 1.9), 0.5);
      float plains = fbm(w * 2.2);
      surf = mix(vec3(0.86, 0.72, 0.30), vec3(0.96, 0.90, 0.62), plains);
      vec3 cg; vec2 cr = craters3(dir, 5.0, sd, cg);
      relief += cg; bump = 0.5;      // paterae are shallow floors, not deep pits
      float patera = smoothstep(0.15, 0.55, -cr.x);
      surf = mix(surf, vec3(0.22, 0.12, 0.09), patera * 0.85);
      surf = mix(surf, vec3(0.95, 0.44, 0.12), smoothstep(0.45, 0.9, cr.y) * 0.5);
      float sulfur = smoothstep(0.55, 0.85, fbm(vec2(lon * 3.4, lat * 4.2) + 7.0));
      surf = mix(surf, vec3(0.90, 0.30, 0.22), sulfur * 0.22);
      rough = 1.1;
    } else if (u_style > 6.5) {
      /* ── veiled (Venus, Titan) ── a surface you cannot see.

         Both were regolith with atmo 1.0, which drew them as cratered rocks
         wearing a rim light. Venus has never been seen in visible light: it is
         under an opaque sulfuric acid deck, and its own entry in the roster says
         460 °C under 92 atmospheres. Titan is the only moon with a thick
         atmosphere and is a smooth orange haze ball. What you see IS the cloud
         deck, so the deck is the surface style — atmo stays what it should be,
         the depth of air around a body, not a switch for hiding it. */
      vec2 w = warp(vec2(lon * 1.05 + sd, lat * 2.1), 0.75);
      float deck  = fbm(w * 1.5);
      float swirl = sin(lat * 4.5 + deck * 3.2) * 0.5 + 0.5;
      surf = mix(u_tint * 0.84, u_tint * 1.12, deck * 0.55 + swirl * 0.45);
      // faint upper-level streaks, stretched the way a super-rotating deck is
      surf *= 0.97 + 0.06 * fbm(vec2(lon * 3.2 + sd, lat * 9.0));
      rough = 0.30;          // thick air scatters the terminator very soft
      bump  = 0.0;
      terr.yzw = vec3(0.0);  // no ground to light
    } else if (u_style > 4.5 && u_style < 5.5) {
      /* ── terran (Terra) ── the one body in the chart you are already on.
         It was regolith with an atmosphere bolted on, which drew the machine
         everything is run from as a cratered rock wearing a blue haze. A world
         with oceans is not a rock with a filter: what makes it read is the
         SPLIT — a sea level that sorts one continuous height field into water
         and land, so coastlines are a consequence of the terrain rather than a
         pattern, and the two sides answer light completely differently. */
      float land = terr.x * 1.35 + 0.5 * fbm(warp(vec2(lon * 0.9 + sd, lat * 1.4), 0.7));
      /* Sea level is placed to leave roughly seven tenths of the surface under
         water, which is the single number that decides whether this reads as
         Earth or as a swamp planet with lakes. */
      float sea  = smoothstep(0.88, 0.97, land);          // 0 water · 1 land
      /* Depth reads through clear water on the shelf and darkens off it. */
      vec3 ocean = mix(vec3(0.020, 0.058, 0.16), vec3(0.06, 0.24, 0.38),
                       smoothstep(0.62, 0.90, land));
      /* Green where it is wet and low, arid ochre in the continental interiors. */
      float arid = smoothstep(0.30, 0.85, fbm(vec2(lon * 2.1 + 12.0, lat * 2.6)));
      vec3 ground = mix(vec3(0.16, 0.28, 0.14), vec3(0.42, 0.35, 0.20), arid);
      ground = mix(ground, vec3(0.30, 0.34, 0.22), smoothstep(0.70, 0.95, land));
      /* Ice caps by latitude, ragged at their edge so they are not two discs. */
      float ice = smoothstep(0.80, 0.99, abs(sin(lat)) + 0.10 * fbm(vec2(lon * 4.0, lat * 3.0)));
      surf = mix(ocean, ground, sea);
      surf = mix(surf, vec3(0.90, 0.93, 0.96), ice);
      /* Weather sits ABOVE the surface, so it ignores the coastline entirely —
         that independence is most of what makes a planet look alive. */
      float cloud = smoothstep(0.52, 0.78, fbm(warp(vec2(lon * 1.7 - sd * 0.4, lat * 2.3), 1.1) * 1.6));
      surf = mix(surf, vec3(0.94, 0.95, 0.97), cloud * 0.72);
      /* Only the sea is glossy, and only where it is not clouded over. */
      gloss = (1.0 - sea) * (1.0 - cloud) * 0.85;
      rough = 0.9;
      // land takes the relief; water is flat and cloud hides what is under it
      bump = sea * (1.0 - cloud) * 0.9;
      terr.yzw *= sea * (1.0 - cloud);
    } else if (u_style > 3.5 && u_style < 4.5) {
      /* ── grooved (Ganymede) ── dark ancient terrain cut by bright sulci ── */
      float dark = smoothstep(0.42, 0.58, fbm(warp(vec2(lon * 1.2 + sd, lat * 1.7), 0.6) * 1.8));
      surf = mix(u_tint * 0.55, u_tint * 1.05, dark);
      float sulci = smoothstep(0.60, 0.92, ridged(vec2(lon * 5.5 + sd, lat * 2.2)));
      surf = mix(surf, u_tint * 1.28, sulci * 0.55 * dark);
      vec3 cg; vec2 cr = craters3(dir, 7.0, sd + 3.0, cg);
      relief += cg; bump = 0.75;
      surf *= 1.0 + cr.x * 0.30 * PAINT;
      surf = mix(surf, vec3(0.92, 0.94, 0.97), smoothstep(0.5, 1.0, cr.y) * 0.30 * PAINT);
    } else if (u_style > 0.5 && u_style < 1.5) {
      /* ── heavily cratered (Callisto, Mercury, Charon) ── the oldest surfaces
         in the system: saturated with impacts, plus bright ejecta rays ── */
      float base = 0.55 + 0.45 * fbm(vec2(lon * 2.2 + sd, lat * 3.0));
      surf = u_tint * base;
      float cv = fract(sd * 0.0211);
      vec3 g1; vec2 c1 = craters3(dir, 4.5 + 3.0 * cv, sd, g1);
      // the fine crater pass is a second jittered search — it only earns its
      // cost once the body is big enough to resolve the small craters
      vec3 g2 = vec3(0.0); vec2 c2 = vec2(0.0);
      if (u_detail > 0.05) c2 = craters3(dir, 11.0 + 7.0 * cv, sd + 11.0, g2);
      relief += g1 * 0.7 + g2 * 0.45; bump = 1.0;
      surf *= 1.0 + (c1.x * 0.7 + c2.x * 0.45) * 0.55 * PAINT;
      surf = mix(surf, u_tint * 1.45, smoothstep(0.55, 1.0, max(c1.y, c2.y)) * 0.45 * PAINT);
      // highland/lowland tone follows the terrain, so albedo and relief agree
      surf *= 0.86 + 0.30 * tval;
      rough = 1.25;
    } else {
      /* ── regolith (small bodies, asteroids) ──
         Every parameter is derived from the seed, so two asteroids are not the
         same asteroid in a different colour — which is precisely what the
         previous single recipe produced across seven bodies. */
      float v1 = fract(sd * 0.0137), v2 = fract(sd * 0.0291), v3 = fract(sd * 0.0473);
      float dens  = 5.0 + 9.0 * v1;          // sparse, pitted plains … saturated
      float relf  = 0.25 + 0.45 * v2;        // shallow dust … sharp topography
      float mott  = 1.1  + 2.6 * v3;         // broad albedo patches … fine speckle
      vec2 w = warp(vec2(lon * (1.6 + 2.0 * v2) + sd, lat * (2.4 + 1.6 * v1)), 0.3 + 0.5 * v3);
      float n = fbm(w * mott);
      surf = mix(u_tint * (0.42 + 0.18 * v3), u_tint * (1.10 + 0.20 * v1), n);
      vec3 cg; vec2 cr = craters3(dir, dens, sd + 5.0, cg);
      relief += cg * relf; bump = 0.55 + 0.75 * v2;
      surf *= 1.0 + cr.x * relf * PAINT;
      surf = mix(surf, u_tint * 1.28, smoothstep(0.6, 1.0, cr.y) * (0.20 + 0.25 * v2) * PAINT);
      surf *= 0.90 + 0.20 * fbm(vec2(lon * (6.0 + 6.0 * v1), lat * (7.0 + 5.0 * v3)));
      surf *= 0.86 + 0.30 * tval;
      rough = 1.0 + 0.35 * v2;
    }

    /* ── relief becomes a normal ──────────────────────────────────────
       Until this existed the height field only ever multiplied albedo, so a
       crater was a dark disc with a bright ring painted on it — identical
       whether it sat in full sun or on the terminator, which is exactly what
       made them read as stickers and made a spinning body read as a sliding
       texture. Tilting the normal gives every pit a lit wall and a shadowed
       one, and the sense of a solid comes free from the lighting already here.

       The gradient arrives in body space, so it is turned back into view space
       before use, and its radial component is projected out — only the part
       along the surface can tilt a normal. */
    vec3 total = relief * bump + terr.yzw * 0.62;
    if (dot(total, total) > 0.0) {
      vec3 gv = total * u_body;      // a rotation, so this is its inverse
      gv -= N * dot(gv, N);
      /* Fade the perturbation out at the limb. There the true normal is nearly
         edge-on and a tilt of any size flips it through the silhouette, which
         sparkles under the sub-pixel drift. */
      N = normalize(N - gv * 0.055 * smoothstep(0.0, 0.35, z));
    }

    /* ── one warm sun. The terminator is the whole design. ── */
    /* Keep the UNCLAMPED cosine as well. Anything that wants to know how far
       past the terminator a pixel is cannot use the clamped one: it pins the
       entire night side to exactly zero, so a band centred on zero covers a
       whole hemisphere rather than a line. */
    float ndl  = dot(N, L);
    float diff = max(ndl, 0.0);
    float term = smoothstep(0.0, 0.30 * rough, diff);

    /* A ring's shadow. Walk from the surface toward the sun; if that crosses
       the ring plane between the ring's edges, the ring's own opacity there is
       how much sun is lost, so the gaps show up as bright lines. */
    if (u_ring.y > 0.0) {
      vec3  pole = vec3(0.0, 1.0, 0.0) * u_body;
      vec3  flat_ = normalize(vec3(v_uv, z));
      float k = -dot(flat_, pole) / dot(L, pole);
      float q = (length(flat_ + L * k) - u_ring.x) / (u_ring.y - u_ring.x);
      if (k > 0.0 && q > 0.0 && q < 1.0)
        term *= 1.0 - 0.80 * texture2D(u_ringTex, vec2(q, 0.5)).a;
    }

    /* AMBIENT MUST NOT CARRY PAINTED RELIEF.
       Much of what is in surf is not albedo at all — the crater passes above
       write their shading into it (that is what PAINT means), because a bowl
       reads better with its own light baked in than with normals alone. That
       is fine where there IS light. Multiplying the whole of it by a flat
       ambient carried every one of those fake highlights onto the night side,
       so Mercury's dark half came out covered in brightly lit crater rims —
       lighting that no longer had a source.
       So the unlit term uses the body's own base colour instead, keeping only
       a trace of the surface variation. A night side should be a silhouette
       with a hint of texture, not a dimmer copy of the day. */
    vec3  night = mix(surf, u_tint * 0.85, 0.72);
    vec3  col   = surf * term * 1.04 + night * 0.10;

    /* Cities, on the side that needs them. They go through u_lit with the rest
       of the body further down: when a host is dark, so are its cities. */
    col += vec3(1.00, 0.76, 0.42) * cityl * (1.0 - smoothstep(-0.10, 0.12, ndl)) * 1.25;

    /* specular — only ice and open water get a highlight */
    if (gloss > 0.0) {
      vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
      col += vec3(0.85, 0.93, 1.0) * pow(max(dot(N, H), 0.0), 42.0) * gloss * term;
    }

    /* atmosphere — scattering brightens the limb, far more on the lit side.
       Airless bodies get none, and that absence is most of what separates a
       rock from a world. */
    if (u_atmo > 0.001) {
      /* Airmass: looking at the limb you are looking through far more air than
         at the centre of the disc. The old exponent of 3.2 crushed that into a
         hairline at the very edge; 1.7 lets the haze reach into the disc the
         way it actually does, and the ground fades into it near the edge. */
      float air  = pow(1.0 - z, 1.7);
      // a gas giant's haze is its own cloud, not blue sky
      vec3  sky  = mix(vec3(0.42, 0.60, 0.95), u_tint, u_kind < 1.5 ? 0.88 : 0.30);
      vec3  warm = vec3(1.00, 0.68, 0.40);   // gold, not rust

      /* Sunset. Light reaching the terminator has taken the longest path
         through the atmosphere, so it arrives red — the band of warm colour
         along the day/night line is the single cue that most says "this world
         has air" rather than "this rock has a rim light". */
      /* A band, and only where you are looking THROUGH the air.
         Reddening the surface all along the terminator drew a rust stripe
         straight down the middle of Terra — the exact Martian streak this was
         supposed to have stopped doing. The physics says why: sunlight
         reddens because of the distance it travels through atmosphere, and
         looking down at the terminator from above you are barely looking
         through any. The long path is at the LIMB, which is why in every
         photograph from orbit the sunset is a thin gold arc around the edge
         of the disc and never a band across its face.
         So the same band, multiplied by airmass. */
      float graze = smoothstep(0.26, 0.0, ndl) * smoothstep(-0.12, 0.02, ndl);
      col = mix(col, col * 0.70 + warm * 0.30, graze * air * u_atmo * 0.95);

      col += sky * air * u_atmo * (0.20 + 0.80 * term) * 1.35;
      // haze thickens toward the limb until the surface is no longer readable
      col = mix(col, sky * (0.28 + 0.72 * term), air * u_atmo * 0.42);
    }

    col *= mix(0.70, 1.0, z);      /* limb darkening */
    col *= u_lit * u_ghost;

    if (u_sel > 0.01) {
      float rim = smoothstep(0.86, 1.0, r);
      /* Loud on a speck, gone on a framed world: by then the reticle marks it,
         and a wide cyan rim only hides the thing you asked to look at. */
      col += vec3(0.22, 0.74, 0.97) * rim * u_sel * 0.85
             * (1.0 - smoothstep(0.03, 0.16, u_detail));
    }

    gl_FragColor = vec4(col, smoothstep(1.0, 0.982, r) * u_focusAlpha);
  }`;

/* ─────────────────────────────────────────────────────────────────────────
   THE RINGS — a flat annulus in the planet's equatorial plane.

   Drawn twice, the far half before its planet and the near half after, which
   is the whole of the occlusion. Colour and opacity come from a strip read
   along the radius, so a photographed ring and one described as a few bands in
   fleet.js are the same thing by the time they get here.
   ───────────────────────────────────────────────────────────────────────── */

const RING_VS = `
  attribute vec2 a_quad;
  uniform vec2  u_center, u_res, u_ring;
  uniform float u_radius;
  varying vec2  v_uv;
  void main(){
    v_uv = a_quad * u_ring.y;
    vec2 c = ((u_center + v_uv * u_radius) / u_res) * 2.0 - 1.0;
    gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
  }`;

const RING_FS = `
  precision highp float;
  varying vec2  v_uv;
  uniform vec2  u_ring, u_light;
  uniform vec3  u_pole;       // ring normal in view space
  uniform float u_half;       // +1 near half, -1 far half
  uniform float u_lit, u_alpha;
  uniform sampler2D u_ringTex;

  void main(){
    /* Orthographic, so the depth of the ring plane under this pixel is one
       division. The sign of that depth is which half we are on. */
    float z = -dot(v_uv, u_pole.xy) / u_pole.z;
    if (z * u_half < 0.0) discard;
    vec3  X = vec3(v_uv, z);
    float q = (length(X) - u_ring.x) / (u_ring.y - u_ring.x);
    if (q < 0.0 || q > 1.0) discard;
    vec4 c = texture2D(u_ringTex, vec2(q, 0.5));

    /* The planet's shadow is a cylinder behind it, with a slightly soft edge. */
    vec3  L = normalize(vec3(u_light, 0.34));
    float along = dot(X, L);
    float shade = along < 0.0 ? smoothstep(0.96, 1.03, length(X - L * along)) : 1.0;

    gl_FragColor = vec4(c.rgb * (0.05 + 0.95 * shade) * u_lit, c.a * u_alpha);
  }`;
