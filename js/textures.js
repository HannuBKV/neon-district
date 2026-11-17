/* textures.js — every sign in the city is drawn here with canvas 2D at load time.
   No image files: glyphs are procedural strokes, latin words use the system font. */
(function (global) {
  'use strict';

  var ND = global.ND;
  var U = ND.util;

  // Stroke patterns on a normalised grid: enough structure to read as CJK signage.
  var GLYPHS = [
    [[0.16, 0.24, 0.84, 0.24], [0.5, 0.24, 0.5, 0.86], [0.26, 0.58, 0.74, 0.58]],
    [[0.18, 0.16, 0.82, 0.16], [0.18, 0.16, 0.18, 0.84], [0.82, 0.16, 0.82, 0.84], [0.18, 0.84, 0.82, 0.84]],
    [[0.2, 0.2, 0.8, 0.2], [0.2, 0.52, 0.8, 0.52], [0.2, 0.84, 0.8, 0.84]],
    [[0.5, 0.14, 0.5, 0.88], [0.22, 0.22, 0.78, 0.22], [0.18, 0.56, 0.82, 0.56], [0.26, 0.86, 0.74, 0.86]],
    [[0.5, 0.14, 0.5, 0.86], [0.2, 0.4, 0.8, 0.72], [0.8, 0.4, 0.2, 0.72]],
    [[0.18, 0.18, 0.18, 0.84], [0.18, 0.18, 0.8, 0.18], [0.18, 0.5, 0.62, 0.5], [0.18, 0.84, 0.8, 0.84], [0.72, 0.5, 0.72, 0.84]],
    [[0.22, 0.16, 0.78, 0.16], [0.22, 0.16, 0.22, 0.86], [0.5, 0.42, 0.5, 0.86], [0.78, 0.16, 0.78, 0.86], [0.22, 0.62, 0.78, 0.62]],
    [[0.5, 0.12, 0.5, 0.9], [0.2, 0.32, 0.8, 0.32], [0.28, 0.7, 0.72, 0.7], [0.36, 0.9, 0.64, 0.9]]
  ];

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function strokeGlyph(ctx, x, y, size, pattern, width) {
    ctx.lineWidth = width;
    ctx.lineCap = 'square';
    for (var i = 0; i < pattern.length; i++) {
      var s = pattern[i];
      ctx.beginPath();
      ctx.moveTo(x + s[0] * size, y + s[1] * size);
      ctx.lineTo(x + s[2] * size, y + s[3] * size);
      ctx.stroke();
    }
  }

  // Two passes: a wide, blurred halo and a thin hot core. That is what makes a
  // flat colour read as a neon tube instead of a glowing rectangle.
  function drawPass(ctx, color, pass, drawFn) {
    ctx.save();
    if (pass === 0) {
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 22;
      ctx.globalAlpha = 0.55;
    } else {
      ctx.strokeStyle = '#ffffff';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = color;
      ctx.shadowBlur = 7;
      ctx.globalAlpha = 0.95;
    }
    drawFn(pass);
    ctx.restore();
  }

  function signTexture(text, colorHex, kind, seed) {
    var rand = U.rng(seed).next;
    var vertical = kind === 'blade' || kind === 'glyph';
    var w = vertical ? 160 : 512;
    var h = vertical ? 512 : 160;
    var c = makeCanvas(w, h);
    var ctx = c.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    var glyphLayout = null;
    if (kind === 'glyph') {
      glyphLayout = [];
      var n = 3 + Math.floor(rand() * 2);
      var pad = 16;
      var cell = (h - pad * 2) / n;
      for (var g = 0; g < n; g++) {
        glyphLayout.push({
          pat: GLYPHS[Math.floor(rand() * GLYPHS.length)],
          y: pad + cell * g + cell * 0.12,
          size: cell * 0.72
        });
      }
    }

    var body = function (pass) {
      if (kind === 'glyph') {
        for (var g2 = 0; g2 < glyphLayout.length; g2++) {
          var it = glyphLayout[g2];
          strokeGlyph(ctx, 16 + 0, it.y, it.size, it.pat, pass === 0 ? 11 : 4.5);
        }
      } else if (kind === 'blade') {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var size = Math.min(96, (h - 60) / Math.max(2, text.length) * 1.45);
        ctx.font = '800 ' + size + 'px ui-sans-serif, system-ui, sans-serif';
        for (var i = 0; i < text.length; i++) {
          ctx.fillText(text[i], w / 2, 30 + size * (i + 0.52) * 1.02);
        }
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var fs = Math.min(104, (w - 70) / Math.max(4, text.length) * 1.62);
        ctx.font = '800 ' + fs + 'px ui-sans-serif, system-ui, sans-serif';
        ctx.fillText(text, w / 2, h / 2 + 4);
      }
    };

    // tube frame
    var frame = function (pass) {
      ctx.lineWidth = pass === 0 ? 9 : 3;
      ctx.strokeRect(10, 10, w - 20, h - 20);
    };

    drawPass(ctx, colorHex, 0, function (p) { frame(p); body(p); });
    drawPass(ctx, colorHex, 1, function (p) { frame(p); body(p); });

    // faint scanlines keep big boards from reading as flat fill
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#000000';
    for (var y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1.5);
    ctx.globalAlpha = 1;

    var tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }


  // a strip of lit ground-floor shop windows, tiled along building bases
  function shopTexture() {
    var w = 512, h = 128;
    var c = makeCanvas(w, h);
    var ctx = c.getContext('2d');
    var r = U.rng('shopfront').next;
    ctx.clearRect(0, 0, w, h);
    var x = 0;
    while (x < w) {
      var ww = 44 + r() * 68;
      var warm = r() < 0.66;
      var a = 0.30 + r() * 0.55;
      var base = warm ? '255,186,112' : '150,214,255';
      // glow bleed above the window
      var g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(' + base + ',0)');
      g.addColorStop(0.55, 'rgba(' + base + ',' + (a * 0.5).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + base + ',0)');
      ctx.fillStyle = g;
      ctx.fillRect(x + 3, 0, ww - 8, h);
      // the lit pane itself
      ctx.fillStyle = 'rgba(' + base + ',' + a.toFixed(3) + ')';
      ctx.fillRect(x + 5, 22, ww - 12, h - 46);
      // mullions and shelving inside
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      for (var m = 1; m < 4; m++) ctx.fillRect(x + 5 + (ww - 12) * m / 4, 22, 2, h - 46);
      ctx.fillRect(x + 5, 22 + (h - 46) * 0.62, ww - 12, 2);
      x += ww;
    }
    // horizontal banding so it reads as glazing, not a light bar
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    for (var y = 26; y < h - 20; y += 7) ctx.fillRect(0, y, w, 1);
    return new THREE.CanvasTexture(c);
  }

  // a soft round glow used for light pools and street lamps
  function glowTexture(size) {
    size = size || 128;
    var c = makeCanvas(size, size);
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.6)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.13)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(c);
  }

  // vertical smear for reflections on wet asphalt
  function smearTexture() {
    var w = 64, h = 256;
    var c = makeCanvas(w, h);
    var ctx = c.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.28, 'rgba(255,255,255,0.28)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // fade the sides so the quad does not read as a rectangle
    ctx.globalCompositeOperation = 'destination-in';
    var side = ctx.createLinearGradient(0, 0, w, 0);
    side.addColorStop(0, 'rgba(0,0,0,0)');
    side.addColorStop(0.28, 'rgba(0,0,0,1)');
    side.addColorStop(0.72, 'rgba(0,0,0,1)');
    side.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = side;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    // horizontal wobble so it does not read as a clean gradient
    ctx.globalCompositeOperation = 'destination-out';
    for (var i = 0; i < 34; i++) {
      var y = Math.random() * h;
      ctx.fillStyle = 'rgba(0,0,0,' + (0.12 + Math.random() * 0.4) + ')';
      ctx.fillRect(0, y, w, 1 + Math.random() * 3);
    }
    return new THREE.CanvasTexture(c);
  }

  ND.textures = {
    signTexture: signTexture,
    shopTexture: shopTexture,
    glowTexture: glowTexture,
    smearTexture: smearTexture
  };
})(window);
