// GLSL. One surface shader covers everything; flags on each vertex pick the branch.
const COMMON = `
const float PI = 3.14159265;
const uint F_ART = 1u, F_EMIS = 2u, F_METAL = 4u, F_GLOSS = 8u, F_LEAF = 16u, F_SWAY = 32u, F_CUT = 64u, F_LIVE = 128u;
vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
float hash1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;
const SWAY = `
uniform float uTime;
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
export const VS = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aUv; layout(location=3) in uvec4 aMat; layout(location=4) in vec4 aTint; layout(location=5) in vec2 aLm;
uniform mat4 uVP, uModel; uniform ivec3 uVL; // vertex-light: on, first index, rows of the first set
uniform sampler2D uVLT; uniform vec2 uLmScale; uniform vec4 uClip;
out vec3 vW, vN, vLed, vSky; out vec2 vUv, vLm; flat out uvec4 vMat; flat out vec4 vTint; out float vClip;
${COMMON}${SWAY}
void main() {
  vec4 w = uModel * vec4(aPos, 1.); w.xyz = sway(w.xyz, aMat.y, aLm); vW = w.xyz; vN = mat3(uModel) * aNrm; vUv = aUv; vMat = aMat; vTint = vec4(lin(aTint.rgb), aTint.a * 255. / 16.); vLm = aLm; vLed = vec3(0.); vSky = vec3(0.);
  if (uVL.x > 0) { int i = uVL.y + gl_VertexID; ivec2 q = ivec2(i & 2047, i >> 11); vec3 a = texelFetch(uVLT, q, 0).rgb, b = texelFetch(uVLT, q + ivec2(0, uVL.z), 0).rgb; vLed = a * a * uLmScale.x; vSky = b * b * uLmScale.y; }
  vClip = dot(uClip, vec4(w.xyz, 1.)); gl_Position = uVP * w;
}`;
export const FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2DShadow; precision highp samplerCube;
in vec3 vW, vN, vLed, vSky; in vec2 vUv, vLm; flat in uvec4 vMat; flat in vec4 vTint; in float vClip;
layout(location=0) out vec4 oCol;
uniform sampler2DArray uMat, uHgt, uArt; uniform sampler2D uLmL, uLmS, uMir; uniform samplerCube uEnv, uRoomEnv; uniform sampler2DShadow uShN, uShF;
uniform vec3 uEye; uniform vec4 uLight; // led, sky, night lamps, sun
uniform vec3 uLedCol, uSkyCol; uniform mat4 uShNM, uShFM; uniform ivec4 uMode; // lightmapped, quality, reflection source (0 none 1 probe 2 mirror), pass (0 main 1 probe)
uniform vec4 uBoxA, uBoxB, uFog, uPart; uniform vec2 uLmScale, uRes; uniform float uHi, uTone, uExp, uTime; uniform vec4 uMirP; uniform vec3 uProbe;
${COMMON}${SKY}
float shTap(highp sampler2DShadow s, vec3 p, float r) { float a = 0.; for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1) - .5; a += texture(s, vec3(p.xy + o * r, p.z)); } return a * .25; }
float sunShadow(vec3 w, vec3 n, float nl) {
  vec4 p = uShNM * vec4(w + n * (.012 + .03 * (1. - nl)), 1.); vec3 q = p.xyz * .5 + .5; vec2 e = abs(p.xy);
  if (max(e.x, e.y) < .99 && q.z < 1.) { float r = 1.35 / float(textureSize(uShN, 0).x), b = .00012; q.z -= b; if (uMode.y < 1) return shTap(uShN, q, r * 1.2); float a = 0.; float g = 6.2831 * hash1(gl_FragCoord.xy); mat2 R = mat2(cos(g), sin(g), -sin(g), cos(g)); for (int i = 0; i < 8; i++) { float t = (float(i) + .5) / 8., th = float(i) * 2.4; vec2 o = R * (vec2(cos(th), sin(th)) * sqrt(t)); a += texture(uShN, vec3(q.xy + o * r * 1.7, q.z)); } return a * .125; }
  p = uShFM * vec4(w + n * .35, 1.); q = p.xyz * .5 + .5; e = abs(p.xy); if (max(e.x, e.y) < .99 && q.z < 1.) return shTap(uShF, q - vec3(0., 0., .0006), 1.5 / float(textureSize(uShF, 0).x)); return 1.;
}
float cov(float x, float a, float b, float w) { return clamp((x - a) / w + .5, 0., 1.) - clamp((x - b) / w + .5, 0., 1.); }
float per(float x, float p, float a, float b, float w) { float c = cov(mod(x, p), a, b, w); return mix(c, (b - a) / p, smoothstep(p * .35, p * .9, w)); }
// windows, frames and storeys of the surrounding houses are drawn here instead of being modelled
void house(inout vec3 alb, inout float rough, inout float gl, inout vec3 emi, vec2 dx, vec2 dy) {
  int st = int(vMat.z), fl = int(vMat.w); vec2 p = vUv; p.y = -p.y; vec2 w = max(abs(dFdx(p)) + abs(dFdy(p)), vec2(.004)); vec3 wall = vTint.rgb; float fh = st == 2 ? 2.95 : st == 3 ? 3.3 : 3.0, pw = st == 2 ? 2.7 : st == 3 ? 2.9 : 3.0; vec2 c = floor(p / vec2(pw, fh)); vec2 f = p - c * vec2(pw, fh);
  if (c.y >= float(fl)) { alb = wall * .94; return; }
  if (st == 1) { wall = textureGrad(uMat, vec3(p.x / 2.08, -p.y / 1.2, 17.), dx / vec2(2.08, 1.2), dy / vec2(2.08, 1.2)).rgb * vec3(1.05, .98, .95); float s = per(p.x + 1.5, 12., 0., .55, w.x); wall = mix(wall, vec3(.62, .55, .46), s); wall = mix(wall, vec3(.55, .49, .42), per(p.y, 15., 13.9, 14.3, w.y) * .7); }
  else { float n = textureGrad(uMat, vec3(p * .5, 1.), dx * .5, dy * .5).r; wall *= .72 + .32 * n; if (st == 0) { wall = mix(wall, vec3(.42, .20, .085), per(p.x + .22, pw * 2., 0., .44, w.x)); wall = mix(wall, vec3(.30, .31, .33), per(p.x, pw, .62, 2.38, w.x) * per(p.y, fh, .0, .78, w.y) * .85); } if (st == 2) wall = mix(wall, vec3(.50, .33, .22), per(p.x, pw * 4., 0., pw, w.x) * .75); }
  float x0 = st == 2 ? .5 : .7, x1 = pw - x0, y0 = c.y < 1. && st != 3 ? .5 : .85, y1 = 2.42; float h = hash1(c + floor(vW.xz * .02)); if (st == 2 && mod(c.x, 4.) < 1.) { x0 = .18; x1 = pw - .18; }
  float in_ = per(p.x, pw, x0, x1, w.x) * cov(f.y, y0, y1, w.y), fr = max(in_ - per(p.x, pw, x0 + .07, x1 - .07, w.x) * cov(f.y, y0 + .07, y1 - .07, w.y), max(cov(f.x, pw * .5 - .03, pw * .5 + .03, w.x), cov(f.y, y1 - .55, y1 - .49, w.y)) * in_); if (w.x > pw * .6) fr = in_ * .2;
  float sill = per(p.x, pw, x0 - .08, x1 + .08, w.x) * cov(f.y, y0 - .07, y0, w.y); alb = mix(wall, vec3(.7), sill * .6); float sh = per(p.x, pw, x0, x1, w.x) * cov(f.y, y1 - .16, y1, w.y); float g = max(in_ - fr, 0.); vec3 inner = mix(vec3(.018, .022, .028), vec3(.32, .30, .27), step(.55, h) * smoothstep(.0, .5, fract(h * 7.3)) * .8 * step(f.x - x0, (x1 - x0) * (h * 1.3 - .2)));
  alb = mix(alb, st == 0 || st == 2 ? vec3(.62, .63, .63) : vec3(.75), fr); alb = mix(alb, inner, g) * (1. - sh * .45); gl = g; rough = mix(rough, .06, g); float on = step(.52, hash1(c * 1.7 + floor(vW.xz * .02) + 9.1)); vec3 warm = mix(vec3(1., .72, .40), vec3(.95, .93, .85), step(.6, fract(h * 13.7))); emi = warm * on * g * uLight.z * (.35 + .75 * fract(h * 5.1)) * .8;
}
vec3 envAt(vec3 R, float rough) { // reflections: the room's own probe with box correction, or the street
  if (uBoxA.w > .5) { vec3 a = (uBoxA.xyz - vW) / R, b = (uBoxB.xyz - vW) / R, m = max(a, b); float t = min(min(m.x, m.y), m.z); vec3 q = vW + R * max(t, 0.) - uProbe; return textureLod(uRoomEnv, q, rough * 6.).rgb; }
  return textureLod(uEnv, R, rough * 7.).rgb;
}
void main() {
  if (vClip < 0.) discard; uint L = vMat.x, F = vMat.y; vec2 dx = dFdx(vUv), dy = dFdy(vUv); vec3 N = normalize(vN), V = normalize(uEye - vW); float rough = float(vMat.z) / 255., alpha = 1., gl = 0.; vec3 alb = vTint.rgb, emi = vec3(0.); float dist = distance(uEye, vW);
  if (uPart.x > 0.) { float n = hash1(floor(gl_FragCoord.xy)); if (n < uPart.x) discard; } // dissolve while the model opens up
  if ((F & F_ART) != 0u) { vec4 a = textureGrad(uArt, vec3(vUv, float(L)), dx, dy); if ((F & F_CUT) != 0u) { alpha = clamp((a.a - .5) / max(fwidth(a.a), .02) + .5, 0., 1.); if (alpha < .02) discard; } alb *= a.rgb; }
  else if (L == 23u) house(alb, rough, gl, emi, dx, dy);
  else if ((F & F_LEAF) != 0u) { vec3 t = textureGrad(uMat, vec3(vUv, float(L)), dx, dy).rgb; float h = textureLod(uHgt, vec3(vUv, float(L)), clamp(log2(max(length(dx), length(dy)) * 512.) - 1., 0., 5.)).r; vec2 q = vLm * 2. - 1.; float r = dot(q, q); alpha = clamp((h - .18 - r * r * .75) * 7., 0., 1.); if (alpha < .35) discard; alpha = smoothstep(.35, .7, alpha); alb *= t * (.55 + .8 * h); }
  else if ((F & F_CUT) != 0u) { vec2 w = fwidth(vUv), g = abs(fract(vec2(vUv.x + vUv.y, vUv.x - vUv.y)) - .5) * 2.; float ln = 1. - min(smoothstep(.0, .16, 1. - g.x), smoothstep(.0, .16, 1. - g.y)); alpha = mix(ln, .3, smoothstep(.25, .8, max(w.x, w.y))); if (alpha < .1) discard; }
  else { vec2 uv = vUv; if (L == 2u || L == 3u) { vec2 g = L == 2u ? vec2(2., 4.) : vec2(4.), c = floor(uv * g); float h = hash1(c + 7.3); uv += floor(vec2(h, fract(h * 31.7)) * g) / g; } // floor tiles are laid in random order
    vec4 t = textureGrad(uMat, vec3(uv, float(L)), dx, dy); alb *= t.rgb;
    float bump = float(vMat.w) / 100. * (1. - smoothstep(7., 26., dist)); if (bump > .01 && uMode.y > 0 && uMode.w == 0) { vec3 px = dFdx(vW), py = dFdy(vW), r1 = cross(py, N), r2 = cross(N, px); float det = dot(px, r1); float h0 = textureGrad(uHgt, vec3(uv, float(L)), dx, dy).r, hx = textureGrad(uHgt, vec3(uv + dx, float(L)), dx, dy).r - h0, hy = textureGrad(uHgt, vec3(uv + dy, float(L)), dx, dy).r - h0; vec3 g = sign(det) * (hx * r1 + hy * r2) * .02 * bump; N = normalize(abs(det) * N - g); rough = clamp(rough + (.5 - h0) * bump * .15, .03, 1.); } }
  if ((F & F_METAL) != 0u) alb *= .92;
  if (uPart.w > 0.) { alb = mix(alb, vec3(.60, .66, .76) * (.62 + .62 * sqrt(dot(alb, vec3(.3, .55, .15)))), uPart.w); rough = mix(rough, .9, uPart.w); emi *= 1. - .6 * uPart.w; } // the town turns into a paper model when the school is opened
  vec3 led, sky; if (uMode.x > 0) { vec3 a = texture(uLmL, vLm).rgb, b = texture(uLmS, vLm).rgb; led = a * a * uLmScale.x; sky = b * b * uLmScale.y; } else { led = vLed; sky = vSky; }
  if (uMode.x == 0 && (F & F_LEAF) == 0u && L != 23u) { float up = .5 + .5 * N.y; sky *= mix(1., .82 + .36 * up, .0); }
  vec3 E = led * uLedCol * uLight.x + sky * uSkyCol * uLight.y; float nl = dot(N, uSunDir), sh = 0.; vec3 Lo = vec3(0.);
  if (uLight.w > 0.) { float k = nl; if ((F & F_LEAF) != 0u) k = .35 + .65 * nl; if (k > 0. && dot(normalize(vN), uSunDir) > ((F & F_LEAF) != 0u ? -1. : 0.)) { sh = sunShadow(vW, normalize(vN), clamp(nl, 0., 1.)); E += uSunCol * uLight.w * max(k, 0.) * sh; } if ((F & F_LEAF) != 0u) { float t = max(dot(-V, uSunDir), 0.); Lo += alb * vec3(1.2, 1.35, .5) * uSunCol * uLight.w * sh * pow(t, 3.) * .35; } }
  bool metal = (F & F_METAL) != 0u; if (!metal) Lo += alb * E;
  if ((F & F_EMIS) != 0u) { float e = vTint.a * ((F & F_LIVE) != 0u ? uLight.z : (F & F_ART) != 0u ? uPart.z : uPart.y); emi += ((F & F_ART) != 0u ? alb : vTint.rgb) * e; if ((F & F_ART) != 0u && (F & F_LIVE) == 0u) Lo *= .25; }
  // mirror-like part; where the surface bends faster than the pixels can follow, the shine is spread out instead of sparkling
  { vec3 a = dFdx(N), b = dFdy(N); rough = sqrt(clamp(rough * rough + min((dot(a, a) + dot(b, b)) * .6, .4), 0., 1.)); }
  float nv = clamp(dot(N, V), 0., 1.), f0 = gl > .0 ? .10 : (F & F_GLOSS) != 0u ? .045 : .04; vec3 S0 = metal ? alb : vec3(f0); float gloss = 1. - rough; vec3 Fr = S0 + (max(vec3(gloss * gloss), S0) - S0) * pow(1. - nv, 5.);
  float shine = metal ? 1. : smoothstep(.78, .58, rough); if (uMode.w == 0 && uMode.z > 0 && shine > 0. && (F & F_LEAF) == 0u) {
    vec3 R = reflect(-V, N); vec3 r; bool done = false; float occ = 1.;
    if (uMode.z > 1 && dot(uMirP.xyz, normalize(vN)) > .999 && abs(dot(uMirP.xyz, vW) - uMirP.w) < .05 && ((F & F_GLOSS) != 0u || metal)) { vec2 q = gl_FragCoord.xy / uRes + (N.xz - vN.xz) * vec2(.05, -.05); r = textureLod(uMir, q, metal ? 0. : rough * 14.).rgb; done = true; }
    if (!done) { r = envAt(R, rough); if (uBoxA.w < .5) { float o = clamp(dot(sky, vec3(.4)) * 1.4, 0., 1.); r *= mix(.25, 1., o); } }
    Lo += min(r, vec3(6.)) * Fr * mix(1., .7, rough) * shine;
  }
  if (sh > 0. && nl > 0. && uMode.w == 0) { vec3 H = normalize(V + uSunDir); float a = max(rough * rough, .02), d = clamp(dot(N, H), 0., 1.), q = d * d * (a * a - 1.) + 1.; Lo += Fr * uSunCol * uLight.w * sh * nl * min(a * a / (PI * q * q) * .25 / max(nv, .15), 14.) * 1.2; }
  if (uHi > 0.) Lo += vec3(.10, .24, .62) * uHi * (.35 + .65 * pow(1. - nv, 2.));
  Lo += emi; if (uFog.w > 0.) { float fg = 1. - exp(-max(dist - uFog.y, 0.) * uFog.x); Lo = mix(Lo, skyBase(normalize(vec3(-V.x, .03, -V.z))) , fg * uFog.w); }
  oCol = vec4(Lo * uExp, alpha);
}`;
export const DEPTH_VS = `#version 300 es
precision highp float; precision highp int; layout(location=0) in vec3 aPos; layout(location=2) in vec2 aUv; layout(location=3) in uvec4 aMat; layout(location=5) in vec2 aLm; uniform mat4 uVP, uModel; out vec2 vUv, vLm; out float vY; flat out uvec4 vMat; ${COMMON}
void main() { vUv = aUv; vLm = aLm; vMat = aMat; vec4 w = uModel * vec4(aPos, 1.); vY = w.y; gl_Position = uVP * w; }`;
export const DEPTH_FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray; in vec2 vUv, vLm; in float vY; flat in uvec4 vMat; uniform sampler2DArray uHgt; uniform float uCut; ${COMMON}
void main() { if (vY > uCut) discard; if ((vMat.y & F_LEAF) != 0u) { float h = textureLod(uHgt, vec3(vUv, float(vMat.x)), 1.5).r; vec2 q = vLm * 2. - 1.; float r = dot(q, q); if ((h - .18 - r * r * .75) * 7. < .5) discard; } }`;
export const GLASS_FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray; precision highp samplerCube; precision highp sampler2DShadow;
in vec3 vW, vN, vLed, vSky; in vec2 vUv, vLm; flat in uvec4 vMat; flat in vec4 vTint; in float vClip; layout(location=0) out vec4 oCol;
uniform sampler2DArray uArt; uniform samplerCube uEnv, uRoomEnv; uniform vec3 uEye, uSkyCol, uLedCol; uniform vec4 uLight, uPart, uBoxA; uniform float uExp; ${COMMON}${SKY}
void main() {
  if (vClip < 0.) discard; if (uPart.x > 0. && hash1(floor(gl_FragCoord.xy)) < uPart.x) discard; vec3 N = normalize(vN), V = normalize(uEye - vW); bool back = dot(N, V) < 0.; if (back) N = -N; vec3 J = (pow(vTint.rgb, vec3(1. / 2.2)) - .5); vec3 n2 = normalize(N + vec3(J.x, J.y, -J.x) * .022); float nv = clamp(dot(N, V), 0., 1.), F = .085 + .9 * pow(1. - nv, 5.); vec3 R = reflect(-V, n2);
  vec3 r = back && uBoxA.w > .5 ? textureLod(uRoomEnv, R, 1.).rgb : textureLod(uEnv, R, .6).rgb; float a = F + .10 * (1. - F); vec3 c = r * F + vec3(.02, .035, .035) * .1; float s = max(dot(R, uSunDir), 0.); if (!back) c += uSunCol * uLight.w * pow(s, 1800.) * 6. * F;
  if ((vMat.y & F_ART) != 0u) { float m = texture(uArt, vec3(vUv, float(vMat.x))).a; float inside = step(0., vLm.y) * step(vLm.y, 1.); m *= inside; vec3 fr = vec3(.86, .9, .92) * (uSkyCol * uLight.y * .42 + uLedCol * uLight.x * .35); c = mix(c, fr + r * F * .4, m * .8); a = mix(a, 1., m * .72); }
  oCol = vec4(c * uExp, a);
}`;
export const QUAD_VS = `#version 300 es
precision highp float; out vec2 vP; void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vP = p; gl_Position = vec4(p * 2. - 1., 1., 1.); }`;
export const SKY_FS = `#version 300 es
precision highp float; in vec2 vP; layout(location=0) out vec4 oCol; uniform mat4 uInv; uniform float uExp; ${COMMON}${SKY}
void main() { vec4 a = uInv * vec4(vP * 2. - 1., 1., 1.), b = uInv * vec4(vP * 2. - 1., -1., 1.); vec3 d = normalize(a.xyz / a.w - b.xyz / b.w); oCol = vec4(skyFull(d) * uExp, 1.); }`;
export const DOWN_FS = `#version 300 es
precision highp float; in vec2 vP; layout(location=0) out vec4 oCol; uniform sampler2D uTex; uniform vec4 uP; // texel, threshold
void main() { vec2 t = uP.xy; vec3 c = texture(uTex, vP).rgb * .5; for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1) * 2. - 1.; c += texture(uTex, vP + o * t).rgb * .125; } if (uP.z > 0.) { c = min(c, vec3(24.)); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uP.z, uP.z * 2.2, l); } oCol = vec4(c, 1.); }`;
export const UP_FS = `#version 300 es
precision highp float; in vec2 vP; layout(location=0) out vec4 oCol; uniform sampler2D uTex; uniform vec4 uP;
void main() { vec2 t = uP.xy; vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1) * 2. - 1.; c += texture(uTex, vP + o * t).rgb * .1667; } c += (texture(uTex, vP + vec2(t.x * 2., 0.)).rgb + texture(uTex, vP - vec2(t.x * 2., 0.)).rgb + texture(uTex, vP + vec2(0., t.y * 2.)).rgb + texture(uTex, vP - vec2(0., t.y * 2.)).rgb) * .0833; oCol = vec4(c * uP.z, 1.); }`;
export const POST_FS = `#version 300 es
precision highp float; in vec2 vP; layout(location=0) out vec4 oCol; uniform sampler2D uTex, uBloom; uniform vec4 uP; uniform vec4 uFade; ${COMMON}
vec3 tone(vec3 c) { // soft shoulder, half per channel and half by the brightest one, so bright paint neither burns out nor shifts hue
  const float p = 2.3; vec3 a = c / pow(1. + pow(c, vec3(p)), vec3(1. / p)); float m = max(c.r, max(c.g, c.b)), k = 1. / pow(1. + pow(m, p), 1. / p); return mix(a, c * k, .45); }
void main() { vec2 q = vP - .5; vec3 c = texture(uTex, vP).rgb + texture(uBloom, vP).rgb * uP.x; c *= 1. - dot(q, q) * uP.y; c = tone(max(c, 0.)); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c)); float g = dot(c, vec3(.3, .59, .11)); c = mix(vec3(g), c, uP.w); c *= mix(1., g * (3. - 2. * g), .22) ; c += (hash1(gl_FragCoord.xy + uP.z) - .5) / 255.; c = mix(c, uFade.rgb, uFade.a); oCol = vec4(c, 1.); }`;

// what visitors draw on a chalkboard: a picture laid over the board, lit like the board
export const BOARD_VS = `#version 300 es
precision highp float; uniform mat4 uVP; uniform vec3 uO, uU, uV; out vec2 vP; void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1); vP = vec2(p.x, 1. - p.y); gl_Position = uVP * vec4(uO + uU * p.x + uV * p.y, 1.); }`;
export const BOARD_FS = `#version 300 es
precision highp float; in vec2 vP; layout(location=0) out vec4 oCol; uniform sampler2D uTex; uniform vec3 uL; ${COMMON}
void main() { vec4 c = texture(uTex, vP); oCol = vec4(lin(c.rgb) * c.a * uL, c.a); }`;
