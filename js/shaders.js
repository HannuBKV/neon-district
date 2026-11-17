/* shaders.js — all GLSL. Kept in one place so the look can be tuned without
   hunting through the scene graph code. */
(function (global) {
  'use strict';

  var ND = global.ND;

  var COMMON = [
    'float h11(float p){ p = fract(p*0.1031); p *= p + 33.33; p *= p + p; return fract(p); }',
    'float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*0.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }',
    'float vnoise(vec2 p){',
    '  vec2 i = floor(p); vec2 f = fract(p);',
    '  f = f*f*(3.0-2.0*f);',
    '  float a = h21(i), b = h21(i+vec2(1.0,0.0)), c = h21(i+vec2(0.0,1.0)), d = h21(i+vec2(1.0,1.0));',
    '  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);',
    '}',
    'float fbm2(vec2 p){ return vnoise(p)*0.55 + vnoise(p*2.03)*0.28 + vnoise(p*4.11)*0.17; }'
  ].join('\n');

  var FOG = [
    'uniform float uFogDensity;',
    'uniform vec3 uFogColor;',
    'uniform vec3 uHaze;'
  ].join('\n');

  var FOG_APPLY = [
    'float fogDist = length(vWorld - cameraPosition);',
    'float fogAmt = 1.0 - exp(-pow(fogDist * uFogDensity, 1.55));',
    'outc = mix(outc, uFogColor, clamp(fogAmt, 0.0, 1.0));',
    // hot haze low over the street, the way sodium light collects in rain
    'outc += uHaze * exp(-max(vWorld.y, 0.0) * 0.035) * (0.35 + 0.65 * fogAmt) * 0.35;'
  ].join('\n');

  // ------------------------------------------------------------------ buildings
  var BUILDING_VERT = [
    'attribute float aSeed;',
    'attribute vec3 aSize;',
    'attribute vec3 aTint;',
    'attribute vec3 aGlow;',
    'attribute float aLit;',
    'attribute float aKind;',
    'varying vec3 vWorld;',
    'varying vec3 vNormalW;',
    'varying vec2 vUv;',
    'varying vec3 vLocal;',
    'varying vec3 vSize;',
    'varying vec3 vTint;',
    'varying vec3 vGlow;',
    'varying float vSeed;',
    'varying float vLit;',
    'varying float vKind;',
    'void main(){',
    '  vUv = uv; vLocal = position; vSize = aSize; vTint = aTint; vGlow = aGlow;',
    '  vSeed = aSeed; vLit = aLit; vKind = aKind;',
    '  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);',
    '  vWorld = world.xyz;',
    '  vNormalW = normalize(mat3(modelMatrix) * (mat3(instanceMatrix) * normal));',
    '  gl_Position = projectionMatrix * viewMatrix * world;',
    '}'
  ].join('\n');

  var BUILDING_FRAG = [
    FOG,
    'varying vec3 vWorld;',
    'varying vec3 vNormalW;',
    'varying vec2 vUv;',
    'varying vec3 vLocal;',
    'varying vec3 vSize;',
    'varying vec3 vTint;',
    'varying vec3 vGlow;',
    'varying float vSeed;',
    'varying float vLit;',
    'varying float vKind;',
    COMMON,
    'void main(){',
    '  vec3 n = normalize(vNormalW);',
    '  vec3 base = vTint;',
    '  vec3 col = base * 0.8;',
    '  vec3 ecol = vec3(0.0);',
    '  bool roof = abs(n.y) > 0.6;',

    '  if (!roof) {',
    '    vec2 faceSize = (abs(n.x) > abs(n.z)) ? vec2(vSize.z, vSize.y) : vec2(vSize.x, vSize.y);',
    '    float gs = 0.82 + 0.62 * fract(vSeed * 5.13);',
    '    vec2 cells = max(vec2(1.0), floor(faceSize / (vec2(1.8, 2.9) * gs)));',
    '    vec2 g = vUv * cells;',
    '    vec2 id = floor(g);',
    '    vec2 f = fract(g);',
    '    float r1 = h21(id + vec2(vSeed * 91.7, vSeed * 47.3));',
    '    float r2 = h21(id.yx + vec2(vSeed * 13.1, 5.7));',
    '    float win = step(abs(f.x - 0.5), 0.33) * step(abs(f.y - 0.5), 0.29);',
    '    float lit = step(1.0 - vLit, r1);',
    '    vec3 wc = mix(vec3(1.0, 0.70, 0.38), vec3(0.60, 0.85, 1.0), step(0.55, r2));',
    '    wc = mix(wc, vec3(1.0, 0.28, 0.62), step(0.92, r2));',
    '    float bright = (0.18 + 1.05 * fract(r2 * 17.0)) * lit;',
    '    float blind = 0.72 + 0.28 * step(0.5, fract(f.y * 6.0 + r1));',
    '    col = base * (0.85 + 0.55 * f.y);',
    '    col += wc * win * bright * blind * 1.15;',
    '    float band = step(fract(g.y), 0.085);',
    '    col *= 1.0 - band * 0.32;',
    '    float edge = min(vUv.x, 1.0 - vUv.x);',
    '    float trim = 1.0 - smoothstep(0.0, 0.022, edge);',
    '    float topRim = (1.0 - smoothstep(0.0, 0.035, 1.0 - vUv.y)) * step(0.45, fract(vSeed * 7.0));',
    '    float stripX = abs(fract(vUv.x * 2.0 + vSeed * 3.0) - 0.5);',
    '    float strips = step(0.72, fract(vSeed * 13.0)) * smoothstep(0.445, 0.499, stripX);',
    '    ecol += vGlow * (trim * 1.05 + topRim * 0.8 + strips * 0.7);',
    '  } else {',
    '    col = base * 0.4;',
    '    float rim = 1.0 - smoothstep(0.0, 0.05, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));',
    '    ecol += vGlow * rim * 0.22;',
    '    if (n.y < -0.5) {',
    '      float strip = step(0.72, fract(vUv.x * 11.0)) * step(0.25, vUv.y) * step(vUv.y, 0.75);',
    '      ecol += vec3(0.55, 0.42, 0.24) * strip * 1.1;',
    '    }',
    '  }',

    '  float ao = mix(0.30, 1.0, smoothstep(0.0, 30.0, vWorld.y));',
    '  col *= ao;',
    '  vec3 outc = col + ecol;',
    FOG_APPLY,
    '  gl_FragColor = vec4(outc, 1.0);',
    '}'
  ].join('\n');

  // --------------------------------------------------------------------- ground
  var GROUND_VERT = [
    'varying vec3 vWorld;',
    'void main(){',
    '  vec4 w = modelMatrix * vec4(position, 1.0);',
    '  vWorld = w.xyz;',
    '  gl_Position = projectionMatrix * viewMatrix * w;',
    '}'
  ].join('\n');

  var GROUND_FRAG = [
    FOG,
    'uniform float uTime;',
    'uniform float uPitch;',
    'uniform float uStreet;',
    'uniform float uAvenue;',
    'varying vec3 vWorld;',
    COMMON,
    'void main(){',
    '  vec2 p = vWorld.xz;',
    '  float ax = abs(p.x);',
    '  float avenue = 1.0 - smoothstep(uAvenue, uAvenue + 1.6, ax);',
    '  float zp = mod(p.y + uPitch * 0.5, uPitch) - uPitch * 0.5;',
    '  float cross = 1.0 - smoothstep(uStreet * 0.5, uStreet * 0.5 + 1.6, abs(zp));',
    '  float road = max(avenue, cross);',

    '  float grain = vnoise(p * 0.7) * 0.45 + vnoise(p * 3.3) * 0.33 + vnoise(p * 13.0) * 0.22;',
    '  vec3 asphalt = mix(vec3(0.016, 0.017, 0.024), vec3(0.042, 0.040, 0.050), grain);',
    '  vec3 walk = mix(vec3(0.030, 0.029, 0.034), vec3(0.055, 0.052, 0.058), grain);',
    '  vec3 col = mix(walk, asphalt, road);',

    // painted lane lines, faded by wear
    '  float wear = 0.45 + 0.55 * vnoise(p * 1.7);',
    '  float centre = step(ax, 0.10) * step(0.5, fract(p.y * 0.075)) * avenue;',
    '  float dividers = step(abs(ax - 6.3), 0.08) * step(0.5, fract(p.y * 0.055)) * avenue;',
    '  float edges = step(abs(ax - uAvenue + 0.7), 0.09) * avenue;',
    '  col += vec3(0.55, 0.50, 0.30) * (centre * 0.5 + dividers * 0.32 + edges * 0.28) * wear;',

    // wet sheen and puddles
    '  float wet = smoothstep(0.40, 0.72, vnoise(p * 0.085) * 0.75 + vnoise(p * 0.31) * 0.25 + avenue * 0.18);',
    '  wet = clamp(wet, 0.0, 1.0);',
    '  vec3 viewDir = normalize(vWorld - cameraPosition);',
    '  float fres = pow(clamp(-viewDir.y, 0.0, 1.0), 2.2);',
    '  vec3 skyMirror = mix(vec3(0.10, 0.03, 0.14), vec3(0.45, 0.10, 0.30), fres);',
    '  col = mix(col, col * 0.45 + skyMirror * 0.55, wet * (0.35 + 0.65 * fres));',

    // ripples in the puddles
    '  if (wet > 0.02) {',
    '    float rip = 0.0;',
    '    for (int i = 0; i < 2; i++) {',
    '      float sc = 0.5 + float(i) * 0.75;',
    '      vec2 gp = p * sc + float(i) * 31.0;',
    '      vec2 cell = floor(gp);',
    '      vec2 f = fract(gp) - 0.5;',
    '      float hh = h21(cell);',
    '      vec2 jit = (vec2(hh, fract(hh * 7.3)) - 0.5) * 0.55;',
    '      float d = length(f - jit);',
    '      float t = fract(uTime * 0.55 + hh);',
    '      rip += (1.0 - smoothstep(0.0, 0.022, abs(d - t * 0.42))) * (1.0 - t);',
    '    }',
    '    col += vec3(0.30, 0.42, 0.52) * rip * wet * 0.09;',
    '  }',

    '  vec3 outc = col;',
    FOG_APPLY,
    '  gl_FragColor = vec4(outc, 1.0);',
    '}'
  ].join('\n');

  // ------------------------------------------------------------------------ sky
  var SKY_VERT = [
    'varying vec3 vDir;',
    'void main(){',
    '  vDir = position;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}'
  ].join('\n');

  var SKY_FRAG = [
    'uniform float uTime;',
    'varying vec3 vDir;',
    COMMON,
    'void main(){',
    '  vec3 d = normalize(vDir);',
    '  float h = clamp(d.y, 0.0, 1.0);',
    '  vec3 zen = vec3(0.010, 0.009, 0.026);',
    '  vec3 hor = vec3(0.115, 0.038, 0.135);',
    '  vec3 col = mix(hor, zen, pow(h, 0.45));',
    '  float glow = pow(1.0 - h, 7.0);',
    '  col += vec3(0.42, 0.09, 0.22) * glow * 0.62;',
    '  float sun = smoothstep(0.988, 0.9996, dot(d, normalize(vec3(0.10, 0.045, -1.0))));',
    '  col += vec3(0.95, 0.30, 0.34) * sun * 0.42;',
    '  vec2 cuv = d.xz / max(0.10, d.y + 0.16) * 0.55;',
    '  float c = fbm2(cuv + vec2(uTime * 0.004, uTime * 0.002));',
    '  col += vec3(0.13, 0.045, 0.13) * smoothstep(0.36, 0.82, c) * (1.0 - h * 0.55);',
    '  col *= mix(0.65, 1.0, smoothstep(-0.05, 0.25, d.y));',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  // ----------------------------------------------------------------------- rain
  var RAIN_VERT = [
    'attribute vec3 aOffset;',
    'attribute float aSpeed;',
    'uniform float uTime;',
    'uniform vec3 uBox;',
    'varying float vFade;',
    'void main(){',
    '  vec3 p = aOffset;',
    '  p.y -= uTime * aSpeed;',
    '  p.x += uTime * aSpeed * 0.10;',
    '  p.z += uTime * aSpeed * 0.04;',
    '  vec3 rel = mod(p - cameraPosition + uBox * 0.5, uBox) - uBox * 0.5;',
    '  vec3 world = cameraPosition + rel;',
    '  vec3 toCam = normalize(cameraPosition - world);',
    '  vec3 up = vec3(0.10, 1.0, 0.0);',
    '  vec3 right = normalize(cross(up, toCam));',
    '  vec3 pos = world + right * position.x * 0.026 + up * position.y * (0.30 + aSpeed * 0.012);',
    '  float dist = length(rel);',
    '  vFade = smoothstep(0.0, 4.0, world.y) * (1.0 - smoothstep(uBox.x * 0.28, uBox.x * 0.50, dist)) * smoothstep(0.8, 5.0, dist);',
    '  gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);',
    '}'
  ].join('\n');

  var RAIN_FRAG = [
    'uniform vec3 uColor;',
    'varying float vFade;',
    'void main(){',
    '  gl_FragColor = vec4(uColor, vFade * 0.62);',
    '}'
  ].join('\n');

  // ----------------------------------------------------------------------- cars
  var CAR_VERT = [
    'varying vec3 vLocal;',
    'varying vec3 vNormalW;',
    'varying vec3 vWorld;',
    'void main(){',
    '  vLocal = position;',
    '  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);',
    '  vWorld = world.xyz;',
    '  vNormalW = normalize(mat3(modelMatrix) * (mat3(instanceMatrix) * normal));',
    '  gl_Position = projectionMatrix * viewMatrix * world;',
    '}'
  ].join('\n');

  var CAR_FRAG = [
    FOG,
    'uniform vec3 uHead;',
    'varying vec3 vLocal;',
    'varying vec3 vNormalW;',
    'varying vec3 vWorld;',
    'void main(){',
    '  vec3 n = normalize(vNormalW);',
    '  vec3 col = vec3(0.014, 0.016, 0.024);',
    '  col += vec3(0.022, 0.026, 0.038) * smoothstep(0.2, 1.0, abs(n.y));',
    '  col += uHead * 0.05 * (1.0 - smoothstep(0.2, 0.0, vLocal.z));',
    '  float faceOk = step(abs(n.y), 0.55);',
    '  float frontBack = step(0.7, abs(n.z));',
    '  float lampX = step(0.09, abs(vLocal.x)) * step(abs(vLocal.x), 0.38) * step(abs(vLocal.y - 0.12), 0.14);',
    '  float head = step(0.42, vLocal.z) * frontBack * faceOk * lampX;',
    '  float tail = step(0.42, -vLocal.z) * frontBack * faceOk * lampX;',
    '  float under = 1.0 - smoothstep(-0.5, -0.2, vLocal.y);',
    '  col += uHead * head * 1.15;',
    '  col += vec3(1.0, 0.06, 0.10) * tail * 1.1;',
    '  col += uHead * under * 0.35;',
    '  vec3 outc = col;',
    FOG_APPLY,
    '  gl_FragColor = vec4(outc, 1.0);',
    '}'
  ].join('\n');

  // stretchy light trail behind a vehicle
  var TRAIL_VERT = [
    'attribute vec3 aColor;',
    'varying vec2 vUv;',
    'varying vec3 vColor;',
    'varying vec3 vWorld;',
    'void main(){',
    '  vUv = uv; vColor = aColor;',
    '  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);',
    '  vWorld = world.xyz;',
    '  gl_Position = projectionMatrix * viewMatrix * world;',
    '}'
  ].join('\n');

  var TRAIL_FRAG = [
    FOG,
    'varying vec2 vUv;',
    'varying vec3 vColor;',
    'varying vec3 vWorld;',
    'void main(){',
    '  float a = pow(1.0 - vUv.y, 1.8) * (1.0 - abs(vUv.x - 0.5) * 2.0);',
    '  vec3 outc = vColor * a * 1.4;',
    FOG_APPLY,
    '  gl_FragColor = vec4(outc, a);',
    '}'
  ].join('\n');

  // ------------------------------------------------------------------ hologram
  var HOLO_VERT = [
    'varying vec2 vUv;',
    'varying vec3 vWorld;',
    'void main(){',
    '  vUv = uv;',
    '  vec4 world = modelMatrix * vec4(position, 1.0);',
    '  vWorld = world.xyz;',
    '  gl_Position = projectionMatrix * viewMatrix * world;',
    '}'
  ].join('\n');

  var HOLO_FRAG = [
    'uniform float uTime;',
    'uniform vec3 uColorA;',
    'uniform vec3 uColorB;',
    'varying vec2 vUv;',
    'varying vec3 vWorld;',
    COMMON,
    'void main(){',
    '  vec2 p = vUv * 2.0 - 1.0;',
    '  p.x *= 1.9;',
    '  float r = length(p);',
    '  float t = uTime;',
    '  float a = atan(p.y, p.x);',

    // rotating rings
    '  float ring = 1.0 - smoothstep(0.0, 0.02, abs(r - 0.62 - 0.05 * sin(t * 0.8)))',
    '             + 1.0 - smoothstep(0.0, 0.015, abs(r - 0.78 + 0.03 * sin(t * 1.3)));',
    '  float dash = step(0.45, fract(a * 5.0 / 6.2831 + t * 0.15));',
    '  ring *= 0.35 + 0.65 * dash;',

    // equaliser bars
    '  float bars = 0.0;',
    '  float bi = floor((p.x + 1.0) * 14.0);',
    '  float bx = fract((p.x + 1.0) * 14.0);',
    '  float bh = 0.12 + 0.5 * abs(sin(bi * 1.7 + t * 1.1)) * abs(sin(bi * 0.37 + t * 0.4));',
    '  bars = step(abs(bx - 0.5), 0.30) * step(abs(p.y), bh) * step(p.y, 0.0);',

    // sweeping scanline and scanline noise
    '  float sweep = 1.0 - smoothstep(0.0, 0.06, abs(p.y - sin(t * 0.7) * 0.8));',
    '  float lines = 0.55 + 0.45 * step(0.5, fract(vUv.y * 190.0));',
    '  float flick = 0.82 + 0.18 * h11(floor(t * 12.0));',
    '  float grain = 0.75 + 0.5 * h21(vUv * 380.0 + t * 3.0);',

    '  float mask = (ring * 0.9 + bars * 0.55 + sweep * 0.7) * lines * flick * grain;',
    '  mask *= 1.0 - smoothstep(0.85, 1.35, r);',
    '  vec3 col = mix(uColorA, uColorB, clamp(vUv.y * 0.7 + 0.4 * sin(t * 0.5), 0.0, 1.0));',
    '  col *= mask * 1.6;',
    '  col += uColorA * 0.045 * (1.0 - r * 0.4);',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');


  // ground-floor shopfronts: one texture tiled per metre of frontage
  var SHOP_VERT = [
    'attribute float aW;',
    'attribute float aDim;',
    'varying vec2 vUv;',
    'varying float vW;',
    'varying float vDim;',
    'varying vec3 vWorld;',
    'void main(){',
    '  vUv = uv; vW = aW; vDim = aDim;',
    '  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);',
    '  vWorld = world.xyz;',
    '  gl_Position = projectionMatrix * viewMatrix * world;',
    '}'
  ].join('\n');

  var SHOP_FRAG = [
    FOG,
    'uniform sampler2D uMap;',
    'varying vec2 vUv;',
    'varying float vW;',
    'varying float vDim;',
    'varying vec3 vWorld;',
    'void main(){',
    '  float cols = max(1.0, floor(vW / 5.4));',
    '  vec4 t = texture2D(uMap, vec2(vUv.x * cols, vUv.y));',
    '  vec3 outc = t.rgb * t.a * vDim;',
    FOG_APPLY,
    '  gl_FragColor = vec4(outc, 1.0);',
    '}'
  ].join('\n');

  // additive cone for streetlight shafts
  var CONE_VERT = [
    'varying vec2 vUv;',
    'varying vec3 vWorld;',
    'void main(){',
    '  vUv = uv;',
    '  vec4 world = modelMatrix * vec4(position, 1.0);',
    '  vWorld = world.xyz;',
    '  gl_Position = projectionMatrix * viewMatrix * world;',
    '}'
  ].join('\n');

  var CONE_FRAG = [
    'uniform vec3 uColor;',
    'uniform float uStrength;',
    'varying vec2 vUv;',
    'varying vec3 vWorld;',
    'void main(){',
    '  float fade = pow(1.0 - vUv.y, 1.6);',
    '  float side = smoothstep(0.0, 0.75, vUv.x) * (1.0 - smoothstep(0.25, 1.0, vUv.x));',
    '  gl_FragColor = vec4(uColor, fade * side * uStrength);',
    '}'
  ].join('\n');

  ND.shaders = {
    BUILDING_VERT: BUILDING_VERT,
    BUILDING_FRAG: BUILDING_FRAG,
    GROUND_VERT: GROUND_VERT,
    GROUND_FRAG: GROUND_FRAG,
    SKY_VERT: SKY_VERT,
    SKY_FRAG: SKY_FRAG,
    RAIN_VERT: RAIN_VERT,
    RAIN_FRAG: RAIN_FRAG,
    CAR_VERT: CAR_VERT,
    CAR_FRAG: CAR_FRAG,
    TRAIL_VERT: TRAIL_VERT,
    TRAIL_FRAG: TRAIL_FRAG,
    SHOP_VERT: SHOP_VERT,
    SHOP_FRAG: SHOP_FRAG,
    HOLO_VERT: HOLO_VERT,
    HOLO_FRAG: HOLO_FRAG,
    CONE_VERT: CONE_VERT,
    CONE_FRAG: CONE_FRAG
  };
})(window);
