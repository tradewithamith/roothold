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
    planeGround: new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    flagPlane: new T.PlaneGeometry(1, 1, 5, 2),
    bannerPlane: new T.PlaneGeometry(1, 1),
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

  /* ---------- Starlight Night Moonlit Rim & Wind Sway Shader Hooks ---------- */
  const NIGHT_UNIFORMS = {
    uNightK: { value: 0 },
    uWindTime: { value: 0 },
    uWindAmp: { value: 0.32 },
    uWindGust: { value: 0.0 },
  };
  function _bindShaderHooks(m) {
    const rim = m.userData.nightRim;
    const wind = m.userData.windSway;
    const key = `roothold_${wind ? 'w' + wind.mode : ''}_${rim ? 'r' : ''}_v2`;
    m.customProgramCacheKey = () => key;
    m.onBeforeCompile = (shader) => {
      if (wind) {
        shader.uniforms.uWindTime = NIGHT_UNIFORMS.uWindTime;
        shader.uniforms.uWindAmp = NIGHT_UNIFORMS.uWindAmp;
        shader.uniforms.uWindGust = NIGHT_UNIFORMS.uWindGust;
        shader.uniforms.uWindStr = { value: wind.str };
        const disp = wind.mode === 'leaf'
          ? `
#ifdef USE_INSTANCING
  vec4 _wp = instanceMatrix * vec4(transformed, 1.0);
#else
  vec4 _wp = vec4(transformed, 1.0);
#endif
  float _ph = _wp.x * 0.017 + _wp.z * 0.013;
  float _bend = clamp(length(position.xz) * 0.9, 0.0, 1.5);
  float _sway = sin(uWindTime * (1.85 + uWindGust * 1.4) + _ph) * 0.55 + sin(uWindTime * 3.7 + _ph * 1.9) * 0.25;
  transformed.y += (_sway + uWindGust * 0.35) * uWindAmp * uWindStr * _bend * 0.16;
  transformed.z += cos(uWindTime * 2.1 + _ph) * uWindAmp * uWindStr * _bend * 0.10;
`
          : `
#ifdef USE_INSTANCING
  vec4 _wp = instanceMatrix * vec4(transformed, 1.0);
#else
  vec4 _wp = vec4(transformed, 1.0);
#endif
  float _ph = _wp.x * 0.019 + _wp.z * 0.014;
  float _h = clamp(position.y, 0.0, 1.5);
  float _gust = sin(uWindTime * (1.9 + uWindGust * 1.6) + _ph) + 0.4 * sin(uWindTime * 4.1 + _ph * 2.1);
  float _dirPush = (0.35 + 0.65 * _gust) * uWindAmp * uWindStr * _h * _h;
  transformed.x -= _dirPush * 0.28;
  transformed.z += _dirPush * 0.12;
`;
        shader.vertexShader = 'uniform float uWindTime;\nuniform float uWindAmp;\nuniform float uWindGust;\nuniform float uWindStr;\n' +
          shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + disp);
      }
      if (rim) {
        shader.uniforms.uNightK = NIGHT_UNIFORMS.uNightK;
        shader.uniforms.uNightRimCol = { value: rim.color };
        shader.uniforms.uNightRimStr = { value: rim.str };
        shader.fragmentShader = 'uniform float uNightK;\nuniform vec3 uNightRimCol;\nuniform float uNightRimStr;\n' +
          shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            '#include <emissivemap_fragment>\nif (uNightK > 0.001) {\n  vec3 _nv = normalize(vViewPosition);\n  float _fres = pow(1.0 - clamp(dot(normal, _nv), 0.0, 1.0), 2.3);\n  float _top = smoothstep(-0.35, 0.78, normal.y * 0.58 + normal.x * 0.24 - normal.z * 0.2);\n  totalEmissiveRadiance += uNightRimCol * (_fres * (0.36 + 0.64 * _top) * uNightRimStr * uNightK);\n}'
          );
      }
    };
    m.needsUpdate = true;
  }
  function attachNightRim(m, strength = 0.3, rimHex = 0x7cd4ff) {
    if (!m || !m.isMeshStandardMaterial) return m;
    if (m.userData.nightRim) {
      m.userData.nightRim.str = Math.max(m.userData.nightRim.str, strength);
      m.userData.nightRim.color.setHex(rimHex);
    } else {
      m.userData.nightRim = { str: strength, color: new T.Color(rimHex) };
    }
    _bindShaderHooks(m);
    return m;
  }
  function attachWindSway(m, strength = 1.0, mode = 'stem') {
    if (!m || !m.isMeshStandardMaterial) return m;
    m.userData.windSway = { str: strength, mode };
    _bindShaderHooks(m);
    return m;
  }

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
    if (!o.noRim && color !== 0x0b0604 && (o.opacity ?? 1) >= 0.99) {
      attachNightRim(m, o.rim ?? 0.28, o.rimCol ?? 0x7cd2ff);
    }
    if (!o.unique) { m.userData._shared = true; matCache[key] = m; }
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

  /* ---------- soft radial glow + striped textures ---------- */
  function stripeTex(c1, c2, bands) {
    const cv = document.createElement('canvas'); cv.width = 8; cv.height = 128;
    const g = cv.getContext('2d');
    for (let i = 0; i < bands; i++) { g.fillStyle = i % 2 ? c2 : c1; g.fillRect(0, i * 128 / bands, 8, 128 / bands + 1); }
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace;
    t.generateMipmaps = false; t.minFilter = T.LinearFilter; t.magFilter = T.LinearFilter;
    return t;
  }
  function makeSoftGlowTex() {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
    const g = cv.getContext('2d');
    const rg = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    rg.addColorStop(0.00, 'rgba(255,255,255,1.0)');
    rg.addColorStop(0.14, 'rgba(255,255,255,0.72)');
    rg.addColorStop(0.32, 'rgba(255,255,255,0.34)');
    rg.addColorStop(0.56, 'rgba(255,255,255,0.11)');
    rg.addColorStop(0.80, 'rgba(255,255,255,0.025)');
    rg.addColorStop(1.00, 'rgba(255,255,255,0.0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, 256, 256);
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace;
    t.generateMipmaps = false; t.minFilter = T.LinearFilter; t.magFilter = T.LinearFilter;
    return t;
  }
  const TEX = {
    waspStripe: stripeTex('#1b140c', '#f2b51e', 7),
    hornetStripe: stripeTex('#2a0e06', '#e8661c', 7),
    softGlow: makeSoftGlowTex(),
  };
  const SHARED_STRIPE_MATS = {
    wasp: attachNightRim(new T.MeshStandardMaterial({ map: TEX.waspStripe, roughness: 0.4 }), 0.28, 0x7cd2ff),
    hornet: attachNightRim(new T.MeshStandardMaterial({ map: TEX.hornetStripe, roughness: 0.4 }), 0.28, 0x7cd2ff),
  };
  SHARED_STRIPE_MATS.wasp.userData._shared = true;
  SHARED_STRIPE_MATS.hornet.userData._shared = true;
  function addGroundGlow(root, radius, colorHex, baseOp = 0.34, y = 1.05) {
    const pm = new T.MeshBasicMaterial({
      map: TEX.softGlow, color: colorHex, transparent: true, opacity: 0,
      blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    });
    const pmMesh = new T.Mesh(GEO.planeGround, pm);
    pmMesh.scale.set(radius, 1, radius);
    pmMesh.position.set(0, y, 0);
    pmMesh.renderOrder = 2;
    pmMesh.visible = false;
    root.add(pmMesh);
    if (!root.userData.nightPools) root.userData.nightPools = [];
    root.userData.nightPools.push({ mesh: pmMesh, mat: pm, baseR: radius, baseOp });
    return pmMesh;
  }
  function addAirHalo(parent, root, size, colorHex, baseOp = 0.42, y = 0) {
    const sm = new T.SpriteMaterial({
      map: TEX.softGlow, color: colorHex, transparent: true, opacity: 0,
      blending: T.AdditiveBlending, depthWrite: false,
    });
    const sp = new T.Sprite(sm);
    sp.scale.set(size, size, 1);
    sp.position.set(0, y, 0);
    sp.renderOrder = 3;
    sp.visible = false;
    parent.add(sp);
    if (!root.userData.nightHalos) root.userData.nightHalos = [];
    root.userData.nightHalos.push({ sprite: sp, mat: sm, baseS: size, baseOp });
    return sp;
  }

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

  /* ---------- Skin Designs (Nest & Heroes: unique 3D geometry + concept art) ---------- */
  const SKINS = {
    nest: {
      default: { name: 'Sunlit Burrow', desc: 'Classic forest soil, woven oak-leaf shingles, timber palisade, and amber sanctuary spire.', cost: 0, minNestLv: 1, art: 'src/assets/images/skin_nest_default_1796931413332.webp', features: 'Oak Leaf Shingles · Timber Palisade · Amber Spire', swatch: ['#6a4a2c', '#f4b43e', '#5f9a34'],
        dirt: 0x6a4a2c, dirtDark: 0x3c2815, leaf1: 0x5f9a34, leaf2: 0x88b43c, stone: 0x8d8a84, stoneDark: 0x5f5c58, banner: 0xb5301c, crystal: 0x9fe2ff, crystalE: 0x2a8ac0, amber: 0xf4b43e, amberE: 0xc46a0a, gold: 0xe8b24a },
      amber: { name: 'Amber Citadel', desc: 'Gilded sandstone arches, four sunlit amber obelisks, and a radiant solar dome.', cost: 18000, minNestLv: 14, unlockHint: 'Unlocks at Nest Lv 14 · 18K Coins', art: 'src/assets/images/skin_nest_amber_1796929974049.webp', features: '4 Sun Obelisks · Golden Gate Arch · Solar Dome', swatch: ['#9a6726', '#ffd966', '#d88218'],
        dirt: 0x8a5e26, dirtDark: 0x4f3210, leaf1: 0xc9922a, leaf2: 0xe8b848, stone: 0xd4a45a, stoneDark: 0x8a6428, banner: 0xd96e14, crystal: 0xffe07a, crystalE: 0xd07810, amber: 0xffe066, amberE: 0xe08a12, gold: 0xffe082 },
      moss: { name: 'Emerald Canopy', desc: 'Overhanging fern fronds, glowing dewdrop mushrooms, and living moss arches.', cost: 48000, minNestLv: 32, unlockHint: 'Unlocks at Nest Lv 32 · 48K Coins', art: 'src/assets/images/skin_nest_moss_1796931413914.webp', features: 'Living Fern Canopy · Glow Mushrooms · Dew Crystals', swatch: ['#35622a', '#7fe058', '#42c49e'],
        dirt: 0x3d5c2c, dirtDark: 0x1e3214, leaf1: 0x389c3c, leaf2: 0x7ae254, stone: 0x6f8c7a, stoneDark: 0x435a4c, banner: 0x2a8a52, crystal: 0x88ffd2, crystalE: 0x1fa070, amber: 0xa4f45a, amberE: 0x4aa820, gold: 0xb8e870 },
      obsidian: { name: 'Obsidian Monolith', desc: 'Jagged volcanic basalt spires, spiked iron battlements, and a molten magma core.', cost: 115000, minNestLv: 58, unlockHint: 'Unlocks at Nest Lv 58 · 115K Coins', art: 'src/assets/images/skin_nest_obsidian_1796927858228.webp', features: 'Obsidian Crystal Spires · Molten Core · Iron Spikes', swatch: ['#221b28', '#e84a2a', '#ff8c3a'],
        dirt: 0x2c242e, dirtDark: 0x140e16, leaf1: 0x6a2626, leaf2: 0x98362a, stone: 0x3a3240, stoneDark: 0x1b1620, banner: 0xd92a1c, crystal: 0xff6b3d, crystalE: 0xb8240a, amber: 0xff9238, amberE: 0xd4400c, gold: 0xcfa050 },
      frost: { name: 'Moonlit Frostspire', desc: 'Faceted glacier crystal buttresses, silver-blue granite, and sapphire summit spires.', cost: 240000, minNestLv: 84, unlockHint: 'Unlocks at Nest Lv 84 · 240K Coins', art: 'src/assets/images/skin_nest_frost_1796929973005.webp', features: 'Ice Crystal Buttresses · Sapphire Halo · Frost Gate', swatch: ['#445c76', '#8fe8ff', '#dceeff'],
        dirt: 0x45586c, dirtDark: 0x212d3b, leaf1: 0x4e8a9c, leaf2: 0x7cc4d4, stone: 0x9eb8cc, stoneDark: 0x5c7288, banner: 0x2c68b0, crystal: 0xb8f4ff, crystalE: 0x329ad8, amber: 0x8ad8ff, amberE: 0x2a80c4, gold: 0xdce8f8 },
    },
    queen: {
      default: { name: 'Crimson Sovereign', desc: 'Queen Myrra in her classic amber-crimson royal chitin, 5-point crown, and gossamer wings.', cost: 0, minNestLv: 1, art: 'src/assets/images/skin_queen_default_1796931414806.webp', features: '5-Point Crown · Twin Gossamer Wings · Crimson Chitin', swatch: ['#6a1a10', '#e8b24a', '#fff2d0'],
        shell: 0x6a1a10, dark: 0x2a0a05, eye: 0x3a1a02, eyeE: 0x7a4a04, crown: 0xe8b24a, gem: 0xf4b43e, gemE: 0xc46a0a, wing: 0xfff2d0 },
      sunfire: { name: 'Sunfire Valkyrie', desc: 'Sun-haloed imperial crown, gilded shoulder pauldrons, 4 phoenix wings, and Solar Scepter.', cost: 28000, minNestLv: 20, unlockHint: 'Unlocks at Nest Lv 20 · 28K Coins', art: 'src/assets/images/skin_queen_sunfire_1796927855207.webp', features: 'Sun-Halo Crown · 4 Phoenix Wings · Golden Scepter', swatch: ['#c85614', '#ffe270', '#ffaa3a'],
        shell: 0xb84612, dark: 0x4a1604, eye: 0x6a2800, eyeE: 0xff9818, crown: 0xffe066, gem: 0xff6220, gemE: 0xd63600, wing: 0xffe49c },
      moonjade: { name: 'Moonjade Empress', desc: 'Crescent moon diadem, hovering moonstone orb, etched jade collar, and 4 lotus wings.', cost: 88000, minNestLv: 48, unlockHint: 'Unlocks at Nest Lv 48 · 88K Coins', art: 'src/assets/images/skin_queen_moonjade_1796927855745.webp', features: 'Crescent Moon Diadem · Hovering Orb · 4 Lotus Wings', swatch: ['#165a5e', '#c8e4f0', '#70ffd8'],
        shell: 0x1a565a, dark: 0x0a262a, eye: 0x0a4a42, eyeE: 0x4affd0, crown: 0xd0e8f4, gem: 0x64ffda, gemE: 0x18a888, wing: 0xb8fff0 },
      royalviolet: { name: 'Amethyst Monarch', desc: 'Twin-spired imperial crown, orbiting royal halo, ornate pauldrons, and monarch wings.', cost: 320000, minNestLv: 94, unlockHint: 'Unlocks at Nest Lv 94 · 320K Coins', art: 'src/assets/images/skin_queen_royalviolet_1796929970616.webp', features: 'Twin-Spired Crown · Orbiting Halo · Imperial Pauldrons', swatch: ['#541e6e', '#f4c85a', '#e89eff'],
        shell: 0x4c1a66, dark: 0x1e082c, eye: 0x3a0e4a, eyeE: 0xd46aff, crown: 0xf6cf62, gem: 0xe07aff, gemE: 0x9c28cc, wing: 0xf2d4ff },
    },
    leader: {
      default: { name: 'Bronze Vanguard', desc: 'Acorn-capped veteran commander wearing the iconic crimson war cape and gold chest clasp.', cost: 0, minNestLv: 1, art: 'src/assets/images/skin_leader_default_1796931412341.webp', features: 'Acorn Helm · Crimson War Cloak · Gold Clasp', swatch: ['#2a2420', '#c4281c', '#6a4422'],
        shell: 0x2a2420, dark: 0x15110e, helm: 0x6a4422, cape: 0xc4281c, gold: 0xe8b24a },
      goldguard: { name: 'Golden Centurion', desc: 'Plumed Roman-crest helm, round Golden Sun Shield, gilded broadsword, and solar cape.', cost: 42000, minNestLv: 30, unlockHint: 'Unlocks at Nest Lv 30 · 42K Coins', art: 'src/assets/images/skin_leader_goldguard_1796929972197.webp', features: 'Plumed Crest Helm · Sun Shield · Gilded Broadsword', swatch: ['#7a561e', '#f4b43e', '#b57b28'],
        shell: 0x6b4a18, dark: 0x2e1e08, helm: 0xb8862e, cape: 0xe89c1c, gold: 0xffdf7a },
      shadow: { name: 'Nightstalker', desc: 'Twin-horned obsidian mask, glowing violet eyes, spiked pauldrons, and dual shadow blades.', cost: 105000, minNestLv: 54, unlockHint: 'Unlocks at Nest Lv 54 · 105K Coins', art: 'src/assets/images/skin_leader_shadow_1796927857071.webp', features: 'Horned Obsidian Mask · Dual Shadow Blades · Spiked Armor', swatch: ['#181622', '#6a28a8', '#424858'],
        shell: 0x1c1a26, dark: 0x0c0b12, helm: 0x3e4454, cape: 0x6e26a8, gold: 0xc4ccd8 },
      emerald: { name: 'Verdant Warden', desc: 'Branching stag antlers, carved oak-leaf tower shield, thorn spear, and mossy mantle.', cost: 210000, minNestLv: 80, unlockHint: 'Unlocks at Nest Lv 80 · 210K Coins', art: 'src/assets/images/skin_leader_emerald_1796927856884.webp', features: 'Stag Antler Helm · Oak Tower Shield · Thorn Spear', swatch: ['#204a26', '#3ca844', '#4e7634'],
        shell: 0x214a26, dark: 0x0e2210, helm: 0x4a7632, cape: 0x389c3e, gold: 0xe2c45a },
    },
    soldier: {
      default: { name: 'Fire Guard', desc: 'Swift crimson colony soldiers bred for frontline swarm charges.', cost: 0, minNestLv: 1, art: 'src/assets/images/skin_soldier_default_1796931414739.webp', features: 'Sleek Crimson Chitin · Twin Mandibles', swatch: ['#8e2414', '#3a0e06'],
        shell: 0x8e2414, dark: 0x3a0e06, eye: 0x050302, eyeE: 0 },
      ironclad: { name: 'Iron Legion', desc: 'Brushed-steel kettle helms, heavy shoulder plates, and forged iron buckler shields.', cost: 14000, minNestLv: 12, unlockHint: 'Unlocks at Nest Lv 12 · 14K Coins', art: 'src/assets/images/skin_soldier_ironclad_1796929972747.webp', features: 'Steel Kettle Helm · Iron Buckler · Shoulder Plates', swatch: ['#586474', '#222830'],
        shell: 0x525e6e, dark: 0x22262e, eye: 0x1a0c04, eyeE: 0 },
      amber: { name: 'Amber Swarm', desc: 'Horned amber visors, glowing honey-crystal back ridges, and golden lances.', cost: 68000, minNestLv: 42, unlockHint: 'Unlocks at Nest Lv 42 · 68K Coins', art: 'src/assets/images/skin_soldier_amber_1796929973145.webp', features: 'Amber Horned Visor · Crystal Ridges · Golden Lance', swatch: ['#c87a18', '#522c06'],
        shell: 0xc67618, dark: 0x4e2906, eye: 0x221000, eyeE: 0x8a4a00 },
      royal: { name: 'Royal Halberdier', desc: 'Plumed gilded centurion helms, crimson-gold capes, royal shields, and halberds.', cost: 155000, minNestLv: 72, unlockHint: 'Unlocks at Nest Lv 72 · 155K Coins', art: 'src/assets/images/skin_soldier_royal_1796927857309.webp', features: 'Plumed Gilded Helm · Royal Halberd · Guard Cape', swatch: ['#66183a', '#260818'],
        shell: 0x6e183c, dark: 0x260814, eye: 0x5a3400, eyeE: 0xd89618 },
    },
  };

  /* ---------- Ant (worker / soldier / leader / queen) ---------- */
  function ant(kind = 'worker', skinId = 'default') {
    const soldier = kind === 'soldier', leader = kind === 'leader', queen = kind === 'queen';
    const sk = SKINS[kind] ? (SKINS[kind][skinId] || SKINS[kind].default) : null;
    const root = new T.Group();
    const body = group(root);
    const col = sk ? sk.shell : 0x2a1a10;
    const shell = mat(col, { rough: skinId === 'ironclad' || skinId === 'sunfire' ? 0.25 : 0.3, metal: leader || skinId === 'royal' ? 0.45 : soldier && skinId === 'ironclad' ? 0.58 : 0.16 });
    const dark = mat(sk ? sk.dark : 0x120b06, { rough: 0.45 });
    const head = soldier ? 5.6 : leader ? 6.2 : queen ? 5.4 : 4.4;
    const gx = queen ? 15 : leader ? 10 : 9;
    add(body, GEO.sphere, shell, gx, queen ? 8.4 : 6.6, queen ? 9 : 7.2, queen ? -15 : -11, 7.5, 0);          // gaster
    add(body, GEO.sphereLo, shell, 2.4, 2.2, 2.2, -3.5, 6.2, 0);       // petiole
    add(body, GEO.sphere, shell, 6.2, 3.6, 3.8, 2, 7, 0);              // thorax
    const h = add(body, GEO.sphere, shell, head, head * 0.9, head * 1.05, 10.5, 8, 0); // head
    add(body, GEO.cone, dark, 1, 4, 1, 15 + (soldier || leader ? 1.5 : 0), 6.8, 1.9).rotation.z = -Math.PI / 2 + 0.3;
    add(body, GEO.cone, dark, 1, 4, 1, 15 + (soldier || leader ? 1.5 : 0), 6.8, -1.9).rotation.z = -Math.PI / 2 + 0.3;
    const eyeCol = sk && sk.eye !== undefined ? sk.eye : (skinId === 'shadow' ? 0x280848 : 0x050302);
    const eyeEm = sk && sk.eyeE ? sk.eyeE : (leader && skinId === 'shadow' ? 0xc864ff : 0);
    const eye = mat(eyeCol, { rough: 0.15, metal: 0.3, emissive: eyeEm, ei: eyeEm ? 0.85 : 0 });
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

    if (soldier && skinId !== 'default') {
      const sGold = mat(skinId === 'ironclad' ? 0xc2ccd6 : skinId === 'amber' ? 0xffd25a : 0xf4c44e, { rough: 0.25, metal: 0.82, emissive: skinId === 'amber' ? 0x5a2a00 : 0x2a1400, ei: 0.35 });
      if (skinId === 'ironclad') {
        const steel = mat(0x7c8a9a, { rough: 0.28, metal: 0.88 });
        add(body, GEO.hemi, steel, 6.4, 4.2, 6.4, 10.5, 10, 0);
        add(body, GEO.box, sGold, 8, 1.2, 1.2, 10.5, 13.8, 0, false);
        for (const s of [1, -1]) add(body, GEO.sphereLo, steel, 2.6, 2.2, 2.6, 4.2, 9.8, s * 3.8);
        const buckler = add(body, GEO.cyl, steel, 4.4, 1.2, 4.4, 8, 7.6, -5.8); buckler.rotation.x = Math.PI / 2;
        add(body, GEO.sphereLo, sGold, 1.4, 1.4, 1.4, 8, 7.6, -6.5, false);
      } else if (skinId === 'amber') {
        const am = mat(0xffa428, { rough: 0.16, metal: 0.35, emissive: 0xc05200, ei: 0.65 });
        add(body, GEO.hemi, am, 6.0, 3.8, 6.0, 10.5, 10, 0);
        for (const s of [1, -1]) {
          const horn = add(body, GEO.coneBase, sGold, 1.1, 6.2, 1.1, 11.5, 12.2, s * 3.2, false);
          horn.rotation.set(s * 0.25, 0, -0.45);
        }
        for (let i = 0; i < 3; i++) add(body, GEO.coneBase, am, 1.3, 4.2, 1.3, -4 - i * 3.8, 12.5 - i * 0.5, 0, false);
        const lance = group(body, 6, 7.5, 5.2); lance.rotation.z = -Math.PI / 2 + 0.12;
        add(lance, GEO.cylBase, dark, 0.5, 14, 0.5);
        add(lance, GEO.coneBase, sGold, 1.3, 6.5, 1.3, 0, 14, 0);
      } else if (skinId === 'royal') {
        const helm = mat(0xe8b24a, { rough: 0.22, metal: 0.85, emissive: 0x3a1c00, ei: 0.3 });
        const plume = mat(0xc42038, { rough: 0.6 });
        add(body, GEO.hemi, helm, 6.2, 4.0, 6.2, 10.5, 10.2, 0);
        add(body, GEO.box, plume, 7.5, 2.8, 1.4, 9.8, 14.2, 0, false);
        for (const s of [1, -1]) add(body, GEO.sphereLo, helm, 2.5, 2.0, 2.6, 3.5, 10.0, s * 3.6);
        const cloak = add(body, GEO.leaf, plume, 14, 1, 10, 1, 10.6, 0); cloak.rotation.set(0, Math.PI, -0.35);
        const shd = add(body, GEO.cyl, helm, 4.6, 1.2, 4.6, 8, 7.8, -5.8); shd.rotation.x = Math.PI / 2;
        add(body, GEO.sphereLo, plume, 1.6, 1.6, 1.6, 8, 7.8, -6.5, false);
        const halb = group(body, 6, 8, 5.2); halb.rotation.z = -Math.PI / 2 + 0.18;
        add(halb, GEO.cylBase, dark, 0.55, 15, 0.55);
        add(halb, GEO.coneBase, helm, 1.3, 6, 1.3, 0, 15, 0);
        add(halb, GEO.box, helm, 3.2, 2.6, 0.5, 1.4, 14.5, 0, false);
      }
    }

    if (leader) {
      const lHelm = mat(sk ? sk.helm : 0x6a4422, { rough: skinId === 'default' ? 0.85 : 0.32, metal: skinId === 'default' ? 0 : 0.65 });
      const lCape = mat(sk ? sk.cape : 0xc4281c, { rough: 0.6, side: T.DoubleSide });
      const lGold = mat(sk ? sk.gold : 0xe8b24a, { rough: 0.25, metal: 0.85 });
      add(body, GEO.hemi, lHelm, 6.6, 4.4, 6.8, 10.5, 10.5, 0);
      if (skinId === 'goldguard') {
        const plume = mat(0xffa020, { rough: 0.55, emissive: 0x602000, ei: 0.25 });
        add(body, GEO.box, plume, 2.2, 4.2, 11.5, 10.2, 15.2, 0, false);
        add(body, GEO.torus, lGold, 5.8, 5.8, 1.2, 10.5, 11.5, 0).rotation.x = Math.PI / 2;
        for (const s of [1, -1]) add(body, GEO.sphereLo, lGold, 3.2, 2.4, 3.0, 3.5, 10.4, s * 4.4);
        const shd = add(body, GEO.cyl, lGold, 6.2, 1.4, 6.2, 7.5, 8.2, -7.2); shd.rotation.x = Math.PI / 2;
        add(body, GEO.sphereLo, plume, 2.2, 2.2, 2.2, 7.5, 8.2, -8.2, false);
        const swd = group(body, 7, 8, 6.2); swd.rotation.set(0.1, 0, -Math.PI / 2 + 0.22);
        add(swd, GEO.cylBase, dark, 0.8, 5, 0.8);
        add(swd, GEO.box, lGold, 4.2, 1.2, 1.4, 0, 5, 0);
        add(swd, GEO.coneBase, lGold, 1.4, 15, 0.7, 0, 5.8, 0);
      } else if (skinId === 'shadow') {
        const bladeM = mat(0x9a4aff, { rough: 0.18, metal: 0.6, emissive: 0x6a18c8, ei: 0.8 });
        for (const s of [1, -1]) {
          const horn = add(body, GEO.coneBase, lHelm, 1.4, 8.5, 1.4, 11.2, 13.5, s * 3.6);
          horn.rotation.set(s * 0.35, 0, -0.3);
          add(body, GEO.coneBase, lGold, 1.6, 5.5, 1.6, 3.5, 10.5, s * 4.6).rotation.x = s * 0.4;
          const bld = group(body, 8, 7.8, s * 6.2); bld.rotation.set(0, -s * 0.15, -Math.PI / 2 + 0.25);
          add(bld, GEO.coneBase, bladeM, 1.2, 14, 0.6);
        }
      } else if (skinId === 'emerald') {
        const antM = mat(0xc8a464, { rough: 0.65 });
        for (const s of [1, -1]) {
          const a1 = group(body, 10.5, 13.5, s * 2.8); a1.rotation.set(s * 0.45, 0, -0.2);
          add(a1, GEO.taperBase, antM, 0.9, 9.5, 0.9);
          const a2 = add(a1, GEO.coneBase, antM, 0.65, 5.5, 0.65, 0, 5.5, 0); a2.rotation.z = -0.7;
          const a3 = add(a1, GEO.coneBase, antM, 0.55, 4.8, 0.55, 0, 8.5, 0); a3.rotation.x = s * 0.65;
          add(body, GEO.sphereLo, lHelm, 2.8, 2.2, 3.0, 3.5, 10.4, s * 4.2);
        }
        const oakShd = add(body, GEO.box, lHelm, 6.2, 8.5, 1.6, 7.5, 8.6, -7.2); oakShd.rotation.y = 0.15;
        add(body, GEO.leaf, lGold, 7, 1, 7, 7.5, 8.6, -8.2).rotation.x = Math.PI / 2;
        const spr = group(body, 6.5, 8.2, 6.2); spr.rotation.z = -Math.PI / 2 + 0.12;
        add(spr, GEO.cylBase, mat(0x5a3a1a, { rough: 0.85 }), 0.7, 20, 0.7);
        add(spr, GEO.coneBase, lGold, 1.6, 6.5, 1.6, 0, 20, 0);
      } else {
        add(body, GEO.cylBase, dark, 0.6, 3, 0.6, 10.5, 14.5, 0, false);
        add(body, GEO.sphereLo, lGold, 2.4, 1.6, 4.2, 3, 10.4, 0, false);
      }
      const cape = add(body, GEO.leaf, lCape, skinId === 'shadow' ? 24 : 22, 1, skinId === 'shadow' ? 19 : 16, 4, 11, 0);
      cape.rotation.set(0, Math.PI, -0.35); body.userData.cape = cape;
    }

    if (queen) {
      const qCrown = mat(sk ? sk.crown : 0xe8b24a, { rough: 0.24, metal: 0.88, emissive: 0x3a1c00, ei: 0.35 });
      const qGem = mat(sk ? sk.gem : 0xf4b43e, { rough: 0.12, emissive: sk ? sk.gemE : 0xc46a0a, ei: 1.1 });
      const crown = group(body, 10.5, 12.5, 0);
      add(crown, GEO.torus, qCrown, 3.6, 3.6, 2, 0, 0, 0).rotation.x = Math.PI / 2;
      if (skinId === 'sunfire') {
        const halo = add(crown, GEO.torus, qCrown, 5.8, 5.8, 1.0, -0.8, 3.2, 0); halo.rotation.y = Math.PI / 2;
        for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; add(crown, GEO.coneBase, i % 2 ? qGem : qCrown, 1.0, i % 2 ? 4.8 : 3.6, 1.0, Math.cos(a) * 3.8, 0, Math.sin(a) * 3.8, false); }
        add(crown, GEO.sphereLo, qGem, 1.9, 1.9, 1.9, 0, 2.8, 0, false);
        for (const s of [1, -1]) add(body, GEO.sphereLo, qCrown, 3.2, 2.2, 3.4, 3.2, 10.2, s * 4.0);
        const scep = group(body, 6, 8.2, 5.8); scep.rotation.z = -Math.PI / 2 + 0.32;
        add(scep, GEO.cylBase, qCrown, 0.7, 16, 0.7);
        add(scep, GEO.torus, qCrown, 2.4, 2.4, 0.8, 0, 17, 0);
        add(scep, GEO.sphereLo, qGem, 1.5, 1.5, 1.5, 0, 17, 0, false);
      } else if (skinId === 'moonjade') {
        for (const s of [1, -1]) {
          const horn = add(crown, GEO.coneBase, qCrown, 1.1, 6.2, 1.1, 0.4, 0.4, s * 3.4, false);
          horn.rotation.x = s * 0.42;
          add(body, GEO.sphereLo, qCrown, 2.6, 1.8, 2.8, 3.2, 10.0, s * 3.6);
        }
        const orb = add(crown, GEO.rock1, qGem, 1.8, 2.3, 1.8, 0.5, 5.4, 0, false);
        orb.userData.float = true;
      } else if (skinId === 'royalviolet') {
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(crown, GEO.coneBase, qCrown, 1.1, i % 3 === 0 ? 5.2 : 3.4, 1.1, Math.cos(a) * 3.8, 0, Math.sin(a) * 3.8, false); }
        add(crown, GEO.sphereLo, qGem, 1.9, 2.2, 1.9, 0, 3.2, 0, false);
        const halo2 = add(crown, GEO.torus, qCrown, 4.8, 4.8, 0.8, 0, 5.4, 0); halo2.rotation.x = Math.PI / 2;
        for (const s of [1, -1]) { add(body, GEO.sphereLo, qCrown, 3.0, 2.2, 3.2, 3.0, 10.2, s * 3.8); add(body, GEO.sphereLo, qGem, 1.3, 1.3, 1.3, 3.0, 11.4, s * 4.4, false); }
      } else {
        for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; add(crown, GEO.coneBase, qCrown, 0.9, 3.2, 0.9, Math.cos(a) * 3.6, 0, Math.sin(a) * 3.6, false); }
        add(crown, GEO.sphereLo, qGem, 1.4, 1.4, 1.4, 0, 2.2, 0, false);
      }
      const wm = mat(sk ? sk.wing : 0xfff2d0, { rough: 0.1, opacity: skinId === 'default' ? 0.44 : 0.58, emissive: skinId !== 'default' ? (sk.gemE || 0) : 0, ei: skinId !== 'default' ? 0.35 : 0, side: T.DoubleSide });
      body.userData.qwings = [];
      for (const s of [1, -1]) {
        const w = add(body, GEO.wing, wm, skinId === 'sunfire' ? 29 : 26, 1, s * (skinId === 'sunfire' ? 28 : 26), 0, 12, s * 2, false);
        w.rotation.set(0, s * 0.35, 0.15);
        body.userData.qwings.push(w);
        if (skinId !== 'default') {
          const w2 = add(body, GEO.wing, wm, 20, 1, s * 20, -2, 11.2, s * 2.2, false);
          w2.rotation.set(0, s * 0.62, 0.05);
          body.userData.qwings.push(w2);
        }
      }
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
      const stripe = queen ? SHARED_STRIPE_MATS.hornet : SHARED_STRIPE_MATS.wasp;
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

  const copperM = mat(0xc4723c, { rough: 0.34, metal: 0.74, emissive: 0x260c02, ei: 0.25 });
  const ironM = mat(0x525c6b, { rough: 0.3, metal: 0.85 });
  const obsidianM = mat(0x1f1926, { rough: 0.16, metal: 0.35, flat: true, emissive: 0x1a0830, ei: 0.4 });
  const crystalM = mat(0x88dcff, { rough: 0.08, metal: 0.15, emissive: 0x1a6898, ei: 0.85, opacity: 0.84 });
  const emeraldGlow = mat(0x66ff88, { rough: 0.18, emissive: 0x22a840, ei: 1.05 });

  const _moundGeoCache = {};
  function dirtMound(parent, r, h, m = dirt, seed = 1) {
    const key = `${r.toFixed(1)}|${h.toFixed(1)}|${seed}`;
    let g = _moundGeoCache[key];
    if (!g) {
      const pts = [];
      for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new T.Vector2(r * Math.sin(t * Math.PI / 2) * (1 - 0.04 * Math.sin(t * 9)), h * Math.cos(t * Math.PI / 2))); }
      pts.reverse();
      g = new T.LatheGeometry(pts, 28);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const a = Math.atan2(z, x);
        const n = 1 + 0.07 * Math.sin(a * 5 + seed) * Math.sin(y * 0.15 + seed * 2) + 0.04 * Math.sin(a * 11 + y * 0.3);
        if (y > 0.5) { p.setX(i, x * n); p.setZ(i, z * n); p.setY(i, y * (1 + 0.05 * Math.sin(a * 3 + seed))); }
      }
      g.computeVertexNormals();
      g.userData._shared = true;
      _moundGeoCache[key] = g;
    }
    const mesh = new T.Mesh(g, m); mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  // Point on mound surface (approximate) for placing entrances
  const _moundPt = new T.Vector3();
  function moundPoint(r, h, ang, t) { // t: 0 base .. 1 top
    const phi = t * Math.PI / 2; // from base
    const rr = r * Math.cos(phi), yy = h * Math.sin(phi);
    return _moundPt.set(Math.cos(ang) * rr, yy, Math.sin(ang) * rr);
  }
  function entrance(parent, r, h, ang, t, size, rimMat = dirtDark) {
    const p = moundPoint(r, h, ang, t);
    const g = group(parent, p.x, p.y, p.z);
    g.lookAt(p.x * 2, p.y + (h * 0.4), p.z * 2);
    add(g, GEO.torus, rimMat, size, size * 0.8, size * 0.9, 0, 0, 0.5);
    add(g, GEO.sphereLo, holeM, size * 0.82, size * 0.66, size * 0.4, 0, 0, 0.8, false);
    return g;
  }

  /* ---------- Queen's Nest (level 1..10, themed skins) ---------- */
  const NEST_R = [62, 67, 72, 77, 82, 86, 90, 94, 98, 102];
  const NEST_HT = [50, 57, 65, 73, 82, 92, 102, 110, 118, 126];
  function nest(level, skinId = 'default') {
    const sk = SKINS.nest[skinId] || SKINS.nest.default;
    const ndirt = mat(sk.dirt, { rough: 0.95 });
    const ndirtDark = mat(sk.dirtDark, { rough: 1 });
    const nleaf1 = mat(sk.leaf1, { rough: 0.7, side: T.DoubleSide });
    const nleaf2 = mat(sk.leaf2, { rough: 0.7, side: T.DoubleSide });
    const nstone = mat(sk.stone, { rough: 0.85, flat: true });
    const nstoneDark = mat(sk.stoneDark, { rough: 0.9, flat: true });
    const nbanner = mat(sk.banner, { rough: 0.65, side: T.DoubleSide });
    const namber = mat(sk.amber, { rough: 0.2, emissive: sk.amberE, ei: 0.95 });
    const ngold = mat(sk.gold, { rough: 0.28, metal: 0.82, emissive: 0x3a1c00, ei: 0.4 });
    const ncry = mat(sk.crystal, { rough: 0.08, emissive: sk.crystalE, ei: 0.9, flat: true });

    const root = new T.Group();
    const r = NEST_R[level - 1], h = NEST_HT[level - 1];
    // base skirt of loose dirt
    add(root, GEO.disc, ndirtDark, r * 1.28, 1, r * 1.28, 0, 0.6, 0, false).receiveShadow = true;
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + Math.random() * 0.2; const rr = r * (1.02 + Math.random() * 0.2); add(root, GEO.rock, ndirt, rand3(3, 7), rand3(2, 4), rand3(3, 7), Math.cos(a) * rr, 1.5, Math.sin(a) * rr); }
    dirtMound(root, r, h, ndirt, level);
    // secondary lumps
    dirtMound(group(root, r * 0.55, 0, r * 0.45), r * 0.45, h * 0.45, ndirt, 3);
    dirtMound(group(root, -r * 0.6, 0, r * 0.35), r * 0.38, h * 0.38, ndirt, 5);
    dirtMound(group(root, -r * 0.2, 0, -r * 0.62), r * 0.42, h * 0.42, ndirt, 7);
    // entrances
    const ents = [];
    const entDefs = [[Math.PI * 0.5, 0.12, 12], [Math.PI * 0.15, 0.35, 8], [Math.PI * 0.85, 0.3, 8], [-Math.PI * 0.3, 0.4, 7], [Math.PI * 1.2, 0.2, 8]];
    entDefs.slice(0, 2 + Math.min(3, level)).forEach(([a, t, s]) => ents.push(entrance(root, r, h, a, t, s * (1 + level * 0.06), ndirtDark)));
    // top crown
    const top = group(root, 0, h - 2, 0);
    add(top, GEO.torus, ndirtDark, 10, 10, 6, 0, 0, 0).rotation.x = Math.PI / 2;
    add(top, GEO.sphereLo, holeM, 8, 2, 8, 0, 1, 0, false);

    // Signature per-skin 3D architectural geometry (visible from Level 1 upward)
    const adorn = [];
    if (skinId === 'amber') {
      // Carved sandstone gate arch & twin gilded pillars
      const gate = group(root, 0, 0, r * 0.98);
      for (const s of [-1, 1]) {
        add(gate, GEO.taperBase, nstone, 6, 28, 6, s * 16, 0, 4);
        add(gate, GEO.cylBase, ngold, 6.8, 3.2, 6.8, s * 16, 26, 4);
        add(gate, GEO.coneBase, namber, 5, 10, 5, s * 16, 29, 4);
      }
      add(gate, GEO.box, nstoneDark, 38, 6, 8, 0, 26, 4);
      add(gate, GEO.rock1, namber, 5.5, 7, 5.5, 0, 32, 4);
      // 4 sunlit corner obelisks
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * Math.PI * 2 + Math.PI * 0.25, rr = r * 1.18;
        const ob = group(root, Math.cos(a) * rr, 0, Math.sin(a) * rr);
        add(ob, GEO.box, nstoneDark, 11, 5, 11, 0, 2.5, 0);
        add(ob, GEO.taperBase, nstone, 4.5, 32 + level * 2, 4.5, 0, 5, 0);
        add(ob, GEO.torus, ngold, 4, 4, 2, 0, 28 + level * 1.4, 0, false).rotation.x = Math.PI / 2;
        add(ob, GEO.coneBase, namber, 4.4, 12, 4.4, 0, 37 + level * 2, 0);
      }
      // Solar ring & sanctuary spire atop mound
      add(top, GEO.torus, ngold, 14, 14, 5, 0, 3, 0, false).rotation.x = Math.PI / 2;
      add(top, GEO.coneBase, namber, 6, 24, 6, 0, 4, 0);
    } else if (skinId === 'moss') {
      // Woven vine archway with emerald buds at front entrance
      const gate = group(root, 0, 0, r * 0.96);
      for (const s of [-1, 1]) {
        const st = add(gate, GEO.taperBase, twigDark, 4.5, 28, 4.5, s * 15, 0, 4);
        st.rotation.z = s * 0.22;
        add(gate, GEO.sphereLo, ncry, 4.2, 4.2, 4.2, s * 13, 25, 5, false);
      }
      const canopy = add(gate, GEO.leaf, nleaf1, 34, 1, 24, 0, 25, 6);
      canopy.rotation.set(0.3, -Math.PI / 2, 0);
      // Overhanging tiered fern canopies & glowing mushrooms around mound
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2 + 0.18;
        const p = moundPoint(r, h, a, 0.42);
        const f = add(root, GEO.leaf, i % 2 ? nleaf2 : nleaf1, 34, 1, 22, p.x, p.y + 4, p.z);
        f.rotation.y = -a + Math.PI; f.rotation.z = 0.25;
      }
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + 0.52, rr = r * 1.16;
        const cl = group(root, Math.cos(a) * rr, 0, Math.sin(a) * rr);
        add(cl, GEO.cylBase, twig, 2, 12, 2);
        add(cl, GEO.hemi, ncry, 7, 5.5, 7, 0, 12, 0, false);
        add(cl, GEO.cylBase, twig, 1.4, 8, 1.4, 6, 0, 4);
        add(cl, GEO.hemi, namber, 4.5, 3.8, 4.5, 6, 8, 4, false);
      }
      // Summit fern crown & glowing spore blossom
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2;
        const l = add(top, GEO.leaf, nleaf2, 22, 1, 14, Math.cos(a) * 4, 4, Math.sin(a) * 4);
        l.rotation.y = -a; l.rotation.z = 0.4;
      }
      add(top, GEO.sphereLo, ncry, 6, 6, 6, 0, 10, 0, false);
    } else if (skinId === 'obsidian') {
      // Spiked obsidian front gate & twin magma braziers
      const gate = group(root, 0, 0, r * 0.98);
      for (const s of [-1, 1]) {
        const sh = add(gate, GEO.coneBase, nstoneDark, 7, 34, 7, s * 17, 0, 4);
        sh.rotation.z = -s * 0.18;
        add(gate, GEO.cylBase, nstone, 4, 10, 4, s * 24, 0, 10);
        add(gate, GEO.rock1, ncry, 4.5, 5.5, 4.5, s * 24, 12, 10, false);
      }
      add(gate, GEO.coneBase, ncry, 5, 14, 5, 0, 26, 5).rotation.x = Math.PI;
      // Jagged volcanic crystal shards erupting around perimeter & shoulders
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2 + 0.35;
        const rr = r * 1.15;
        const s1 = add(root, GEO.coneBase, i % 2 ? nstoneDark : ncry, 5.5, 28 + (i % 3) * 8, 5.5, Math.cos(a) * rr, 0, Math.sin(a) * rr);
        s1.rotation.set(Math.sin(a) * 0.42, a, -Math.cos(a) * 0.42);
        const p = moundPoint(r, h, a + 0.2, 0.72);
        const s2 = add(root, GEO.coneBase, ncry, 3.8, 18, 3.8, p.x, p.y - 2, p.z);
        s2.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
      }
      // Monolith summit crystal + magma crown
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2;
        const c = add(top, GEO.coneBase, nstoneDark, 3.4, 15, 3.4, Math.cos(a) * 12, 0, Math.sin(a) * 12);
        c.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
      }
      const mono = add(top, GEO.rock1, ncry, 7, 16, 7, 0, 14, 0, false);
      mono.userData.wave = true; adorn.push(mono);
    } else if (skinId === 'frost') {
      // Crystal ice archway with hanging icicle spikes
      const gate = group(root, 0, 0, r * 0.98);
      for (const s of [-1, 1]) {
        add(gate, GEO.coneBase, ncry, 6.5, 32, 6.5, s * 16, 0, 5);
        add(gate, GEO.coneBase, nstone, 4, 14, 4, s * 22, 0, 8).rotation.z = -s * 0.3;
      }
      add(gate, GEO.box, ngold, 34, 4, 5, 0, 26, 5);
      for (const s of [-9, 0, 9]) add(gate, GEO.coneBase, ncry, 2.2, 9, 2.2, s, 24, 5).rotation.x = Math.PI;
      // Faceted glacier crystal buttresses around the mound
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2 + 0.25, rr = r * 1.16;
        const c = group(root, Math.cos(a) * rr, 0, Math.sin(a) * rr);
        add(c, GEO.coneBase, i % 2 ? ncry : nstone, 6, 26 + (i % 2) * 10, 6);
        const side = add(c, GEO.coneBase, ncry, 3.6, 15, 3.6, 4, 0, 2);
        side.rotation.set(0.25, 0, -0.35);
      }
      // Summit star-spire & rotating frost ring
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2;
        const sp = add(top, GEO.coneBase, ncry, 3.2, 16, 3.2, Math.cos(a) * 11, 1, Math.sin(a) * 11);
        sp.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3);
      }
      const fOrb = add(top, GEO.rock1, ncry, 6.5, 11, 6.5, 0, 15, 0, false);
      fOrb.userData.wave = true; adorn.push(fOrb);
    }

    // level features
    if (level >= 2) { // leaf shingles
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2;
        const p = moundPoint(r, h, a, 0.55);
        const l = add(root, GEO.leaf, i % 2 ? nleaf1 : nleaf2, 26, 1, 26, p.x, p.y + 2, p.z, true);
        l.rotation.y = -a + Math.PI; l.rotation.z = 0.5;
      }
    }
    if (level >= 3) { // pebble wall ring
      for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2; const rr = r * 1.25; if (Math.abs(Math.sin(a) - 1) < 0.05) continue; add(root, GEO.rock, i % 3 ? nstone : nstoneDark, rand3(5, 8), rand3(5, 9), rand3(5, 8), Math.cos(a) * rr, 4, Math.sin(a) * rr); }
    }
    if (level >= 4) { // amber crystals
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + 0.4; const p = moundPoint(r, h, a, 0.75);
        const c = add(root, GEO.rock1, namber, 4, 9, 4, p.x, p.y + 4, p.z); c.rotation.set(Math.random(), 0, Math.cos(a) * 0.5);
      }
      // twig palisade
      for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2 + 0.17; const rr = r * 1.36; const s = add(root, GEO.coneBase, twig, 2.4, 22 + (i % 3) * 4, 2.4, Math.cos(a) * rr, 0, Math.sin(a) * rr); s.rotation.set(Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2); }
    }
    if (level >= 5) { // spire + banner
      const sp = group(root, 0, h + 4, 0);
      add(sp, GEO.taperBase, twigDark, 4, 40, 4);
      add(sp, GEO.rock1, namber, 7, 9, 7, 0, 44, 0);
      const flag = new T.Mesh(GEO.flagPlane, nbanner); flag.scale.set(26, 14, 1); flag.position.set(13, 32, 0); flag.castShadow = true; sp.add(flag);
      root.userData.flag = flag;
    }
    if (level >= 6) { // crystal crown
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const p = moundPoint(r, h, a, 0.9); const c = add(root, GEO.coneBase, ncry, 3.5, 16 + (i % 2) * 8, 3.5, p.x, p.y - 2, p.z); c.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); }
      for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.78; const rr = r * 1.42; const t = group(root, Math.cos(a) * rr, 0, Math.sin(a) * rr); add(t, GEO.taperBase, nstoneDark, 7, 34, 7); add(t, GEO.coneBase, nbanner, 8, 14, 8, 0, 34, 0); }
    }
    if (level >= 7) { // royal gold crown
      const crown = group(root, 0, h + 2, 0);
      add(crown, GEO.torus, ngold, 16, 16, 8, 0, 0, 0).rotation.x = Math.PI / 2;
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(crown, GEO.coneBase, ngold, 3, 12, 3, Math.cos(a) * 16, 0, Math.sin(a) * 16); add(crown, GEO.sphereLo, i % 2 ? namber : ncry, 2.2, 2.2, 2.2, Math.cos(a) * 16, 13, Math.sin(a) * 16, false); }
    }
    if (level >= 8) { // amber lantern posts + twin side spires
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2; const rr = r * 1.55; const p = group(root, Math.cos(a) * rr, 0, Math.sin(a) * rr); add(p, GEO.taperBase, twigDark, 2.2, 30, 2.2); add(p, GEO.sphereLo, namber, 4, 5, 4, 0, 32, 0, false); add(p, GEO.coneBase, nleaf1, 5, 4, 5, 0, 35, 0); }
      for (const s of [1, -1]) { const p = moundPoint(r, h, s > 0 ? 0.3 : Math.PI - 0.3, 0.55); const sp = group(root, p.x, p.y, p.z); add(sp, GEO.taperBase, nstoneDark, 4, 30, 4); add(sp, GEO.coneBase, nbanner, 6, 12, 6, 0, 30, 0); add(sp, GEO.sphereLo, namber, 2.4, 2.4, 2.4, 0, 43, 0, false); }
    }
    if (level >= 9) { // granite rampart with gate towers
      const n = 36;
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; if (Math.abs(a - Math.PI / 2) < 0.22) continue; const rr = r * 1.42; const b = add(root, GEO.box, nstoneDark, 13, 14 + (i % 2) * 5, 8, Math.cos(a) * rr, 7, Math.sin(a) * rr); b.rotation.y = -a; }
      for (const s of [1, -1]) { const t = group(root, s * 26, 0, r * 1.42); add(t, GEO.cyl, nstoneDark, 10, 40, 10, 0, 20, 0); add(t, GEO.coneBase, ngold, 12, 14, 12, 0, 40, 0); }
    }
    if (level >= 10) { // floating crystals and royal banners
      const halo = group(root, 0, h + 30, 0);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const c = add(halo, GEO.rock1, namber, 4, 9, 4, Math.cos(a) * 34, 0, Math.sin(a) * 34, false); c.rotation.z = 0.3; }
      root.userData.halo = halo; root.userData.haloY = h + 30;
      for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; const p = moundPoint(r, h, a, 0.42); const pole = group(root, p.x, p.y, p.z); add(pole, GEO.cylBase, ngold, 1.2, 34, 1.2); const f = new T.Mesh(GEO.bannerPlane, nbanner); f.scale.set(16, 24, 1); f.position.set(8, 22, 0); f.castShadow = true; pole.add(f); }
    }
    // guard turret top glow (acid sac)
    const sac = add(top, GEO.sphere, skinId === 'default' ? acidGlow : namber, 5, 4, 5, 0, 4, 0);
    const nestGlowCol = skinId === 'moss' ? 0x6cff96 : skinId === 'frost' ? 0x7ce4ff : skinId === 'obsidian' ? 0xff7e38 : 0xffca5a;
    addGroundGlow(root, r * 2.7, nestGlowCol, 0.36, 1.05);
    addAirHalo(top, root, 44 + level * 2.5, nestGlowCol, 0.44, 5);
    root.userData = { ...root.userData, r, h, ents, sac, top, adorn, glowMat: namber, glowMat2: ncry };
    return root;
  }

  /* ---------- Buildings (distinct Lv 1..10 Clash-style structural progression) ---------- */
  const tierBodyMat = (L) => L >= 9 ? obsidianM : L >= 7 ? ironM : L >= 5 ? copperM : L >= 3 ? stone : twigDark;
  const tierTrimMat = (L) => L >= 9 ? gold : L >= 7 ? copperM : L >= 5 ? ironM : L >= 3 ? stoneDark : twig;
  const tierGemMat = (L) => L >= 9 ? emeraldGlow : L >= 7 ? crystalM : L >= 5 ? amberGlow : stone;
  function fence(parent, r, n, hgt, postMat = twig, railMat = twigDark) {
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      add(parent, GEO.cylBase, postMat, 1.6, hgt + (i % 2) * 3, 1.6, Math.cos(a) * r, 0, Math.sin(a) * r);
    }
    const ring = add(parent, GEO.torus, railMat, r, r, 3, 0, hgt * 0.65, 0, false); ring.rotation.x = Math.PI / 2; ring.scale.set(r, r, 1.5);
  }
  function ringPosts(parent, r, n, w, h, m, rotTilt = 0) {
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      const p = add(parent, GEO.taperBase, m, w, h, w, Math.cos(a) * r, 0, Math.sin(a) * r);
      if (rotTilt) p.rotation.set(Math.sin(a) * rotTilt, 0, -Math.cos(a) * rotTilt);
    }
  }
  function tierPlinth(parent, L, r = 28, h = 4) {
    if (L >= 3) {
      const n = L >= 7 ? 12 : L >= 5 ? 10 : 8;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2;
        add(parent, GEO.rock, L >= 9 ? obsidianM : L >= 5 ? stone : stoneDark, r * 0.16, h, r * 0.16, Math.cos(a) * r, h * 0.45, Math.sin(a) * r);
      }
    }
    if (L >= 5) {
      const tm = L >= 9 ? gold : L >= 7 ? ironM : copperM;
      add(parent, GEO.torus, tm, r * 0.92, r * 0.92, 2.8, 0, h * 0.7, 0).rotation.x = Math.PI / 2;
    }
    if (L >= 8) {
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * Math.PI * 2 + 0.785;
        const p = group(parent, Math.cos(a) * r * 0.92, 0, Math.sin(a) * r * 0.92);
        add(p, GEO.taperBase, L >= 9 ? obsidianM : ironM, 2.8, 12 + (L - 7) * 3, 2.8);
        add(p, GEO.rock1, L >= 10 ? amberGlow : crystalM, 2.4, 3.2, 2.4, 0, 14 + (L - 7) * 3, 0, false);
      }
    }
  }
  function building(type, level = 1) {
    const root = new T.Group();
    const L = Math.max(1, Math.min(10, Math.round(level)));
    const ud = { mats: [] };
    const tm = tierBodyMat(L), trim = tierTrimMat(L), gem = tierGemMat(L);

    if (type === 'aphidFarm') {
      const grassCol = L >= 8 ? 0x3b6e32 : L >= 4 ? 0x456e28 : 0x4f6b2a;
      add(root, GEO.disc, mat(grassCol, { rough: 1 }), 30 + L * 0.25, 1, 30 + L * 0.25, 0, 0.8, 0, false).receiveShadow = true;
      fence(root, 29, 10 + Math.min(8, L), 9 + L * 0.8, L >= 7 ? ironM : L >= 5 ? copperM : twig, trim);
      if (L >= 3) tierPlinth(root, L, 29, 3.5);
      const stemH = 32 + L * 3.8;
      const stem = group(root, 0, 0, 0);
      add(stem, GEO.cylBase, mat(L >= 7 ? 0x356c2c : 0x4e7d2a), 2.4 + L * 0.18, stemH, 2.4 + L * 0.18);
      if (L >= 4) {
        // Raised trellis collar & stone watering basin
        add(root, GEO.torus, trim, 14, 14, 2.4, 0, 14, 0).rotation.x = Math.PI / 2;
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; add(root, GEO.cylBase, twigDark, 1.3, 18, 1.3, Math.cos(a) * 14, 0, Math.sin(a) * 14); }
      }
      if (L >= 6) {
        // Copper/Gold sap collector vats at base
        for (const s of [-1, 1]) {
          add(root, GEO.cyl, L >= 9 ? gold : copperM, 4.5, 10, 4.5, s * 17, 5, 12);
          add(root, GEO.sphere, amberGlow, 3.4, 2.4, 3.4, s * 17, 10.5, 12, false);
        }
      }
      const leafCount = Math.min(8, 2 + Math.ceil(L * 0.6));
      for (let i = 0; i < leafCount; i++) {
        const y = 10 + (i / leafCount) * (stemH - 12), a = i * 2.15;
        const ls = 19 + L * 0.9;
        const l = add(stem, GEO.leaf, i % 2 ? leafM : leafM2, ls, 1, ls, 0, y, 0);
        l.rotation.y = a; l.rotation.z = 0.32;
      }
      if (L >= 8) {
        // Royal blossom canopy crown
        for (let i = 0; i < 5; i++) {
          const a = i / 5 * Math.PI * 2;
          const p = add(stem, GEO.leaf, mat(L >= 10 ? 0xff9ec4 : 0xf4c44e, { rough: 0.45, side: T.DoubleSide }), 15, 1, 10, 0, stemH - 2, 0);
          p.rotation.y = a; p.rotation.z = -0.35;
        }
      }
      const aph = mat(L >= 7 ? 0xd9ff72 : 0xb9e06a, { rough: 0.45 });
      for (let i = 0; i < Math.min(14, 2 + L); i++) { const a = i * 2.39; add(stem, GEO.sphere, aph, 2.8, 2.2, 2.2, Math.cos(a) * (5.5 + (i % 2) * 2), 9 + i * 3.1, Math.sin(a) * (5.5 + (i % 2) * 2)); }
      ud.drop = add(stem, GEO.sphere, amberGlow, 3.8 + L * 0.2, 4.8 + L * 0.2, 3.8 + L * 0.2, 0, stemH + 7, 0);
      addGroundGlow(root, 52 + L * 2, L >= 9 ? 0xffe066 : 0xffc650, 0.24 + L * 0.015);
    } else if (type === 'spitter') {
      const mh = 20 + L * 2.2;
      dirtMound(root, 25 + L * 0.4, mh, L >= 8 ? mat(0x4a3832, { rough: 0.9 }) : dirt, 2 + (L % 3));
      tierPlinth(root, L, 27, 4);
      if (L >= 2) ringPosts(root, 24, Math.min(10, 3 + L), 1.8, 9 + L * 0.9, L >= 6 ? ironM : twigDark, 0.2);
      if (L >= 4) {
        // Armored carapace dorsal ribs
        for (const s of [-1, 1]) {
          const plate = add(root, GEO.hemi, L >= 8 ? obsidianM : copperM, 13, 14, 7, 0, mh * 0.55, s * 10);
          plate.rotation.x = s * 0.45;
        }
      }
      const turret = group(root, 0, mh, 0);
      const shellCol = L >= 9 ? 0x261a38 : L >= 7 ? 0x485464 : L >= 5 ? 0x94481e : 0x7a1e10;
      const shell = mat(shellCol, { rough: 0.28, metal: L >= 5 ? 0.55 : 0.15 });
      const sacCol = L >= 9 ? mat(0x52ff98, { rough: 0.15, emissive: 0x24d862, ei: 1.45 }) : acidGlow;
      add(turret, GEO.sphere, sacCol, 7.5 + L * 0.35, 6.5 + L * 0.25, 7.5 + L * 0.35, -7, 5, 0);
      add(turret, GEO.sphere, shell, 7 + L * 0.25, 6 + L * 0.2, 7.5 + L * 0.25, 3, 6, 0);
      if (L >= 5) {
        // Twin pressurized acid side-reservoirs & piping
        for (const s of [-1, 1]) {
          add(turret, GEO.sphere, sacCol, 4, 4, 4, -5, 7, s * 8.5, false);
          add(turret, GEO.cyl, L >= 9 ? gold : copperM, 1.3, 9, 1.3, 1, 6, s * 6.5).rotation.z = Math.PI / 2;
        }
      }
      // Jaw / nozzle evolution: 2 jaws -> dual barrels -> triple crown cannon
      const jawM = L >= 7 ? ironM : mat(0x2a0a05);
      add(turret, GEO.cone, jawM, 1.4 + L * 0.08, 7 + L * 0.4, 1.4 + L * 0.08, 11, 5, 2.4).rotation.z = -Math.PI / 2 + 0.28;
      add(turret, GEO.cone, jawM, 1.4 + L * 0.08, 7 + L * 0.4, 1.4 + L * 0.08, 11, 5, -2.4).rotation.z = -Math.PI / 2 + 0.28;
      if (L >= 6) {
        const nz = add(turret, GEO.cyl, L >= 9 ? gold : ironM, 2.6, 11, 2.6, 10, 6.5, 0); nz.rotation.z = Math.PI / 2;
        add(turret, GEO.torus, sacCol, 2.8, 2.8, 0.9, 15, 6.5, 0, false).rotation.y = Math.PI / 2;
      }
      if (L >= 10) {
        add(turret, GEO.torus, gold, 9, 9, 1.4, -4, 11.5, 0, false).rotation.x = Math.PI / 2;
        addAirHalo(turret, root, 42, 0x62ff90, 0.45, 7);
      }
      addGroundGlow(root, 58 + L * 2, 0x74ff62, 0.26 + L * 0.015);
      ud.turret = turret; ud.turretY = mh; ud.muzzle = new T.Vector3(14 + L * 0.3, 6, 0);
    } else if (type === 'catapult') {
      const baseM = L >= 7 ? ironM : L >= 4 ? stone : twig;
      add(root, GEO.box, baseM, 40 + L * 0.8, 6 + (L >= 4 ? 2 : 0), 32 + L * 0.6, 0, 3, 0);
      tierPlinth(root, L, 28, 3.5);
      if (L >= 3) {
        // Side wheel hubs & armored rails
        for (const sx of [-14, 14]) for (const sz of [-17, 17]) add(root, GEO.cyl, trim, 5.5, 3, 5.5, sx, 4.5, sz).rotation.x = Math.PI / 2;
      }
      const turret = group(root, 0, 6 + (L >= 4 ? 2 : 0), 0);
      const frameM = L >= 8 ? obsidianM : L >= 5 ? copperM : twigDark;
      for (const s of [1, -1]) {
        const f = add(turret, GEO.box, frameM, 6 + L * 0.25, 24 + L * 0.8, 3.2, -2, 12 + L * 0.3, s * 9); f.rotation.z = 0.1;
        if (L >= 3) { const br = add(turret, GEO.box, twigDark, 3, 19, 2.4, 6, 9, s * 9); br.rotation.z = -0.58; }
        if (L >= 7) { add(turret, GEO.box, L >= 9 ? gold : ironM, 14, 10, 2, 2, 8, s * 13); }
      }
      const armH = 18 + L * 0.7;
      const arm = group(turret, -2, armH, 0);
      add(arm, GEO.box, L >= 5 ? trim : twig, 36 + L * 0.7, 3.2, 3.4, -14, 0, 0);
      if (L >= 6) {
        // Torsion coil & counterweight box
        add(turret, GEO.cyl, L >= 9 ? gold : copperM, 4, 24, 4, -2, armH, 0).rotation.x = Math.PI / 2;
        add(arm, GEO.box, L >= 8 ? obsidianM : stoneDark, 9, 8, 9, 8, -2, 0);
      }
      add(arm, GEO.cyl, frameM, 6 + L * 0.2, 3.5, 6 + L * 0.2, -32, 2, 0);
      ud.ammo = add(arm, GEO.rock, L >= 8 ? amberGlow : L >= 5 ? copperM : stone, 4.2 + L * 0.15, 4.2 + L * 0.15, 4.2 + L * 0.15, -32, 6.5, 0);
      const ax = add(turret, GEO.cyl, twigDark, 1.8, 22, 1.8, -2, armH, 0); ax.rotation.x = Math.PI / 2;
      for (let i = 0; i < Math.min(5, Math.ceil(L / 2)); i++) add(root, GEO.rock, L >= 7 ? amberGlow : stoneDark, 4.5, 4.5, 4.5, -14 + i * 8, 8, -12);
      if (L >= 9) { add(turret, GEO.box, gold, 10, 2.4, 22, 11, 2.5, 0); addAirHalo(turret, root, 32, 0xffc650, 0.32, 16); }
      ud.turret = turret; ud.arm = arm; arm.rotation.z = 0.5; ud.muzzle = new T.Vector3(-20, 30 + L, 0);
    } else if (type === 'resin') {
      add(root, GEO.cyl, L >= 4 ? stoneDark : twigDark, 18 + L * 0.35, 12, 18 + L * 0.35, 0, 6, 0);
      add(root, GEO.torus, trim, 18 + L * 0.35, 18 + L * 0.35, 4, 0, 12, 0).rotation.x = Math.PI / 2;
      tierPlinth(root, L, 24, 3.5);
      const tankH = 15 + L * 1.4;
      const tank = add(root, GEO.sphere, L >= 9 ? amberGlow : resinM, 14 + L * 0.3, tankH, 14 + L * 0.3, 0, 25 + L * 0.7, 0);
      tank.castShadow = true;
      if (L >= 4) {
        // Pressurized cage ribs around resin vat
        const cageN = L >= 7 ? 6 : 4;
        for (let i = 0; i < cageN; i++) {
          const a = i / cageN * Math.PI * 2;
          add(root, GEO.cylBase, trim, 1.5, 32 + L * 1.8, 1.5, Math.cos(a) * (15 + L * 0.3), 6, Math.sin(a) * (15 + L * 0.3));
        }
      }
      if (L >= 6) {
        // Boiler relief domes on sides
        for (const s of [-1, 1]) {
          add(root, GEO.cyl, copperM, 4.2, 12, 4.2, s * 17, 15, 0);
          add(root, GEO.sphere, amberGlow, 3.8, 3.8, 3.8, s * 17, 22, 0, false);
        }
      }
      const ty = 39 + L * 2.1;
      const turret = group(root, 0, ty, 0);
      add(turret, GEO.sphere, L >= 7 ? ironM : mat(0x5a3a1a, { rough: 0.6 }), 5.2 + L * 0.15, 4.2, 5.2 + L * 0.15, 0, 0, 0);
      const nz = add(turret, GEO.cyl, trim, 2.5 + L * 0.1, 16 + L * 0.5, 2.5 + L * 0.1, 8, 0, 0); nz.rotation.z = Math.PI / 2;
      if (L >= 8) {
        add(turret, GEO.torus, gold, 3.4, 3.4, 1, 16, 0, 0, false).rotation.y = Math.PI / 2;
      }
      if (L >= 10) addAirHalo(turret, root, 38, 0xffbd42, 0.42, 4);
      addGroundGlow(root, 50 + L * 2, 0xffaa30, 0.24 + L * 0.015);
      ud.turret = turret; ud.tank = tank; ud.tankH = tankH; ud.muzzle = new T.Vector3(16 + L * 0.4, 0, 0);
    } else if (type === 'barracks') {
      const mh = 32 + L * 2.2;
      dirtMound(root, 35 + L * 0.3, mh, L >= 8 ? stoneDark : dirt, 9);
      tierPlinth(root, L, 34, 4);
      const arch = group(root, 0, 0, 30);
      add(arch, GEO.torus, L >= 5 ? trim : dirtDark, 12 + L * 0.25, 12 + L * 0.25, 8, 0, 4, 0);
      add(arch, GEO.sphereLo, holeM, 10, 9, 5, 0, 4, 2, false);
      for (const s of [1, -1]) {
        const sp = add(root, GEO.coneBase, L >= 6 ? ironM : twig, 1.7, 42 + L, 1.7, s * 20, 0, 26); sp.rotation.z = s * 0.32;
        if (L >= 4) add(root, GEO.cyl, L >= 8 ? gold : copperM, 3.8, 1.4, 3.8, s * 22, 14, 24).rotation.x = Math.PI / 2;
      }
      if (L >= 7) {
        // Twin flanking stone bastion turrets
        for (const s of [-1, 1]) {
          add(root, GEO.cylBase, L >= 9 ? obsidianM : ironM, 7.5, 28 + L, 7.5, s * 25, 0, 12);
          add(root, GEO.coneBase, L >= 9 ? gold : red, 9, 10, 9, s * 25, 28 + L, 12);
        }
      }
      const pole = group(root, 0, mh, 0);
      add(pole, GEO.cylBase, trim, 1.7, 26 + L, 1.7);
      const flagCol = L >= 9 ? 0xd83224 : L >= 5 ? 0xc44a1c : 0xb5301c;
      const flag = new T.Mesh(GEO.flagPlane, mat(flagCol, { rough: 0.6, side: T.DoubleSide }));
      flag.scale.set(20 + L * 0.6, 12 + L * 0.3, 1);
      ud.mats.push(flag.material);
      flag.position.set(10 + L * 0.3, 20 + L * 0.6, 0); flag.castShadow = true; pole.add(flag);
      ud.flag = flag;
      for (let i = 0; i < Math.min(8, L); i++) add(root, GEO.rock, L >= 6 ? gold : stone, 2.8, 2.8, 2.8, -11 + i * 3.2, mh - 5, 22);
      if (L >= 10) { add(pole, GEO.rock1, amberGlow, 4, 5, 4, 0, 28 + L, 0, false); addAirHalo(pole, root, 36, 0xffaa44, 0.38, 24); }
    } else if (type === 'stinger') {
      const tiers = 5 + Math.floor((L - 1) / 3);
      for (let i = 0; i < tiers; i++) {
        const rm = i % 2 ? tm : trim;
        add(root, GEO.rock, rm, 14 - i * 1.1, 8.5, 14 - i * 1.1, 0, 5 + i * 11, 0).rotation.y = i;
      }
      tierPlinth(root, L, 22, 4);
      const topY = 5 + tiers * 11;
      add(root, GEO.cyl, trim, 13 + L * 0.25, 4.5, 13 + L * 0.25, 0, topY, 0);
      if (L >= 4) {
        // Parapet gallery ring
        add(root, GEO.torus, L >= 7 ? gold : copperM, 13.5, 13.5, 2, 0, topY + 3, 0).rotation.x = Math.PI / 2;
      }
      const turret = group(root, 0, topY + 6, 0);
      const abdCol = L >= 9 ? 0xf4c43e : L >= 6 ? 0xe08214 : 0xe9a61a;
      add(turret, GEO.sphere, mat(abdCol, { rough: 0.35, metal: L >= 7 ? 0.45 : 0.1 }), 7.5 + L * 0.2, 6 + L * 0.15, 6 + L * 0.15, -3, 2, 0);
      const st = add(turret, GEO.cone, L >= 7 ? crystalM : gold, 2.2 + L * 0.08, 16 + L * 0.6, 2.2 + L * 0.08, 10 + L * 0.3, 2, 0); st.rotation.z = -Math.PI / 2;
      if (L >= 6) {
        // Twin wasp wing stabilizers & repeater barrels
        for (const s of [-1, 1]) {
          add(turret, GEO.cone, trim, 1.4, 12, 1.4, 8, 2, s * 4.5).rotation.z = -Math.PI / 2;
          const w = add(turret, GEO.wing, L >= 9 ? amberGlow : leafDry, 14, 1, s * 14, -4, 6, s * 3, false);
          w.rotation.y = s * 0.45;
        }
      }
      for (let i = 0; i < Math.min(6, 1 + Math.floor(L / 2)); i++) add(turret, GEO.box, mat(0x161009), 1.2, 6, 12.6, -7 + i * 2.6, 2, 0);
      if (L >= 10) addAirHalo(turret, root, 36, 0xffd258, 0.42, 4);
      ud.turret = turret; ud.muzzle = new T.Vector3(18 + L * 0.5, 2, 0);
    } else if (type === 'mortar') {
      add(root, GEO.cyl, tm, 24 + L * 0.4, 10 + L * 0.5, 24 + L * 0.4, 0, 5 + L * 0.25, 0);
      tierPlinth(root, L, 27, 4);
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; add(root, GEO.rock, i % 2 ? stone : tm, 5.5 + L * 0.15, 6 + L * 0.2, 5.5 + L * 0.15, Math.cos(a) * 24, 9, Math.sin(a) * 24); }
      const turret = group(root, 0, 12 + L * 0.5, 0);
      if (L >= 5) {
        // Shield plates & stacked shells
        for (const s of [-1, 1]) add(turret, GEO.box, L >= 8 ? obsidianM : ironM, 14, 13, 3, 2, 8, s * 12);
        for (let i = 0; i < 3; i++) add(root, GEO.sphere, amberGlow, 3.2, 3.2, 3.2, -16 + i * 5, 11, -14);
      }
      const barrel = group(turret, 0, 4, 0); barrel.rotation.z = 0.88;
      const bMat = L >= 8 ? obsidianM : L >= 5 ? ironM : mat(0x4a3424, { rough: 0.6 });
      add(barrel, GEO.cylBase, bMat, 9 + L * 0.25, 26 + L * 0.8, 9 + L * 0.25);
      add(barrel, GEO.torus, L >= 5 ? gold : copperM, 9 + L * 0.25, 9 + L * 0.25, 4, 0, 26 + L * 0.8, 0).rotation.x = Math.PI / 2;
      if (L >= 4) add(barrel, GEO.torus, trim, 9.5 + L * 0.2, 9.5 + L * 0.2, 2.2, 0, 14, 0).rotation.x = Math.PI / 2;
      add(barrel, GEO.sphereLo, L >= 9 ? amberGlow : holeM, 7, 2, 7, 0, 26.5 + L * 0.8, 0, false);
      if (L >= 10) addAirHalo(turret, root, 40, 0xff9a3c, 0.42, 20);
      ud.turret = turret; ud.barrel = barrel; ud.muzzle = new T.Vector3(20, 28 + L * 0.8, 0);
    } else if (type === 'lantern') {
      const hgt = 44 + L * 2.2;
      add(root, GEO.cyl, L >= 3 ? stoneDark : twigDark, 16 + L * 0.3, 6 + L * 0.3, 16 + L * 0.3, 0, 3, 0);
      tierPlinth(root, L, 21, 3.5);
      add(root, GEO.taperBase, tm, 4 + L * 0.15, hgt, 4 + L * 0.15, 0, 6, 0);
      if (L >= 3) {
        for (let i = 0; i < 4; i++) {
          const a = i / 4 * Math.PI * 2;
          const s = add(root, GEO.cylBase, trim, 1.3, 24, 1.3, Math.cos(a) * 12, 4, Math.sin(a) * 12);
          s.rotation.set(Math.sin(a) * 0.38, 0, -Math.cos(a) * 0.38);
        }
      }
      const cage = group(root, 0, hgt + 10, 0);
      const bars = 6 + (L >= 6 ? 2 : 0);
      for (let i = 0; i < bars; i++) { const a = i / bars * Math.PI * 2; add(cage, GEO.cyl, trim, 1.05, 22 + L * 0.4, 1.05, Math.cos(a) * (11 + L * 0.2), 0, Math.sin(a) * (11 + L * 0.2)); }
      add(cage, GEO.coneBase, L >= 7 ? gold : leafM, 15 + L * 0.3, 10 + L * 0.3, 15 + L * 0.3, 0, 10, 0);
      if (L >= 5) {
        add(cage, GEO.torus, L >= 8 ? gold : copperM, 12.5, 12.5, 1.6, 0, -9, 0).rotation.x = Math.PI / 2;
      }
      if (L >= 7) {
        // Side floating wisp globes
        const orbSpin = group(cage, 0, 0, 0); orbSpin.userData.y0 = 0;
        const wN = L >= 10 ? 4 : 2;
        for (let i = 0; i < wN; i++) {
          const a = i / wN * Math.PI * 2;
          add(orbSpin, GEO.sphereLo, emeraldGlow, 2.8, 2.8, 2.8, Math.cos(a) * 18, 0, Math.sin(a) * 18, false);
        }
        ud.orbSpin = orbSpin;
      }
      const orbCol = L >= 8 ? 0x9effc8 : 0xeaff7a;
      const orbMat = mat(orbCol, { rough: 0.1, emissive: L >= 8 ? 0x3cffaa : 0x8cf442, ei: 1.45 + L * 0.08, unique: true });
      ud.mats.push(orbMat);
      const orb = add(cage, GEO.sphere, orbMat, 7.6 + L * 0.2, 8.6 + L * 0.2, 7.6 + L * 0.2, 0, -1, 0, false);
      addAirHalo(cage, root, 36 + L * 2, 0x8cff70, 0.44 + L * 0.02, -1);
      addGroundGlow(root, 96 + L * 4, 0x70ff74, 0.34 + L * 0.015);
      ud.orb = orb; ud.glowMat = orbMat; ud.baseEI = 1.45 + L * 0.08; ud.turret = cage; ud.muzzle = new T.Vector3(0, 0, 0);
    } else if (type === 'lens') {
      add(root, GEO.cyl, tm, 22 + L * 0.4, 8 + L * 0.4, 22 + L * 0.4, 0, 4 + L * 0.2, 0);
      tierPlinth(root, L, 26, 3.5);
      const colH = 48 + L * 1.4;
      for (const s of [1, -1]) add(root, GEO.taperBase, trim, 3.2 + L * 0.1, colH, 3.2 + L * 0.1, 0, 6, s * 16);
      if (L >= 4) add(root, GEO.box, trim, 6, 3, 34, 0, 26, 0);
      const turret = group(root, 0, colH, 0);
      const ring = add(turret, GEO.torus, L >= 5 ? gold : copperM, 15 + L * 0.25, 15 + L * 0.25, 5.5, 0, 0, 0); ring.rotation.y = Math.PI / 2;
      if (L >= 6) {
        // Focusing prism wings & secondary condenser lens
        for (const s of [-1, 1]) add(turret, GEO.coneBase, crystalM, 3, 12, 3, -5, 0, s * 18).rotation.z = Math.PI / 2;
        add(turret, GEO.sphere, crystalM, 2.5, 9, 9, -8, 0, 0, false);
      }
      if (L >= 8) {
        const ring2 = add(turret, GEO.torus, L >= 9 ? obsidianM : ironM, 19, 19, 2.2, 0, 0, 0); ring2.rotation.x = Math.PI / 4;
      }
      const lensMat = mat(L >= 9 ? 0xddf8ff : 0xbfe8ff, { rough: 0.02, metal: 0.12, emissive: L >= 8 ? 0x52c8ff : 0x3a7aa0, ei: 0.7 + L * 0.06, opacity: 0.76, unique: true });
      ud.mats.push(lensMat);
      add(turret, GEO.sphere, lensMat, 4, 14 + L * 0.25, 14 + L * 0.25, 0, 0, 0, false);
      addAirHalo(turret, root, 30 + L * 1.8, 0x7ce6ff, 0.34 + L * 0.02, 0);
      addGroundGlow(root, 68 + L * 2.5, 0x78d8ff, 0.24 + L * 0.015);
      ud.glowMat = lensMat; ud.baseEI = 0.7 + L * 0.06; ud.turret = turret; ud.muzzle = new T.Vector3(6, 0, 0);
    } else if (type === 'thorn') {
      add(root, GEO.disc, dirtDark, 17, 1, 17, 0, 0.6, 0, false);
      if (L >= 3) add(root, GEO.torus, trim, 15, 15, 2, 0, 1.4, 0, false).rotation.x = Math.PI / 2;
      const sp = group(root);
      const cnt = 8 + L;
      const spMat = L >= 8 ? ironM : L >= 5 ? copperM : mat(0x8a5a2a, { rough: 0.7 });
      for (let i = 0; i < cnt; i++) {
        const a = i * 2.39, rr = (i % 3) * 4.8;
        const c = add(sp, GEO.coneBase, (L >= 9 && i % 3 === 0) ? amberGlow : spMat, 2 + L * 0.07, 12 + L * 0.55, 2 + L * 0.07, Math.cos(a) * rr, 0, Math.sin(a) * rr);
        c.rotation.set(Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3);
      }
      ud.spikes = sp;
    } else if (type === 'sap') {
      add(root, GEO.disc, dirtDark, 18, 1, 18, 0, 0.5, 0, false);
      if (L >= 3) add(root, GEO.torus, trim, 16, 16, 2.2, 0, 1.5, 0).rotation.x = Math.PI / 2;
      const pool = add(root, GEO.disc, mat(L >= 7 ? 0xffa624 : 0xd98a1a, { rough: 0.05, emissive: L >= 6 ? 0x9a4a00 : 0x6a3400, ei: 0.6 + L * 0.05 }), 15 + L * 0.25, 1, 15 + L * 0.25, 0, 1.4, 0, false);
      pool.receiveShadow = true;
      for (let i = 0; i < 4 + Math.floor(L * 0.7); i++) add(root, GEO.sphereLo, resinM, 2.2, 1.4 + L * 0.06, 2.2, Math.cos(i * 1.3) * 8.5, 2, Math.sin(i * 1.3) * 8.5, false);
      if (L >= 6) {
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; add(root, GEO.cylBase, trim, 1.4, 8, 1.4, Math.cos(a) * 16, 0, Math.sin(a) * 16); }
      }
      addGroundGlow(root, 44 + L * 1.5, 0xeba238, 0.24 + L * 0.015);
      ud.pool = pool;
    } else if (type === 'spore') {
      add(root, GEO.disc, dirtDark, 17, 1, 17, 0, 0.6, 0, false);
      if (L >= 4) add(root, GEO.torus, trim, 15, 15, 2, 0, 1.4, 0).rotation.x = Math.PI / 2;
      const puff = group(root);
      const pm = mat(L >= 7 ? 0xdde0a4 : 0xcfc69a, { rough: 0.8 });
      add(puff, GEO.sphere, pm, 8.5 + L * 0.25, 6.8 + L * 0.2, 8.5 + L * 0.25, 0, 5, 0);
      add(puff, GEO.sphere, mat(0xb8ae80, { rough: 0.9 }), 5, 4, 5, 7, 3, 4);
      add(puff, GEO.sphere, mat(0xb8ae80, { rough: 0.9 }), 4, 3.4, 4, -6, 2.6, -5);
      for (let i = 0; i < 5 + L; i++) { const a = i * 2.1; add(puff, GEO.sphereLo, emeraldGlow, 1.1 + L * 0.04, 1.1 + L * 0.04, 1.1 + L * 0.04, Math.cos(a) * 6.5, 10 + (i % 2), Math.sin(a) * 6.5, false); }
      addGroundGlow(root, 40 + L * 1.5, 0x7ee874, 0.22 + L * 0.015);
      ud.spikes = puff;
    } else if (type === 'snap') {
      add(root, GEO.disc, dirtDark, 16, 1, 16, 0, 0.6, 0, false);
      if (L >= 4) add(root, GEO.torus, trim, 14.5, 14.5, 1.8, 0, 1.3, 0).rotation.x = Math.PI / 2;
      if (L >= 6) {
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2 + 0.4;
          const lf = add(root, GEO.leaf, leafM2, 11, 1, 8, Math.cos(a) * 14, 1.8, Math.sin(a) * 14);
          lf.rotation.y = -a;
        }
      }
      const jaw = group(root);
      const pod = mat(L >= 8 ? 0x3b7628 : 0x5f8a2a, { rough: 0.5 });
      const tooth = L >= 7 ? ironM : mat(0xf2ead0, { rough: 0.5 });
      for (const s of [1, -1]) {
        const half = group(jaw, 0, 2, 0); half.rotation.x = s * 0.55;
        add(half, GEO.hemi, pod, 11.5 + L * 0.25, 6 + L * 0.15, 7, 0, 0, s * 1.5).rotation.x = s * Math.PI / 2;
        const teethN = 5 + Math.floor(L / 2);
        for (let i = 0; i < teethN; i++) {
          const tx = -9 + (18 * i / Math.max(1, teethN - 1));
          add(half, GEO.coneBase, tooth, 1 + L * 0.03, 4 + L * 0.2, 1 + L * 0.03, tx, 0, s * 7.5, false).rotation.x = s * -Math.PI / 2;
        }
      }
      add(jaw, GEO.sphereLo, L >= 7 ? amberGlow : mat(0xd63a2a, { rough: 0.4 }), 4 + L * 0.12, 2 + L * 0.08, 4 + L * 0.12, 0, 1.5, 0, false);
      if (L >= 9) {
        for (let i = 0; i < 3; i++) add(jaw, GEO.coneBase, obsidianM, 1.4, 5, 1.4, (i - 1) * 4, 2, 0, false);
      }
      ud.spikes = jaw;
    } else if (type === 'ember') {
      add(root, GEO.disc, mat(0x1e140c, { rough: 1 }), 18, 1, 18, 0, 0.6, 0, false);
      const coals = group(root);
      const hot = mat(0xff6a1a, { rough: 0.45, emissive: 0xff4a0a, ei: 1.15 + L * 0.07, unique: true });
      ud.mats.push(hot);
      for (let i = 0; i < 8 + L; i++) { const a = i * 2.4, rr = 3 + (i % 3) * 4; add(coals, GEO.rock, i % (L >= 6 ? 2 : 3) ? mat(0x2a1a12, { rough: 0.9, flat: true }) : hot, 3.5, 2.6 + L * 0.08, 3.5, Math.cos(a) * rr, 2, Math.sin(a) * rr); }
      for (let i = 0; i < 6 + Math.floor(L / 2); i++) add(root, GEO.rock, L >= 6 ? obsidianM : stoneDark, 4, 3 + L * 0.15, 4, Math.cos(i) * 16, 2, Math.sin(i) * 16);
      addGroundGlow(root, 54 + L * 1.8, 0xff8232, 0.28 + L * 0.015);
      ud.glowMat = hot; ud.baseEI = 1.15 + L * 0.07; ud.spikes = coals;
    } else if (type === 'web') {
      const silk = mat(L >= 7 ? 0xe0f6ff : 0xf4f2ea, { rough: 0.3, opacity: 0.78, side: T.DoubleSide });
      const postN = L >= 6 ? 6 : 4;
      for (let i = 0; i < postN; i++) { const a = i / postN * Math.PI * 2 + 0.785; add(root, GEO.taperBase, trim, 1.6 + L * 0.06, 42 + L * 1.1, 1.6 + L * 0.06, Math.cos(a) * 17, 0, Math.sin(a) * 17); }
      const net = group(root, 0, 38 + L * 1.1, 0);
      for (let i = 0; i < 4 + Math.floor(L / 4); i++) { const r2 = add(net, GEO.torus, silk, 4 + i * 3.8, 4 + i * 3.8, 0.65, 0, 0, 0, false); r2.rotation.x = Math.PI / 2; }
      for (let i = 0; i < 8; i++) { const sp = add(net, GEO.box, silk, 34, 0.45, 0.45, 0, 0, 0, false); sp.rotation.y = i / 8 * Math.PI; }
      if (L >= 8) add(net, GEO.sphereLo, crystalM, 2.8, 2.8, 2.8, 0, 0, 0, false);
      ud.spikes = net;
    } else if (type === 'rockfall') {
      add(root, GEO.disc, dirtDark, 18, 1, 18, 0, 0.6, 0, false);
      for (const s of [1, -1]) add(root, GEO.taperBase, trim, 2 + L * 0.08, 44 + L * 1.2, 2 + L * 0.08, s * 14, 0, 0);
      add(root, GEO.cyl, tm, 1.5 + L * 0.05, 30, 1.5 + L * 0.05, 0, 44 + L * 1.2, 0).rotation.z = Math.PI / 2;
      const pile = group(root, 0, 32 + L * 1.1, 0);
      add(pile, GEO.cylBase, mat(0xe8e0c8), 0.35, 12, 0.35, 0, 0, 0, false);
      for (let i = 0; i < 5 + L; i++) add(pile, GEO.rock, i % 2 ? (L >= 8 ? obsidianM : stone) : stoneDark, 4.5, 4, 4.5, rand3(-5, 5), -4 + (i % 3) * 3, rand3(-5, 5));
      ud.spikes = pile;
    } else if (type === 'amberspike') {
      add(root, GEO.disc, dirtDark, 17, 1, 17, 0, 0.6, 0, false);
      if (L >= 4) add(root, GEO.torus, L >= 8 ? gold : copperM, 15.5, 15.5, 2, 0, 1.5, 0).rotation.x = Math.PI / 2;
      const sp = group(root);
      for (let i = 0; i < 6 + Math.floor(L * 0.8); i++) {
        const a = i * 2.39, rr = (i % 3) * 4.8;
        const c = add(sp, GEO.coneBase, L >= 9 && i % 2 ? crystalM : amberGlow, 2.5 + L * 0.08, 14 + L * 0.7, 2.5 + L * 0.08, Math.cos(a) * rr, 0, Math.sin(a) * rr);
        c.rotation.set(Math.sin(a) * 0.25, 0, Math.cos(a) * 0.25);
      }
      addGroundGlow(root, 46 + L * 1.5, 0xffb840, 0.25 + L * 0.015);
      ud.spikes = sp;
    } else if (type === 'farm') {
      const mh = 18 + L * 1.5;
      add(root, GEO.disc, dirtDark, 30, 1, 30, 0, 0.7, 0, false);
      dirtMound(root, 26 + L * 0.2, mh, dirt, 6);
      tierPlinth(root, L, 29, 3.8);
      if (L >= 3) {
        // Shaded pergola posts & leaf canopy
        const posts = L >= 6 ? 4 : 3;
        for (let i = 0; i < posts; i++) {
          const a = i / posts * Math.PI * 2 + 0.4;
          add(root, GEO.cylBase, trim, 1.8, 24 + L * 1.1, 1.8, Math.cos(a) * 23, 0, Math.sin(a) * 23);
        }
        add(root, GEO.torus, trim, 23, 23, 1.8, 0, 23 + L * 1.1, 0).rotation.x = Math.PI / 2;
      }
      const leafN = 3 + Math.min(5, Math.ceil(L * 0.6));
      for (let i = 0; i < leafN; i++) {
        const a = i / leafN * Math.PI * 2 + 0.3;
        const l = add(root, GEO.leaf, i % 2 ? leafM : leafM2, 22 + L * 0.5, 1, 16 + L * 0.3, Math.cos(a) * 14, mh * 0.78, Math.sin(a) * 14);
        l.rotation.y = -a; l.rotation.z = -0.32;
      }
      const vatMat = mat(L >= 8 ? 0xffcb45 : 0xf4b43e, { rough: 0.1, emissive: L >= 6 ? 0x9a5c00 : 0x5c3400, ei: 0.55 + L * 0.06, unique: true });
      ud.mats.push(vatMat);
      ud.tank = add(root, GEO.sphere, vatMat, 9.5 + L * 0.3, 11 + L * 0.3, 9.5 + L * 0.3, 0, mh + 6, 0);
      add(root, GEO.torus, L >= 7 ? gold : copperM, 9.8 + L * 0.3, 9.8 + L * 0.3, 1.8, 0, mh + 4, 0).rotation.x = Math.PI / 2;
      if (L >= 5) {
        for (const s of [-1, 1]) {
          add(root, GEO.cyl, resinM, 5 + L * 0.1, 11 + L * 0.4, 5 + L * 0.1, s * 17, 7, 10);
          add(root, GEO.torus, trim, 5.4, 5.4, 1.2, s * 17, 12 + L * 0.4, 10, false).rotation.x = Math.PI / 2;
        }
      }
      if (L >= 8) {
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2;
          add(root, GEO.rock1, i % 2 ? crystalM : amberGlow, 3.2, 6, 3.2, Math.cos(a) * 14, mh + 3, Math.sin(a) * 14, false);
        }
      }
      addGroundGlow(root, 58 + L * 2, 0xffd05a, 0.24 + L * 0.015);
      ud.glowMat = vatMat; ud.baseEI = 0.55 + L * 0.06;
      ud.drop = add(root, GEO.sphere, amberGlow, 4.2 + L * 0.12, 5.5 + L * 0.15, 4.2 + L * 0.12, 0, mh + 20 + L * 0.6, 0);
    } else if (type === 'fungus') {
      add(root, GEO.disc, mat(0x3a2a18, { rough: 1 }), 30, 1, 30, 0, 0.8, 0, false);
      dirtMound(root, 26 + L * 0.2, 10 + L * 1.4, mat(0x5a4426, { rough: 1 }), 4);
      tierPlinth(root, L, 29, 3.5);
      const fm = [mat(0xe8dcc0, { rough: 0.7 }), mat(0xd8a86a, { rough: 0.6 }), mat(L >= 7 ? 0x6ad8b8 : 0xb88aa8, { rough: 0.55, emissive: L >= 7 ? 0x185a48 : 0, ei: 0.45 })];
      for (let i = 0; i < 5 + Math.ceil(L * 1.4); i++) {
        const a = i * 2.39, rr = 6 + (i % 4) * 4.8;
        const g2 = group(root, Math.cos(a) * rr, 8 + L * 1.4 - rr * 0.22, Math.sin(a) * rr);
        const sz = 4 + (i % 3) * 1.8 + L * 0.15;
        add(g2, GEO.cylBase, fm[0], sz * 0.25, sz * 1.2, sz * 0.25);
        add(g2, GEO.hemi, fm[1 + (i % 2)], sz, sz * 0.6, sz, 0, sz * 1.15, 0);
      }
      for (let i = 0; i < 6; i++) { const l = add(root, GEO.leaf, leafDry, 14, 1, 12, Math.cos(i) * 24, 2, Math.sin(i) * 24); l.rotation.y = i; }
      addGroundGlow(root, 56 + L * 2, 0x6cffaa, 0.25 + L * 0.015);
      ud.drop = add(root, GEO.sphere, amberGlow, 4, 5, 4, 0, 34 + L * 2.4, 0);
    } else if (type === 'granary') {
      add(root, GEO.disc, dirtDark, 30, 1, 30, 0, 0.8, 0, false);
      tierPlinth(root, L, 29, 4);
      const shH = 30 + L * 2.2;
      const shell = mat(L >= 8 ? 0x8a6d38 : 0xb08a52, { rough: 0.65, metal: L >= 8 ? 0.35 : 0 });
      add(root, GEO.cyl, shell, 20 + L * 0.3, shH, 20 + L * 0.3, 0, shH * 0.5, 0);
      for (let i = 0; i < 3 + Math.min(6, L); i++) add(root, GEO.torus, trim, 20.5 + L * 0.3, 20.5 + L * 0.3, 2.4, 0, 6 + i * (shH - 6) / (3 + Math.min(6, L)), 0, false).rotation.x = Math.PI / 2;
      add(root, GEO.cone, L >= 7 ? gold : leafDry, 25 + L * 0.4, 22 + L * 0.5, 25 + L * 0.4, 0, shH + 11, 0);
      if (L >= 5) add(root, GEO.rock1, gem, 4.5, 6, 4.5, 0, shH + 24, 0, false);
      for (let i = 0; i < 6; i++) add(root, GEO.sphere, mat(0xe0c070, { rough: 0.5 }), 3, 4, 3, Math.cos(i) * 26, 3, Math.sin(i) * 26);
      add(root, GEO.sphereLo, holeM, 6, 7, 2, 0, 10, 20 + L * 0.2, false);
    } else if (type === 'dew') {
      add(root, GEO.cyl, tm, 22 + L * 0.3, 6 + L * 0.3, 22 + L * 0.3, 0, 3, 0);
      tierPlinth(root, L, 26, 3.5);
      const stemH = 40 + L * 2.4;
      const stem = group(root);
      add(stem, GEO.cylBase, mat(0x4e7d2a), 2.2 + L * 0.12, stemH, 2.2 + L * 0.12);
      for (let i = 0; i < 3 + Math.min(5, Math.ceil(L / 2)); i++) {
        const a = i * 2.1;
        const l = add(stem, GEO.leaf, i % 2 ? leafM : leafM2, 28 + L * 0.6, 1, 28 + L * 0.6, Math.cos(a) * 4, 16 + i * 5.2, Math.sin(a) * 4);
        l.rotation.y = -a; l.rotation.z = -0.38;
      }
      if (L >= 6) {
        add(stem, GEO.torus, L >= 9 ? gold : crystalM, 13, 13, 1.8, 0, stemH + 8, 0, false).rotation.x = Math.PI / 2;
      }
      const dm = mat(0xbfe8ff, { rough: 0.02, emissive: 0x2a6a90, ei: 0.5 + L * 0.06, opacity: 0.82, unique: true });
      ud.mats.push(dm);
      ud.drop = add(stem, GEO.sphere, dm, 7.6 + L * 0.25, 7.6 + L * 0.25, 7.6 + L * 0.25, 0, stemH + 8, 0);
      for (let i = 0; i < 4 + (L >= 5 ? 2 : 0); i++) add(root, GEO.sphere, dm, 2.5, 2.5, 2.5, Math.cos(i * 1.4) * 16, 7, Math.sin(i * 1.4) * 16, false);
      addAirHalo(stem, root, 28 + L * 1.8, 0x7eeeff, 0.36 + L * 0.02, stemH + 8);
      addGroundGlow(root, 64 + L * 2, 0x76e8ff, 0.25 + L * 0.015);
      ud.glowMat = dm; ud.baseEI = 0.5 + L * 0.06;
    } else if (type === 'nectar') {
      add(root, GEO.disc, mat(0x4f6b2a, { rough: 1 }), 30, 1, 30, 0, 0.8, 0, false);
      tierPlinth(root, L, 29, 3.5);
      const flH = 20 + L * 2.0;
      const petal = mat(L >= 8 ? 0xff76b2 : 0xe86a9a, { rough: 0.45, side: T.DoubleSide });
      const fl = group(root, 0, flH, 0);
      add(root, GEO.cylBase, mat(0x4e7d2a), 3 + L * 0.12, flH, 3 + L * 0.12);
      const pCount = 8 + (L >= 6 ? 4 : 0);
      for (let i = 0; i < pCount; i++) { const l = add(fl, GEO.leaf, petal, 23 + L * 0.4, 1, 15, 0, 0, 0); l.rotation.y = i / pCount * Math.PI * 2; l.rotation.z = -0.5; }
      add(fl, GEO.sphere, mat(0xf4c43e, { rough: 0.4 }), 7 + L * 0.15, 4, 7 + L * 0.15, 0, 2, 0);
      ud.tank = add(root, GEO.sphere, resinM, 9 + L * 0.2, 9 + L * 0.2, 9 + L * 0.2, 18, 9, 10);
      add(root, GEO.sphere, resinM, 6 + L * 0.15, 6 + L * 0.15, 6 + L * 0.15, -16, 6, 14);
      addGroundGlow(root, 54 + L * 2, 0xffc056, 0.24 + L * 0.015);
      ud.drop = add(fl, GEO.sphere, amberGlow, 3.2 + L * 0.1, 4.2, 3.2 + L * 0.1, 0, 12, 0);
    } else if (type === 'brood') {
      const mh = 25 + L * 2.0;
      dirtMound(root, 34, mh, mat(0x7a5a38, { rough: 0.95 }), 11);
      tierPlinth(root, L, 33, 3.5);
      const egg = mat(0xfff6e0, { rough: 0.35, emissive: 0x3a2a10, ei: 0.3 + L * 0.04 });
      for (let i = 0; i < 6 + Math.min(12, L * 1.4); i++) { const a = i * 2.39, p = moundPoint(34, mh, a, 0.3 + (i % 3) * 0.2); add(root, GEO.sphere, egg, 3.2, 4.4, 3.2, p.x, p.y + 2, p.z); }
      entrance(root, 34, mh, Math.PI * 0.5, 0.15, 9);
      const pole = group(root, 0, mh - 2, 0); add(pole, GEO.cylBase, trim, 1.5, 20 + L, 1.5);
      const flag = new T.Mesh(GEO.flagPlane, mat(L >= 7 ? 0xffe49a : 0xf4f2ea, { side: T.DoubleSide }));
      flag.scale.set(16 + L * 0.4, 10, 1);
      ud.mats.push(flag.material);
      flag.position.set(8 + L * 0.2, 15 + L * 0.5, 0); pole.add(flag); ud.flag = flag;
    } else if (type === 'amber') {
      add(root, GEO.disc, mat(0x2a1d12, { rough: 1 }), 30, 1, 30, 0, 0.6, 0, false);
      tierPlinth(root, L, 29, 4);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; add(root, GEO.rock, i % 2 ? stone : tm, 6, 5, 6, Math.cos(a) * 27, 3, Math.sin(a) * 27); }
      for (let i = 0; i < 4 + L; i++) { const a = i * 2.2, rr = (i % 3) * 7; const c = add(root, GEO.rock1, i % 4 === 0 && L >= 8 ? crystalM : amberGlow, 4 + L * 0.15, 10 + (i % 3) * 4 + L * 0.5, 4 + L * 0.15, Math.cos(a) * rr, 6, Math.sin(a) * rr); c.rotation.set(Math.sin(a) * 0.4, a, Math.cos(a) * 0.4); }
      add(root, GEO.cylBase, trim, 2, 36 + L, 2, 16, 0, -14); add(root, GEO.cylBase, trim, 2, 36 + L, 2, 16, 0, 14);
      add(root, GEO.cyl, tm, 1.8, 30, 1.8, 16, 36 + L, 0).rotation.x = Math.PI / 2;
      addAirHalo(root, root, 36 + L * 2, 0xffca58, 0.36, 12);
      addGroundGlow(root, 72 + L * 2, 0xffbd42, 0.3 + L * 0.015);
      ud.drop = add(root, GEO.cyl, L >= 7 ? gold : twigDark, 4.2, 5.5, 4.2, 16, 22, 0);
    } else if (type === 'jelly') {
      add(root, GEO.cyl, mat(0xeadcc0, { rough: 0.45 }), 24 + L * 0.3, 8, 24 + L * 0.3, 0, 4, 0);
      add(root, GEO.torus, gold, 24 + L * 0.3, 24 + L * 0.3, 4, 0, 8, 0).rotation.x = Math.PI / 2;
      tierPlinth(root, L, 27, 4);
      const jm = mat(0xfff0a0, { rough: 0.05, emissive: 0xc89a10, ei: 0.7 + L * 0.07, opacity: 0.85, unique: true });
      ud.mats.push(jm);
      ud.tank = add(root, GEO.sphere, jm, 16.5 + L * 0.25, 16.5 + L * 0.25, 16.5 + L * 0.25, 0, 26, 0);
      for (let i = 0; i < 6 + (L >= 6 ? 2 : 0); i++) { const a = i / (6 + (L >= 6 ? 2 : 0)) * Math.PI * 2; add(root, GEO.taperBase, gold, 2, 40 + L * 0.8, 2, Math.cos(a) * 20, 6, Math.sin(a) * 20); }
      const crown = group(root, 0, 46 + L * 0.8, 0);
      add(crown, GEO.torus, gold, 8 + L * 0.2, 8 + L * 0.2, 3, 0, 0, 0).rotation.x = Math.PI / 2;
      for (let i = 0; i < 5 + Math.floor(L / 2); i++) { const a = i / (5 + Math.floor(L / 2)) * Math.PI * 2; add(crown, GEO.coneBase, L >= 8 && i % 2 ? crystalM : gold, 1.6, 7 + L * 0.3, 1.6, Math.cos(a) * (8 + L * 0.2), 0, Math.sin(a) * (8 + L * 0.2), false); }
      addAirHalo(root, root, 40 + L * 2, 0xffdf72, 0.38, 28);
      addGroundGlow(root, 66 + L * 2, 0xffd45e, 0.28 + L * 0.015);
      ud.glowMat = jm; ud.baseEI = 0.7 + L * 0.07;
      ud.orbSpin = crown; crown.userData.y0 = 46 + L * 0.8;
    } else if (type === 'lighttower') {
      const hgt = 45 + L * 2.0;
      add(root, GEO.cyl, tm, 11 + L * 0.3, 5 + L * 0.2, 11 + L * 0.3, 0, 2.5, 0);
      tierPlinth(root, L, 14, 2.5);
      add(root, GEO.taperBase, trim, 3.2 + L * 0.1, hgt, 3.2 + L * 0.1, 0, 5, 0);
      for (let i = 0; i < (L >= 6 ? 4 : 3); i++) {
        const a = i / (L >= 6 ? 4 : 3) * Math.PI * 2;
        add(root, GEO.cylBase, twig, 1.15, 22 + L * 0.5, 1.15, Math.cos(a) * 6.5, 4, Math.sin(a) * 6.5).rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25);
      }
      const headY = hgt + 6;
      const cage = group(root, 0, headY, 0);
      add(cage, GEO.torus, L >= 5 ? gold : copperM, 6.4 + L * 0.15, 6.4 + L * 0.15, 1.4, 0, -5, 0, false).rotation.x = Math.PI / 2;
      if (L >= 4) {
        add(cage, GEO.torus, L >= 8 ? crystalM : gold, 8.2 + L * 0.15, 8.2 + L * 0.15, 1.2, 0, 1.5, 0, false).rotation.x = Math.PI / 2;
      }
      for (let i = 0; i < 4 + (L >= 7 ? 2 : 0); i++) {
        const a = i / (4 + (L >= 7 ? 2 : 0)) * Math.PI * 2;
        add(cage, GEO.cylBase, L >= 5 ? gold : twigDark, 0.75, 13 + L * 0.3, 0.75, Math.cos(a) * (5.8 + L * 0.15), -5, Math.sin(a) * (5.8 + L * 0.15), false);
      }
      if (L >= 8) {
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2 + 0.4;
          add(cage, GEO.rock1, crystalM, 2.0, 4.8, 2.0, Math.cos(a) * 9.5, 2, Math.sin(a) * 9.5, false);
        }
      }
      add(cage, GEO.coneBase, L >= 7 ? gold : leafM2, 8.5 + L * 0.2, 8 + L * 0.2, 8.5 + L * 0.2, 0, 7, 0);
      add(cage, GEO.coneBase, gold, 4.5, 5 + L * 0.2, 4.5, 0, 12, 0, false);
      const bulbMat = new T.MeshStandardMaterial({ color: 0xfff4b0, roughness: 0.12, emissive: 0xffb838, emissiveIntensity: 0.45 });
      const bulb = new T.Mesh(GEO.sphere, bulbMat); bulb.scale.set(4.8 + L * 0.12, 5.8 + L * 0.12, 4.8 + L * 0.12); bulb.position.set(0, 1.5, 0); cage.add(bulb);
      const haloMat = new T.SpriteMaterial({ map: TEX.softGlow, color: 0xffe48a, transparent: true, opacity: 0.12, blending: T.AdditiveBlending, depthWrite: false });
      const halo = new T.Sprite(haloMat); halo.scale.set(36 + L, 36 + L, 1); halo.position.set(0, 1.5, 0); halo.renderOrder = 3; cage.add(halo);
      const discMat = new T.MeshBasicMaterial({ map: TEX.softGlow, color: 0xffc858, transparent: true, opacity: 0.0, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
      const disc = new T.Mesh(GEO.planeGround, discMat); disc.scale.set(140 + L * 10, 1, 140 + L * 10); disc.position.set(0, 1.15, 0); disc.renderOrder = 2; disc.visible = false; root.add(disc);
      ud.lampBulb = bulb; ud.lampBulbMat = bulbMat; ud.lampHalo = halo; ud.lampHaloMat = haloMat; ud.lampDisc = disc; ud.lampDiscMat = discMat;
      ud.lampH = headY + 2;
    } else if (type === 'beetle_hatchery') {
      // Armored chitinous beetle incubator mound with twin horn archways and glowing brood eggs
      const mh = 26 + L * 2.0;
      dirtMound(root, 32 + L * 0.35, mh, L >= 7 ? stoneDark : dirt, 14);
      tierPlinth(root, L, 33, 4);
      const shellCol = L >= 9 ? 0x20324c : L >= 6 ? 0x2e4a5e : 0x3b2a1c;
      const carapace = mat(shellCol, { rough: 0.25, metal: 0.45 });
      add(root, GEO.hemi, carapace, 23 + L * 0.4, 16 + L * 1.1, 20 + L * 0.35, 0, mh * 0.45, -2);
      for (const s of [-1, 1]) {
        const rib = add(root, GEO.box, trim, 3.2, 13 + L * 0.5, 22 + L * 0.4, s * 10, mh * 0.65, -2);
        rib.rotation.z = s * -0.24;
      }
      // Front burrow doorway with twin beetle mandibles
      const door = group(root, 0, 0, 27 + L * 0.2);
      add(door, GEO.torus, trim, 10.5, 10.5, 4.5, 0, 5, 0);
      add(door, GEO.sphereLo, holeM, 8.5, 7.5, 4, 0, 4, 2, false);
      for (const s of [-1, 1]) {
        const horn = add(door, GEO.coneBase, L >= 7 ? gold : obsidianM, 2.2, 16 + L * 0.6, 2.2, s * 10, 6, 4);
        horn.rotation.set(0.35, 0, s * -0.42);
      }
      const eggMat = mat(L >= 8 ? 0x8eff9e : 0xf4c85a, { rough: 0.2, emissive: L >= 8 ? 0x228840 : 0x7a4208, ei: 0.55 + L * 0.05 });
      for (let i = 0; i < 3 + Math.min(5, Math.ceil(L / 2)); i++) {
        const a = i * 2.1 + 0.5;
        add(root, GEO.sphere, eggMat, 3.6, 4.8, 3.6, Math.cos(a) * 18, 4.5, Math.sin(a) * 16 + 4, false);
      }
      if (L >= 5) {
        add(root, GEO.coneBase, L >= 9 ? gold : copperM, 4, 18 + L * 0.7, 4, 0, mh * 0.92, -2);
      }
      addGroundGlow(root, 62 + L * 2, 0xf2b444, 0.24 + L * 0.015);
    } else if (type === 'spider_den') {
      // Silken stone cavern with radiating web anchors, canopy strands, and glowing cocoon pods
      add(root, GEO.disc, mat(0x221b26, { rough: 1 }), 32, 1, 32, 0, 0.7, 0, false);
      const mh = 22 + L * 1.8;
      dirtMound(root, 28 + L * 0.3, mh, mat(0x3a2e38, { rough: 0.95 }), 17);
      tierPlinth(root, L, 32, 3.8);
      entrance(root, 29, mh, Math.PI * 0.5, 0.16, 11 + L * 0.2, stoneDark);
      const silkMat = mat(0xe8eff8, { rough: 0.3, emissive: 0x2c3648, ei: 0.35, opacity: 0.86 });
      const sacMat = mat(0x98ff66, { rough: 0.2, emissive: 0x3ea822, ei: 0.8 + L * 0.05 });
      const poles = 6 + (L >= 6 ? 2 : 0);
      for (let i = 0; i < poles; i++) {
        const a = i / poles * Math.PI * 2 + 0.25;
        const px = Math.cos(a) * 28, pz = Math.sin(a) * 28;
        const p = add(root, GEO.taperBase, L >= 7 ? ironM : twigDark, 1.8, 28 + L * 1.3, 1.8, px, 0, pz);
        p.rotation.set(Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18);
        // Radial silk cable to upper crown
        const sp = add(root, GEO.cyl, silkMat, 0.45, 29, 0.45, px * 0.52, mh * 0.95, pz * 0.52, false);
        sp.lookAt(0, mh + 6, 0); sp.rotateX(Math.PI / 2);
      }
      add(root, GEO.torus, silkMat, 24, 24, 0.7, 0, 22 + L * 0.9, 0, false).rotation.x = Math.PI / 2;
      if (L >= 4) add(root, GEO.torus, silkMat, 14, 14, 0.65, 0, 24 + L * 0.9, 0, false).rotation.x = Math.PI / 2;
      for (let i = 0; i < 3 + Math.min(5, Math.ceil(L / 2)); i++) {
        const a = i * 1.9;
        add(root, GEO.sphere, sacMat, 3.2, 4.6, 3.2, Math.cos(a) * 14, 8 + (i % 2) * 5, Math.sin(a) * 14, false);
      }
      addAirHalo(root, root, 34 + L * 1.5, 0x8cff5a, 0.3, mh + 8);
      addGroundGlow(root, 62 + L * 2, 0x82e85a, 0.24 + L * 0.015);
    } else if (type === 'wasp_nest') {
      // Paper-comb hive suspended on timber gantry with amber honey cells and crown fins
      add(root, GEO.disc, dirtDark, 30, 1, 30, 0, 0.7, 0, false);
      tierPlinth(root, L, 30, 4);
      const beamH = 44 + L * 1.8;
      for (const s of [-1, 1]) {
        const legP = add(root, GEO.taperBase, L >= 7 ? ironM : twigDark, 2.8, beamH, 2.8, s * 22, 0, 0);
        legP.rotation.z = s * 0.22;
      }
      add(root, GEO.cyl, trim, 2.6, 36, 2.6, 0, beamH - 2, 0).rotation.z = Math.PI / 2;
      const hive = group(root, 0, 28 + L * 0.9, 0);
      const paperMat = mat(L >= 8 ? 0xd8a84a : 0xc89a5c, { rough: 0.72, flat: true });
      const stripeMat = mat(0x2a1a0c, { rough: 0.6 });
      add(hive, GEO.sphere, paperMat, 16 + L * 0.35, 19 + L * 0.4, 16 + L * 0.35, 0, 0, 0);
      for (let i = -1; i <= 1; i++) {
        add(hive, GEO.torus, i === 0 ? amberGlow : stripeMat, 15.6 - Math.abs(i) * 3, 15.6 - Math.abs(i) * 3, 1.4, 0, i * 7, 0, false).rotation.x = Math.PI / 2;
      }
      add(hive, GEO.sphereLo, holeM, 5.5, 5.5, 3, 0, -4, 15 + L * 0.3, false);
      if (L >= 5) {
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2 + 0.4;
          add(hive, GEO.sphere, paperMat, 7, 9, 7, Math.cos(a) * 14, -5, Math.sin(a) * 14);
        }
      }
      if (L >= 8) {
        add(root, GEO.coneBase, gold, 4.5, 14, 4.5, 0, beamH + 2, 0);
        addAirHalo(hive, root, 40, 0xffd258, 0.36, 4);
      }
      addGroundGlow(root, 62 + L * 2, 0xf4b838, 0.25 + L * 0.015);
    } else if (type === 'weevil_burrow') {
      // Petrified acorn armor vault with heavy bunker gates and auger bastion pillars
      add(root, GEO.disc, stoneDark, 32, 1, 32, 0, 0.7, 0, false);
      tierPlinth(root, L, 32, 4.5);
      const vaultMat = L >= 8 ? obsidianM : L >= 5 ? ironM : mat(0x88623c, { rough: 0.65 });
      add(root, GEO.sphere, vaultMat, 22 + L * 0.35, 22 + L * 0.5, 22 + L * 0.35, 0, 14 + L * 0.3, -2);
      add(root, GEO.hemi, L >= 6 ? copperM : twigDark, 24 + L * 0.35, 13 + L * 0.3, 24 + L * 0.35, 0, 24 + L * 0.5, -2);
      add(root, GEO.coneBase, trim, 3, 14 + L * 0.6, 3, 0, 36 + L * 0.8, -2);
      // Armored bunker porch & snout ram
      add(root, GEO.box, trim, 20, 14, 12, 0, 7, 20);
      add(root, GEO.sphereLo, holeM, 6.5, 7, 3, 0, 6, 26.2, false);
      for (const s of [-1, 1]) {
        add(root, GEO.cylBase, L >= 7 ? ironM : stone, 4.5, 24 + L * 0.7, 4.5, s * 22, 0, 12);
        add(root, GEO.coneBase, L >= 9 ? gold : copperM, 4.8, 9, 4.8, s * 22, 24 + L * 0.7, 12);
      }
      if (L >= 5) {
        add(root, GEO.torus, L >= 9 ? gold : ironM, 23, 23, 2.2, 0, 14, -2).rotation.x = Math.PI / 2;
      }
      addGroundGlow(root, 64 + L * 2, 0xd8a248, 0.22 + L * 0.015);
    } else if (type === 'brimstone_pit') {
      // Volcanic basalt crater with bubbling acid-magma caldera and alchemical pressure chimneys
      add(root, GEO.disc, mat(0x1e1612, { rough: 1 }), 32, 1, 32, 0, 0.7, 0, false);
      tierPlinth(root, L, 32, 4);
      const craterMat = L >= 7 ? obsidianM : stoneDark;
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2;
        const r = 24 + (i % 2) * 2;
        add(root, GEO.rock, i % 3 === 0 ? craterMat : stone, 7.5, 8 + L * 0.45 + (i % 3) * 2, 7.5, Math.cos(a) * r, 5, Math.sin(a) * r);
      }
      const magmaMat = mat(0xff8c1a, { rough: 0.15, emissive: 0xff5a08, ei: 1.3 + L * 0.07, unique: true });
      ud.mats.push(magmaMat);
      add(root, GEO.disc, magmaMat, 21 + L * 0.2, 1, 21 + L * 0.2, 0, 4.2, 0, false);
      ud.glowMat = magmaMat; ud.baseEI = 1.3 + L * 0.07;
      for (let i = 0; i < 4 + Math.floor(L / 2); i++) {
        const a = i * 1.7;
        add(root, GEO.sphere, i % 2 ? acidGlow : amberGlow, 2.8, 2.8, 2.8, Math.cos(a) * 11, 5.2, Math.sin(a) * 11, false);
      }
      const chimN = L >= 6 ? 4 : 2;
      for (let i = 0; i < chimN; i++) {
        const a = i / chimN * Math.PI * 2 + 0.5;
        const ch = group(root, Math.cos(a) * 21, 0, Math.sin(a) * 21);
        add(ch, GEO.taperBase, L >= 8 ? obsidianM : ironM, 4.2, 24 + L * 1.1, 4.2);
        add(ch, GEO.torus, copperM, 4, 4, 1.3, 0, 24 + L * 1.1, 0).rotation.x = Math.PI / 2;
        add(ch, GEO.rock1, amberGlow, 2.8, 4.2, 2.8, 0, 27 + L * 1.1, 0, false);
      }
      addAirHalo(root, root, 42 + L * 2, 0xff8c28, 0.38, 12);
      addGroundGlow(root, 72 + L * 2.5, 0xff7818, 0.34 + L * 0.015);
    } else if (type === 'mantis_thicket') {
      // Bamboo-and-fern dojo shrine with giant curved emerald scythe arches and spirit focus orb
      add(root, GEO.disc, mat(0x284e22, { rough: 1 }), 32, 1, 32, 0, 0.7, 0, false);
      tierPlinth(root, L, 31, 3.8);
      const bambooMat = mat(L >= 7 ? 0x3b8a3c : 0x5c9e38, { rough: 0.48 });
      const bladeMat = L >= 8 ? emeraldGlow : mat(0x2c6e2c, { rough: 0.25, metal: 0.35 });
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2 + 0.2;
        const lf = add(root, GEO.leaf, i % 2 ? leafM : leafM2, 26 + L * 0.6, 1, 14, Math.cos(a) * 16, 6 + (i % 2) * 4, Math.sin(a) * 16);
        lf.rotation.y = -a + Math.PI; lf.rotation.z = 0.48;
      }
      // Crossed curved mantis-blade torii pillars
      for (const s of [-1, 1]) {
        const p = add(root, GEO.taperBase, bambooMat, 3.2, 38 + L * 1.4, 3.2, s * 17, 0, 4);
        p.rotation.z = s * 0.16;
        const b = add(root, GEO.coneBase, bladeMat, 2.6, 22 + L * 0.7, 6.2, s * 11, 32 + L * 1.2, 4);
        b.rotation.z = s * -0.95;
      }
      add(root, GEO.box, trim, 34, 3.4, 5, 0, 34 + L * 1.2, 4);
      const core = add(root, GEO.sphere, L >= 5 ? emeraldGlow : amberGlow, 5 + L * 0.15, 5 + L * 0.15, 5 + L * 0.15, 0, 18, 0, false);
      add(root, GEO.cylBase, stoneDark, 9, 10, 9, 0, 0, 0);
      addAirHalo(core, root, 36 + L * 1.5, 0x62ff8c, 0.36, 0);
      addGroundGlow(root, 66 + L * 2, 0x5eff88, 0.28 + L * 0.015);
    } else if (type === 'dragonfly_roost') {
      // Crystal dew marsh pool with tall reed spire, gossamer wind-vane wings, and cyan beacon
      add(root, GEO.disc, mat(0x164452, { rough: 0.15, emissive: 0x0a2e38, ei: 0.45 }), 31, 1, 31, 0, 0.9, 0, false);
      add(root, GEO.torus, L >= 6 ? crystalM : stone, 30, 30, 3.2, 0, 2, 0).rotation.x = Math.PI / 2;
      tierPlinth(root, L, 32, 3.5);
      const spireH = 42 + L * 1.8;
      const reedMat = mat(0x286e66, { rough: 0.4 });
      add(root, GEO.taperBase, L >= 7 ? ironM : reedMat, 4.5, spireH, 4.5, 0, 2, 0);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.3;
        add(root, GEO.taperBase, reedMat, 1.5, 22 + L * 0.7, 1.5, Math.cos(a) * 17, 2, Math.sin(a) * 17).rotation.set(Math.sin(a) * -0.15, 0, Math.cos(a) * 0.15);
      }
      const vane = group(root, 0, spireH + 2, 0);
      vane.userData.y0 = spireH + 2;
      const wingM = mat(0xc4f6ff, { rough: 0.08, emissive: 0x2688a8, ei: 0.55, opacity: 0.7, side: T.DoubleSide });
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2;
        const w = add(vane, GEO.wing, wingM, 9, 1, 24 + L * 0.5, 0, 0, 0, false);
        w.rotation.y = a;
      }
      add(vane, GEO.sphere, crystalM, 5.2 + L * 0.15, 5.2 + L * 0.15, 5.2 + L * 0.15, 0, 2, 0, false);
      ud.orbSpin = vane;
      addAirHalo(vane, root, 42 + L * 2, 0x62e2ff, 0.4, 2);
      addGroundGlow(root, 68 + L * 2, 0x54d8ff, 0.28 + L * 0.015);
    } else if (type === 'scorpion_gorge') {
      // Twilight obsidian-and-amber gorge stronghold with pincer gate and overhead tail stinger crane
      add(root, GEO.disc, obsidianM, 33, 1, 33, 0, 0.8, 0, false);
      tierPlinth(root, L, 33, 4.5);
      const bodyM = L >= 8 ? obsidianM : ironM;
      const accentM = L >= 7 ? gold : copperM;
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + 0.52;
        const p = add(root, GEO.coneBase, i % 2 ? bodyM : stoneDark, 5.2, 22 + L * 0.9, 5.2, Math.cos(a) * 26, 0, Math.sin(a) * 26);
        p.rotation.set(Math.sin(a) * 0.28, 0, -Math.cos(a) * 0.28);
      }
      // Twin curved pincer gates at front
      for (const s of [-1, 1]) {
        add(root, GEO.box, bodyM, 7, 18, 12, s * 15, 9, 16);
        const claw = add(root, GEO.coneBase, accentM, 3.6, 18 + L * 0.6, 3.6, s * 14, 17, 20);
        claw.rotation.set(0.45, 0, s * -0.55);
      }
      add(root, GEO.sphereLo, holeM, 8.5, 9, 5, 0, 7, 17, false);
      // Arched segmented tail spine towering over the pit with glowing venom stinger
      const tailPts = [[0, 12, -20, -0.3], [0, 26, -22, 0.0], [0, 40, -14, 0.55], [0, 48 + L * 0.8, -1, 1.15]];
      for (const [tx, ty, tz, rz] of tailPts) {
        const seg = add(root, GEO.sphere, bodyM, 7.5 + L * 0.15, 6.5, 7.5 + L * 0.15, tx, ty, tz);
        seg.rotation.x = rz;
        add(root, GEO.torus, accentM, 7.2, 7.2, 1.4, tx, ty, tz, false).rotation.x = Math.PI / 2 + rz;
      }
      const sting = add(root, GEO.coneBase, amberGlow, 3.4, 15 + L * 0.5, 3.4, 0, 46 + L * 0.8, 12, false);
      sting.rotation.x = 2.05;
      addAirHalo(root, root, 48 + L * 2, 0xffaa38, 0.42, 44 + L * 0.6);
      addGroundGlow(root, 74 + L * 2.5, 0xff9e2c, 0.34 + L * 0.015);
    }
    root.userData = ud;
    return root;
  }

  /* ---------- Per-level adornments: subtle rank trim Lv 2..10 ---------- */
  const trimMats = [stoneDark, stone, copperM, ironM, gold];
  function adorn(o, level, size) {
    if (level < 2) return;
    const R = size >= 2 ? 31 : 15;
    const tier = level >= 10 ? 4 : level >= 8 ? 3 : level >= 6 ? 2 : level >= 4 ? 1 : 0;
    const tm = trimMats[tier];
    const adornList = [];
    if (level >= 5 && size >= 2) {
      for (const s of [1, -1]) {
        const p = group(o, s * R * 0.78, 0, R * 0.78);
        add(p, GEO.cylBase, level >= 8 ? gold : twigDark, 1, 24 + level, 1);
        const f = add(p, GEO.box, level >= 8 ? red : leafM2, 7.5, 9, 0.6, 3.8, 18 + level, 0, false);
        f.userData.wave = true;
        adornList.push(f);
      }
    }
    if (level >= 9 && size >= 2) {
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * Math.PI * 2;
        add(o, GEO.sphereLo, amberGlow, 2.4, 2.4, 2.4, Math.cos(a) * R, 12, Math.sin(a) * R, false);
      }
    }
    if (level >= 10) {
      const gm = mat(0xffd36a, { rough: 1, emissive: 0xf4b43e, ei: 0.6, opacity: 0.35, unique: true });
      const g = add(o, GEO.disc, gm, R * 1.15, 1, R * 1.15, 0, 0.9, 0, false);
      g.material.depthWrite = false;
      if (!o.userData.mats) o.userData.mats = [];
      o.userData.mats.push(gm);
    }
    if (adornList.length) o.userData.adorn = adornList;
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

  for (const g of Object.values(GEO)) if (g && g.userData) g.userData._shared = true;
  for (const g of Object.values(JG)) if (g && g.userData) g.userData._shared = true;
  for (const t of Object.values(TEX)) if (t && t.userData) t.userData._shared = true;

  return { SKINS, JG, adorn, GEO, mat, attachNightRim, attachWindSway, NIGHT_UNIFORMS, ant, enemy, nest, building, projectile, decorRock, mushroom, acorn, bigLeaf, stick, NEST_R, NEST_HT, TEX, matsShared: { holeM, dirtDark, stone, stoneDark, twig, twigDark, gold, red, resinM, dirt, leafM, leafM2, leafDry, acidGlow, amberGlow, copperM, ironM, obsidianM, crystalM, emeraldGlow } };
})();
