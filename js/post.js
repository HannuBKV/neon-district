/* post.js — HDR pipeline: scene -> bright pass -> two blur sweeps -> composite
   with ACES tonemapping, bloom, chromatic aberration, vignette and grain. */
(function (global) {
  'use strict';

  var ND = global.ND;

  var BRIGHT_FRAG = [
    'uniform sampler2D tDiffuse;',
    'uniform float uThreshold;',
    'uniform float uKnee;',
    'varying vec2 vUv;',
    'void main(){',
    '  vec3 c = texture2D(tDiffuse, vUv).rgb;',
    '  float l = max(c.r, max(c.g, c.b));',
    '  float w = smoothstep(uThreshold, uThreshold + uKnee, l);',
    '  gl_FragColor = vec4(c * w, 1.0);',
    '}'
  ].join('\n');

  var BLUR_FRAG = [
    'uniform sampler2D tDiffuse;',
    'uniform vec2 uDir;',
    'varying vec2 vUv;',
    'void main(){',
    '  vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.2270270270;',
    '  sum += texture2D(tDiffuse, vUv + uDir * 1.3846153846).rgb * 0.3162162162;',
    '  sum += texture2D(tDiffuse, vUv - uDir * 1.3846153846).rgb * 0.3162162162;',
    '  sum += texture2D(tDiffuse, vUv + uDir * 3.2307692308).rgb * 0.0702702703;',
    '  sum += texture2D(tDiffuse, vUv - uDir * 3.2307692308).rgb * 0.0702702703;',
    '  gl_FragColor = vec4(sum, 1.0);',
    '}'
  ].join('\n');

  var COMP_FRAG = [
    'uniform sampler2D tDiffuse;',
    'uniform sampler2D tBloom;',
    'uniform vec2 uResolution;',
    'uniform float uTime;',
    'uniform float uBloom;',
    'uniform float uExposure;',
    'uniform float uCA;',
    'uniform float uGrain;',
    'uniform float uVignette;',
    'varying vec2 vUv;',
    'vec3 aces(vec3 x){',
    '  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);',
    '}',
    'void main(){',
    '  vec2 d = vUv - 0.5;',
    '  float r2 = dot(d, d);',
    '  vec2 ca = d * uCA * (0.4 + r2);',
    '  vec3 col;',
    '  col.r = texture2D(tDiffuse, vUv + ca).r;',
    '  col.g = texture2D(tDiffuse, vUv).g;',
    '  col.b = texture2D(tDiffuse, vUv - ca).b;',
    '  vec3 bloom = texture2D(tBloom, vUv).rgb;',
    '  col += bloom * uBloom;',
    '  col *= uExposure;',
    '  col = aces(col);',
    '  float vig = 1.0 - smoothstep(0.22, 1.05, length(d) * 1.35);',
    '  col *= mix(1.0 - uVignette, 1.0, vig);',
    '  float g = fract(sin(dot(vUv * uResolution + uTime * 37.0, vec2(12.9898, 78.233))) * 43758.5453);',
    '  col += (g - 0.5) * uGrain;',
    // tiny lift so the blacks read as film, not void
    '  col = col * 0.985 + vec3(0.006, 0.004, 0.010);',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  function create(renderer, opts) {
    opts = opts || {};
    var w = 2, h = 2;
    var size = new THREE.Vector2();
    renderer.getDrawingBufferSize(size);
    w = Math.max(2, size.x);
    h = Math.max(2, size.y);

    function makeRT(width, height, samples) {
      var params = {
        type: THREE.HalfFloatType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
        stencilBuffer: false
      };
      if (samples && renderer.capabilities.isWebGL2) params.samples = samples;
      var rt = new THREE.WebGLRenderTarget(Math.max(2, width), Math.max(2, height), params);
      rt.texture.generateMipmaps = false;
      return rt;
    }

    var sceneRT = makeRT(w, h, opts.samples || 0);
    var bw = Math.max(2, Math.floor(w / 2)), bh = Math.max(2, Math.floor(h / 2));
    var brightRT = makeRT(bw, bh, 0);
    var blurA = makeRT(bw, bh, 0);
    var blurB = makeRT(bw, bh, 0);

    var quadScene = new THREE.Scene();
    var quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    var quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    quad.frustumCulled = false;
    quadScene.add(quad);

    function mat(frag, uniforms) {
      return new THREE.ShaderMaterial({
        uniforms: uniforms,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: frag,
        depthTest: false,
        depthWrite: false
      });
    }

    var brightMat = mat(BRIGHT_FRAG, {
      tDiffuse: { value: null },
      uThreshold: { value: 0.92 },
      uKnee: { value: 0.55 }
    });
    var blurMat = mat(BLUR_FRAG, {
      tDiffuse: { value: null },
      uDir: { value: new THREE.Vector2() }
    });
    var compMat = mat(COMP_FRAG, {
      tDiffuse: { value: null },
      tBloom: { value: null },
      uResolution: { value: new THREE.Vector2(w, h) },
      uTime: { value: 0 },
      uBloom: { value: 0.85 },
      uExposure: { value: 1.25 },
      uCA: { value: 0.0055 },
      uGrain: { value: 0.045 },
      uVignette: { value: 0.55 }
    });

    function blit(material, target) {
      quad.material = material;
      renderer.setRenderTarget(target);
      renderer.render(quadScene, quadCam);
    }

    function blurPasses(srcTex, iterations, radius) {
      var tx = 1 / bw, ty = 1 / bh;
      var input = srcTex;
      for (var i = 0; i < iterations; i++) {
        blurMat.uniforms.tDiffuse.value = input;
        blurMat.uniforms.uDir.value.set(tx * radius, 0);
        blit(blurMat, blurA);
        blurMat.uniforms.tDiffuse.value = blurA.texture;
        blurMat.uniforms.uDir.value.set(0, ty * radius);
        blit(blurMat, blurB);
        input = blurB.texture;
        radius *= 1.9;
      }
      return input;
    }

    function render(scene, camera, time) {
      renderer.setRenderTarget(sceneRT);
      renderer.clear();
      renderer.render(scene, camera);

      brightMat.uniforms.tDiffuse.value = sceneRT.texture;
      blit(brightMat, brightRT);

      var bloomTex = blurPasses(brightRT.texture, 3, 1.0);

      compMat.uniforms.tDiffuse.value = sceneRT.texture;
      compMat.uniforms.tBloom.value = bloomTex;
      compMat.uniforms.uTime.value = time % 1000;
      blit(compMat, null);
    }

    function setSize(cssW, cssH, pixelRatio) {
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(cssW, cssH, false);
      renderer.getDrawingBufferSize(size);
      w = Math.max(2, size.x);
      h = Math.max(2, size.y);
      sceneRT.setSize(w, h);
      bw = Math.max(2, Math.floor(w / 2));
      bh = Math.max(2, Math.floor(h / 2));
      brightRT.setSize(bw, bh);
      blurA.setSize(bw, bh);
      blurB.setSize(bw, bh);
      compMat.uniforms.uResolution.value.set(w, h);
    }

    return {
      render: render,
      setSize: setSize,
      uniforms: compMat.uniforms,
      setBloom: function (v) { compMat.uniforms.uBloom.value = v; },
      sceneTarget: sceneRT
    };
  }

  ND.post = { create: create };
})(window);
