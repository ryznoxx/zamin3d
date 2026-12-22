// GLSL. One surface source, cut to size for every kind of surface: a wall never carries the code of a leaf or of a neighbour's windows,
// and only what really has holes may use discard, so the card can skip hidden pixels before shading them.
const COMMON = `
const float PI = 3.14159265;
const uint F_ART = 1u, F_EMIS = 2u, F_METAL = 4u, F_GLOSS = 8u, F_LEAF = 16u, F_SWAY = 32u, F_CUT = 64u, F_LIVE = 128u;
vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
float hash1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); } // even noise: any 3 x 3 pixels average out
`;
const SWAY = `
uniform highp float uTime;
vec3 sway(vec3 p, uint f, vec2 l) { if ((f & F_SWAY) == 0u) return p; float k = p.y > 7.0 && (f & F_LEAF) == 0u ? l.x * l.x : clamp(p.y * .16, 0., 1.); float a = uTime * 1.1 + p.x * .35 + p.z * .28; vec3 d = vec3(sin(a) + .5 * sin(a * 2.7 + 1.3), .35 * sin(a * 1.7 + p.x), cos(a * .9) + .4 * sin(a * 3.1)); return p + d * k * ((f & F_LEAF) == 0u ? .09 : .045); }
`;
// ---- sky: haze, sun, clouds, stars, and the Chimgan ridge on clear days
export const SKY = `
uniform vec3 uSunDir, uSunCol, uSkyTop, uSkyHor, uSkyAnti; uniform vec4 uSkyP; // night, cloud, sun disc, time
uniform sampler2D uNoise;
float fbm(vec2 p) { return texture(uNoise, p).r * .5 + texture(uNoise, p * 2.03 + .17).r * .25 + texture(uNoise, p * 4.11 + .53).r * .14 + texture(uNoise, p * 8.3 + .7).r * .08; }
vec3 skyBase(vec3 d) { float y = max(d.y, 0.), s = max(dot(d, uSunDir), 0.), h = exp(-y * 4.6); vec3 c = mix(uSkyTop, mix(uSkyAnti, uSkyHor, pow(.5 + .5 * dot(normalize(d.xz + 1e-4), normalize(uSunDir.xz + 1e-4)), 1.4)), h); c += uSunCol * (.055 * pow(s, 6.) + .10 * pow(s, 60.)) * (1. - uSkyP.x); return c; }
vec3 skyFull(vec3 d) {
  vec3 c = skyBase(d); float y = d.y;
  if (y > .0) {
    if (uSkyP.x > .01) { vec3 q = d * 210.; vec3 i = floor(q); float h = hash1(i.xy + i.z * 17.3); vec3 f = fract(q) - .5; c += vec3(.9, .95, 1.) * uSkyP.x * step(.9965, h) * smoothstep(.45, .0, length(f)) * .9 * smoothstep(.02, .25, y); }
    vec2 p = d.xz / (y + .14) * .052 + vec2(uSkyP.w * .00035, uSkyP.w * .0002); float n = fbm(p) + .35 * (texture(uNoise, p * .37 + .4).r - .5), cl = smoothstep(.56 - uSkyP.y * .16, .84 - uSkyP.y * .12, n) * smoothstep(.015, .16, y);
    float lit = clamp(.62 + (fbm(p + uSunDir.xz * .012) - n) * -2.6, .25, 1.15); vec3 cc = (uSkyTop * .45 + uSkyHor * .5) * .9 + uSunCol * .21 * lit; c = mix(c, cc, cl * .82);
    float s = dot(d, uSunDir); c += uSunCol * uSkyP.z * (smoothstep(.99985, .99995, s) * 9. + .9 * pow(max(s, 0.), 900.)) * (1. - cl * .9);
  }
  float az = atan(d.z, d.x); float rid = (.016 + .03 * texture(uNoise, vec2(az * .19, .31)).r + .013 * texture(uNoise, vec2(az * .9, .77)).r) * smoothstep(1.25, .35, abs(az - .22)); float m = smoothstep(.0016, -.0016, y - rid) * step(-.02, y) * smoothstep(1.2, .6, abs(az - .22));
  vec3 rock = mix(uSkyHor * .8 + uSkyTop * .12, vec3(dot(uSunCol, vec3(.3))) * .5 + uSkyHor * .45, smoothstep(.022, .05, y) * .7); c = mix(c, rock, m * .5);
  if (y < 0.) c = mix(c, uSkyHor * .55, smoothstep(0., -.08, y));
  return c;
}
`;
const POS = `layout(location=0) in vec3 aPos; layout(location=3) in uvec4 aMat; layout(location=5) in vec2 aLm; uniform highp mat4 uVP; uniform mat4 uModel; invariant gl_Position;`;
export const VS = `#version 300 es
precision highp float; precision highp int; ${POS}
layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aUv; layout(location=4) in vec4 aTint;
uniform ivec3 uVL; // vertex-light: on, first index, rows of the first set
uniform sampler2D uVLT; uniform vec2 uLmScale; uniform vec4 uClip; uniform highp vec4 uLight; uniform highp vec3 uLedCol, uSkyCol;
out vec3 vW; out mediump vec3 vN; out mediump vec4 vE; out vec2 vUv, vLm; flat out uvec4 vMat; flat out mediump vec4 vTint; out float vClip;
${COMMON}${SWAY}
void main() {
  vec4 w = uModel * vec4(aPos, 1.); w.xyz = sway(w.xyz, aMat.y, aLm); vW = w.xyz; vN = mat3(uModel) * aNrm; vUv = aUv; vMat = aMat; vTint = vec4(lin(aTint.rgb), aTint.a * 255. / 16.); vLm = aLm; vE = vec4(0.);
  if (uVL.x > 0) { int i = uVL.y + gl_VertexID; ivec2 q = ivec2(i & 2047, i >> 11); vec3 a = texelFetch(uVLT, q, 0).rgb, b = texelFetch(uVLT, q + ivec2(0, uVL.z), 0).rgb; a *= a * uLmScale.x; b *= b * uLmScale.y; vE = vec4(a * uLedCol * uLight.x + b * uSkyCol * uLight.y, dot(b, vec3(.4))); }
  vClip = dot(uClip, vec4(w.xyz, 1.)); gl_Position = uVP * w;
}`;
// depth alone, drawn first on strong machines: what is hidden is then never shaded, and corners can be darkened from it
export const PRE_VS = `#version 300 es
precision highp float; precision highp int; ${POS}
${COMMON}${SWAY}
void main() { vec4 w = uModel * vec4(aPos, 1.); w.xyz = sway(w.xyz, aMat.y, aLm); gl_Position = uVP * w; }`;
export const PRE_FS = `#version 300 es
precision mediump float; void main() { }`;

const HOUSE = `
float cov(float x, float a, float b, float w) { return clamp((x - a) / w + .5, 0., 1.) - clamp((x - b) / w + .5, 0., 1.); }
float per(float x, float p, float a, float b, float w) { float c = cov(mod(x, p), a, b, w); return mix(c, (b - a) / p, smoothstep(p * .35, p * .9, w)); }
// windows, frames and storeys of the surrounding houses are drawn here instead of being modelled
void house(inout vec3 alb, inout float rough, inout float gl, inout vec3 emi, vec2 dx, vec2 dy) {
  int st = int(vMat.z), fl = int(vMat.w); vec2 p = vUv; p.y = -p.y; vec2 w = max(abs(dx) + abs(dy), vec2(.004)); vec3 wall = vTint.rgb; float fh = st == 2 ? 2.95 : st == 3 ? 3.3 : 3.0, pw = st == 2 ? 2.7 : st == 3 ? 2.9 : 3.0; vec2 c = floor(p / vec2(pw, fh)); vec2 f = p - c * vec2(pw, fh);
  bool brick = st == 1; vec2 k = brick ? vec2(1. / 2.08, 1. / 1.2) : vec2(.5); vec3 m = textureGrad(uMat, vec3(p.x * k.x, (brick ? -p.y : p.y) * k.y, brick ? 17. : 1.), dx * k, dy * k).rgb;
  if (c.y >= float(fl)) { alb = wall * .94; return; }
  if (brick) { wall = m * vec3(1.05, .98, .95); float s = per(p.x + 1.5, 12., 0., .55, w.x); wall = mix(wall, vec3(.62, .55, .46), s); wall = mix(wall, vec3(.55, .49, .42), per(p.y, 15., 13.9, 14.3, w.y) * .7); }
  else { wall *= .72 + .32 * m.r; if (st == 0) { wall = mix(wall, vec3(.42, .20, .085), per(p.x + .22, pw * 2., 0., .44, w.x)); wall = mix(wall, vec3(.30, .31, .33), per(p.x, pw, .62, 2.38, w.x) * per(p.y, fh, .0, .78, w.y) * .85); } if (st == 2) wall = mix(wall, vec3(.50, .33, .22), per(p.x, pw * 4., 0., pw, w.x) * .75); }
  float x0 = st == 2 ? .5 : .7, x1 = pw - x0, y0 = c.y < 1. && st != 3 ? .5 : .85, y1 = 2.42; float h = hash1(c + floor(vW.xz * .02)); if (st == 2 && mod(c.x, 4.) < 1.) { x0 = .18; x1 = pw - .18; }
  float in_ = per(p.x, pw, x0, x1, w.x) * cov(f.y, y0, y1, w.y), fr = max(in_ - per(p.x, pw, x0 + .07, x1 - .07, w.x) * cov(f.y, y0 + .07, y1 - .07, w.y), max(cov(f.x, pw * .5 - .03, pw * .5 + .03, w.x), cov(f.y, y1 - .55, y1 - .49, w.y)) * in_); if (w.x > pw * .6) fr = in_ * .2;
  float sill = per(p.x, pw, x0 - .08, x1 + .08, w.x) * cov(f.y, y0 - .07, y0, w.y); alb = mix(wall, vec3(.7), sill * .6); float sh = per(p.x, pw, x0, x1, w.x) * cov(f.y, y1 - .16, y1, w.y); float g = max(in_ - fr, 0.); vec3 inner = mix(vec3(.018, .022, .028), vec3(.32, .30, .27), step(.55, h) * smoothstep(.0, .5, fract(h * 7.3)) * .8 * step(f.x - x0, (x1 - x0) * (h * 1.3 - .2)));
  alb = mix(alb, st == 0 || st == 2 ? vec3(.62, .63, .63) : vec3(.75), fr); alb = mix(alb, inner, g) * (1. - sh * .45); gl = g; rough = mix(rough, .06, g); float on = step(.52, hash1(c * 1.7 + floor(vW.xz * .02) + 9.1)); vec3 warm = mix(vec3(1., .72, .40), vec3(.95, .93, .85), step(.6, fract(h * 13.7))); emi = warm * on * g * uLight.z * (.35 + .75 * fract(h * 5.1)) * .8;
}
`;
const FULL = `
#if LEVEL > 0
uniform sampler2DArray uNrm; uniform highp sampler2D uShD;
vec2 spiral(float i, float n, float g) { float a = i * 2.39996 + g; return vec2(cos(a), sin(a)) * sqrt((i + .5) / n); }
#endif
float four(highp sampler2DShadow s, vec3 p, vec2 r) { float a = 0.; for (int i = 0; i < 4; i++) a += textureLod(s, vec3(p.xy + (vec2(i & 1, i >> 1) - .5) * r, p.z), 0.); return a * .25; }
float sunShadow(vec3 w, vec3 n, float nl) {
  vec4 p = uShNM * vec4(w + n * (.012 + .03 * (1. - nl)), 1.); vec3 q = p.xyz * .5 + .5; vec2 e = abs(p.xy);
  if (max(e.x, e.y) < .99 && q.z < 1.) {
    q.z -= .00012;
#if LEVEL > 0 && !defined(PLAIN)
    // the sun is a disc: an edge is sharp where the thing stands and softens with the distance to what casts it
    // a slanted surface must not count as its own obstacle: the further a sample lies, the more depth it is allowed
    float g = 6.2831 * ign(gl_FragCoord.xy), tn = min(sqrt(1. - nl * nl) / max(nl, .05), 4.) / uShS.z, d = textureLod(uShD, q.xy, 0.).r, k = step(d, q.z), z = d * k; const int A = LEVEL > 1 ? 6 : 4, T = LEVEL > 1 ? 12 : 6; const float W = .085;
    for (int i = 0; i < A; i++) { vec2 o = spiral(float(i), float(A), g) * W; d = textureLod(uShD, q.xy + o * uShS.xy, 0.).r; float b = step(d, q.z - length(o) * tn); z += d * b; k += b; }
    if (k < .5) return 1.; if (k > float(A) + .5) return 0.;
    float r = clamp((q.z - z / k) * uShS.z * .0052, uShS.w * 1.2, W), a = 0.; for (int i = 0; i < T; i++) { vec2 o = spiral(float(i), float(T), g) * r; a += textureLod(uShN, vec3(q.xy + o * uShS.xy, q.z - length(o) * tn), 0.); } return a / float(T);
#else
    return four(uShN, q, uShS.xy * uShS.w * 1.5);
#endif
  }
  p = uShFM * vec4(w + n * .35, 1.); q = p.xyz * .5 + .5; e = abs(p.xy); if (max(e.x, e.y) < .99 && q.z < 1.) return four(uShF, q - vec3(0., 0., .0006), vec2(1.5 / float(textureSize(uShF, 0).x))); return 1.;
}
`;
const SHINE = `
vec3 envAt(vec3 R, float rough) { // reflections: the room's own probe with box correction, or the street
  if (uBoxA.w > .5) { vec3 a = (uBoxA.xyz - vW) / R, b = (uBoxB.xyz - vW) / R, m = max(a, b); float t = min(min(m.x, m.y), m.z); vec3 q = vW + R * max(t, 0.) - uProbe; return textureLod(uRoomEnv, q, rough * 6.).rgb; }
  return textureLod(uEnv, R, rough * 7.).rgb;
}
vec2 brdf(float rough, float nv) { vec4 r = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; return vec2(-1.04, 1.04) * a + r.zw; } // Karis
#if LEVEL > 0
// a polished floor or a wall mirror: the picture was drawn from the other side of the plane, its alpha says how far from the plane each thing is.
// Chair legs stay crisp where they touch the floor, the ceiling lamps melt.
vec3 planar(vec3 R, vec3 dN, float rough, float dist) {
  vec2 q = gl_FragCoord.xy * uRes.xy; if (rough < .04) return textureLod(uMir, q, 0.).rgb;
  float h = textureLod(uMir, q, 2.5).a, l = h / max(abs(dot(R, uMirP.xyz)), .08), k = l / (l + dist); q += clamp((uVP * vec4(dN * l, 0.)).xy / (l + dist), -.06, .06);
  float r = max(rough * rough * .72 * k * uRes.z, .5), lod = max(log2(r) - .5, 0.); vec2 t = uRes.w * r * vec2(uRes.x / uRes.y, 1.);
  #if LEVEL > 1
  float g = 6.2831 * ign(gl_FragCoord.xy); vec2 a = vec2(cos(g), sin(g)) * .62, b = vec2(-a.y, a.x); return (textureLod(uMir, q + a * t, lod).rgb + textureLod(uMir, q - a * t, lod).rgb + textureLod(uMir, q + b * t, lod).rgb + textureLod(uMir, q - b * t, lod).rgb) * .25;
  #else
  return textureLod(uMir, q, lod + .4).rgb;
  #endif
}
#endif
`;
// kind: mat plain materials, tile floors laid in random order, art drawings, house neighbours, leaf, uber anything with holes and the opened model, plain what reflections see
export const surface = (kind, level) => `#version 300 es
#define ${kind.toUpperCase()}
#define LEVEL ${kind === 'plain' ? 0 : level}
#if defined(UBER) || defined(PLAIN)
#define ANY
#endif
precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2DShadow; precision highp samplerCube;
in vec3 vW; in mediump vec3 vN; in mediump vec4 vE; in vec2 vUv, vLm; flat in uvec4 vMat; flat in mediump vec4 vTint;
#ifdef UBER
in float vClip;
#endif
layout(location=0) out vec4 oCol;
uniform sampler2DArray uMat, uHgt, uArt; uniform sampler2D uLmL, uLmS, uMir, uAO; uniform samplerCube uEnv, uRoomEnv; uniform sampler2DShadow uShN, uShF;
uniform vec3 uEye; uniform vec4 uLight; // led, sky, night lamps, sun
uniform vec3 uLedCol, uSkyCol; uniform mat4 uVP, uShNM, uShFM; uniform ivec3 uMode; // lightmapped, reflections (0 none 1 probe 2 mirror), darkened corners at hand
uniform vec4 uBoxA, uBoxB, uFog, uPart, uRes, uShS; uniform vec2 uLmScale; uniform float uHi, uExp; uniform vec4 uMirP; uniform vec3 uProbe;
${COMMON}${SKY}${['house', 'uber', 'plain'].includes(kind) ? HOUSE : ''}${FULL}${kind === 'leaf' || kind === 'plain' ? '' : SHINE}
void main() {
  uint L = vMat.x, F = vMat.y; vec3 N0 = normalize(vN), N = N0, V = uEye - vW; float dist = length(V); V /= dist; float rough = float(vMat.z) / 255., alpha = 1., gl = 0.; mediump vec3 alb = vTint.rgb, emi = vec3(0.); bool leaf = false; vec2 uv = vUv, dx = dFdx(vUv), dy = dFdy(vUv);
#ifdef UBER
  if (vClip < 0.) discard; if (uPart.x > 0. && hash1(floor(gl_FragCoord.xy)) < uPart.x) discard; // cut open, or dissolving while the model opens up
#endif
#if defined(ART)
  alb *= texture(uArt, vec3(vUv, float(L))).rgb;
#elif defined(HOUSE)
  house(alb, rough, gl, emi, dx, dy);
#elif defined(LEAF)
  leaf = true; { vec3 t = texture(uMat, vec3(vUv, float(L))).rgb; float h = texture(uHgt, vec3(vUv, float(L)), -1.).r; vec2 q = vLm * 2. - 1.; float r = dot(q, q); alpha = clamp((h - .18 - r * r * .75) * 7., 0., 1.); if (alpha < .35) discard; alpha = smoothstep(.35, .7, alpha); alb *= t * (.55 + .8 * h); }
#elif defined(ANY)
  if ((F & F_ART) != 0u) { vec4 a = textureGrad(uArt, vec3(vUv, float(L)), dx, dy); if ((F & F_CUT) != 0u) { alpha = clamp((a.a - .5) / max(fwidth(a.a), .02) + .5, 0., 1.); if (alpha < .02) discard; } alb *= a.rgb; }
  else if (L == 23u) house(alb, rough, gl, emi, dx, dy);
  else if ((F & F_LEAF) != 0u) { leaf = true; vec3 t = textureGrad(uMat, vec3(vUv, float(L)), dx, dy).rgb; float h = textureLod(uHgt, vec3(vUv, float(L)), clamp(log2(max(length(dx), length(dy)) * 512.) - 1., 0., 5.)).r; vec2 q = vLm * 2. - 1.; float r = dot(q, q); alpha = clamp((h - .18 - r * r * .75) * 7., 0., 1.); if (alpha < .35) discard; alpha = smoothstep(.35, .7, alpha); alb *= t * (.55 + .8 * h); }
  else if ((F & F_CUT) != 0u) { vec2 w = abs(dx) + abs(dy), g = abs(fract(vec2(vUv.x + vUv.y, vUv.x - vUv.y)) - .5) * 2.; float ln = 1. - min(smoothstep(.0, .16, 1. - g.x), smoothstep(.0, .16, 1. - g.y)); alpha = mix(ln, .3, smoothstep(.25, .8, max(w.x, w.y))); if (alpha < .1) discard; }
  else alb *= textureGrad(uMat, vec3(uv, float(L)), dx, dy).rgb;
#elif defined(TILE)
  { vec2 g = L == 2u ? vec2(2., 4.) : vec2(4.), c = floor(uv * g); float h = hash1(c + 7.3); uv += floor(vec2(h, fract(h * 31.7)) * g) / g; } // floor tiles are laid in random order
  alb *= textureGrad(uMat, vec3(uv, float(L)), dx, dy).rgb;
#else
  alb *= texture(uMat, vec3(vUv, float(L))).rgb;
#endif
#if (defined(MAT) || defined(TILE)) && LEVEL > 0
  // relief: the slope of the surface comes ready-made from a texture
  float bump = float(vMat.w) / 100. * (1. - smoothstep(1.8, 4.6, log2(max(length(dx), length(dy)) * 512.))); if (bump > .01) { vec3 px = dFdx(vW), py = dFdy(vW), r1 = cross(py, N), r2 = cross(N, px); float det = dot(px, r1); vec2 d = textureGrad(uNrm, vec3(uv, float(L)), dx, dy).rg; vec3 g = sign(det) * (dot(d, dx) * r1 + dot(d, dy) * r2) * .02 * bump; N = normalize(abs(det) * N - g); }
#endif
#if defined(TILE) && LEVEL > 0
  rough *= .82 + .5 * textureLod(uNoise, vW.xz * .23, 1.).r; // a floor that is walked on is never evenly polished
#endif
#if defined(MAT) && LEVEL > 0
  if (L > 14u && L < 19u && N0.y > .9) alb *= .80 + .44 * textureLod(uNoise, vW.xz * .021, 0.).r; // roads and lawns are not one colour
#endif
#ifdef UBER
  if (uPart.w > 0.) { alb = mix(alb, vec3(.60, .66, .76) * (.62 + .62 * sqrt(dot(alb, vec3(.3, .55, .15)))), uPart.w); rough = mix(rough, .9, uPart.w); emi *= 1. - .6 * uPart.w; } // the town turns into a paper model when the school is opened
#endif
  bool metal = (F & F_METAL) != 0u;
  mediump vec4 E = vE; if (uMode.x > 0) { vec3 a = textureLod(uLmL, vLm, 0.).rgb, b = textureLod(uLmS, vLm, 0.).rgb; a *= a * uLmScale.x; b *= b * uLmScale.y; E = vec4(a * uLedCol * uLight.x + b * uSkyCol * uLight.y, dot(b, vec3(.4))); }
#if (defined(MAT) || defined(TILE)) && LEVEL > 0
  E.rgb *= clamp(1. + ((N.y - N0.y) - (1. - dot(N, N0)) * 1.5) * (L < 2u ? .3 : L < 5u ? .45 : .7), .35, 1.6); // most light comes from above: joints and grain catch it
#endif
  float ao = 1.;
#if LEVEL > 1
  if (uMode.z > 0) { ao = textureLod(uAO, gl_FragCoord.xy * uRes.xy, 0.).r; E.rgb *= ao; }
#endif
  float nl = dot(N, uSunDir), sh = 0.; vec3 Lo = vec3(0.);
  if (uLight.w > 0.) { float k = leaf ? .35 + .65 * nl : nl; if (k > 0. && (leaf || dot(N0, uSunDir) > 0.)) { sh = sunShadow(vW, N0, clamp(nl, 0., 1.)); E.rgb += uSunCol * uLight.w * k * sh; } if (leaf) { float t = max(dot(-V, uSunDir), 0.); Lo += alb * vec3(1.2, 1.35, .5) * uSunCol * uLight.w * sh * t * t * t * .35; } }
  if (!metal) Lo += alb * E.rgb;
#ifndef LEAF
  if ((F & F_EMIS) != 0u) { bool art = (F & F_ART) != 0u, live = (F & F_LIVE) != 0u; emi += (art ? alb : vTint.rgb) * vTint.a * (live ? uLight.z : art ? uPart.z : uPart.y); if (art && !live) Lo *= .25; }
#endif
#if !defined(LEAF) && !defined(PLAIN)
  // where the surface bends faster than the pixels can follow, the shine is spread out instead of sparkling
  float rough0 = rough; { vec3 a = dFdx(N), b = dFdy(N); float r2 = rough * rough; rough = sqrt(sqrt(min(r2 * r2 + min((dot(a, a) + dot(b, b)) * .4, .16), 1.))); }
  float nv = clamp(dot(N, V), 0., 1.); vec3 S0 = metal ? alb * .92 : vec3(gl > 0. ? .10 : (F & F_GLOSS) != 0u ? .045 : .04); vec2 br = brdf(rough, nv); vec3 Fr = S0 * br.x + br.y;
  float shine = metal ? 1. : LEVEL > 0 ? smoothstep(.80, .60, rough) : smoothstep(.66, .52, rough);
  if (uMode.y > 0 && shine > 0. && !leaf) {
    vec3 R = reflect(-V, N), r; bool done = false;
  #if LEVEL > 0
    if (uMode.y > 1 && ((F & F_GLOSS) != 0u || metal) && dot(uMirP.xyz, N0) > .999 && abs(dot(uMirP.xyz, vW) - uMirP.w) < .05) { r = planar(R, N - N0, rough0, dist); done = true; }
  #endif
    if (!done) { r = envAt(R, rough); if (uBoxA.w < .5) r *= mix(.25, 1., clamp(E.a * 1.4, 0., 1.)); }
    Lo += min(r, vec3(6.)) * Fr * shine * mix(ao, 1., clamp(nv + .4, 0., 1.));
  }
  if (sh > 0. && nl > 0.) { vec3 H = normalize(V + uSunDir); float a = max(rough * rough, .02), a2 = a * a, d = clamp(dot(N, H), 0., 1.), q = d * d * (a2 - 1.) + 1.; Lo += (S0 + (1. - S0) * pow(1. - clamp(dot(V, H), 0., 1.), 5.)) * uSunCol * uLight.w * sh * nl * min(a2 / (PI * q * q) * .5 / mix(2. * nl * nv, nl + nv, a), 14.); }
#endif
#ifdef UBER
  if (uHi > 0.) Lo += vec3(.10, .24, .62) * uHi * (.35 + .65 * pow(1. - clamp(dot(N, V), 0., 1.), 2.));
#endif
  Lo += emi; if (uFog.w > 0. && dist > uFog.y) { float fg = 1. - exp(-(dist - uFog.y) * uFog.x); Lo = mix(Lo, skyBase(normalize(vec3(-V.x, .03, -V.z))), fg * uFog.w); }
#ifdef PLAIN
  oCol = vec4(Lo * uExp, abs(dot(uMirP.xyz, vW) - uMirP.w));
#else
  oCol = vec4(min(Lo * uExp, vec3(5.)) * (1. + ign(gl_FragCoord.xy + 17.) * vec3(.012, .012, .024)), alpha); // small floats keep six bits: a little noise hides the steps
#endif
}`;
export const DEPTH_VS = `#version 300 es
precision highp float; precision highp int; layout(location=0) in vec3 aPos; layout(location=2) in vec2 aUv; layout(location=3) in uvec4 aMat; layout(location=5) in vec2 aLm; uniform mat4 uVP, uModel; out vec2 vUv, vLm; out float vY; flat out uvec4 vMat; ${COMMON}
void main() { vUv = aUv; vLm = aLm; vMat = aMat; vec4 w = uModel * vec4(aPos, 1.); vY = w.y; gl_Position = uVP * w; }`;
export const DEPTH_FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray; in vec2 vUv, vLm; in float vY; flat in uvec4 vMat; uniform sampler2DArray uHgt; uniform float uCut; ${COMMON}
void main() { if (vY > uCut) discard; if ((vMat.y & F_LEAF) != 0u) { float h = textureLod(uHgt, vec3(vUv, float(vMat.x)), 1.5).r; vec2 q = vLm * 2. - 1.; float r = dot(q, q); if ((h - .18 - r * r * .75) * 7. < .5) discard; } }`;
export const GLASS_FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray; precision highp samplerCube;
in vec3 vW; in mediump vec3 vN; in mediump vec4 vE; in vec2 vUv, vLm; flat in uvec4 vMat; flat in mediump vec4 vTint; in float vClip; layout(location=0) out vec4 oCol;
uniform sampler2DArray uArt; uniform samplerCube uEnv, uRoomEnv; uniform vec3 uEye, uSkyCol, uLedCol, uProbe; uniform vec4 uLight, uPart, uBoxA, uBoxB; uniform float uExp; ${COMMON}${SKY}
vec3 street(vec3 R, bool room) { if (!room) return textureLod(uEnv, R, .4).rgb; vec3 a = (uBoxA.xyz - vW) / R, b = (uBoxB.xyz - vW) / R, m = max(a, b); return textureLod(uRoomEnv, vW + R * max(min(min(m.x, m.y), m.z), 0.) - uProbe, .6).rgb; }
void main() {
  if (vClip < 0.) discard; if (uPart.x > 0. && hash1(floor(gl_FragCoord.xy)) < uPart.x) discard; vec3 N = normalize(vN), V = normalize(uEye - vW); bool back = dot(N, V) < 0.; if (back) N = -N;
  // double glazing: two panes, each leaning its own way and a little wavy, so the street breaks from window to window as it does in life
  vec3 J = pow(vTint.rgb, vec3(1. / 2.2)) - .5; vec2 p = abs(N.z) > .5 ? vW.xy : vW.zy; vec2 wv = .0035 * vec2(sin(p.y * 4.1 + J.x * 40.) + .5 * sin(p.x * 7.3 + p.y * 2.), sin(p.x * 3.7 + J.y * 40.) + .5 * sin(p.y * 6.1 - p.x)); vec3 S = abs(N.z) > .5 ? vec3(1., 0., 0.) : vec3(0., 0., 1.);
  vec3 n1 = normalize(N + S * (J.x * .022 + wv.x) + vec3(0., J.y * .022 + wv.y, 0.)), n2 = normalize(N - S * (J.y * .016 + wv.y) + vec3(0., J.x * .016 - wv.x, 0.)); float nv = clamp(dot(N, V), 0., 1.), F = .06 + .94 * pow(1. - nv, 5.), G = F * (1. - F) * (1. - F); vec3 R = reflect(-V, n1), Q = reflect(-V, n2); bool room = back && uBoxA.w > .5;
  vec3 c = street(R, room) * F + street(Q, room) * G * vec3(.90, 1., .97) + vec3(.02, .035, .035) * .1; float a = 1. - (1. - F - G) * .93; if (!back) c += uSunCol * uLight.w * (pow(max(dot(R, uSunDir), 0.), 1800.) * 5. * F + pow(max(dot(Q, uSunDir), 0.), 900.) * 2. * G);
  if ((vMat.y & F_ART) != 0u) { float m = texture(uArt, vec3(vUv, float(vMat.x))).a; float inside = step(0., vLm.y) * step(vLm.y, 1.); m *= inside; vec3 fr = vec3(.86, .9, .92) * (uSkyCol * uLight.y * .42 + uLedCol * uLight.x * .35); c = mix(c, fr + c * .4, m * .8); a = mix(a, 1., m * .72); }
  oCol = vec4(min(c * uExp, vec3(8.)), a);
}`;
export const QUAD_VS = `#version 300 es
precision highp float; out vec2 vP; void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vP = p; gl_Position = vec4(p * 2. - 1., 1., 1.); }`;
export const SKY_FS = `#version 300 es
precision highp float; in vec2 vP; layout(location=0) out vec4 oCol; uniform mat4 uInv; uniform float uExp; ${COMMON}${SKY}
void main() { vec4 a = uInv * vec4(vP * 2. - 1., 1., 1.), b = uInv * vec4(vP * 2. - 1., -1., 1.); vec3 d = normalize(a.xyz / a.w - b.xyz / b.w); oCol = vec4(min(skyFull(d) * uExp, vec3(24.)) * (1. + ign(gl_FragCoord.xy) * vec3(.012, .012, .024)), 60.); }`;
// height maps turned into slopes once, on the card, right after loading
export const SLOPE_FS = `#version 300 es
precision highp float; precision highp sampler2DArray; in vec2 vP; layout(location=0) out vec4 oCol; uniform sampler2DArray uHgt; uniform vec4 uP;
void main() { float e = uP.x; oCol = vec4((textureLod(uHgt, vec3(vP + vec2(e, 0.), uP.y), 0.).r - textureLod(uHgt, vec3(vP - vec2(e, 0.), uP.y), 0.).r) / (2. * e), (textureLod(uHgt, vec3(vP + vec2(0., e), uP.y), 0.).r - textureLod(uHgt, vec3(vP - vec2(0., e), uP.y), 0.).r) / (2. * e), 0., 1.); }`;
// half-size pass on strong machines: how closed in each point is, and how much sunlit air lies in front of it
export const AIR_FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow; in vec2 vP; layout(location=0) out vec4 oCol;
uniform highp sampler2D uDep; uniform sampler2DShadow uShN; uniform mat4 uShNM, uBack; uniform vec4 uPr, uP, uOff, uBoxA, uBoxB; uniform vec3 uEye, uSunDir; // uPr: projection; uP: texel, reach of the light search, air on
${COMMON}
vec3 at(vec2 p) { p = (floor(p / uP.xy) + .5) * uP.xy; float z = uPr.w / (textureLod(uDep, p, 0.).r * 2. - 1. + uPr.z); // always the middle of a depth pixel: halfway between two, rounding would choose
  return vec3((p * 2. - 1. + uOff.xy) * z / uPr.xy, -z); }
void main() {
  vec2 c0 = (floor(gl_FragCoord.xy) * 2. + .5) * uP.xy; vec3 P = at(c0), l = P - at(c0 - vec2(uP.x, 0.)), r = at(c0 + vec2(uP.x, 0.)) - P, d = P - at(c0 - vec2(0., uP.y)), u = at(c0 + vec2(0., uP.y)) - P, N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u)); float z = -P.z, g = ign(gl_FragCoord.xy), g2 = ign(gl_FragCoord.yx + 37.), ao = 1.;
  if (z < 60.) { const float RAD = .55; const int K = 8; float px = min(RAD * uPr.y * .5 / z, .16), s = 0.; vec2 asp = vec2(uPr.x / uPr.y, 1.); for (int i = 0; i < K; i++) { float a = (float(i) + g2) / float(K), th = a * 6.2831 * 3. + g * 6.2831; vec3 v = at(c0 + vec2(cos(th), sin(th)) * asp * px * (a * .96 + .04)) - P; float vv = dot(v, v), f = max(RAD * RAD - vv, 0.) / (RAD * RAD); s += f * f * max(dot(v, N) - .012 - z * .0008, 0.) / (sqrt(vv) + .02); } ao = mix(pow(max(1. - s * 2.1 / float(K), 0.), 1.25), 1., smoothstep(35., 60., z)); }
  float air = 0.; if (uP.w > 0.) { vec3 to = mat3(uBack) * P; float far = min(length(to), uP.z); to = normalize(to); if (uBoxA.w > .5) { vec3 a = (uBoxA.xyz - uEye) / to, b = (uBoxB.xyz - uEye) / to, m = max(a, b); far = min(far, max(min(min(m.x, m.y), m.z), 0.)); } const int K = 10; for (int i = 0; i < K; i++) { float t = far * (float(i) + g) / float(K); vec4 p = uShNM * vec4(uEye + to * t, 1.); vec3 q = p.xyz * .5 + .5; if (max(abs(p.x), abs(p.y)) < .99) air += textureLod(uShN, vec3(q.xy, q.z - .0002), 0.); } float c = dot(to, uSunDir); air *= far / float(K) * .7 / pow(1.3 - 1.1 * c, 1.5); }
  oCol = vec4(ao, air, z, 1.);
}`;
export const CALM_FS = `#version 300 es
precision highp float; in vec2 vP; layout(location=0) out vec4 oCol; uniform sampler2D uTex; uniform vec4 uP; // even out the noise without crossing edges
void main() { vec3 c = textureLod(uTex, vP, 0.).rgb; vec3 s = vec3(c.rg, 1.); for (int i = 0; i < 9; i++) { if (i == 4) continue; vec3 t = textureLod(uTex, vP + (vec2(i % 3, i / 3) - 1.) * uP.xy * 1.0, 0.).rgb; float w = exp(-abs(t.z - c.z) / (c.z * .03 + .02)); s += vec3(t.rg, 1.) * w; } oCol = vec4(s.xy / s.z, c.z, 1.); }`;
export const DOWN_FS = `#version 300 es
precision highp float; in vec2 vP; layout(location=0) out vec4 oCol; uniform sampler2D uTex; uniform vec4 uP; // texel, threshold
void main() { vec2 t = uP.xy; vec3 c = texture(uTex, vP).rgb * .5; for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1) * 2. - 1.; c += texture(uTex, vP + o * t).rgb * .125; } if (uP.z > 0.) { c = min(c, vec3(24.)); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uP.z, uP.z * 2.2, l); } oCol = vec4(c, 1.); }`;
export const UP_FS = `#version 300 es
precision highp float; in vec2 vP; layout(location=0) out vec4 oCol; uniform sampler2D uTex; uniform vec4 uP;
void main() { vec2 t = uP.xy; vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1) * 2. - 1.; c += texture(uTex, vP + o * t).rgb * .1667; } c += (texture(uTex, vP + vec2(t.x * 2., 0.)).rgb + texture(uTex, vP - vec2(t.x * 2., 0.)).rgb + texture(uTex, vP + vec2(0., t.y * 2.)).rgb + texture(uTex, vP - vec2(0., t.y * 2.)).rgb) * .0833; oCol = vec4(c * uP.z, 1.); }`;
export const POST_FS = `#version 300 es
precision highp float; in vec2 vP; layout(location=0) out vec4 oCol; uniform sampler2D uTex, uBloom, uAO; uniform vec4 uP, uFade, uAir, uSh; ${COMMON}
vec3 tone(vec3 c) { // soft shoulder, half per channel and half by the brightest one, so bright paint neither burns out nor shifts hue
  const float p = 2.3; vec3 a = c / pow(1. + pow(c, vec3(p)), vec3(1. / p)); float m = max(c.r, max(c.g, c.b)), k = 1. / pow(1. + pow(m, p), 1. / p); return mix(a, c * k, .45); }
void main() {
  vec2 q = vP - .5; vec3 c = texture(uTex, vP).rgb;
  if (uSh.z > 0.) { // drawn smaller than the screen: edges get their bite back, but never more than their neighbours have
    vec3 a = texture(uTex, vP + vec2(uSh.x, 0.)).rgb, b = texture(uTex, vP - vec2(uSh.x, 0.)).rgb, d = texture(uTex, vP + vec2(0., uSh.y)).rgb, e = texture(uTex, vP - vec2(0., uSh.y)).rgb, lo = min(c, min(min(a, b), min(d, e))), hi = max(c, max(max(a, b), max(d, e))); c = clamp(c + (c * 4. - a - b - d - e) * uSh.z, lo, hi); }
  if (uAir.w > 0.) c += uAir.rgb * texture(uAO, vP).g; c += texture(uBloom, vP).rgb * uP.x; c *= 1. - dot(q, q) * uP.y; c = tone(max(c, 0.)); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c)); float g = dot(c, vec3(.3, .59, .11)); c = mix(vec3(g), c, uP.w); c *= mix(1., g * (3. - 2. * g), .22) ; c += (hash1(gl_FragCoord.xy + uP.z) - .5) / 255.; c = mix(c, uFade.rgb, uFade.a); oCol = vec4(c, 1.);
}`;

// what visitors draw on a chalkboard: a picture laid over the board, lit like the board
export const BOARD_VS = `#version 300 es
precision highp float; uniform mat4 uVP; uniform vec3 uO, uU, uV; out vec2 vP; void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1); vP = vec2(p.x, 1. - p.y); gl_Position = uVP * vec4(uO + uU * p.x + uV * p.y, 1.); }`;
export const BOARD_FS = `#version 300 es
precision highp float; in vec2 vP; layout(location=0) out vec4 oCol; uniform sampler2D uTex; uniform vec3 uL; ${COMMON}
void main() { vec4 c = texture(uTex, vP); oCol = vec4(lin(c.rgb) * c.a * uL, c.a); }`;
