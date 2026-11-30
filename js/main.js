/* main.js — renderer, controls, camera, menu, quality and the frame loop. */
(function () {
  'use strict';

  var ND = window.ND;
  var U = ND.util;

  var canvas = document.getElementById('view');
  var loader = document.getElementById('loader');
  var loaderBar = document.getElementById('loader-bar');
  var loaderLabel = document.getElementById('loader-label');
  var menu = document.getElementById('menu');
  var hud = document.getElementById('hud');
  var statsEl = document.getElementById('stats');
  var hintEl = document.getElementById('hint');

  var SEED = 'neon-district';
  var STORE_KEY = 'neon-district-quality';

  var renderer, world, post, camera;
  var running = false, locked = false, ready = false;
  var yaw = 0, pitch = 0;
  var player = { pos: new THREE.Vector3(0, 3.4, 132), vel: new THREE.Vector3() };
  var keys = {};
  var t = 0, last = performance.now();
  var fpsAcc = 0, fpsFrames = 0, fpsVal = 0, statsVisible = false;
  var flightTarget = null;
  var entered = false;
  var attract = true;

  var VIEWPOINTS = [
    { name: 'The avenue', pos: [0, 3.4, 132], look: [0, 12, -120] },
    { name: 'Under the expressway', pos: [0, 3.0, -150], look: [0, 40, -230] },
    { name: 'Above the avenue', pos: [0, 118, 70], look: [0, 20, -280] },
    { name: 'The hologram', pos: [-16, 26, -120], look: [0, 66, -250] },
    { name: 'Above it all', pos: [0, 250, 250], look: [0, 20, -260] },
    { name: 'Back alley', pos: [46, 2.6, -30], look: [70, 8, -46] }
  ];

  /* ------------------------------------------------------------- renderer */
  function pickQuality() {
    var stored = null;
    try { stored = localStorage.getItem(STORE_KEY); } catch (e) {}
    if (stored === 'low' || stored === 'medium' || stored === 'high') return stored;
    var mem = navigator.deviceMemory || 8;
    var mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (mem <= 2) return 'low';
    if (mobile && mem <= 4) return 'low';
    if (mobile) return 'medium';
    return 'high';
  }

  var quality = pickQuality();

  function pixelRatio() {
    var dpr = window.devicePixelRatio || 1;
    if (quality === 'low') return Math.min(1, dpr);
    if (quality === 'medium') return Math.min(1.25, dpr);
    return Math.min(1.5, dpr);
  }

  function initRenderer() {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false
    });
    renderer.setClearColor(0x05040a, 1);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputEncoding = THREE.LinearEncoding;
    renderer.info.autoReset = false;
  }

  /* --------------------------------------------------------------- camera */
  function setView(v, instant) {
    var p = new THREE.Vector3(v.pos[0], v.pos[1], v.pos[2]);
    var l = new THREE.Vector3(v.look[0], v.look[1], v.look[2]);
    var dx = l.x - p.x, dy = l.y - p.y, dz = l.z - p.z;
    var targetYaw = Math.atan2(-dx, -dz);
    var targetPitch = Math.atan2(dy, Math.hypot(dx, dz));
    if (instant) {
      player.pos.copy(p);
      yaw = targetYaw;
      pitch = targetPitch;
      flightTarget = null;
      return;
    }
    flightTarget = {
      from: player.pos.clone(), to: p,
      fromYaw: yaw, toYaw: targetYaw,
      fromPitch: pitch, toPitch: targetPitch,
      k: 0
    };
  }

  function shortestAngle(a, b) {
    var d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  /* --------------------------------------------------------------- update */
  function updatePlayer(dt) {
    if (flightTarget) {
      flightTarget.k = Math.min(1, flightTarget.k + dt * 1.25);
      var e = flightTarget.k < 0.5
        ? 2 * flightTarget.k * flightTarget.k
        : 1 - Math.pow(-2 * flightTarget.k + 2, 2) / 2;
      player.pos.lerpVectors(flightTarget.from, flightTarget.to, e);
      yaw = flightTarget.fromYaw + shortestAngle(flightTarget.fromYaw, flightTarget.toYaw) * e;
      pitch = U.lerp(flightTarget.fromPitch, flightTarget.toPitch, e);
      if (flightTarget.k >= 1) flightTarget = null;
      return;
    }

    var speed = (keys['shift'] ? 42 : 15) * (keys['alt'] ? 0.35 : 1);
    var fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    var right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    var wish = new THREE.Vector3();
    if (keys['w']) wish.add(fwd);
    if (keys['s']) wish.sub(fwd);
    if (keys['d']) wish.add(right);
    if (keys['a']) wish.sub(right);
    if (keys['e']) wish.y += 1;
    if (keys['q']) wish.y -= 1;
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(speed);

    // a little inertia so you drift like you weigh something
    player.vel.lerp(wish, 1 - Math.pow(0.0016, dt));
    player.pos.addScaledVector(player.vel, dt);

    resolveCollisions(player.pos);
    player.pos.y = U.clamp(player.pos.y, 1.7, 300);
  }

  function resolveCollisions(p) {
    var list = world.colliders;
    var pad = 0.85;
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      var top = (b.base || 0) + b.h;
      if (p.y > top + 0.4 || p.y < (b.base || 0) - 0.4) continue;
      var hx = b.w / 2 + pad, hz = b.d / 2 + pad;
      var dx = p.x - b.x, dz = p.z - b.z;
      if (Math.abs(dx) < hx && Math.abs(dz) < hz) {
        var ox = hx - Math.abs(dx);
        var oz = hz - Math.abs(dz);
        if (ox < oz) p.x = b.x + Math.sign(dx || 1) * hx;
        else p.z = b.z + Math.sign(dz || 1) * hz;
        player.vel.multiplyScalar(0.4);
      }
    }
  }

  /* -------------------------------------------------------------- controls */
  function bindControls() {
    document.addEventListener('keydown', function (e) {
      var k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'q', 'e'].indexOf(k) >= 0) keys[k] = true;
      if (k === 'shift') keys['shift'] = true;
      if (k === 'alt') keys['alt'] = true;
      if (k >= '1' && k <= '6') {
        var vp = VIEWPOINTS[parseInt(k, 10) - 1];
        if (vp) setView(vp, false);
      }
      if (k === 'h') toggleStats();
      if (k === 'm') toggleSound();
      if (k === 'escape' && locked) document.exitPointerLock();
      if (k === ' ') e.preventDefault();
    });
    document.addEventListener('keyup', function (e) {
      var k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'q', 'e'].indexOf(k) >= 0) keys[k] = false;
      if (k === 'shift') keys['shift'] = false;
      if (k === 'alt') keys['alt'] = false;
    });

    function requestLock() {
      try {
        var p = canvas.requestPointerLock();
        if (p && p.catch) p.catch(function () { /* gesture rejected */ });
      } catch (e) { /* older browsers */ }
    }

    canvas.addEventListener('click', function () {
      if (!ready || locked) return;
      requestLock();
    });

    document.addEventListener('pointerlockchange', function () {
      locked = document.pointerLockElement === canvas;
      if (locked) {
        menu.classList.add('hidden');
        hud.classList.add('on');
        if (!entered) {
          entered = true;
          ND.audio.start();
          hintEl.classList.add('show');
          setTimeout(function () { hintEl.classList.remove('show'); }, 9000);
        }
      } else if (ready) {
        menu.classList.remove('hidden');
        hud.classList.remove('on');
      }
    });

    document.addEventListener('mousemove', function (e) {
      if (!locked) return;
      yaw -= e.movementX * 0.0021;
      pitch -= e.movementY * 0.0021;
      pitch = U.clamp(pitch, -1.45, 1.45);
      flightTarget = null;
    });

    window.addEventListener('resize', function () {
      if (!post) return;
      post.setSize(window.innerWidth, window.innerHeight, pixelRatio());
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    });

    document.getElementById('enter').addEventListener('click', function () {
      requestLock();
    });

    document.querySelectorAll('.quality button').forEach(function (b) {
      if (b.dataset.q === quality) b.classList.add('on');
      b.addEventListener('click', function () {
        try { localStorage.setItem(STORE_KEY, b.dataset.q); } catch (e) {}
        location.reload();
      });
    });

    var soundBtn = document.getElementById('sound-btn');
    if (soundBtn) soundBtn.addEventListener('click', toggleSound);
  }

  function toggleSound() {
    if (!ND.audio.hasStarted()) { ND.audio.start(); return; }
    ND.audio.setEnabled(!ND.audio.isEnabled());
    updateSoundLabel();
  }

  function updateSoundLabel() {
    var soundBtn = document.getElementById('sound-btn');
    if (soundBtn) soundBtn.textContent = ND.audio.isEnabled() ? 'sound on' : 'sound off';
  }

  function toggleStats() {
    statsVisible = !statsVisible;
    statsEl.classList.toggle('on', statsVisible);
  }

  /* ------------------------------------------------------------------ boot */
  function setProgress(p, label) {
    loaderBar.style.width = Math.round(p * 100) + '%';
    if (label) loaderLabel.textContent = label;
  }

  function boot() {
    var stages = [
      ['surveying the district', function () { initRenderer(); }],
      ['laying down the streets', function () { /* ground shader comes up with the scene */ }],
      ['raising the towers', function () {
        world = ND.scene.create({ seed: SEED, quality: quality });
        camera = world.camera;
      }],
      ['lighting the signs', function () {
        post = ND.post.create(renderer, { samples: quality === 'high' ? 4 : (quality === 'medium' ? 2 : 0) });
        post.setSize(window.innerWidth, window.innerHeight, pixelRatio());
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
      }],
      ['compiling shaders', function () { renderer.compile(world.scene, camera); }],
      ['switching on the rain', function () {
        setView(VIEWPOINTS[0], true);
        camera.position.copy(player.pos);
        camera.rotation.set(pitch, yaw, 0);
        ready = true;
        updateSoundLabel();
        requestAnimationFrame(frame);
        loader.classList.add('hidden');
        menu.classList.remove('hidden');
      }]
    ];

    var i = 0;
    function step() {
      if (i >= stages.length) return;
      var st = stages[i];
      setProgress(i / stages.length, st[0]);
      // setTimeout, not rAF: a hidden tab throttles rAF to a crawl and the
      // loader would appear to hang during a long build
      setTimeout(function () {
        try {
          st[1]();
        } catch (err) {
          console.error(err);
          loaderLabel.textContent = 'failed: ' + err.message;
          return;
        }
        i++;
        setTimeout(step, 16);
      }, 16);
    }
    step();
  }

  /* ------------------------------------------------------------------ loop */
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.06, (now - last) / 1000);
    last = now;
    t += dt;

    if (locked) {
      updatePlayer(dt);
    } else if (attract && !entered) {
      // slow attract-mode drift while the menu is up
      player.pos.z = 132 + Math.sin(t * 0.09) * 26;
      player.pos.y = 3.6 + Math.sin(t * 0.31) * 0.35;
      player.pos.x = Math.sin(t * 0.07) * 4;
      yaw = Math.sin(t * 0.05) * 0.10;
      pitch = 0.02 + Math.sin(t * 0.13) * 0.01;
    }

    camera.position.copy(player.pos);
    camera.rotation.set(pitch, yaw, 0);

    world.update(dt, t, camera);
    renderer.info.reset();
    post.render(world.scene, camera, t);

    fpsAcc += dt;
    fpsFrames++;
    if (fpsAcc > 0.5) {
      fpsVal = fpsFrames / fpsAcc;
      fpsAcc = 0;
      fpsFrames = 0;
      if (statsVisible) {
        var info = renderer.info.render;
        statsEl.textContent =
          Math.round(fpsVal) + ' fps · ' + info.calls + ' draws · ' +
          (info.triangles / 1000).toFixed(0) + 'k tris · ' + quality;
      }
    }
  }

  window.NDAPP = {
    get world() { return world; },
    get renderer() { return renderer; },
    get post() { return post; },
    get player() { return player; },
    setView: setView,
    setAttract: function (v) { attract = v; },
    tick: function (dt) { updatePlayer(dt); },
    debugLock: function (v) {
      locked = !!v;
      if (locked) { menu.classList.add('hidden'); hud.classList.add('on'); entered = true; }
      else { menu.classList.remove('hidden'); hud.classList.remove('on'); }
    },
    viewpoints: VIEWPOINTS,
    enter: function () { running = true; },
    quality: quality
  };

  bindControls();
  boot();
})();
