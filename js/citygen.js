/* citygen.js — the layout. Buildings, signs, lamps, traffic lanes and props are
   all placed here as plain data; scene.js turns it into GPU buffers. */
(function (global) {
  'use strict';

  var ND = global.ND;
  var U = ND.util;

  var AVENUE_HALF = 13;     // half width of the main avenue
  var PITCH = 72;           // block pitch (block + street)
  var STREET = 16;          // street width between blocks
  var BLOCK = PITCH - STREET;
  var Z_BLOCKS = 18;
  var Z_START = -560;
  var X_BLOCKS = 4;         // blocks on each side of the avenue
  var DOWNTOWN = -140;      // z of the tall core

  var NEON = [
    { hex: '#33f0ff', rgb: [0.20, 0.94, 1.00] },
    { hex: '#ff2e88', rgb: [1.00, 0.18, 0.53] },
    { hex: '#ffb648', rgb: [1.00, 0.71, 0.28] },
    { hex: '#8cff5a', rgb: [0.55, 1.00, 0.35] },
    { hex: '#c65bff', rgb: [0.78, 0.36, 1.00] },
    { hex: '#ff5a3c', rgb: [1.00, 0.35, 0.24] }
  ];

  var SIGN_WORDS = [
    'NEON', 'RAMEN', '24H', 'HOTEL', 'CLINIC', 'CYBER', 'NOODLE', 'DATA',
    'VOID', 'ARCADE', 'SYNTH', 'PACHINKO', 'MASSAGE', 'EXCHANGE', 'KARAOKE',
    'BODYSHOP', 'LOTUS', 'AFTERLIFE', '0G', 'NIGHT MARKET', 'IMPLANTS', 'NO SIGNAL'
  ];

  function splitRect(rect, depth, r, out) {
    var w = rect.x1 - rect.x0, d = rect.z1 - rect.z0;
    if (depth <= 0 || (w < 16 && d < 16) || (w * d < 260 && r.chance(0.5))) {
      out.push(rect);
      return;
    }
    var alongX = w > d;
    var t = r.range(0.38, 0.62);
    if (alongX) {
      var mx = rect.x0 + w * t;
      splitRect({ x0: rect.x0, x1: mx, z0: rect.z0, z1: rect.z1 }, depth - 1, r, out);
      splitRect({ x0: mx, x1: rect.x1, z0: rect.z0, z1: rect.z1 }, depth - 1, r, out);
    } else {
      var mz = rect.z0 + d * t;
      splitRect({ x0: rect.x0, x1: rect.x1, z0: rect.z0, z1: mz }, depth - 1, r, out);
      splitRect({ x0: rect.x0, x1: rect.x1, z0: mz, z1: rect.z1 }, depth - 1, r, out);
    }
  }

  function generate(seed) {
    var r = U.rng(seed);
    var buildings = [], signs = [], pools = [], shops = [], lamps = [], tubes = [], beacons = [];
    var cars = [], spans = [];
    var HW_Z = -186, HW_Y = 30, HW_W = 15;   // expressway deck

    // ---------------------------------------------------------------- blocks
    for (var j = 0; j < Z_BLOCKS; j++) {
      for (var side = -1; side <= 1; side += 2) {
        for (var k = 1; k <= X_BLOCKS; k++) {
          var bx0 = side * (AVENUE_HALF + (k - 1) * PITCH);
          var bx1 = side * (AVENUE_HALF + (k - 1) * PITCH + BLOCK);
          var x0 = Math.min(bx0, bx1), x1 = Math.max(bx0, bx1);
          var z0 = Z_START + j * PITCH, z1 = z0 + BLOCK;

          var lots = [];
          splitRect({ x0: x0, x1: x1, z0: z0, z1: z1 }, 2, r, lots);

          for (var li = 0; li < lots.length; li++) {
            var lot = lots[li];
            var inset = r.range(1.2, 3.2);
            var lx0 = lot.x0 + inset, lx1 = lot.x1 - inset;
            var lz0 = lot.z0 + inset, lz1 = lot.z1 - inset;
            if (lx1 - lx0 < 6 || lz1 - lz0 < 6) continue;

            var cx = (lx0 + lx1) / 2, cz = (lz0 + lz1) / 2;
            var w = lx1 - lx0, d = lz1 - lz0;

            var dc = Math.hypot(cx * 0.6, (cz - DOWNTOWN) * 0.95);
            var down = Math.exp(-Math.pow(dc / 200, 2));
            var h = r.range(12, 34) + down * r.range(30, 130);
            if (r.chance(0.10 + down * 0.25)) h *= r.range(1.25, 1.7);
            h = U.clamp(h, 9, 250);

            var tint = [
              r.range(0.028, 0.055),
              r.range(0.032, 0.060),
              r.range(0.048, 0.085)
            ];
            var glowPick = NEON[Math.floor(r.next() * NEON.length)].rgb;
            var hasGlow = r.chance(0.55);
            var glow = hasGlow ? glowPick : [0, 0, 0];
            var lit = r.range(0.16, 0.62);

            buildings.push({
              x: cx, z: cz, w: w, d: d, h: h, base: 0,
              seed: r.next(), tint: tint, glow: glow, lit: lit
            });

            // stepped crown on tall towers
            if (h > 70 && r.chance(0.55)) {
              buildings.push({
                x: cx, z: cz, w: w * r.range(0.45, 0.72), d: d * r.range(0.45, 0.72),
                h: r.range(12, 40), base: h,
                seed: r.next(), tint: tint, glow: glow, lit: lit * 0.8, crown: true
              });
            }
            // rooftop mast
            if (r.chance(down * 0.5 + 0.12) && h > 40) {
              var mastH = r.range(14, 46);
              buildings.push({
                x: cx + r.range(-w * 0.2, w * 0.2), z: cz + r.range(-d * 0.2, d * 0.2),
                w: r.range(1.2, 2.6), d: r.range(1.2, 2.6), h: mastH, base: h,
                seed: r.next(), tint: [0.02, 0.02, 0.03], glow: glow, lit: 0.05, mast: true
              });
              beacons.push({ x: cx, y: h + mastH, z: cz, color: [1, 0.15, 0.2] });
            }

            // rooftop clutter: plant, tanks and stair huts
            if (h > 22) {
              var nClutter = r.int(1, 3);
              for (var cl = 0; cl < nClutter; cl++) {
                var cw2 = r.range(1.6, 4.6), cd2 = r.range(1.6, 4.6), ch2 = r.range(1.2, 4.2);
                buildings.push({
                  x: cx + r.range(-w * 0.3, w * 0.3), z: cz + r.range(-d * 0.3, d * 0.3),
                  w: cw2, d: cd2, h: ch2, base: h,
                  seed: r.next(), tint: [0.024, 0.025, 0.032],
                  glow: [0, 0, 0], lit: 0.0, clutter: true
                });
              }
            }

            // signage facing the avenue / nearest street
            var faceAvenue = Math.abs(cx) < 90;
            if (faceAvenue && r.chance(0.85)) {
              var dirX = cx > 0 ? -1 : 1;
              var sx = dirX < 0 ? lx0 : lx1;
              var nSigns = r.int(1, 3);
              for (var s = 0; s < nSigns; s++) {
                var kindRoll = r.next();
                var kind = kindRoll < 0.34 ? 'glyph' : (kindRoll < 0.62 ? 'blade' : 'board');
                var sgW, sgH;
                if (kind === 'glyph') { sgW = r.range(2.4, 3.6); sgH = sgW * r.range(3.2, 5.0); }
                else if (kind === 'blade') { sgW = r.range(1.6, 2.6); sgH = sgW * r.range(3.4, 5.2); }
                else { sgW = r.range(6, Math.min(13, d * 0.7)); sgH = sgW * r.range(0.26, 0.40); }

                var sy = r.range(Math.min(9, h * 0.35), Math.max(11, h * 0.85));
                var sz = cz + r.range(-d * 0.28, d * 0.28);

                // blade signs stick out perpendicular to the facade
                var rotY = dirX < 0 ? -Math.PI / 2 : Math.PI / 2;
                var off = 0.35;
                var sxp = sx + dirX * off;
                if (kind === 'blade') {
                  rotY = 0;
                  sxp = sx + dirX * (sgW * 0.5 + 0.3);
                }
                var neonEntry = NEON[Math.floor(r.next() * NEON.length)];
                var word = SIGN_WORDS[Math.floor(r.next() * SIGN_WORDS.length)];
                signs.push({
                  x: sxp, y: sy, z: sz, w: sgW, h: sgH, rotY: rotY,
                  face: [dirX, 0, 0], kind: kind, word: word,
                  hex: neonEntry.hex, rgb: neonEntry.rgb,
                  seed: r.next(), flicker: r.range(0.25, 1.0)
                });

                // wet-asphalt reflection under the sign
                if (r.chance(0.75)) {
                  pools.push({
                    x: sxp, z: sz, dirX: dirX,
                    w: sgW * 1.1, len: r.range(9, 22),
                    hex: neonEntry.hex, seed: r.next()
                  });
                }
              }
            }

            // ground-floor shopfronts: the warm band that makes streets live
            if (r.chance(0.88)) {
              var shH = r.range(2.2, 4.0);
              shops.push({
                x: (dirX < 0 ? lx0 : lx1) + dirX * 0.08,
                y: r.range(1.6, 2.4) + shH * 0.5,
                z: cz + r.range(-d * 0.2, d * 0.2),
                w: Math.min(d * r.range(0.7, 0.95), 24), h: shH,
                rotY: dirX < 0 ? -Math.PI / 2 : Math.PI / 2,
                dim: r.range(0.45, 1.0)
              });
            }
            if (r.chance(0.4)) {
              var shH2 = r.range(2.0, 3.4);
              shops.push({
                x: cx + r.range(-w * 0.2, w * 0.2), y: 1.8 + shH2 * 0.5,
                z: lz1 + 0.08, w: Math.min(w * 0.75, 20), h: shH2, rotY: 0,
                dim: r.range(0.4, 0.9)
              });
            }

            // rooftop billboard facing the avenue
            if (h > 48 && r.chance(0.4)) {
              var bbNeon = NEON[Math.floor(r.next() * NEON.length)];
              signs.push({
                x: cx, y: h + r.range(6, 12), z: cz + d * 0.35,
                w: r.range(14, 26), h: r.range(4.5, 8), rotY: 0,
                face: [0, 0, 1], kind: 'board',
                word: SIGN_WORDS[Math.floor(r.next() * SIGN_WORDS.length)],
                hex: bbNeon.hex, rgb: bbNeon.rgb,
                seed: r.next(), flicker: 0.15, roof: true
              });
            }

            // neon tubes along the leading edges
            if (hasGlow && r.chance(0.5)) {
              var edgeX = dirX < 0 ? lx0 : lx1;
              tubes.push({
                x: edgeX, y: h * 0.5, z: cz, len: h * 0.95, axis: 'y',
                color: glow, thickness: r.range(0.12, 0.28)
              });
            }
          }
        }
      }
    }

    // ------------------------------------------------- distant backdrop
    // Silhouette towers beyond the playable grid: the horizon needs a skyline,
    // not a wall of fog. Heavy fog turns them into a band of lit windows.
    for (var ring = 0; ring < 3; ring++) {
      var radius = 640 + ring * 200;
      var count = 30 + ring * 10;
      for (var bi2 = 0; bi2 < count; bi2++) {
        var ang = (bi2 / count) * Math.PI * 2 + r.range(-0.06, 0.06);
        var rr = radius + r.range(-70, 70);
        var dbx = Math.cos(ang) * rr, dbz = Math.sin(ang) * rr;
        if (Math.abs(dbx) < 55 && dbz < -420) continue;   // keep the vista open
        buildings.push({
          x: dbx, z: dbz, w: r.range(24, 64), d: r.range(24, 64),
          h: r.range(50, 210) * (1 - ring * 0.12), base: 0,
          seed: r.next(), tint: [0.030, 0.032, 0.050],
          glow: r.chance(0.25) ? NEON[Math.floor(r.next() * NEON.length)].rgb : [0, 0, 0],
          lit: r.range(0.10, 0.34), backdrop: true
        });
      }
    }

    // -------------------------------------------------------- skybridges
    // bridges over the avenue, the thing every cyberpunk street has
    var bridgeZ = [-330, -244, -96, 18, 96, 210, 330];
    for (var bzi = 0; bzi < bridgeZ.length; bzi++) {
      if (Math.abs(bridgeZ[bzi] - HW_Z) < 30) continue;
      var by = r.range(22, 52);
      buildings.push({
        x: 0, z: bridgeZ[bzi], w: 34, d: r.range(5, 9), h: r.range(4.5, 7), base: by,
        seed: r.next(), tint: [0.035, 0.036, 0.05],
        glow: NEON[Math.floor(r.next() * NEON.length)].rgb, lit: 0.45, bridge: true
      });
      tubes.push({ x: 0, y: by + 0.4, z: bridgeZ[bzi], len: 34, axis: 'x', color: [0.45, 0.85, 1.0], thickness: 0.12 });
    }

    // -------------------------------------------------------- avenue lamps
    for (var z = Z_START; z < 504; z += 26) {
      for (var sx2 = -1; sx2 <= 1; sx2 += 2) {
        lamps.push({ x: sx2 * (AVENUE_HALF - 1.2), y: 8.4, z: z + 6 });
        tubes.push({
          x: sx2 * (AVENUE_HALF - 1.2), y: 4.2, z: z + 6, len: 8.4,
          axis: 'y', color: [1.0, 0.62, 0.28], thickness: 0.16
        });
      }
    }

    // --------------------------------------------------- elevated expressway
    spans.push({ x0: -340, x1: 340, z: HW_Z, y: HW_Y, w: HW_W, axis: 'x' });
    for (var px = -320; px <= 320; px += 64) {
      if (Math.abs(px) < 18) continue;  // clear span over the avenue
      lamps.push({ x: px, y: HW_Y + 6, z: HW_Z - HW_W * 0.5, highway: true });
      tubes.push({ x: px, y: (HW_Y) * 0.5, z: HW_Z, len: HW_Y, axis: 'y', color: [0.5, 0.55, 0.7], thickness: 0.9 });
    }

    // ------------------------------------------------------------- traffic
    var laneX = [-9.4, -3.2, 3.2, 9.4];
    for (var l = 0; l < laneX.length; l++) {
      var dirZ = laneX[l] < 0 ? 1 : -1;
      var n = 22;
      for (var c = 0; c < n; c++) {
        cars.push({
          x: laneX[l] + r.range(-0.3, 0.3), y: 0.06, z: r.range(-500, 500),
          axis: 'z', dir: dirZ, speed: r.range(11, 21), len: r.range(4.2, 6.4),
          color: r.chance(0.25) ? [0.25, 0.85, 1.0] : [1.0, 0.92, 0.85],
          kind: 'ground'
        });
      }
    }
    for (var hl = 0; hl < 4; hl++) {
      var ly = HW_Y + 1.3 + (hl % 2) * 3.6;
      var lz = HW_Z - 4 + (hl % 2) * 8;
      var dirX = hl < 2 ? 1 : -1;
      for (var hc = 0; hc < 6; hc++) {
        cars.push({
          x: r.range(-330, 330), y: ly, z: lz,
          axis: 'x', dir: dirX, speed: r.range(18, 30), len: r.range(4.5, 7),
          color: r.chance(0.3) ? [1.0, 0.35, 0.75] : [1.0, 0.9, 0.8],
          kind: 'highway'
        });
      }
    }
    // sky lanes
    var skyLanes = [
      { x: -64, y: 52, axis: 'z', dir: 1 }, { x: 64, y: 58, axis: 'z', dir: -1 },
      { x: -30, y: 78, axis: 'z', dir: -1 }, { x: 30, y: 84, axis: 'z', dir: 1 },
      { z: 96, y: 66, axis: 'x', dir: 1 }, { z: -300, y: 74, axis: 'x', dir: -1 }
    ];
    for (var sl = 0; sl < skyLanes.length; sl++) {
      var lane = skyLanes[sl];
      for (var sc = 0; sc < 5; sc++) {
        cars.push({
          x: lane.axis === 'z' ? lane.x + r.range(-1.5, 1.5) : r.range(-320, 320),
          y: lane.y + r.range(-1, 1),
          z: lane.axis === 'z' ? r.range(-500, 500) : lane.z + r.range(-1.5, 1.5),
          axis: lane.axis, dir: lane.dir, speed: r.range(22, 40), len: r.range(5, 8),
          color: [0.45, 0.95, 1.0], kind: 'sky'
        });
      }
    }

    return {
      buildings: buildings,
      signs: signs,
      pools: pools,
      shops: shops,
      lamps: lamps,
      tubes: tubes,
      beacons: beacons,
      cars: cars,
      spans: spans,
      constants: {
        AVENUE_HALF: AVENUE_HALF, PITCH: PITCH, STREET: STREET,
        Z_START: Z_START, Z_BLOCKS: Z_BLOCKS, X_BLOCKS: X_BLOCKS, DOWNTOWN: DOWNTOWN
      },
      landmark: { hologram: { x: 0, y: 68, z: -250, w: 76, h: 38 } }
    };
  }

  ND.citygen = { generate: generate, NEON: NEON };
})(window);
