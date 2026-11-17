/* util.js — seeded randomness, noise and small math helpers. */
(function (global) {
  'use strict';

  var ND = global.ND = global.ND || {};

  function hashString(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), 1 | t);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rng(seed) {
    var r = mulberry32(hashString(String(seed)));
    return {
      next: r,
      range: function (a, b) { return a + (b - a) * r(); },
      int: function (a, b) { return Math.floor(a + (b - a + 1) * r()); },
      pick: function (arr) { return arr[Math.floor(r() * arr.length) % arr.length]; },
      chance: function (p) { return r() < p; },
      sign: function () { return r() < 0.5 ? -1 : 1; }
    };
  }

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(a, b, x) {
    var t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function hash2(x, y) {
    var h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  // value noise, smooth, cheap
  function noise2(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y);
    var tx = x - xi, ty = y - yi;
    tx = tx * tx * (3 - 2 * tx);
    ty = ty * ty * (3 - 2 * ty);
    var a = hash2(xi, yi), b = hash2(xi + 1, yi);
    var c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
    var top = a + (b - a) * tx;
    var bot = c + (d - c) * tx;
    return top + (bot - top) * ty;
  }

  function fbm2(x, y, oct) {
    var sum = 0, amp = 1, norm = 0;
    for (var i = 0; i < (oct || 4); i++) {
      sum += amp * noise2(x, y);
      norm += amp;
      x *= 2.03; y *= 2.03; amp *= 0.5;
    }
    return sum / norm;
  }

  ND.util = {
    hashString: hashString, rng: rng, mulberry32: mulberry32,
    clamp: clamp, lerp: lerp, smoothstep: smoothstep,
    hash2: hash2, noise2: noise2, fbm2: fbm2
  };
})(window);
