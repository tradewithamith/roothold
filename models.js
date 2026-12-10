/* ROOTHOLD: Rise of the Ant Kingdom — procedural 3D models (Three.js r160)
 * Every model is built from primitives at runtime: no external 3D files.
 * Local axes: +X = forward (facing), +Y = up. 1 unit = 1 world pixel.
 */
'use strict';

const MODELS = (() => {
  const T = THREE;
  const GEO = {
    sphere: new T.SphereGeometry(1, 18, 14),
    sphereLo: new T.SphereGeometry(1, 10, 8),
    hemi: new T.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    cyl: new T.CylinderGeometry(1, 1, 1, 10),
    cylBase: new T.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0),
    taperBase: new T.CylinderGeometry(0.55, 1, 1, 6).translate(0, 0.5, 0),
    cone: new T.ConeGeometry(1, 1, 10),
    coneBase: new T.ConeGeometry(1, 1, 8).translate(0, 0.5, 0),
    box: new T.BoxGeometry(1, 1, 1),
    rock: new T.DodecahedronGeometry(1, 0),
    rock1: new T.IcosahedronGeometry(1, 1),
    torus: new T.TorusGeometry(1, 0.28, 8, 20),
    disc: new T.CircleGeometry(1, 28).rotateX(-Math.PI / 2),
    ring: new T.RingGeometry(0.965, 1, 96).rotateX(-Math.PI / 2),
  };
  // Wasp abdomen: sphere with poles along X so a striped texture makes rings
  GEO.abdomen = new T.SphereGeometry(1, 18, 14).rotateZ(Math.PI / 2);
  // Leaf shape
  (() => {
    const s = new T.Shape();
    s.moveTo(0, 0);
    s.bezierCurveTo(0.35, 0.28, 0.7, 0.3, 1, 0);
    s.bezierCurveTo(0.7, -0.3, 0.35, -0.28, 0, 0);
    GEO.leaf = new T.ShapeGeometry(s, 6).rotateX(-Math.PI / 2);
    GEO.wing = new T.ShapeGeometry(s, 6).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2);
  })();

  const matCache = {};
  function mat(color, o = {}) {
    const key = `${color}|${o.rough ?? 0.7}|${o.metal ?? 0}|${o.emissive || ''}|${o.ei ?? 1}|${o.opacity ?? 1}|${o.flat ? 1 : 0}|${o.side || 0}`;
    if (!o.unique && matCache[key]) return matCache[key];
    const m = new T.MeshStandardMaterial({
      color, roughness: o.rough ?? 0.7, metalness: o.metal ?? 0,
      emissive: o.emissive || 0x000000, emissiveIntensity: o.ei ?? 1,
      transparent: (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1,
      flatShading: !!o.flat, side: o.side || T.FrontSide,
      depthWrite: (o.opacity ?? 1) < 1 ? false : true,
    });
    if (!o.unique) matCache[key] = m;
    return m;
  }

  function add(parent, geo, material, sx, sy, sz, x = 0, y = 0, z = 0, shadow = true) {
    const m = new T.Mesh(geo, material);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    m.castShadow = shadow; m.receiveShadow = shadow;
    parent.add(m);
    return m;
  }
  function group(parent, x = 0, y = 0, z = 0) { const g = new T.Group(); g.position.set(x, y, z); if (parent) parent.add(g); return g; }

  /* ---------- striped texture for wasps ---------- */
  function stripeTex(c1, c2, bands) {
    const cv = document.createElement('canvas'); cv.width = 8; cv.height = 128;
    const g = cv.getContext('2d');
    for (let i = 0; i < bands; i++) { g.fillStyle = i % 2 ? c2 : c1; g.fillRect(0, i * 128 / bands, 8, 128 / bands + 1); }
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; return t;
  }
  const TEX = { waspStripe: stripeTex('#1b140c', '#f2b51e', 7), hornetStripe: stripeTex('#2a0e06', '#e8661c', 7) };

  /* ---------- insect legs ---------- */
  // Creates a 2-segment leg. Returns hip pivot (animated via rotation.y / rotation.x)
  function leg(parent, m, x, y, z, side, upLen, loLen, rad, upAng, loAng) {
    const hip = group(parent, x, y, z);
    const upper = group(hip);
    upper.rotation.x = side * upAng;
    add(upper, GEO.taperBase, m, rad, upLen, rad, 0, 0, 0, false);
    const knee = group(upper, 0, upLen, 0);
    knee.rotation.x = side * loAng;
    add(knee, GEO.taperBase, m, rad * 0.8, loLen, rad * 0.8, 0, 0, 0, false);
    return hip;
  }
  function antenna(parent, m, x, y, z, side, l1, l2, rad) {
    const g = group(parent, x, y, z);
    g.rotation.set(side * 0.5, 0, -0.5);
    add(g, GEO.cylBase, m, rad, l1, rad, 0, 0, 0, false);
    const g2 = group(g, 0, l1, 0);
    g2.rotation.z = -1.3;
    add(g2, GEO.cylBase, m, rad * 0.8, l2, rad * 0.8, 0, 0, 0, false);
    return g;
  }

  /* ---------- Ant (worker / soldier / forager) ---------- */
  function ant(kind = 'worker') {
    const soldier = kind === 'soldier', leader = kind === 'leader', queen = kind === 'queen';
    const root = new T.Group();
    const body = group(root);
    const col = soldier ? 0x8e2414 : leader ? 0x2a2420 : queen ? 0x6a1a10 : 0x2a1a10;
    const shell = mat(col, { rough: 0.3, metal: leader ? 0.45 : 0.15 });
    const dark = mat(soldier ? 0x3a0e06 : leader ? 0x15110e : queen ? 0x2a0a05 : 0x120b06, { rough: 0.45 });
    const head = soldier ? 5.6 : leader ? 6.2 : queen ? 5.4 : 4.4;
    const gx = queen ? 15 : leader ? 10 : 9;
    add(body, GEO.sphere, shell, gx, queen ? 8.4 : 6.6, queen ? 9 : 7.2, queen ? -15 : -11, 7.5, 0);          // gaster
    add(body, GEO.sphereLo, shell, 2.4, 2.2, 2.2, -3.5, 6.2, 0);       // petiole
    add(body, GEO.sphere, shell, 6.2, 3.6, 3.8, 2, 7, 0);              // thorax
    const h = add(body, GEO.sphere, shell, head, head * 0.9, head * 1.05, 10.5, 8, 0); // head
    add(body, GEO.cone, dark, 1, 4, 1, 15 + (soldier || leader ? 1.5 : 0), 6.8, 1.9).rotation.z = -Math.PI / 2 + 0.3;
    add(body, GEO.cone, dark, 1, 4, 1, 15 + (soldier || leader ? 1.5 : 0), 6.8, -1.9).rotation.z = -Math.PI / 2 + 0.3;
    const eye = mat(queen ? 0x3a1a02 : 0x050302, { rough: 0.15, metal: 0.3, emissive: queen ? 0x7a4a04 : 0, ei: 0.5 });
    add(body, GEO.sphereLo, eye, 1.2, 1.2, 1.2, 12.5, 9.5, 3, false);
    add(body, GEO.sphereLo, eye, 1.2, 1.2, 1.2, 12.5, 9.5, -3, false);
    const legs = [];
    [[5, 0], [2, Math.PI], [-1, 0]].forEach(([lx, ph], i) => {
      for (const s of [1, -1]) {
        const hp = leg(body, dark, lx, 6, s * 2.6, s, 7, 11, 0.75, 1.0, 2.2);
        hp.userData.phase = ph + (s > 0 ? 0 : Math.PI) + i * 0.0;
        legs.push(hp);
      }
    });
    antenna(body, dark, 12, 10.5, 1.6, 1, 7, 7, 0.45);
    antenna(body, dark, 12, 10.5, -1.6, -1, 7, 7, 0.45);
    if (leader) {
      // acorn-cap helmet and a red petal cape
      add(body, GEO.hemi, mat(0x6a4422, { rough: 0.9 }), 6.6, 4.4, 6.8, 10.5, 10.5, 0);
      add(body, GEO.cylBase, twigDark, 0.6, 3, 0.6, 10.5, 14.5, 0, false);
      const cape = add(body, GEO.leaf, mat(0xc4281c, { rough: 0.6, side: T.DoubleSide }), 22, 1, 16, 4, 11, 0);
      cape.rotation.set(0, Math.PI, -0.35); body.userData.cape = cape;
      add(body, GEO.sphereLo, gold, 2.4, 1.6, 4.2, 3, 10.4, 0, false);
    }
    if (queen) {
      const crown = group(body, 10.5, 12.5, 0);
      add(crown, GEO.torus, gold, 3.6, 3.6, 2, 0, 0, 0).rotation.x = Math.PI / 2;
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; add(crown, GEO.coneBase, gold, 0.9, 3.2, 0.9, Math.cos(a) * 3.6, 0, Math.sin(a) * 3.6, false); }
      add(crown, GEO.sphereLo, amberGlow, 1.4, 1.4, 1.4, 0, 2.2, 0, false);
      const wm = mat(0xfff2d0, { rough: 0.1, opacity: 0.4, side: T.DoubleSide });
      body.userData.qwings = [];
      for (const s of [1, -1]) { const w = add(body, GEO.wing, wm, 26, 1, s * 26, 0, 12, s * 2, false); w.rotation.set(0, s * 0.35, 0.15); body.userData.qwings.push(w); }
    }
    // carried item (crumb / leaf), hidden by default
    const carry = group(body, 17, 8, 0);
    add(carry, GEO.rock, mat(0xd9b46a, { rough: 0.8 }), 3.2, 2.6, 3.2);
    const leafBit = add(body, GEO.leaf, leafM2, 12, 1, 10, 13, 12, 0); leafBit.rotation.z = 0.6; leafBit.visible = false;
    carry.visible = false;
    root.userData = { body, legs, carry, leafBit, legAmp: 0.55, head: h, cape: body.userData.cape, qwings: body.userData.qwings };
    return root;
  }

  /* ---------- Enemies ---------- */
  function enemy(type) {
    const root = new T.Group();
    const body = group(root);
    const legs = [];
    const mats = []; // unique materials (so hit flashes are per-enemy)
    const U = (c, o = {}) => { const m = mat(c, { ...o, unique: true }); mats.push(m); return m; };
    let wings = null;
    let flyH = 0;
    if (type === 'beetle') {
      const shell = U(0x2f7a4a, { rough: 0.25, metal: 0.55 });
      const dark = U(0x101a12, { rough: 0.5 });
      add(body, GEO.sphere, shell, 11, 7, 9, -3, 8, 0);
      add(body, GEO.box, dark, 20, 0.8, 0.8, -3, 14.8, 0, false);
      add(body, GEO.sphere, shell, 5, 4, 6.4, 8, 7.5, 0);
      add(body, GEO.sphere, dark, 3.6, 3.2, 4, 13, 6.5, 0);
      add(body, GEO.cone, dark, 1.4, 6, 1.4, 16, 9, 0).rotation.z = -1.0;
      [[6, 0], [1, Math.PI], [-5, 0]].forEach(([lx, ph]) => { for (const s of [1, -1]) { const hp = leg(body, dark, lx, 6, s * 5, s, 7, 9, 0.9, 1.1, 2.1); hp.userData.phase = ph + (s > 0 ? 0 : Math.PI); legs.push(hp); } });
      antenna(body, dark, 14, 8, 2, 1, 5, 5, 0.45); antenna(body, dark, 14, 8, -2, -1, 5, 5, 0.45);
    } else if (type === 'spider') {
      const fur = U(0x6b4a2c, { rough: 0.9 });
      const dark = U(0x2a1c10, { rough: 0.85 });
      add(body, GEO.sphere, fur, 10, 8, 9, -10, 11, 0);
      add(body, GEO.sphere, dark, 6, 2, 3, -10, 18, 0, false);
      add(body, GEO.sphere, fur, 7, 5, 6, 3, 9, 0);
      const eye = U(0x220000, { rough: 0.1, emissive: 0xff2a10, ei: 0.8 });
      for (const [ex, ez] of [[9, 1.6], [9, -1.6], [8.4, 3.2], [8.4, -3.2]]) add(body, GEO.sphereLo, eye, 1.1, 1.1, 1.1, ex, 11.5, ez, false);
      add(body, GEO.cone, dark, 1, 3.5, 1, 10.5, 7, 1.3).rotation.z = Math.PI;
      add(body, GEO.cone, dark, 1, 3.5, 1, 10.5, 7, -1.3).rotation.z = Math.PI;
      [[6, 0], [4, Math.PI], [1.5, 0], [-1, Math.PI]].forEach(([lx, ph], i) => {
        for (const s of [1, -1]) {
          const hp = leg(body, dark, lx, 9, s * 4, s, 13, 17, 0.9, 0.75, 2.3);
          hp.rotation.y = (i - 1.5) * -0.45 * s;
          hp.userData.base = hp.rotation.y;
          hp.userData.phase = ph + (s > 0 ? 0 : Math.PI);
          legs.push(hp);
        }
      });
    } else if (type === 'weevil') {
      const armor = U(0x4d5a6c, { rough: 0.55, metal: 0.25, flat: true });
      const dark = U(0x1c2028, { rough: 0.6 });
      const b = add(body, GEO.rock1, armor, 16, 10, 11, -4, 12, 0);
      b.rotation.z = 0.08;
      add(body, GEO.rock1, armor, 6.5, 5.5, 6.5, 12, 10, 0);
      const snout = group(body, 16, 9, 0); snout.rotation.z = -0.75;
      add(snout, GEO.taperBase, dark, 1.8, 13, 1.8);
      antenna(body, dark, 18, 10, 2, 1, 5, 4, 0.5); antenna(body, dark, 18, 10, -2, -1, 5, 4, 0.5);
      [[8, 0], [0, Math.PI], [-9, 0]].forEach(([lx, ph]) => { for (const s of [1, -1]) { const hp = leg(body, dark, lx, 7, s * 7, s, 8, 10, 1.5, 1.1, 2.2); hp.userData.phase = ph + (s > 0 ? 0 : Math.PI); legs.push(hp); } });
    } else if (type === 'wasp' || type === 'hornet') {
      const queen = type === 'hornet';
      flyH = queen ? 70 : 58;
      const amber = U(queen ? 0xd2561a : 0xe9a61a, { rough: 0.4 });
      const dark = U(0x161009, { rough: 0.5 });
      const stripe = new T.MeshStandardMaterial({ map: queen ? TEX.hornetStripe : TEX.waspStripe, roughness: 0.4 }); mats.push(stripe);
      const ab = add(body, GEO.abdomen, stripe, 11, 6.5, 6.5, -12, 0, 0);
      ab.rotation.z = 0.35;
      add(body, GEO.sphereLo, dark, 2, 2, 2, -3, 1, 0);
      add(body, GEO.sphere, amber, 6, 5.5, 5.5, 2, 1, 0);
      add(body, GEO.sphere, amber, 4.2, 4.4, 5, 10, 1.5, 0);
      const eye = U(0x1a0a02, { rough: 0.1, metal: 0.4, emissive: queen ? 0xff3a10 : 0x000000, ei: 0.6 });
      add(body, GEO.sphereLo, eye, 2.2, 3, 2, 11.5, 2.5, 3, false);
      add(body, GEO.sphereLo, eye, 2.2, 3, 2, 11.5, 2.5, -3, false);
      add(body, GEO.cone, dark, 1, 5, 1, -24, -3.5, 0).rotation.z = Math.PI / 2 + 0.35;
      const wm = U(0xeaf4ff, { rough: 0.1, opacity: 0.42, side: T.DoubleSide });
      wings = [];
      for (const s of [1, -1]) {
        const wp = group(body, 1, 6, s * 2.5);
        const w = add(wp, GEO.wing, wm, 22, 1, 22, 0, 0, 0, false);
        w.scale.z = s * 22; w.rotation.y = s * 0.25;
        wings.push(wp); wp.userData.side = s;
      }
      for (const [lx, s] of [[3, 1], [3, -1], [0, 1], [0, -1]]) {
        const hp = leg(body, dark, lx, -2, s * 2, s, 5, 7, 0.5, 2.2, 0.6); legs.push(hp); hp.userData.phase = 0; hp.userData.dangle = true;
      }
      antenna(body, dark, 12, 5, 1.5, 1, 4, 5, 0.4); antenna(body, dark, 12, 5, -1.5, -1, 4, 5, 0.4);
      if (queen) {
        const gold = U(0xffcf5a, { rough: 0.25, metal: 0.8, emissive: 0x5a3200, ei: 0.6 });
        for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; add(body, GEO.cone, gold, 0.8, 3.5, 0.8, 10 + Math.cos(a) * 2.6, 7, Math.sin(a) * 2.6); }
      }
    } else if (type === 'stag') {
      const shell = U(0x5c120c, { rough: 0.22, metal: 0.5 });
      const dark = U(0x170705, { rough: 0.45 });
      const gold = U(0xe8b24a, { rough: 0.3, metal: 0.8, emissive: 0x3a1c00, ei: 0.5 });
      add(body, GEO.sphere, shell, 13, 8, 10, -5, 10, 0);
      add(body, GEO.box, dark, 24, 0.9, 0.9, -5, 17.8, 0, false);
      add(body, GEO.sphere, shell, 6, 5, 8, 9, 9, 0);
      add(body, GEO.sphere, dark, 5, 4, 7, 15, 8.5, 0);
      for (const s of [1, -1]) {
        const m1 = group(body, 18, 9, s * 4); m1.rotation.y = -s * 0.25;
        const a = add(m1, GEO.cylBase, gold, 1.5, 12, 1.5); a.rotation.z = -Math.PI / 2 + 0.2;
        const m2 = group(m1, 11, 2.5, 0); m2.rotation.y = s * 0.9;
        const b2 = add(m2, GEO.coneBase, gold, 1.5, 9, 1.5); b2.rotation.z = -Math.PI / 2;
      }
      [[9, 0], [2, Math.PI], [-6, 0]].forEach(([lx, ph]) => { for (const s of [1, -1]) { const hp = leg(body, dark, lx, 7, s * 6, s, 9, 11, 1.2, 1.1, 2.1); hp.userData.phase = ph + (s > 0 ? 0 : Math.PI); legs.push(hp); } });
      antenna(body, dark, 17, 11, 2.5, 1, 5, 5, 0.6); antenna(body, dark, 17, 11, -2.5, -1, 5, 5, 0.6);
    } else if (type === 'termite') {
      const pale = U(0xe6d3a8, { rough: 0.55 });
      const head = U(0xb5561c, { rough: 0.35, metal: 0.1 });
      const dark = U(0x3a1a08, { rough: 0.5 });
      add(body, GEO.sphere, pale, 9, 5.5, 6.5, -6, 7, 0);
      add(body, GEO.sphere, pale, 4.5, 4, 4.5, 3, 7, 0);
      add(body, GEO.sphere, head, 6, 5, 5.5, 10, 8, 0);
      add(body, GEO.cone, dark, 1.3, 7, 1.3, 17, 7, 2).rotation.z = -Math.PI / 2 + 0.35;
      add(body, GEO.cone, dark, 1.3, 7, 1.3, 17, 7, -2).rotation.z = -Math.PI / 2 + 0.35;
      // glowing charge sac on the back (it bursts on walls)
      add(body, GEO.sphereLo, U(0xff8a2a, { rough: 0.2, emissive: 0xff5a0a, ei: 0.9 }), 4, 3.4, 4, -7, 12, 0, false);
      [[5, 0], [1, Math.PI], [-4, 0]].forEach(([lx, ph]) => { for (const s of [1, -1]) { const hp = leg(body, dark, lx, 5.5, s * 3.5, s, 6, 8, 0.7, 1.1, 2.1); hp.userData.phase = ph + (s > 0 ? 0 : Math.PI); legs.push(hp); } });
      antenna(body, dark, 13, 10, 2, 1, 5, 4, 0.4); antenna(body, dark, 13, 10, -2, -1, 5, 4, 0.4);
    } else if (type === 'mantis') {
      const green = U(0x6fb03a, { rough: 0.5 });
      const dark = U(0x2e5a18, { rough: 0.6 });
      const eye = U(0xf2e86a, { rough: 0.2, emissive: 0x6a5a00, ei: 0.6 });
      add(body, GEO.sphere, green, 13, 5, 6, -12, 12, 0);
      const th = group(body, 2, 12, 0); th.rotation.z = 0.7;
      add(th, GEO.cylBase, green, 2.6, 18, 2.6);
      const hd = group(th, 0, 18, 0);
      add(hd, GEO.sphere, green, 3.6, 3, 5, 1, 1, 0);
      add(hd, GEO.sphereLo, eye, 1.8, 2, 1.8, 1, 2, 3.4, false);
      add(hd, GEO.sphereLo, eye, 1.8, 2, 1.8, 1, 2, -3.4, false);
      const arms = [];
      for (const s of [1, -1]) {
        const a = group(th, 0, 13, s * 3); a.rotation.z = -1.7;
        add(a, GEO.cylBase, dark, 1.4, 11, 1.4);
        const f = group(a, 0, 11, 0); f.rotation.z = 2.4;
        add(f, GEO.coneBase, dark, 1.4, 12, 1.4);
        arms.push(a);
      }
      body.userData.arms = arms;
      [[4, 0], [-3, Math.PI]].forEach(([lx, ph]) => { for (const s of [1, -1]) { const hp = leg(body, dark, lx, 10, s * 3, s, 12, 14, 0.7, 0.9, 2.2); hp.userData.phase = ph + (s > 0 ? 0 : Math.PI); legs.push(hp); } });
    } else if (type === 'scorpion') {
      const shell = U(0x3a2a4a, { rough: 0.3, metal: 0.35 });
      const dark = U(0x161020, { rough: 0.45 });
      const sting = U(0xd94aff, { rough: 0.2, emissive: 0x7a10a0, ei: 0.9 });
      add(body, GEO.sphere, shell, 14, 6, 10, -2, 9, 0);
      add(body, GEO.sphere, shell, 6, 4.5, 7, 12, 8, 0);
      // tail arcs over the back
      let seg = group(body, -14, 10, 0);
      for (let i = 0; i < 5; i++) { add(seg, GEO.sphereLo, shell, 4.2 - i * 0.3, 4.2 - i * 0.3, 4.2 - i * 0.3, 0, 0, 0); const n = group(seg, -5, 4, 0); n.rotation.z = -0.55; seg = n; }
      add(seg, GEO.cone, sting, 2.4, 9, 2.4, 2, 2, 0).rotation.z = 2.2;
      for (const s of [1, -1]) {
        const c = group(body, 16, 8, s * 6); c.rotation.y = -s * 0.5;
        add(c, GEO.cylBase, shell, 2, 10, 2).rotation.z = -Math.PI / 2;
        add(c, GEO.sphere, shell, 6, 3.2, 4, 13, 0, 0);
        add(c, GEO.cone, dark, 1.6, 7, 1.6, 20, 0, s * 1.5).rotation.z = -Math.PI / 2;
      }
      [[6, 0], [2, Math.PI], [-2, 0], [-6, Math.PI]].forEach(([lx, ph]) => { for (const s of [1, -1]) { const hp = leg(body, dark, lx, 7, s * 7, s, 8, 11, 1.0, 1.0, 2.2); hp.userData.phase = ph + (s > 0 ? 0 : Math.PI); legs.push(hp); } });
    } else if (type === 'bombardier') {
      const shell = U(0xd8641a, { rough: 0.3, metal: 0.3 });
      const dark = U(0x14100c, { rough: 0.45 });
      add(body, GEO.sphere, shell, 11, 6.5, 8.5, -4, 8, 0);
      for (const z of [-4.2, 0, 4.2]) add(body, GEO.box, dark, 16, 0.8, 1.4, -4, 14, z, false);
      add(body, GEO.sphere, dark, 4.5, 3.8, 5.5, 7.5, 7.5, 0);
      add(body, GEO.sphere, shell, 3.6, 3, 4, 12, 7, 0);
      const noz = add(body, GEO.cone, U(0xffd24a, { rough: 0.2, emissive: 0xc06010, ei: 0.8 }), 2.2, 6, 2.2, -16, 7, 0); noz.rotation.z = Math.PI / 2;
      [[6, 0], [1, Math.PI], [-5, 0]].forEach(([lx, ph]) => { for (const s of [1, -1]) { const hp = leg(body, dark, lx, 6, s * 4.5, s, 7, 9, 0.85, 1.1, 2.1); hp.userData.phase = ph + (s > 0 ? 0 : Math.PI); legs.push(hp); } });
      antenna(body, dark, 14, 8, 2, 1, 5, 5, 0.45); antenna(body, dark, 14, 8, -2, -1, 5, 5, 0.45);
    } else if (type === 'centipede' || type === 'tyrant') {
      const ty = type === 'tyrant';
      const shell = U(ty ? 0x5a0c14 : 0x9a4a1a, { rough: 0.3, metal: 0.3 });
      const dark = U(ty ? 0x1a0408 : 0x3a1a08, { rough: 0.5 });
      const segs = [];
      const n = ty ? 11 : 8;
      for (let i = 0; i < n; i++) {
        const sg = group(body, 10 - i * 7.2, 0, 0);
        add(sg, GEO.sphere, i === 0 ? dark : shell, 4.6, 3.4, 5.4, 0, 5.5, 0);
        if (ty && i > 0) add(sg, GEO.coneBase, U(0xe8b24a, { rough: 0.3, metal: 0.8 }), 1.2, 4, 1.2, 0, 8.5, 0, false);
        for (const s of [1, -1]) { const hp = leg(sg, dark, 0, 4, s * 4, s, 5, 6, 0.55, 1.15, 2.1); hp.userData.phase = i * 0.9 + (s > 0 ? 0 : Math.PI); legs.push(hp); }
        segs.push(sg);
      }
      add(segs[0], GEO.cone, dark, 1.1, 6, 1.1, 5, 4, 2.4).rotation.z = -Math.PI / 2 + 0.4;
      add(segs[0], GEO.cone, dark, 1.1, 6, 1.1, 5, 4, -2.4).rotation.z = -Math.PI / 2 + 0.4;
      antenna(segs[0], dark, 4, 7, 1.6, 1, 6, 6, 0.4); antenna(segs[0], dark, 4, 7, -1.6, -1, 6, 6, 0.4);
      body.userData.segs = segs;
    } else if (type === 'dragonfly') {
      flyH = 66;
      const teal = U(0x1f8a8a, { rough: 0.25, metal: 0.45 });
      const dark = U(0x0e2a2a, { rough: 0.5 });
      const eye = U(0x4ad0ff, { rough: 0.05, metal: 0.3, emissive: 0x0a4a7a, ei: 0.6 });
      add(body, GEO.sphere, teal, 6, 4.6, 4.6, 2, 1, 0);
      add(body, GEO.sphere, eye, 3.6, 3.4, 4.2, 9.5, 1.6, 2.2, false); add(body, GEO.sphere, eye, 3.6, 3.4, 4.2, 9.5, 1.6, -2.2, false);
      const tail = add(body, GEO.cyl, teal, 1.6, 30, 1.6, -18, 0.5, 0); tail.rotation.z = Math.PI / 2;
      for (let i = 0; i < 5; i++) add(body, GEO.box, dark, 0.8, 3.4, 3.4, -8 - i * 5.6, 0.5, 0, false);
      const wm = U(0xd8fbff, { rough: 0.05, opacity: 0.38, side: T.DoubleSide });
      wings = [];
      for (const [wx, s] of [[4, 1], [4, -1], [-1, 1], [-1, -1]]) { const wp = group(body, wx, 4, s * 2); const w = add(wp, GEO.wing, wm, 8, 1, s * 30, 0, 0, 0, false); w.rotation.y = s * 0.1; wings.push(wp); wp.userData.side = s; }
      for (const [lx, s] of [[3, 1], [3, -1], [0, 1], [0, -1]]) { const hp = leg(body, dark, lx, -2, s * 2, s, 4, 5, 0.4, 2.2, 0.6); legs.push(hp); hp.userData.phase = 0; hp.userData.dangle = true; }
    } else if (type === 'pillbug') {
      const plate = U(0x5a6470, { rough: 0.4, metal: 0.55 });
      const dark = U(0x22262c, { rough: 0.6 });
      for (let i = 0; i < 7; i++) { const sx = 9 - i * 3.1; const r = 9 - Math.abs(i - 3) * 0.9; const p = add(body, GEO.hemi, i % 2 ? plate : dark, 2.4, r * 1.05, r, sx, 2, 0); p.rotation.x = 0; }
      add(body, GEO.sphere, dark, 3.4, 3, 4.2, 12.5, 4, 0);
      antenna(body, dark, 14, 5, 2, 1, 4, 4, 0.45); antenna(body, dark, 14, 5, -2, -1, 4, 4, 0.45);
      for (let i = 0; i < 7; i++) for (const s of [1, -1]) { const hp = leg(body, dark, 9 - i * 3, 2.5, s * 7, s, 3, 3, 0.5, 1.2, 2.0); hp.userData.phase = i * 0.8 + (s > 0 ? 0 : Math.PI); legs.push(hp); }
    } else if (type === 'rhino') {
      const shell = U(0x3a2414, { rough: 0.25, metal: 0.45 });
      const dark = U(0x140c06, { rough: 0.5 });
      add(body, GEO.sphere, shell, 14, 9, 11, -5, 11, 0);
      add(body, GEO.box, dark, 26, 1, 1, -5, 19.8, 0, false);
      add(body, GEO.sphere, shell, 7, 6.5, 9, 10, 10, 0);
      add(body, GEO.sphere, dark, 4.6, 4, 6, 16, 8, 0);
      const horn = group(body, 18, 10, 0); horn.rotation.z = -0.55;
      add(horn, GEO.coneBase, dark, 2.6, 18, 2.6);
      const h2 = group(body, 10, 16, 0); h2.rotation.z = -0.2; add(h2, GEO.coneBase, dark, 2, 9, 2);
      [[10, 0], [2, Math.PI], [-7, 0]].forEach(([lx, ph]) => { for (const s of [1, -1]) { const hp = leg(body, dark, lx, 8, s * 7, s, 10, 12, 1.5, 1.1, 2.1); hp.userData.phase = ph + (s > 0 ? 0 : Math.PI); legs.push(hp); } });
    } else if (type === 'locust') {
      flyH = 48;
      const green = U(0x8a9a3a, { rough: 0.55 });
      const brown = U(0x5a4a22, { rough: 0.6 });
      add(body, GEO.sphere, green, 10, 3.6, 3.6, -4, 1, 0);
      add(body, GEO.sphere, brown, 4, 4, 3.6, 7, 2, 0);
      add(body, GEO.sphereLo, U(0x2a1a08, { rough: 0.2 }), 1.4, 1.6, 1.4, 9, 3.5, 2.2, false);
      add(body, GEO.sphereLo, U(0x2a1a08, { rough: 0.2 }), 1.4, 1.6, 1.4, 9, 3.5, -2.2, false);
      const wm = U(0xd8c890, { rough: 0.3, opacity: 0.55, side: T.DoubleSide });
      wings = [];
      for (const s of [1, -1]) { const wp = group(body, 2, 4, s * 1.5); const w = add(wp, GEO.wing, wm, 18, 1, s * 18, 0, 0, 0, false); w.rotation.y = s * 0.3; wings.push(wp); wp.userData.side = s; }
      for (const s of [1, -1]) { const hp = leg(body, brown, -2, 0, s * 2, s, 9, 10, 0.6, 1.6, 2.4); legs.push(hp); hp.userData.phase = 0; hp.userData.dangle = true; }
      antenna(body, brown, 9, 5, 1.2, 1, 6, 6, 0.3); antenna(body, brown, 9, 5, -1.2, -1, 6, 6, 0.3);
    }
    root.userData = { body, legs, wings, mats, flyH, baseEmissive: mats.map((m) => m.emissive.getHex()), baseEI: mats.map((m) => m.emissiveIntensity) };
    return root;
  }

  /* ---------- Ground decor helpers ---------- */
  const dirt = mat(0x6a4a2c, { rough: 0.95 });
  const dirtDark = mat(0x3c2815, { rough: 1 });
  const twig = mat(0x6b4a2a, { rough: 0.85 });
  const twigDark = mat(0x4a311a, { rough: 0.9 });
  const leafM = mat(0x5f9a34, { rough: 0.7, side: T.DoubleSide });
  const leafM2 = mat(0x88b43c, { rough: 0.7, side: T.DoubleSide });
  const leafDry = mat(0xb07a32, { rough: 0.8, side: T.DoubleSide });
  const stone = mat(0x8d8a84, { rough: 0.85, flat: true });
  const stoneDark = mat(0x5f5c58, { rough: 0.9, flat: true });
  const amberGlow = mat(0xf4b43e, { rough: 0.2, emissive: 0xc46a0a, ei: 0.9 });
  const acidGlow = mat(0x9cf03a, { rough: 0.2, emissive: 0x4ea010, ei: 1.0 });
  const resinM = mat(0xf2a32c, { rough: 0.1, emissive: 0x8a4a06, ei: 0.7, opacity: 0.85 });
  const holeM = mat(0x0b0604, { rough: 1 });
  const red = mat(0xb5301c, { rough: 0.7, side: T.DoubleSide });
  const gold = mat(0xe8b24a, { rough: 0.3, metal: 0.8, emissive: 0x3a1c00, ei: 0.4 });

  function dirtMound(parent, r, h, m = dirt, seed = 1) {
    // Lumpy dome via lathe + noise
    const pts = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new T.Vector2(r * Math.sin(t * Math.PI / 2) * (1 - 0.04 * Math.sin(t * 9)), h * Math.cos(t * Math.PI / 2))); }
    pts.reverse();
    const g = new T.LatheGeometry(pts, 28);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const a = Math.atan2(z, x);
      const n = 1 + 0.07 * Math.sin(a * 5 + seed) * Math.sin(y * 0.15 + seed * 2) + 0.04 * Math.sin(a * 11 + y * 0.3);
      if (y > 0.5) { p.setX(i, x * n); p.setZ(i, z * n); p.setY(i, y * (1 + 0.05 * Math.sin(a * 3 + seed))); }
    }
    g.computeVertexNormals();
    const mesh = new T.Mesh(g, m); mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  // Point on mound surface (approximate) for placing entrances
  function moundPoint(r, h, ang, t) { // t: 0 base .. 1 top
    const phi = t * Math.PI / 2; // from base
    const rr = r * Math.cos(phi), yy = h * Math.sin(phi);
    return new T.Vector3(Math.cos(ang) * rr, yy, Math.sin(ang) * rr);
  }
  function entrance(parent, r, h, ang, t, size) {
    const p = moundPoint(r, h, ang, t);
    const g = group(parent, p.x, p.y, p.z);
    g.lookAt(p.x * 2, p.y + (h * 0.4), p.z * 2);
    add(g, GEO.torus, dirtDark, size, size * 0.8, size * 0.9, 0, 0, 0.5);
    add(g, GEO.sphereLo, holeM, size * 0.82, size * 0.66, size * 0.4, 0, 0, 0.8, false);
    return g;
  }

  /* ---------- Queen's Nest (level 1..5) ---------- */
  const NEST_R = [62, 67, 72, 77, 82, 86, 90, 94, 98, 102];
  const NEST_HT = [50, 57, 65, 73, 82, 92, 102, 110, 118, 126];
  function nest(level) {
    const root = new T.Group();
    const r = NEST_R[level - 1], h = NEST_HT[level - 1];
    // base skirt of loose dirt
    add(root, GEO.disc, dirtDark, r * 1.28, 1, r * 1.28, 0, 0.6, 0, false).receiveShadow = true;
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + Math.random() * 0.2; const rr = r * (1.02 + Math.random() * 0.2); add(root, GEO.rock, dirt, rand3(3, 7), rand3(2, 4), rand3(3, 7), Math.cos(a) * rr, 1.5, Math.sin(a) * rr); }
    dirtMound(root, r, h, dirt, level);
    // secondary lumps
    dirtMound(group(root, r * 0.55, 0, r * 0.45), r * 0.45, h * 0.45, dirt, 3);
    dirtMound(group(root, -r * 0.6, 0, r * 0.35), r * 0.38, h * 0.38, dirt, 5);
    dirtMound(group(root, -r * 0.2, 0, -r * 0.62), r * 0.42, h * 0.42, dirt, 7);
    // entrances
    const ents = [];
    const entDefs = [[Math.PI * 0.5, 0.12, 12], [Math.PI * 0.15, 0.35, 8], [Math.PI * 0.85, 0.3, 8], [-Math.PI * 0.3, 0.4, 7], [Math.PI * 1.2, 0.2, 8]];
    entDefs.slice(0, 2 + Math.min(3, level)).forEach(([a, t, s]) => ents.push(entrance(root, r, h, a, t, s * (1 + level * 0.06))));
    // top crown
    const top = group(root, 0, h - 2, 0);
    add(top, GEO.torus, dirtDark, 10, 10, 6, 0, 0, 0).rotation.x = Math.PI / 2;
    add(top, GEO.sphereLo, holeM, 8, 2, 8, 0, 1, 0, false);
    // level features
    if (level >= 2) { // leaf shingles
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2;
        const p = moundPoint(r, h, a, 0.55);
        const l = add(root, GEO.leaf, i % 2 ? leafM : leafM2, 26, 1, 26, p.x, p.y + 2, p.z, true);
        l.rotation.y = -a + Math.PI; l.rotation.z = 0.5;
      }
    }
    if (level >= 3) { // pebble wall ring
      for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2; const rr = r * 1.25; if (Math.abs(Math.sin(a) - 1) < 0.05) continue; add(root, GEO.rock, i % 3 ? stone : stoneDark, rand3(5, 8), rand3(5, 9), rand3(5, 8), Math.cos(a) * rr, 4, Math.sin(a) * rr); }
    }
    if (level >= 4) { // amber crystals
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + 0.4; const p = moundPoint(r, h, a, 0.75);
        const c = add(root, GEO.rock1, amberGlow, 4, 9, 4, p.x, p.y + 4, p.z); c.rotation.set(Math.random(), 0, Math.cos(a) * 0.5);
      }
      // twig palisade
      for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2 + 0.17; const rr = r * 1.36; const s = add(root, GEO.coneBase, twig, 2.4, 22 + (i % 3) * 4, 2.4, Math.cos(a) * rr, 0, Math.sin(a) * rr); s.rotation.set(Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2); }
    }
    if (level >= 5) { // spire + banner
      const sp = group(root, 0, h + 4, 0);
      add(sp, GEO.taperBase, twigDark, 4, 40, 4);
      add(sp, GEO.rock1, amberGlow, 7, 9, 7, 0, 44, 0);
      const flag = new T.Mesh(new T.PlaneGeometry(26, 14, 6, 2), red); flag.position.set(13, 32, 0); flag.castShadow = true; sp.add(flag);
      root.userData.flag = flag;
    }
    if (level >= 6) { // crystal crown
      const cry = mat(0x9fe2ff, { rough: 0.05, emissive: 0x2a8ac0, ei: 0.8 });
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const p = moundPoint(r, h, a, 0.9); const c = add(root, GEO.coneBase, cry, 3.5, 16 + (i % 2) * 8, 3.5, p.x, p.y - 2, p.z); c.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); }
      for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.78; const rr = r * 1.42; const t = group(root, Math.cos(a) * rr, 0, Math.sin(a) * rr); add(t, GEO.taperBase, stoneDark, 7, 34, 7); add(t, GEO.coneBase, red, 8, 14, 8, 0, 34, 0); }
    }
    if (level >= 7) { // royal gold crown
      const crown = group(root, 0, h + 2, 0);
      add(crown, GEO.torus, gold, 16, 16, 8, 0, 0, 0).rotation.x = Math.PI / 2;
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(crown, GEO.coneBase, gold, 3, 12, 3, Math.cos(a) * 16, 0, Math.sin(a) * 16); add(crown, GEO.sphereLo, i % 2 ? amberGlow : mat(0xff4a6a, { rough: 0.1, emissive: 0xa0102a, ei: 0.8 }), 2.2, 2.2, 2.2, Math.cos(a) * 16, 13, Math.sin(a) * 16, false); }
    }
    if (level >= 8) { // amber lantern posts + twin side spires
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2; const rr = r * 1.55; const p = group(root, Math.cos(a) * rr, 0, Math.sin(a) * rr); add(p, GEO.taperBase, twigDark, 2.2, 30, 2.2); add(p, GEO.sphereLo, amberGlow, 4, 5, 4, 0, 32, 0, false); add(p, GEO.coneBase, leafM, 5, 4, 5, 0, 35, 0); }
      for (const s of [1, -1]) { const p = moundPoint(r, h, s > 0 ? 0.3 : Math.PI - 0.3, 0.55); const sp = group(root, p.x, p.y, p.z); add(sp, GEO.taperBase, stoneDark, 4, 30, 4); add(sp, GEO.coneBase, red, 6, 12, 6, 0, 30, 0); add(sp, GEO.sphereLo, amberGlow, 2.4, 2.4, 2.4, 0, 43, 0, false); }
    }
    if (level >= 9) { // granite rampart with gate towers
      const gran = mat(0x707580, { rough: 0.8, flat: true });
      const n = 36;
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; if (Math.abs(a - Math.PI / 2) < 0.22) continue; const rr = r * 1.42; const b = add(root, GEO.box, gran, 13, 14 + (i % 2) * 5, 8, Math.cos(a) * rr, 7, Math.sin(a) * rr); b.rotation.y = -a; }
      for (const s of [1, -1]) { const t = group(root, s * 26, 0, r * 1.42); add(t, GEO.cyl, gran, 10, 40, 10, 0, 20, 0); add(t, GEO.coneBase, gold, 12, 14, 12, 0, 40, 0); }
    }
    if (level >= 10) { // floating crystals and royal banners
      const cry = mat(0xffe08a, { rough: 0.05, emissive: 0xf4b43e, ei: 1.1 });
      const halo = group(root, 0, h + 30, 0);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const c = add(halo, GEO.rock1, cry, 4, 9, 4, Math.cos(a) * 34, 0, Math.sin(a) * 34, false); c.rotation.z = 0.3; }
      root.userData.halo = halo; root.userData.haloY = h + 30;
      for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; const p = moundPoint(r, h, a, 0.42); const pole = group(root, p.x, p.y, p.z); add(pole, GEO.cylBase, gold, 1.2, 34, 1.2); const f = new T.Mesh(new T.PlaneGeometry(16, 24), red); f.position.set(8, 22, 0); f.castShadow = true; pole.add(f); }
    }
    // guard turret top glow (acid sac)
    const sac = add(top, GEO.sphere, acidGlow, 5, 4, 5, 0, 4, 0);
    root.userData = { ...root.userData, r, h, ents, sac, top };
    return root;
  }

  /* ---------- Buildings ---------- */
  function fence(parent, r, n, hgt) {
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      add(parent, GEO.cylBase, twig, 1.6, hgt + (i % 2) * 3, 1.6, Math.cos(a) * r, 0, Math.sin(a) * r);
    }
    const ring = add(parent, GEO.torus, twigDark, r, r, 3, 0, hgt * 0.65, 0, false); ring.rotation.x = Math.PI / 2; ring.scale.set(r, r, 1.5);
  }
  function building(type, level = 1) {
    const root = new T.Group();
    const L = level;
    const ud = {};
    if (type === 'aphidFarm') {
      add(root, GEO.disc, mat(0x4f6b2a, { rough: 1 }), 30, 1, 30, 0, 0.8, 0, false).receiveShadow = true;
      fence(root, 29, 12, 10);
      const stem = group(root, 0, 0, 0);
      add(stem, GEO.cylBase, mat(0x4e7d2a), 2.6, 34 + L * 6, 2.6);
      const lv = [[12, 0.3], [20, 2.4], [28, 4.4], [34, 1.3]];
      lv.slice(0, 2 + L).forEach(([y, a]) => { const l = add(stem, GEO.leaf, leafM2, 24, 1, 24, 0, y, 0); l.rotation.y = a; l.rotation.z = 0.35; });
      const aph = mat(0xb9e06a, { rough: 0.5 });
      for (let i = 0; i < 2 + L * 2; i++) { const a = i * 2.4; add(stem, GEO.sphere, aph, 3, 2.4, 2.4, Math.cos(a) * 6, 10 + i * 4, Math.sin(a) * 6); }
      ud.drop = add(stem, GEO.sphere, amberGlow, 4, 5, 4, 0, 42 + L * 6, 0);
    } else if (type === 'leafCamp') {
      add(root, GEO.disc, dirtDark, 30, 1, 30, 0, 0.8, 0, false);
      const n = 5 + L * 3;
      for (let i = 0; i < n; i++) {
        const l = add(root, GEO.leaf, [leafM, leafM2, leafDry][i % 3], 30, 1, 22, Math.cos(i * 2.1) * 6, 2 + i * 1.6, Math.sin(i * 2.1) * 6);
        l.rotation.y = i * 1.3; l.rotation.z = 0.06 * (i % 3);
      }
      const p = group(root, 18, 0, -14);
      add(p, GEO.cylBase, twig, 1.5, 30, 1.5);
      const fl = add(p, GEO.leaf, leafM2, 18, 1, 18, 0, 30, 0); fl.rotation.set(Math.PI / 2, 0, 0);
      ud.pile = root;
    } else if (type === 'quarry') {
      add(root, GEO.disc, mat(0x2a1d12, { rough: 1 }), 24, 1, 24, 0, 0.5, 0, false);
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; add(root, GEO.rock, i % 2 ? stone : stoneDark, rand3(4, 6), rand3(3, 5), rand3(4, 6), Math.cos(a) * 26, 2, Math.sin(a) * 26); }
      const pile = group(root, -6, 0, 6);
      for (let i = 0; i < 4 + L * 3; i++) add(pile, GEO.rock, stone, rand3(3, 5), rand3(3, 4), rand3(3, 5), rand3(-6, 6), 3 + i * 1.2, rand3(-6, 6));
      // pulley frame
      add(root, GEO.cylBase, twig, 1.8, 34, 1.8, 14, 0, -12);
      add(root, GEO.cylBase, twig, 1.8, 34, 1.8, 14, 0, 12);
      const bar = add(root, GEO.cyl, twigDark, 1.6, 28, 1.6, 14, 34, 0); bar.rotation.x = Math.PI / 2;
      ud.bucket = add(root, GEO.cyl, twigDark, 4, 5, 4, 14, 20, 0);
    } else if (type === 'spitter') {
      dirtMound(root, 26, 22 + L * 3, dirt, 2);
      const turret = group(root, 0, 22 + L * 3, 0);
      const shell = mat(0x7a1e10, { rough: 0.3, metal: 0.15 });
      add(turret, GEO.sphere, acidGlow, 8, 7, 8, -7, 5, 0);
      add(turret, GEO.sphere, shell, 7, 6, 7.5, 3, 6, 0);
      add(turret, GEO.cone, mat(0x2a0a05), 1.3, 7, 1.3, 11, 5, 2.3).rotation.z = -Math.PI / 2 + 0.3;
      add(turret, GEO.cone, mat(0x2a0a05), 1.3, 7, 1.3, 11, 5, -2.3).rotation.z = -Math.PI / 2 + 0.3;
      for (let i = 0; i < L; i++) add(root, GEO.coneBase, twigDark, 2, 12, 2, Math.cos(i * 2.1) * 24, 4, Math.sin(i * 2.1) * 24);
      ud.turret = turret; ud.muzzle = new T.Vector3(13, 6, 0);
    } else if (type === 'catapult') {
      add(root, GEO.box, twig, 40, 6, 32, 0, 3, 0);
      const turret = group(root, 0, 6, 0);
      for (const s of [1, -1]) { const f = add(turret, GEO.box, twigDark, 6, 24, 3, -2, 12, s * 9); f.rotation.z = 0.1; }
      const arm = group(turret, -2, 18, 0);
      add(arm, GEO.box, twig, 36, 3, 3, -14, 0, 0);
      add(arm, GEO.cyl, twigDark, 6, 3, 6, -32, 2, 0);
      ud.ammo = add(arm, GEO.rock, stone, 4, 4, 4, -32, 6, 0);
      const ax = add(turret, GEO.cyl, twigDark, 1.8, 22, 1.8, -2, 18, 0); ax.rotation.x = Math.PI / 2;
      for (let i = 0; i < L; i++) add(root, GEO.rock, stoneDark, 5, 5, 5, -14 + i * 9, 8, -12);
      if (L >= 3) add(turret, GEO.box, gold, 8, 2, 20, 10, 2, 0);
      ud.turret = turret; ud.arm = arm; arm.rotation.z = 0.5; ud.muzzle = new T.Vector3(-20, 30, 0);
    } else if (type === 'resin') {
      add(root, GEO.cyl, twigDark, 18, 12, 18, 0, 6, 0);
      add(root, GEO.torus, twig, 18, 18, 4, 0, 12, 0).rotation.x = Math.PI / 2;
      const tank = add(root, GEO.sphere, resinM, 15, 15 + L * 2, 15, 0, 26 + L, 0);
      tank.castShadow = true;
      const turret = group(root, 0, 40 + L * 3, 0);
      add(turret, GEO.sphere, mat(0x5a3a1a, { rough: 0.6 }), 5, 4, 5, 0, 0, 0);
      const nz = add(turret, GEO.cyl, twigDark, 2.4, 16, 2.4, 8, 0, 0); nz.rotation.z = Math.PI / 2;
      for (let i = 0; i < 3; i++) add(root, GEO.cylBase, twig, 1.6, 30 + L * 2, 1.6, Math.cos(i * 2.09) * 15, 6, Math.sin(i * 2.09) * 15);
      ud.turret = turret; ud.tank = tank; ud.muzzle = new T.Vector3(16, 0, 0);
    } else if (type === 'barracks') {
      dirtMound(root, 36, 34 + L * 3, dirt, 9);
      const arch = group(root, 0, 0, 30);
      add(arch, GEO.torus, dirtDark, 12, 12, 8, 0, 4, 0);
      add(arch, GEO.sphereLo, holeM, 10, 9, 5, 0, 4, 2, false);
      for (const s of [1, -1]) { const sp = add(root, GEO.coneBase, twig, 1.6, 44, 1.6, s * 20, 0, 26); sp.rotation.z = s * 0.35; }
      const pole = group(root, 0, 34 + L * 3, 0);
      add(pole, GEO.cylBase, twigDark, 1.6, 26, 1.6);
      const flag = new T.Mesh(new T.PlaneGeometry(20, 12, 5, 2), red); flag.position.set(10, 20, 0); flag.castShadow = true; pole.add(flag);
      ud.flag = flag;
      for (let i = 0; i < L; i++) add(root, GEO.rock, gold, 3, 3, 3, -10 + i * 10, 34 + L * 3 - 6, 22);
    } else if (type === 'stinger') {
      for (let i = 0; i < 5; i++) add(root, GEO.rock, i % 2 ? stone : stoneDark, 14 - i * 1.6, 9, 14 - i * 1.6, 0, 5 + i * 13, 0).rotation.y = i;
      add(root, GEO.cyl, twigDark, 13, 4, 13, 0, 68, 0);
      const turret = group(root, 0, 74, 0);
      add(turret, GEO.sphere, mat(0xe9a61a, { rough: 0.4 }), 7, 6, 6, -3, 2, 0);
      const st = add(turret, GEO.cone, gold, 2.2, 16, 2.2, 10, 2, 0); st.rotation.z = -Math.PI / 2;
      for (let i = 0; i < L; i++) add(turret, GEO.box, mat(0x161009), 1.2, 6, 12.4, -7 + i * 3, 2, 0);
      ud.turret = turret; ud.muzzle = new T.Vector3(18, 2, 0);
    } else if (type === 'wall') {
      const n = 7;
      const hgt = 26 + L * 6;
      for (let i = 0; i < n; i++) {
        const z = (i - (n - 1) / 2) * 8.4;
        const s = add(root, GEO.taperBase, i % 2 ? twig : twigDark, 3.6 + L * 0.4, hgt + (i % 3) * 4, 3.6 + L * 0.4, rand3(-1.5, 1.5), 0, z);
        s.rotation.set(rand3(-0.08, 0.08), 0, rand3(-0.12, 0.12));
        s.userData.base = s.rotation.z;
      }
      const v = add(root, GEO.torus, mat(0x3f6d22), 4, 30, 2, 0, hgt * 0.45, 0, false); v.rotation.y = Math.PI / 2; v.scale.set(30, 4, 2);
      for (let i = 0; i < L * 2; i++) { const l = add(root, GEO.leaf, leafM, 14, 1, 14, 2, hgt * 0.5 + i * 3, rand3(-24, 24)); l.rotation.set(rand3(-1, 1), rand3(0, 6), 1.2); }
      ud.sticks = root.children.slice(0, n);
    } else if (type === 'mortar') {
      add(root, GEO.cyl, stoneDark, 24, 10, 24, 0, 5, 0);
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; add(root, GEO.rock, i % 2 ? stone : stoneDark, 6, 6, 6, Math.cos(a) * 24, 9, Math.sin(a) * 24); }
      const turret = group(root, 0, 12, 0);
      const barrel = group(turret, 0, 4, 0); barrel.rotation.z = 0.9;
      add(barrel, GEO.cylBase, mat(0x4a3424, { rough: 0.6 }), 9, 26, 9);
      add(barrel, GEO.torus, gold, 9, 9, 4, 0, 26, 0).rotation.x = Math.PI / 2;
      add(barrel, GEO.sphereLo, holeM, 7, 2, 7, 0, 26.5, 0, false);
      ud.turret = turret; ud.barrel = barrel; ud.muzzle = new T.Vector3(20, 28, 0);
    } else if (type === 'lantern') {
      add(root, GEO.cyl, twigDark, 16, 6, 16, 0, 3, 0);
      add(root, GEO.taperBase, twig, 4, 46, 4, 0, 6, 0);
      const cage = group(root, 0, 56, 0);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(cage, GEO.cyl, twigDark, 1, 22, 1, Math.cos(a) * 11, 0, Math.sin(a) * 11); }
      add(cage, GEO.coneBase, leafM, 15, 10, 15, 0, 10, 0);
      const orb = add(cage, GEO.sphere, mat(0xeaff7a, { rough: 0.1, emissive: 0xc8f040, ei: 1.6 }), 8, 9, 8, 0, -1, 0, false);
      ud.orb = orb; ud.turret = cage; ud.muzzle = new T.Vector3(0, 0, 0);
    } else if (type === 'lens') {
      add(root, GEO.cyl, stoneDark, 22, 8, 22, 0, 4, 0);
      for (const s of [1, -1]) add(root, GEO.taperBase, twigDark, 3, 50, 3, 0, 6, s * 16);
      const turret = group(root, 0, 48, 0);
      const ring = add(turret, GEO.torus, gold, 15, 15, 6, 0, 0, 0); ring.rotation.y = Math.PI / 2;
      add(turret, GEO.sphere, mat(0xbfe8ff, { rough: 0.02, metal: 0.1, emissive: 0x3a7aa0, ei: 0.7, opacity: 0.72 }), 4, 14, 14, 0, 0, 0, false);
      ud.turret = turret; ud.muzzle = new T.Vector3(6, 0, 0);
    } else if (type === 'thorn') {
      add(root, GEO.disc, dirtDark, 17, 1, 17, 0, 0.6, 0, false);
      const sp = group(root);
      for (let i = 0; i < 9; i++) { const a = i * 2.4, rr = (i % 3) * 5; const c = add(sp, GEO.coneBase, mat(0x8a5a2a, { rough: 0.7 }), 2, 13, 2, Math.cos(a) * rr, 0, Math.sin(a) * rr); c.rotation.set(Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3); }
      ud.spikes = sp;
    } else if (type === 'sap') {
      add(root, GEO.disc, dirtDark, 18, 1, 18, 0, 0.5, 0, false);
      const pool = add(root, GEO.disc, mat(0xd98a1a, { rough: 0.05, emissive: 0x6a3400, ei: 0.6 }), 15, 1, 15, 0, 1.4, 0, false);
      pool.receiveShadow = true;
      for (let i = 0; i < 5; i++) add(root, GEO.sphereLo, resinM, 2.2, 1.4, 2.2, Math.cos(i * 1.3) * 8, 2, Math.sin(i * 1.3) * 8, false);
      ud.pool = pool;
    } else if (type === 'spore') {
      add(root, GEO.disc, dirtDark, 17, 1, 17, 0, 0.6, 0, false);
      const puff = group(root);
      const pm = mat(0xcfc69a, { rough: 0.85 });
      add(puff, GEO.sphere, pm, 9, 7, 9, 0, 5, 0);
      add(puff, GEO.sphere, mat(0xb8ae80, { rough: 0.9 }), 5, 4, 5, 7, 3, 4);
      add(puff, GEO.sphere, mat(0xb8ae80, { rough: 0.9 }), 4, 3.4, 4, -6, 2.6, -5);
      for (let i = 0; i < 6 + L; i++) { const a = i * 2.1; add(puff, GEO.sphereLo, mat(0x9cbf5a, { rough: 0.6, emissive: 0x2a4a0a, ei: 0.4 }), 1, 1, 1, Math.cos(a) * 6, 10 + (i % 2), Math.sin(a) * 6, false); }
      ud.spikes = puff;
    } else if (type === 'snap') {
      add(root, GEO.disc, dirtDark, 16, 1, 16, 0, 0.6, 0, false);
      const jaw = group(root);
      const pod = mat(0x5f8a2a, { rough: 0.55 });
      const tooth = mat(0xf2ead0, { rough: 0.5 });
      for (const s of [1, -1]) {
        const half = group(jaw, 0, 2, 0); half.rotation.x = s * 0.55;
        add(half, GEO.hemi, pod, 12, 6, 7, 0, 0, s * 1.5).rotation.x = s * Math.PI / 2;
        for (let i = 0; i < 6; i++) add(half, GEO.coneBase, tooth, 1, 4, 1, -10 + i * 4, 0, s * 7.5, false).rotation.x = s * -Math.PI / 2;
      }
      add(jaw, GEO.sphereLo, mat(0xd63a2a, { rough: 0.4 }), 4, 2, 4, 0, 1.5, 0, false);
      ud.spikes = jaw;
    } else if (type === 'ember') {
      add(root, GEO.disc, mat(0x1e140c, { rough: 1 }), 18, 1, 18, 0, 0.6, 0, false);
      const coals = group(root);
      const hot = mat(0xff6a1a, { rough: 0.5, emissive: 0xff4a0a, ei: 1.2 });
      for (let i = 0; i < 9 + L; i++) { const a = i * 2.4, rr = 3 + (i % 3) * 4; add(coals, GEO.rock, i % 3 ? mat(0x2a1a12, { rough: 0.9, flat: true }) : hot, 3.5, 2.6, 3.5, Math.cos(a) * rr, 2, Math.sin(a) * rr); }
      for (let i = 0; i < 6; i++) add(root, GEO.rock, stoneDark, 4, 3, 4, Math.cos(i) * 16, 2, Math.sin(i) * 16);
      ud.spikes = coals;
    } else if (type === 'web') {
      const silk = mat(0xf4f2ea, { rough: 0.3, opacity: 0.75, side: T.DoubleSide });
      for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.785; add(root, GEO.taperBase, twigDark, 1.6, 44, 1.6, Math.cos(a) * 17, 0, Math.sin(a) * 17); }
      const net = group(root, 0, 40, 0);
      for (let i = 0; i < 4; i++) { const r2 = add(net, GEO.torus, silk, 4 + i * 4.5, 4 + i * 4.5, 0.6, 0, 0, 0, false); r2.rotation.x = Math.PI / 2; }
      for (let i = 0; i < 8; i++) { const sp = add(net, GEO.box, silk, 34, 0.4, 0.4, 0, 0, 0, false); sp.rotation.y = i / 8 * Math.PI; }
      ud.spikes = net;
    } else if (type === 'rockfall') {
      add(root, GEO.disc, dirtDark, 18, 1, 18, 0, 0.6, 0, false);
      for (const s of [1, -1]) add(root, GEO.taperBase, twig, 2, 46, 2, s * 14, 0, 0);
      add(root, GEO.cyl, twigDark, 1.4, 30, 1.4, 0, 46, 0).rotation.z = Math.PI / 2;
      const pile = group(root, 0, 34, 0);
      add(pile, GEO.cylBase, mat(0xe8e0c8), 0.3, 12, 0.3, 0, 0, 0, false);
      for (let i = 0; i < 6 + L; i++) add(pile, GEO.rock, i % 2 ? stone : stoneDark, 4.5, 4, 4.5, rand3(-5, 5), -4 + (i % 3) * 3, rand3(-5, 5));
      ud.spikes = pile;
    } else if (type === 'amberspike') {
      add(root, GEO.disc, dirtDark, 17, 1, 17, 0, 0.6, 0, false);
      const sp = group(root);
      for (let i = 0; i < 7; i++) { const a = i * 2.4, rr = (i % 3) * 5; const c = add(sp, GEO.coneBase, amberGlow, 2.6, 15, 2.6, Math.cos(a) * rr, 0, Math.sin(a) * rr); c.rotation.set(Math.sin(a) * 0.25, 0, Math.cos(a) * 0.25); }
      ud.spikes = sp;
    } else if (type === 'fungus') {
      add(root, GEO.disc, mat(0x3a2a18, { rough: 1 }), 30, 1, 30, 0, 0.8, 0, false);
      dirtMound(root, 26, 10 + L * 2, mat(0x5a4426, { rough: 1 }), 4);
      const fm = [mat(0xe8dcc0, { rough: 0.7 }), mat(0xd8a86a, { rough: 0.6 }), mat(0xb88aa8, { rough: 0.6 })];
      for (let i = 0; i < 5 + L * 2; i++) { const a = i * 2.39, rr = 6 + (i % 4) * 5; const g2 = group(root, Math.cos(a) * rr, 8 + L * 2 - rr * 0.25, Math.sin(a) * rr); const sz = 4 + (i % 3) * 2; add(g2, GEO.cylBase, fm[0], sz * 0.25, sz * 1.2, sz * 0.25); add(g2, GEO.hemi, fm[1 + (i % 2)], sz, sz * 0.6, sz, 0, sz * 1.15, 0); }
      for (let i = 0; i < 6; i++) { const l = add(root, GEO.leaf, leafDry, 14, 1, 12, Math.cos(i) * 24, 2, Math.sin(i) * 24); l.rotation.y = i; }
      ud.drop = add(root, GEO.sphere, amberGlow, 4, 5, 4, 0, 36 + L * 4, 0);
    } else if (type === 'granary') {
      add(root, GEO.disc, dirtDark, 30, 1, 30, 0, 0.8, 0, false);
      const shell = mat(0xb08a52, { rough: 0.7 });
      add(root, GEO.cyl, shell, 20, 30 + L * 3, 20, 0, 15 + L * 1.5, 0);
      for (let i = 0; i < 3 + L; i++) add(root, GEO.torus, twigDark, 20.5, 20.5, 2.4, 0, 6 + i * (24 + L * 3) / (3 + L), 0, false).rotation.x = Math.PI / 2;
      add(root, GEO.cone, leafDry, 25, 22, 25, 0, 41 + L * 3, 0);
      for (let i = 0; i < 6; i++) add(root, GEO.sphere, mat(0xe0c070, { rough: 0.5 }), 3, 4, 3, Math.cos(i) * 26, 3, Math.sin(i) * 26);
      add(root, GEO.sphereLo, holeM, 6, 7, 2, 0, 10, 20, false);
    } else if (type === 'dew') {
      add(root, GEO.cyl, stoneDark, 22, 6, 22, 0, 3, 0);
      const stem = group(root);
      add(stem, GEO.cylBase, mat(0x4e7d2a), 2.2, 42 + L * 4, 2.2);
      for (let i = 0; i < 3 + Math.min(3, L); i++) { const a = i * 2.1; const l = add(stem, GEO.leaf, i % 2 ? leafM : leafM2, 30, 1, 30, Math.cos(a) * 4, 18 + i * 7, Math.sin(a) * 4); l.rotation.y = -a; l.rotation.z = -0.4; }
      const dm = mat(0xbfe8ff, { rough: 0.02, emissive: 0x2a6a90, ei: 0.5, opacity: 0.8 });
      ud.drop = add(stem, GEO.sphere, dm, 8, 8, 8, 0, 50 + L * 4, 0);
      for (let i = 0; i < 4; i++) add(root, GEO.sphere, dm, 2.5, 2.5, 2.5, Math.cos(i * 1.6) * 16, 7, Math.sin(i * 1.6) * 16, false);
    } else if (type === 'nectar') {
      add(root, GEO.disc, mat(0x4f6b2a, { rough: 1 }), 30, 1, 30, 0, 0.8, 0, false);
      const petal = mat(0xe86a9a, { rough: 0.5, side: T.DoubleSide });
      const fl = group(root, 0, 20 + L * 3, 0);
      add(root, GEO.cylBase, mat(0x4e7d2a), 3, 20 + L * 3, 3);
      for (let i = 0; i < 8; i++) { const l = add(fl, GEO.leaf, petal, 24, 1, 16, 0, 0, 0); l.rotation.y = i / 8 * Math.PI * 2; l.rotation.z = -0.5; }
      add(fl, GEO.sphere, mat(0xf4c43e, { rough: 0.4 }), 7, 4, 7, 0, 2, 0);
      ud.tank = add(root, GEO.sphere, resinM, 9, 9, 9, 18, 9, 10);
      add(root, GEO.sphere, resinM, 6, 6, 6, -16, 6, 14);
      ud.drop = add(fl, GEO.sphere, amberGlow, 3, 4, 3, 0, 12, 0);
    } else if (type === 'brood') {
      dirtMound(root, 34, 26 + L * 3, mat(0x7a5a38, { rough: 0.95 }), 11);
      const egg = mat(0xfff6e0, { rough: 0.35, emissive: 0x3a2a10, ei: 0.3 });
      for (let i = 0; i < 6 + L * 2; i++) { const a = i * 2.39, p = moundPoint(34, 26 + L * 3, a, 0.3 + (i % 3) * 0.2); add(root, GEO.sphere, egg, 3.2, 4.4, 3.2, p.x, p.y + 2, p.z); }
      entrance(root, 34, 26 + L * 3, Math.PI * 0.5, 0.15, 9);
      const pole = group(root, 0, 24 + L * 3, 0); add(pole, GEO.cylBase, twigDark, 1.4, 20, 1.4); const flag = new T.Mesh(new T.PlaneGeometry(16, 10, 4, 2), mat(0xf4f2ea, { side: T.DoubleSide })); flag.position.set(8, 15, 0); pole.add(flag); ud.flag = flag;
    } else if (type === 'amber') {
      add(root, GEO.disc, mat(0x2a1d12, { rough: 1 }), 30, 1, 30, 0, 0.6, 0, false);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; add(root, GEO.rock, i % 2 ? stone : stoneDark, 6, 5, 6, Math.cos(a) * 27, 3, Math.sin(a) * 27); }
      for (let i = 0; i < 4 + L; i++) { const a = i * 2.2, rr = (i % 3) * 7; const c = add(root, GEO.rock1, amberGlow, 4, 10 + (i % 3) * 4, 4, Math.cos(a) * rr, 6, Math.sin(a) * rr); c.rotation.set(Math.sin(a) * 0.4, a, Math.cos(a) * 0.4); }
      add(root, GEO.cylBase, twig, 1.8, 36, 1.8, 16, 0, -14); add(root, GEO.cylBase, twig, 1.8, 36, 1.8, 16, 0, 14);
      add(root, GEO.cyl, twigDark, 1.6, 30, 1.6, 16, 36, 0).rotation.x = Math.PI / 2;
      ud.drop = add(root, GEO.cyl, twigDark, 4, 5, 4, 16, 22, 0);
    } else if (type === 'jelly') {
      add(root, GEO.cyl, mat(0xeadcc0, { rough: 0.45 }), 24, 8, 24, 0, 4, 0);
      add(root, GEO.torus, gold, 24, 24, 4, 0, 8, 0).rotation.x = Math.PI / 2;
      const jm = mat(0xfff0a0, { rough: 0.05, emissive: 0xc89a10, ei: 0.7, opacity: 0.85 });
      ud.tank = add(root, GEO.sphere, jm, 17, 17, 17, 0, 26, 0);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(root, GEO.taperBase, gold, 2, 40, 2, Math.cos(a) * 20, 6, Math.sin(a) * 20); }
      const crown = group(root, 0, 46, 0);
      add(crown, GEO.torus, gold, 8, 8, 3, 0, 0, 0).rotation.x = Math.PI / 2;
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; add(crown, GEO.coneBase, gold, 1.6, 7, 1.6, Math.cos(a) * 8, 0, Math.sin(a) * 8, false); }
      ud.orbSpin = crown; crown.userData.y0 = 46;
    }
    root.userData = ud;
    return root;
  }


  /* ---------- Per-level adornments: visible progress Lv 1..10 ---------- */
  const trimMats = [stoneDark, stone, mat(0xb87333, { rough: 0.35, metal: 0.7 }), mat(0xd8dde6, { rough: 0.25, metal: 0.85 }), gold];
  function adorn(o, level, size) {
    if (level < 2) return;
    const R = size >= 2 ? 31 : 15;
    const tier = level >= 10 ? 4 : level >= 8 ? 3 : level >= 6 ? 2 : level >= 4 ? 1 : 0;
    const tm = trimMats[tier];
    const n = Math.min(14, 4 + level);
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; add(o, GEO.rock, level >= 4 ? tm : stoneDark, R * 0.12, R * 0.1, R * 0.12, Math.cos(a) * R, 1.5, Math.sin(a) * R); }
    if (level >= 3 && size >= 2) { const r = add(o, GEO.torus, tm, R, R, 3, 0, 2.2, 0); r.rotation.x = Math.PI / 2; }
    if (level >= 5 && size >= 2) {
      for (const s of [1, -1]) {
        const p = group(o, s * R * 0.72, 0, R * 0.72);
        add(p, GEO.cylBase, twigDark, 1, 24 + level, 1);
        const f = add(p, GEO.box, level >= 8 ? mat(0xb5301c, { rough: 0.6 }) : leafM2, 7, 9, 0.6, 3.6, 18 + level, 0, false);
        f.userData.flag = true;
      }
    }
    if (level >= 7 && size >= 2) for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; add(o, GEO.coneBase, tm, 3, 10 + level, 3, Math.cos(a) * R, 0, Math.sin(a) * R); }
    if (level >= 9 && size >= 2) for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; add(o, GEO.sphereLo, amberGlow, 2.6, 2.6, 2.6, Math.cos(a) * R, 12, Math.sin(a) * R, false); }
    if (level >= 10) { const g = add(o, GEO.disc, mat(0xffd36a, { rough: 1, emissive: 0xf4b43e, ei: 0.6, opacity: 0.35 }), R * 1.15, 1, R * 1.15, 0, 0.9, 0, false); g.material.depthWrite = false; }
  }

  /* ---------- Jungle vegetation (shared geometries for instancing) ---------- */
  const JG = {
    blade: new T.ConeGeometry(1, 1, 3).translate(0, 0.5, 0),
    stem: new T.CylinderGeometry(0.6, 1, 1, 5).translate(0, 0.5, 0),
    leaf: (() => { const g = GEO.leaf.clone(); g.translate(0.5, 0, 0); return g; })(),
    rock: GEO.rock1, peb: GEO.rock,
    cap: GEO.hemi, cyl: GEO.cylBase, stick: new T.CylinderGeometry(1, 1, 1, 5).rotateZ(Math.PI / 2),
  };

  /* ---------- Projectiles ---------- */
  function projectile(kind) {
    const g = new T.Group();
    if (kind === 'acid') add(g, GEO.sphereLo, acidGlow, 4, 4, 4, 0, 0, 0, false);
    else if (kind === 'pebble') add(g, GEO.rock, stone, 6, 5, 6);
    else if (kind === 'resin') add(g, GEO.sphereLo, resinM, 5, 5, 5, 0, 0, 0, false);
    else if (kind === 'needle') { const n = add(g, GEO.cone, gold, 1.4, 14, 1.4, 0, 0, 0, false); n.rotation.z = -Math.PI / 2; }
    return g;
  }

  /* ---------- World decor ---------- */
  function rand3(a, b) { return a + Math.random() * (b - a); }
  function decorRock(s) { const g = new T.Group(); const r = add(g, GEO.rock1, Math.random() < 0.5 ? stone : stoneDark, s, s * rand3(0.6, 0.9), s * rand3(0.8, 1.1), 0, s * 0.35, 0); r.rotation.set(rand3(0, 3), rand3(0, 3), 0); return g; }
  function mushroom(s) {
    const g = new T.Group();
    add(g, GEO.cylBase, mat(0xeadfc8, { rough: 0.8 }), s * 0.25, s * 1.1, s * 0.25);
    const cap = add(g, GEO.hemi, mat(0xb8341c, { rough: 0.6 }), s * 0.8, s * 0.55, s * 0.8, 0, s * 1.05, 0);
    const dot = mat(0xf6efe0, { rough: 0.7 });
    for (let i = 0; i < 5; i++) { const a = i * 1.3; add(cap, GEO.sphereLo, dot, 0.12, 0.12, 0.12, Math.cos(a) * 0.55, 0.65, Math.sin(a) * 0.55, false); }
    return g;
  }
  function acorn(s) {
    const g = new T.Group();
    add(g, GEO.sphere, mat(0x9a6a2c, { rough: 0.45 }), s * 0.6, s * 0.75, s * 0.6, 0, s * 0.7, 0);
    add(g, GEO.hemi, mat(0x5e4022, { rough: 1 }), s * 0.66, s * 0.4, s * 0.66, 0, s * 1.05, 0);
    add(g, GEO.cylBase, twigDark, s * 0.08, s * 0.3, s * 0.08, 0, s * 1.4, 0);
    g.rotation.z = 1.25; g.position.y = 0;
    return g;
  }
  function bigLeaf(s, m) { const g = new T.Group(); const l = add(g, GEO.leaf, m || leafDry, s, 1, s * 0.9, 0, 1.5, 0); l.receiveShadow = true; return g; }
  function stick(len) { const g = new T.Group(); const c = add(g, GEO.cyl, twig, 2.2, len, 2.2, 0, 2.2, 0); c.rotation.z = Math.PI / 2; return g; }

  return { JG, adorn, GEO, mat, ant, enemy, nest, building, projectile, decorRock, mushroom, acorn, bigLeaf, stick, NEST_R, NEST_HT, TEX, matsShared: { holeM, dirtDark, stone, stoneDark, twig, twigDark, gold, red, resinM, dirt, leafM, leafM2, leafDry, acidGlow, amberGlow } };
})();
