/* scene.js — turns the layout into a three.js scene: instanced towers with a
   custom facade shader, wet streets, neon signage, holograms, traffic and rain.
   Everything is one draw call per category. */
(function (global) {
  'use strict';

  var ND = global.ND;
  var U = ND.util;
  var S = ND.shaders;

  var UNIT_BOX = null;
  var UNIT_PLANE_XZ = null;

  function boxGeometry() {
    if (UNIT_BOX) return UNIT_BOX;
    UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
    UNIT_BOX.translate(0, 0.5, 0);   // base sits on y=0 so instance scale = height
    return UNIT_BOX;
  }

  function planeXZ() {
    if (UNIT_PLANE_XZ) return UNIT_PLANE_XZ;
    UNIT_PLANE_XZ = new THREE.PlaneGeometry(1, 1);
    UNIT_PLANE_XZ.rotateX(-Math.PI / 2);
    return UNIT_PLANE_XZ;
  }

  function create(opts) {
    var seed = opts.seed || 'neon-district';
    var quality = opts.quality || 'high';
    var city = opts.city || ND.citygen.generate(seed);
    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(64, 1, 0.4, 3000);
    camera.rotation.order = 'YXZ';

    var clock = { t: 0 };

    var uni = {
      uTime: { value: 0 },
      uFogDensity: { value: 0.0019 },
      uFogColor: { value: new THREE.Color(0.055, 0.017, 0.075) },
      uHaze: { value: new THREE.Color(0.28, 0.05, 0.20) }
    };

    // ------------------------------------------------------------------ sky
    var skyMat = new THREE.ShaderMaterial({
      uniforms: { uTime: uni.uTime },
      vertexShader: S.SKY_VERT,
      fragmentShader: S.SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false
    });
    var sky = new THREE.Mesh(new THREE.SphereGeometry(1600, 32, 20), skyMat);
    sky.frustumCulled = false;
    sky.renderOrder = -100;
    scene.add(sky);

    // --------------------------------------------------------------- ground
    var groundMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: uni.uTime,
        uFogDensity: uni.uFogDensity,
        uFogColor: uni.uFogColor,
        uHaze: uni.uHaze,
        uPitch: { value: city.constants.PITCH },
        uStreet: { value: city.constants.STREET },
        uAvenue: { value: city.constants.AVENUE_HALF }
      },
      vertexShader: S.GROUND_VERT,
      fragmentShader: S.GROUND_FRAG
    });
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.frustumCulled = false;
    scene.add(ground);

    // ------------------------------------------------------------ buildings
    var bGeo = boxGeometry();
    var bMat = new THREE.ShaderMaterial({
      uniforms: {
        uFogDensity: uni.uFogDensity,
        uFogColor: uni.uFogColor,
        uHaze: uni.uHaze
      },
      vertexShader: S.BUILDING_VERT,
      fragmentShader: S.BUILDING_FRAG
    });

    var B = city.buildings;
    var bMesh = new THREE.InstancedMesh(bGeo, bMat, B.length);
    bMesh.frustumCulled = false;
    var seeds = new Float32Array(B.length);
    var sizes = new Float32Array(B.length * 3);
    var tints = new Float32Array(B.length * 3);
    var glows = new Float32Array(B.length * 3);
    var lits = new Float32Array(B.length);
    var kinds = new Float32Array(B.length);
    var m4 = new THREE.Matrix4();
    var q = new THREE.Quaternion();
    var pos = new THREE.Vector3();
    var scl = new THREE.Vector3();

    for (var i = 0; i < B.length; i++) {
      var b = B[i];
      pos.set(b.x, b.base || 0, b.z);
      scl.set(b.w, b.h, b.d);
      m4.compose(pos, q, scl);
      bMesh.setMatrixAt(i, m4);
      seeds[i] = b.seed;
      sizes[i * 3] = b.w; sizes[i * 3 + 1] = b.h; sizes[i * 3 + 2] = b.d;
      tints[i * 3] = b.tint[0]; tints[i * 3 + 1] = b.tint[1]; tints[i * 3 + 2] = b.tint[2];
      glows[i * 3] = b.glow[0]; glows[i * 3 + 1] = b.glow[1]; glows[i * 3 + 2] = b.glow[2];
      lits[i] = b.lit;
      kinds[i] = b.crown ? 1 : (b.mast ? 2 : 0);
    }
    bGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    bGeo.setAttribute('aSize', new THREE.InstancedBufferAttribute(sizes, 3));
    bGeo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tints, 3));
    bGeo.setAttribute('aGlow', new THREE.InstancedBufferAttribute(glows, 3));
    bGeo.setAttribute('aLit', new THREE.InstancedBufferAttribute(lits, 1));
    bGeo.setAttribute('aKind', new THREE.InstancedBufferAttribute(kinds, 1));
    bMesh.instanceMatrix.needsUpdate = true;
    scene.add(bMesh);

    // --------------------------------------------------------------- signage
    var signMeshes = [];
    var poolMeshes = [];
    var smear = ND.textures.smearTexture();

    for (var si = 0; si < city.signs.length; si++) {
      var sg = city.signs[si];
      var tex = ND.textures.signTexture(sg.word, sg.hex, sg.kind, seed + ':sign' + si);
      var mat = new THREE.MeshBasicMaterial({
        map: tex,
        color: new THREE.Color(1.0, 1.0, 1.0),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
        opacity: 1
      });
      var mesh = new THREE.Mesh(new THREE.PlaneGeometry(sg.w, sg.h), mat);
      mesh.position.set(sg.x, sg.y, sg.z);
      mesh.rotation.y = sg.rotY;
      scene.add(mesh);
      signMeshes.push({
        mesh: mesh, mat: mat, base: 1,
        phase: sg.seed * 31.7, flicker: sg.flicker
      });
    }

    // wet-asphalt smears under the signs — the city's reflection of itself
    for (var pi = 0; pi < city.pools.length; pi++) {
      var pl = city.pools[pi];
      var pm = new THREE.MeshBasicMaterial({
        map: smear,
        color: new THREE.Color(pl.hex).multiplyScalar(0.85),
        transparent: true, blending: THREE.AdditiveBlending,
        depthWrite: false, toneMapped: false, opacity: 0.45
      });
      var pmesh = new THREE.Mesh(planeXZ().clone(), pm);
      pmesh.position.set(pl.x + pl.dirX * pl.len * 0.5, 0.035, pl.z);
      pmesh.rotation.y = pl.dirX < 0 ? -Math.PI / 2 : Math.PI / 2;
      pmesh.scale.set(pl.w, 1, pl.len);
      scene.add(pmesh);
      poolMeshes.push({ mesh: pmesh, mat: pm, phase: pl.seed * 21.3, base: 0.45 });
    }

    // ------------------------------------------------------- shopfront band
    var shopTex = ND.textures.shopTexture();
    shopTex.wrapS = THREE.RepeatWrapping;
    var shopGeo = new THREE.PlaneGeometry(1, 1);
    var shopMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: shopTex },
        uFogDensity: uni.uFogDensity,
        uFogColor: uni.uFogColor,
        uHaze: uni.uHaze
      },
      vertexShader: S.SHOP_VERT,
      fragmentShader: S.SHOP_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    var shopW = new Float32Array(Math.max(1, city.shops.length));
    var shopDim = new Float32Array(Math.max(1, city.shops.length));
    shopGeo.setAttribute('aW', new THREE.InstancedBufferAttribute(shopW, 1));
    shopGeo.setAttribute('aDim', new THREE.InstancedBufferAttribute(shopDim, 1));
    var shopMesh = new THREE.InstancedMesh(shopGeo, shopMat, Math.max(1, city.shops.length));
    shopMesh.frustumCulled = false;
    var shopQ = new THREE.Quaternion();
    var shopUp = new THREE.Vector3(0, 1, 0);
    var shopM = new THREE.Matrix4();
    var shopV = new THREE.Vector3();
    var shopS = new THREE.Vector3();
    for (var shi = 0; shi < city.shops.length; shi++) {
      var sh = city.shops[shi];
      shopQ.setFromAxisAngle(shopUp, sh.rotY);
      shopV.set(sh.x, sh.y, sh.z);
      shopS.set(sh.w, sh.h, 1);
      shopM.compose(shopV, shopQ, shopS);
      shopMesh.setMatrixAt(shi, shopM);
      shopW[shi] = sh.w;
      shopDim[shi] = sh.dim === undefined ? 1 : sh.dim;
    }
    shopMesh.instanceMatrix.needsUpdate = true;
    shopGeo.attributes.aW.needsUpdate = true;
    shopGeo.attributes.aDim.needsUpdate = true;
    scene.add(shopMesh);

    // ------------------------------------------------- neon tubes / strips
    var tubeColor = [];
    var tubes = city.tubes;
    var tMesh = new THREE.InstancedMesh(boxGeometry(), new THREE.MeshBasicMaterial({
      toneMapped: false, color: 0xffffff
    }), tubes.length);
    tMesh.frustumCulled = false;
    var tcol = new THREE.Color();
    for (var ti = 0; ti < tubes.length; ti++) {
      var tb = tubes[ti];
      var tall = tb.axis === 'y';
      pos.set(tb.x, tall ? tb.y - tb.len / 2 : tb.y, tb.z);
      scl.set(tall ? tb.thickness : tb.len, tall ? tb.len : tb.thickness, tall ? tb.thickness : tb.thickness);
      m4.compose(pos, q, scl);
      tMesh.setMatrixAt(ti, m4);
      tcol.setRGB(tb.color[0], tb.color[1], tb.color[2]).multiplyScalar(1.6);
      tMesh.setColorAt(ti, tcol);
    }
    tMesh.instanceMatrix.needsUpdate = true;
    if (tMesh.instanceColor) tMesh.instanceColor.needsUpdate = true;
    scene.add(tMesh);

    // ------------------------------------------------------- lamps and glows
    var glowTex = ND.textures.glowTexture(128);
    var lampPositions = [];
    var lampColors = [];
    for (var li = 0; li < city.lamps.length; li++) {
      var lp = city.lamps[li];
      lampPositions.push(lp.x, lp.y, lp.z);
      if (lp.highway) lampColors.push(0.85, 0.85, 1.0);
      else lampColors.push(1.0, 0.68, 0.34);
    }
    for (var bi = 0; bi < city.beacons.length; bi++) {
      var bc = city.beacons[bi];
      lampPositions.push(bc.x, bc.y, bc.z);
      lampColors.push(1.0, 0.10, 0.16);
    }
    var lampGeo = new THREE.BufferGeometry();
    lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(lampPositions, 3));
    lampGeo.setAttribute('color', new THREE.Float32BufferAttribute(lampColors, 3));
    var lampMat = new THREE.PointsMaterial({
      size: 6.5, map: glowTex, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, vertexColors: true,
      sizeAttenuation: true, opacity: 0.85, toneMapped: false
    });
    var lampPoints = new THREE.Points(lampGeo, lampMat);
    lampPoints.frustumCulled = false;
    scene.add(lampPoints);

    // light shafts under the street lamps
    var coneMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(1.0, 0.62, 0.30) }, uStrength: { value: 0.16 } },
      vertexShader: S.CONE_VERT,
      fragmentShader: S.CONE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    var coneGeo = new THREE.ConeGeometry(4.4, 9.0, 14, 1, true);
    var shaftCount = 0;
    for (var ci = 0; ci < city.lamps.length && shaftCount < 26; ci += 3) {
      var cl = city.lamps[ci];
      if (cl.highway) continue;
      var cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(cl.x, cl.y - 4.6, cl.z);
      cone.rotation.x = Math.PI;
      scene.add(cone);
      shaftCount++;
    }

    // ------------------------------------------------- elevated expressway
    for (var spi = 0; spi < city.spans.length; spi++) {
      var sp = city.spans[spi];
      var deckGeo = new THREE.BoxGeometry(sp.x1 - sp.x0, 1.8, sp.w);
      var deckMat = new THREE.MeshBasicMaterial({ color: 0x151a26, toneMapped: false });
      var deck = new THREE.Mesh(deckGeo, deckMat);
      deck.position.set((sp.x0 + sp.x1) / 2, sp.y, sp.z);
      scene.add(deck);
      // glowing guard rails
      for (var rz = -1; rz <= 1; rz += 2) {
        var railGeo = new THREE.BoxGeometry(sp.x1 - sp.x0, 0.16, 0.16);
        var railMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(0.35, 0.9, 1.0).multiplyScalar(1.7), toneMapped: false
        });
        var rail = new THREE.Mesh(railGeo, railMat);
        rail.position.set((sp.x0 + sp.x1) / 2, sp.y + 4.2, sp.z + rz * sp.w * 0.46);
        scene.add(rail);
      }
    }

    // --------------------------------------------------------------- traffic
    var carGeo = boxGeometry();
    var carMat = new THREE.ShaderMaterial({
      uniforms: {
        uFogDensity: uni.uFogDensity,
        uFogColor: uni.uFogColor,
        uHaze: uni.uHaze,
        uHead: { value: new THREE.Color(0.75, 0.90, 1.0) }
      },
      vertexShader: S.CAR_VERT,
      fragmentShader: S.CAR_FRAG
    });
    var carMeshes = [];

    var TRAIL_COUNT = 0;
    for (var ci2 = 0; ci2 < city.cars.length; ci2++) {
      if (city.cars[ci2].kind !== 'ground') TRAIL_COUNT++;
    }

    var carMesh = new THREE.InstancedMesh(carGeo, carMat, city.cars.length);
    carMesh.frustumCulled = false;
    scene.add(carMesh);

    var trailGeo = planeXZ().clone();
    var trailMat = new THREE.ShaderMaterial({
      uniforms: {
        uFogDensity: uni.uFogDensity,
        uFogColor: uni.uFogColor,
        uHaze: uni.uHaze
      },
      vertexShader: S.TRAIL_VERT,
      fragmentShader: S.TRAIL_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    var trailMesh = new THREE.InstancedMesh(trailGeo, trailMat, Math.max(1, TRAIL_COUNT));
    trailMesh.frustumCulled = false;
    var trailColors = new Float32Array(Math.max(1, TRAIL_COUNT) * 3);
    trailGeo.setAttribute('aColor', new THREE.InstancedBufferAttribute(trailColors, 3));
    scene.add(trailMesh);

    var cars = [];
    var trailIdx = 0;
    for (var cj = 0; cj < city.cars.length; cj++) {
      var c = city.cars[cj];
      var yaw = c.axis === 'z' ? (c.dir > 0 ? 0 : Math.PI) : (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
      var cq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      var car = {
        def: c, quat: cq, yaw: yaw,
        trailIndex: -1
      };
      if (c.kind !== 'ground') {
        car.trailIndex = trailIdx;
        trailColors[trailIdx * 3] = c.color[0] * 0.9;
        trailColors[trailIdx * 3 + 1] = c.color[1] * 0.9;
        trailColors[trailIdx * 3 + 2] = c.color[2] * 0.9;
        trailIdx++;
      }
      cars.push(car);
    }
    trailGeo.attributes.aColor.needsUpdate = true;

    // ------------------------------------------------------------ holograms
    var holo = city.landmark.hologram;
    var holoMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: uni.uTime,
        uColorA: { value: new THREE.Color(0.25, 0.95, 1.0) },
        uColorB: { value: new THREE.Color(1.0, 0.25, 0.65) }
      },
      vertexShader: S.HOLO_VERT,
      fragmentShader: S.HOLO_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    var holoMesh = new THREE.Mesh(new THREE.PlaneGeometry(holo.w, holo.h), holoMat);
    holoMesh.position.set(holo.x, holo.y, holo.z);
    scene.add(holoMesh);

    // a slow ring around downtown
    var ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.0, 0.25, 0.62).multiplyScalar(1.5),
      transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false
    });
    var ring = new THREE.Mesh(new THREE.TorusGeometry(120, 1.2, 6, 90), ringMat);
    ring.position.set(0, 120, -330);
    ring.rotation.x = Math.PI * 0.42;
    scene.add(ring);

    // ----------------------------------------------------------------- rain
    var RAIN_MAX = quality === 'low' ? 4500 : (quality === 'medium' ? 9000 : 16000);
    var rainGeo = new THREE.PlaneGeometry(1, 1);
    var rainMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: uni.uTime,
        uBox: { value: new THREE.Vector3(90, 70, 90) },
        uColor: { value: new THREE.Color(0.55, 0.72, 0.95) }
      },
      vertexShader: S.RAIN_VERT,
      fragmentShader: S.RAIN_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    var rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, RAIN_MAX);
    rainMesh.frustumCulled = false;
    var offs = new Float32Array(RAIN_MAX * 3);
    var spds = new Float32Array(RAIN_MAX);
    var rr = U.rng(seed + '|rain');
    for (var ri = 0; ri < RAIN_MAX; ri++) {
      offs[ri * 3] = rr.range(-45, 45);
      offs[ri * 3 + 1] = rr.range(-35, 35);
      offs[ri * 3 + 2] = rr.range(-45, 45);
      spds[ri] = rr.range(22, 38);
    }
    rainGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offs, 3));
    rainGeo.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(spds, 1));
    var dummy = new THREE.Matrix4();
    for (var rj = 0; rj < RAIN_MAX; rj++) rainMesh.setMatrixAt(rj, dummy);
    rainMesh.instanceMatrix.needsUpdate = true;
    scene.add(rainMesh);

    // ------------------------------------------------------------- animation
    var tmpV = new THREE.Vector3();
    var tmpQ = new THREE.Quaternion();
    var identQ = new THREE.Quaternion();
    var tmpM = new THREE.Matrix4();
    var tmpS = new THREE.Vector3(1, 1, 1);
    var upY = new THREE.Vector3(0, 1, 0);

    function flickerValue(t, phase, amt) {
      var slow = 0.85 + 0.15 * Math.sin(t * 0.7 + phase);
      var fast = Math.sin(t * 31.0 + phase * 5.0) > -0.92 ? 1.0 : 0.25;
      var drop = Math.sin(t * 0.31 + phase) > 0.985 ? 0.1 : 1.0;
      return U.lerp(1.0, slow * fast * drop, amt);
    }

    function update(dt, t, cam) {
      uni.uTime.value = t;
      sky.position.copy(cam.position);

      for (var i = 0; i < signMeshes.length; i++) {
        var s = signMeshes[i];
        s.mat.opacity = flickerValue(t, s.phase, s.flicker * 0.55);
      }
      for (var p = 0; p < poolMeshes.length; p++) {
        var pm2 = poolMeshes[p];
        pm2.mat.opacity = pm2.base * flickerValue(t, pm2.phase, 0.5);
      }

      for (var ci3 = 0; ci3 < cars.length; ci3++) {
        var car = cars[ci3];
        var d = car.def;
        var lim = d.axis === 'z' ? 520 : 340;
        var travel = (d.speed * t + (d.axis === 'z' ? d.z : d.x)) * d.dir;
        var coord = ((travel + lim) % (lim * 2) + lim * 2) % (lim * 2) - lim;
        if (d.axis === 'z') {
          tmpV.set(d.x, d.y, coord);
        } else {
          tmpV.set(coord, d.y, d.z);
        }
        tmpS.set(1.95, d.kind === 'sky' ? 0.95 : 1.15, d.len);
        tmpM.compose(tmpV, car.quat, tmpS);
        carMesh.setMatrixAt(ci3, tmpM);

        if (car.trailIndex >= 0) {
          var back = d.len * 0.5 + 5;
          var bx = tmpV.x - Math.sin(car.yaw) * back;
          var bz = tmpV.z - Math.cos(car.yaw) * back;
          tmpQ.setFromAxisAngle(upY, car.yaw);
          tmpM.compose(
            new THREE.Vector3(bx, tmpV.y - 0.05, bz),
            tmpQ,
            new THREE.Vector3(0.55, 1, back * 2 + 6)
          );
          trailMesh.setMatrixAt(car.trailIndex, tmpM);
        }
      }
      carMesh.instanceMatrix.needsUpdate = true;
      trailMesh.instanceMatrix.needsUpdate = true;

      ring.rotation.z = t * 0.05;
      holoMesh.position.y = holo.y + Math.sin(t * 0.35) * 0.8;
    }

    return {
      scene: scene,
      camera: camera,
      city: city,
      uniforms: uni,
      update: update,
      spawn: new THREE.Vector3(0, 3.4, 132),
      colliders: B
    };
  }

  ND.scene = { create: create };
})(window);
