/* ROOTHOLD — Silky-Smooth 60-120fps Clash of Clans-style Leaf Wipe Transition
 * 100% procedural SVG botanical artwork (32+ overlapping leaf, monstera, fern & vine clusters
 * across 2 depth layers with curved midribs, lateral veins, dewdrops & drop shadows)
 * pre-baked ONCE on startup into GPU-composited <canvas> layers animated via translate3d().
 * Zero external assets, zero per-frame SVG filter repaints, zero per-frame layout reads.
 */
(function (global) {
  'use strict';

  const VW = 1920;
  const VH = 1080;
  const BAKE_SCALE = 0.75; // Crisp 2D art with compact GPU texture footprint

  function sharedDefsXml(includeBlurShadow) {
    const blur = includeBlurShadow
      ? `<filter id="lw-sh" x="-14%" y="-14%" width="128%" height="128%"><feDropShadow dx="0" dy="10" stdDeviation="9" flood-color="#020B03" flood-opacity="0.58"/></filter>
         <filter id="lw-sh-crest" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="14" stdDeviation="15" flood-color="#020A03" flood-opacity="0.82"/></filter>`
      : '';
    return `<defs>
      <linearGradient id="lw-g-deep" x1="0%" y1="100%" x2="100%" y2="0%"><stop offset="0%" stop-color="#0E2E12"/><stop offset="48%" stop-color="#1B5E20"/><stop offset="100%" stop-color="#2E7D32"/></linearGradient>
      <linearGradient id="lw-g-emerald" x1="0%" y1="100%" x2="100%" y2="0%"><stop offset="0%" stop-color="#1B5E20"/><stop offset="42%" stop-color="#2E7D32"/><stop offset="82%" stop-color="#4CAF50"/><stop offset="100%" stop-color="#81C784"/></linearGradient>
      <linearGradient id="lw-g-sunlit" x1="5%" y1="95%" x2="95%" y2="5%"><stop offset="0%" stop-color="#2E7D32"/><stop offset="45%" stop-color="#4CAF50"/><stop offset="78%" stop-color="#81C784"/><stop offset="100%" stop-color="#DCE775"/></linearGradient>
      <linearGradient id="lw-g-goldleaf" x1="0%" y1="100%" x2="100%" y2="10%"><stop offset="0%" stop-color="#256A29"/><stop offset="50%" stop-color="#4CAF50"/><stop offset="84%" stop-color="#9CCC65"/><stop offset="100%" stop-color="#FFE082"/></linearGradient>
      <linearGradient id="lw-g-fern" x1="0%" y1="50%" x2="100%" y2="50%"><stop offset="0%" stop-color="#16451A"/><stop offset="55%" stop-color="#2E7D32"/><stop offset="88%" stop-color="#4CAF50"/><stop offset="100%" stop-color="#A5D6A7"/></linearGradient>
      <radialGradient id="lw-g-dew" cx="34%" cy="30%" r="68%"><stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.96"/><stop offset="28%" stop-color="#E8FFF2" stop-opacity="0.72"/><stop offset="70%" stop-color="#A5D6A7" stop-opacity="0.34"/><stop offset="100%" stop-color="#1B5E20" stop-opacity="0.42"/></radialGradient>
      <linearGradient id="lw-gold-rim" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#FFF6C8"/><stop offset="22%" stop-color="#FFD54F"/><stop offset="48%" stop-color="#E09A1E"/><stop offset="72%" stop-color="#8A4E04"/><stop offset="90%" stop-color="#F4B43E"/><stop offset="100%" stop-color="#FFE89E"/></linearGradient>
      <linearGradient id="lw-gold-bevel" x1="15%" y1="0%" x2="85%" y2="100%"><stop offset="0%" stop-color="#FFE999"/><stop offset="35%" stop-color="#F4B43E"/><stop offset="70%" stop-color="#9E5C08"/><stop offset="100%" stop-color="#FFD54F"/></linearGradient>
      <radialGradient id="lw-shield-core" cx="50%" cy="36%" r="66%"><stop offset="0%" stop-color="#266E2E"/><stop offset="52%" stop-color="#14441B"/><stop offset="100%" stop-color="#071E0B"/></radialGradient>
      <linearGradient id="lw-wing-grad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#FFF5C4" stop-opacity="0.9"/><stop offset="45%" stop-color="#F4B43E" stop-opacity="0.55"/><stop offset="100%" stop-color="#9A5A08" stop-opacity="0.25"/></linearGradient>
      <linearGradient id="lw-banner-grad" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#1B5422"/><stop offset="50%" stop-color="#113917"/><stop offset="100%" stop-color="#08200B"/></linearGradient>
      ${blur}
    </defs>`;
  }

  function detailedLeafSvg(opts) {
    const { x = 0, y = 0, len = 340, wid = 175, rot = 0, grad = 'lw-g-emerald', vein = '#B9F6CA', dew = 2, fold = 0.22 } = opts;
    const upper = `M 0,0 C ${(len * 0.24).toFixed(1)},${(-wid * 0.92).toFixed(1)} ${(len * 0.72).toFixed(1)},${(-wid * 0.64).toFixed(1)} ${len.toFixed(1)},${(-wid * 0.04).toFixed(1)}`;
    const lower = `C ${(len * 0.74).toFixed(1)},${(wid * 0.62).toFixed(1)} ${(len * 0.25).toFixed(1)},${(wid * 0.88).toFixed(1)} 0,0 Z`;
    const midY1 = -wid * 0.08;
    const midY2 = wid * 0.04;
    const midD = `M -12,1 Q ${(len * 0.48).toFixed(1)},${midY1.toFixed(1)} ${(len * 0.95).toFixed(1)},${(-wid * 0.035).toFixed(1)}`;

    let veins = '';
    const pairs = 6;
    for (let i = 1; i <= pairs; i++) {
      const t = i / (pairs + 1.15);
      const sx = len * t;
      const sy = 2 * (1 - t) * t * midY1 + t * t * (-wid * 0.035);
      const reach = Math.sin(t * Math.PI) * wid * 0.62;
      const tipX = Math.min(len * 0.92, sx + len * 0.16);
      veins += `<path d="M ${sx.toFixed(1)},${sy.toFixed(1)} Q ${(sx + len * 0.07).toFixed(1)},${(sy - reach * 0.56).toFixed(1)} ${tipX.toFixed(1)},${(sy - reach).toFixed(1)}" fill="none" stroke="${vein}" stroke-width="${(2.2 - t * 0.9).toFixed(2)}" stroke-linecap="round" opacity="0.56"/>`;
      veins += `<path d="M ${sx.toFixed(1)},${sy.toFixed(1)} Q ${(sx + len * 0.07).toFixed(1)},${(sy + reach * 0.56 + midY2).toFixed(1)} ${tipX.toFixed(1)},${(sy + reach).toFixed(1)}" fill="none" stroke="${vein}" stroke-width="${(2.0 - t * 0.9).toFixed(2)}" stroke-linecap="round" opacity="0.42"/>`;
    }

    let dews = '';
    if (dew > 0) {
      const spots = [[len * 0.38, -wid * 0.30, 8.5], [len * 0.62, wid * 0.22, 6.2], [len * 0.54, -wid * 0.18, 4.8]];
      for (let i = 0; i < Math.min(dew, spots.length); i++) {
        const [dx, dy, r] = spots[i];
        dews += `<ellipse cx="${(dx + 1.5).toFixed(1)}" cy="${(dy + 3).toFixed(1)}" rx="${(r * 1.1).toFixed(1)}" ry="${(r * 0.8).toFixed(1)}" fill="#061C09" opacity="0.35"/>`;
        dews += `<ellipse cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" rx="${(r * 1.05).toFixed(1)}" ry="${(r * 0.85).toFixed(1)}" fill="url(#lw-g-dew)" stroke="#C8E6C9" stroke-width="0.9"/>`;
        dews += `<circle cx="${(dx - r * 0.32).toFixed(1)}" cy="${(dy - r * 0.28).toFixed(1)}" r="${(r * 0.26).toFixed(1)}" fill="#FFFFFF" opacity="0.94"/>`;
      }
    }

    return `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${rot.toFixed(1)})">
      <path d="M 0,10 C ${(len * 0.26).toFixed(1)},${(-wid * 0.88).toFixed(1)} ${(len * 0.72).toFixed(1)},${(-wid * 0.62).toFixed(1)} ${len.toFixed(1)},12 C ${(len * 0.72).toFixed(1)},${(wid * 0.64).toFixed(1)} ${(len * 0.26).toFixed(1)},${(wid * 0.86).toFixed(1)} 0,10 Z" fill="#041406" opacity="0.32"/>
      <path d="${upper} ${lower}" fill="url(#${grad})" stroke="#103814" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M 0,0 Q ${(len * 0.48).toFixed(1)},${midY1.toFixed(1)} ${len.toFixed(1)},${(-wid * 0.04).toFixed(1)} ${lower}" fill="#07220B" opacity="${fold}"/>
      <path d="M ${(len * 0.08).toFixed(1)},${(-wid * 0.14).toFixed(1)} C ${(len * 0.30).toFixed(1)},${(-wid * 0.84).toFixed(1)} ${(len * 0.72).toFixed(1)},${(-wid * 0.58).toFixed(1)} ${(len * 0.96).toFixed(1)},${(-wid * 0.06).toFixed(1)}" fill="none" stroke="#E6EE9C" stroke-width="2.6" stroke-linecap="round" opacity="0.38"/>
      <path d="${midD}" fill="none" stroke="#0D3311" stroke-width="6" stroke-linecap="round" opacity="0.35"/>
      <path d="${midD}" fill="none" stroke="${vein}" stroke-width="3.4" stroke-linecap="round" opacity="0.78"/>
      ${veins}${dews}
    </g>`;
  }

  function monsteraSvg(opts) {
    const { x = 0, y = 0, size = 320, rot = 0, grad = 'lw-g-emerald' } = opts;
    const body = 'M 0,0 C 40,-115 110,-150 155,-125 C 145,-88 118,-72 105,-58 C 142,-74 188,-98 228,-62 C 202,-36 168,-26 146,-18 C 194,-18 242,-26 276,4 C 242,30 192,24 146,20 C 170,32 204,46 224,74 C 184,104 138,76 104,58 C 120,76 144,96 150,130 C 102,150 38,112 0,0 Z';
    let ribs = '';
    for (const [x1, y1, x2, y2] of [[72, -3, 134, -108], [122, -2, 206, -56], [76, 3, 132, 112], [128, 4, 204, 64]]) {
      ribs += `<path d="M ${x1},${y1} Q ${(x1 + x2) * 0.5},${(y1 + y2) * 0.42} ${x2},${y2}" fill="none" stroke="#B9F6CA" stroke-width="2.1" stroke-linecap="round" opacity="0.58"/>`;
    }
    return `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${(size / 260).toFixed(3)})">
      <path d="${body}" transform="translate(2,10)" fill="#041406" opacity="0.34"/>
      <path d="${body}" fill="url(#${grad})" stroke="#0F3813" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M -8,0 Q 130,-6 266,4" fill="none" stroke="#A5D6A7" stroke-width="3.5" stroke-linecap="round" opacity="0.75"/>
      ${ribs}
      <circle cx="148" cy="-28" r="6.5" fill="url(#lw-g-dew)"/>
      <circle cx="146" cy="-30" r="1.8" fill="#FFFFFF"/>
    </g>`;
  }

  function fernSvg(opts) {
    const { x = 0, y = 0, len = 360, rot = 0, count = 16, grad = 'lw-g-fern' } = opts;
    const curveY = -len * 0.08;
    let out = '';
    for (let i = 0; i < count; i++) {
      const t = (i + 0.6) / (count + 0.8);
      const px = len * t;
      const py = 2 * (1 - t) * t * curveY;
      const env = Math.sin(Math.pow(t, 0.72) * Math.PI);
      const pLen = 26 + env * 72;
      const pWid = 7 + env * 8;
      for (const side of [-1, 1]) {
        const ang = side * (58 - t * 24) * (Math.PI / 180);
        const tx = px + Math.cos(ang) * pLen;
        const ty = py + Math.sin(ang) * pLen;
        const nx = -Math.sin(ang) * pWid;
        const ny = Math.cos(ang) * pWid;
        out += `<path d="M ${px.toFixed(1)},${py.toFixed(1)} Q ${((px + tx) * 0.5 + nx).toFixed(1)},${((py + ty) * 0.5 + ny).toFixed(1)} ${tx.toFixed(1)},${ty.toFixed(1)} Q ${((px + tx) * 0.5 - nx * 0.6).toFixed(1)},${((py + ty) * 0.5 - ny * 0.6).toFixed(1)} ${px.toFixed(1)},${py.toFixed(1)} Z" fill="url(#${grad})" stroke="#0D3311" stroke-width="1.2"/>`;
        out += `<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${((px + tx) * 0.85).toFixed(1)}" y2="${((py + ty) * 0.85).toFixed(1)}" stroke="#C8E6C9" stroke-width="1" opacity="0.45"/>`;
      }
    }
    out += `<path d="M -8,0 Q ${(len * 0.5).toFixed(1)},${curveY.toFixed(1)} ${(len * 0.98).toFixed(1)},0" fill="none" stroke="#A5D6A7" stroke-width="3.2" stroke-linecap="round" opacity="0.8"/>`;
    return `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${rot.toFixed(1)})">${out}</g>`;
  }

  function vineSvg(x1, y1, cx, cy, x2, y2, leaves = 7) {
    const d = `M ${x1},${y1} Q ${cx},${cy} ${x2},${y2}`;
    let out = `<path d="${d}" fill="none" stroke="#103414" stroke-width="6" stroke-linecap="round"/>`;
    out += `<path d="${d}" fill="none" stroke="#558B2F" stroke-width="3.2" stroke-linecap="round"/>`;
    for (let i = 1; i <= leaves; i++) {
      const t = i / (leaves + 1);
      const u = 1 - t;
      const vx = u * u * x1 + 2 * u * t * cx + t * t * x2;
      const vy = u * u * y1 + 2 * u * t * cy + t * t * y2;
      const side = i % 2 ? 1 : -1;
      out += detailedLeafSvg({
        x: vx, y: vy, len: 52 + (i % 3) * 14, wid: 26 + (i % 2) * 8,
        rot: side * 52 + (Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI),
        grad: i % 2 ? 'lw-g-sunlit' : 'lw-g-goldleaf', dew: 0, fold: 0.16,
      });
    }
    return `<g>${out}</g>`;
  }

  // 14 pre-baked directional foliage sheets (6 Back Canopy + 8 Foreground Hero = 32+ overlapping leaves/ferns/vines)
  function getSheetSpecs() {
    return [
      // === BACK CANOPY DEPTH LAYER ===
      {
        layer: 'back', bx: -240, by: -260, bw: 1360, bh: 1020, dx: -160, dy: -790, rotOut: -9, delay: 0.0,
        body: [
          monsteraSvg({ x: -40, y: -20, size: 610, rot: 36, grad: 'lw-g-deep' }),
          detailedLeafSvg({ x: 80, y: -40, len: 680, wid: 320, rot: 48, grad: 'lw-g-deep', dew: 0 }),
          monsteraSvg({ x: 300, y: -30, size: 480, rot: 74, grad: 'lw-g-deep' }),
          detailedLeafSvg({ x: 640, y: -60, len: 650, wid: 320, rot: 88, grad: 'lw-g-deep', dew: 0 }),
        ].join(''),
      },
      {
        layer: 'back', bx: 780, by: -260, bw: 1380, bh: 1020, dx: 160, dy: -790, rotOut: 9, delay: 0.02,
        body: [
          detailedLeafSvg({ x: 1000, y: -70, len: 680, wid: 340, rot: 92, grad: 'lw-g-deep', dew: 0 }),
          monsteraSvg({ x: 1310, y: -40, size: 470, rot: 108, grad: 'lw-g-deep' }),
          detailedLeafSvg({ x: 1640, y: -40, len: 620, wid: 305, rot: 118, grad: 'lw-g-deep', dew: 0 }),
          monsteraSvg({ x: 1960, y: -20, size: 610, rot: 144, grad: 'lw-g-deep' }),
          detailedLeafSvg({ x: 1840, y: -40, len: 680, wid: 320, rot: 132, grad: 'lw-g-deep', dew: 0 }),
        ].join(''),
      },
      {
        layer: 'back', bx: -240, by: 310, bw: 1360, bh: 1020, dx: -160, dy: 790, rotOut: 9, delay: 0.01,
        body: [
          monsteraSvg({ x: -40, y: 1100, size: 610, rot: -36, grad: 'lw-g-deep' }),
          detailedLeafSvg({ x: 80, y: 1120, len: 680, wid: 320, rot: -48, grad: 'lw-g-deep', dew: 0 }),
          monsteraSvg({ x: 320, y: 1120, size: 480, rot: -70, grad: 'lw-g-deep' }),
          detailedLeafSvg({ x: 660, y: 1140, len: 660, wid: 325, rot: -86, grad: 'lw-g-deep', dew: 0 }),
        ].join(''),
      },
      {
        layer: 'back', bx: 780, by: 310, bw: 1380, bh: 1020, dx: 160, dy: 790, rotOut: -9, delay: 0.03,
        body: [
          detailedLeafSvg({ x: 1010, y: 1150, len: 690, wid: 345, rot: -92, grad: 'lw-g-deep', dew: 0 }),
          monsteraSvg({ x: 1330, y: 1120, size: 470, rot: -110, grad: 'lw-g-deep' }),
          detailedLeafSvg({ x: 1650, y: 1125, len: 620, wid: 305, rot: -120, grad: 'lw-g-deep', dew: 0 }),
          monsteraSvg({ x: 1960, y: 1100, size: 610, rot: -144, grad: 'lw-g-deep' }),
          detailedLeafSvg({ x: 1840, y: 1120, len: 680, wid: 320, rot: -132, grad: 'lw-g-deep', dew: 0 }),
        ].join(''),
      },
      {
        layer: 'back', bx: -260, by: -120, bw: 1380, bh: 1320, dx: -1080, dy: 0, rotOut: -8, delay: 0.0,
        body: [
          detailedLeafSvg({ x: -70, y: 180, len: 920, wid: 380, rot: 14, grad: 'lw-g-deep', dew: 0 }),
          monsteraSvg({ x: -50, y: 460, size: 540, rot: 6, grad: 'lw-g-deep' }),
          detailedLeafSvg({ x: -70, y: 610, len: 960, wid: 400, rot: -4, grad: 'lw-g-deep', dew: 0 }),
          detailedLeafSvg({ x: -50, y: 890, len: 880, wid: 370, rot: -18, grad: 'lw-g-deep', dew: 0 }),
        ].join(''),
      },
      {
        layer: 'back', bx: 800, by: -120, bw: 1380, bh: 1320, dx: 1080, dy: 0, rotOut: 8, delay: 0.02,
        body: [
          detailedLeafSvg({ x: 1990, y: 190, len: 920, wid: 380, rot: 166, grad: 'lw-g-deep', dew: 0 }),
          monsteraSvg({ x: 1970, y: 460, size: 540, rot: 174, grad: 'lw-g-deep' }),
          detailedLeafSvg({ x: 1990, y: 620, len: 960, wid: 400, rot: 184, grad: 'lw-g-deep', dew: 0 }),
          detailedLeafSvg({ x: 1970, y: 900, len: 880, wid: 370, rot: 198, grad: 'lw-g-deep', dew: 0 }),
        ].join(''),
      },

      // === FRONT FOREGROUND HERO LAYER (Vibrant Emerald, Ferns, Dewdrops, Mossy Vines) ===
      {
        layer: 'front', bx: -240, by: -240, bw: 1160, bh: 960, dx: -560, dy: -660, rotOut: -12, delay: 0.04,
        body: [
          monsteraSvg({ x: -30, y: -20, size: 540, rot: 38, grad: 'lw-g-sunlit' }),
          detailedLeafSvg({ x: 130, y: -30, len: 600, wid: 270, rot: 48, grad: 'lw-g-goldleaf', dew: 2 }),
          fernSvg({ x: 340, y: -30, len: 520, rot: 68, count: 18 }),
          detailedLeafSvg({ x: 430, y: -50, len: 560, wid: 270, rot: 78, grad: 'lw-g-emerald', dew: 2 }),
        ].join(''),
      },
      {
        layer: 'front', bx: 380, by: -240, bw: 1160, bh: 940, dx: 0, dy: -840, rotOut: 6, delay: 0.06,
        body: [
          detailedLeafSvg({ x: 760, y: -60, len: 610, wid: 285, rot: 86, grad: 'lw-g-sunlit', dew: 3 }),
          vineSvg(620, -20, 740, 220, 690, 420, 7),
          detailedLeafSvg({ x: 1030, y: -65, len: 620, wid: 295, rot: 95, grad: 'lw-g-goldleaf', dew: 2 }),
          fernSvg({ x: 960, y: -35, len: 560, rot: 90, count: 20 }),
          vineSvg(1280, -20, 1190, 210, 1240, 400, 6),
        ].join(''),
      },
      {
        layer: 'front', bx: 1000, by: -240, bw: 1160, bh: 960, dx: 560, dy: -660, rotOut: 12, delay: 0.05,
        body: [
          detailedLeafSvg({ x: 1350, y: -50, len: 590, wid: 275, rot: 104, grad: 'lw-g-emerald', dew: 2 }),
          fernSvg({ x: 1580, y: -30, len: 510, rot: 112, count: 18 }),
          detailedLeafSvg({ x: 1800, y: -30, len: 590, wid: 270, rot: 130, grad: 'lw-g-sunlit', dew: 2 }),
          monsteraSvg({ x: 1950, y: -20, size: 540, rot: 142, grad: 'lw-g-goldleaf' }),
        ].join(''),
      },
      {
        layer: 'front', bx: -240, by: 360, bw: 1160, bh: 960, dx: -560, dy: 660, rotOut: 12, delay: 0.04,
        body: [
          monsteraSvg({ x: -30, y: 1100, size: 540, rot: -38, grad: 'lw-g-emerald' }),
          detailedLeafSvg({ x: 130, y: 1110, len: 590, wid: 270, rot: -48, grad: 'lw-g-sunlit', dew: 2 }),
          fernSvg({ x: 320, y: 1110, len: 520, rot: -66, count: 18 }),
          detailedLeafSvg({ x: 430, y: 1130, len: 560, wid: 270, rot: -76, grad: 'lw-g-goldleaf', dew: 2 }),
        ].join(''),
      },
      {
        layer: 'front', bx: 380, by: 380, bw: 1160, bh: 940, dx: 0, dy: 840, rotOut: -6, delay: 0.07,
        body: [
          detailedLeafSvg({ x: 760, y: 1140, len: 620, wid: 290, rot: -84, grad: 'lw-g-emerald', dew: 3 }),
          detailedLeafSvg({ x: 1020, y: 1145, len: 630, wid: 300, rot: -92, grad: 'lw-g-goldleaf', dew: 2 }),
          fernSvg({ x: 980, y: 1110, len: 550, rot: -90, count: 20 }),
          detailedLeafSvg({ x: 1310, y: 1135, len: 590, wid: 280, rot: -102, grad: 'lw-g-sunlit', dew: 2 }),
        ].join(''),
      },
      {
        layer: 'front', bx: 1000, by: 360, bw: 1160, bh: 960, dx: 560, dy: 660, rotOut: -12, delay: 0.05,
        body: [
          fernSvg({ x: 1580, y: 1110, len: 510, rot: -114, count: 18 }),
          detailedLeafSvg({ x: 1790, y: 1110, len: 600, wid: 270, rot: -132, grad: 'lw-g-goldleaf', dew: 2 }),
          monsteraSvg({ x: 1950, y: 1100, size: 540, rot: -142, grad: 'lw-g-sunlit' }),
        ].join(''),
      },
      {
        layer: 'front', bx: -240, by: -60, bw: 1300, bh: 1200, dx: -1100, dy: 0, rotOut: -9, delay: 0.05,
        body: [
          detailedLeafSvg({ x: -60, y: 270, len: 880, wid: 350, rot: 12, grad: 'lw-g-emerald', dew: 3 }),
          fernSvg({ x: -40, y: 390, len: 740, rot: 6, count: 20 }),
          detailedLeafSvg({ x: -70, y: 540, len: 950, wid: 375, rot: 1, grad: 'lw-g-goldleaf', dew: 3 }),
          monsteraSvg({ x: -30, y: 630, size: 490, rot: -12, grad: 'lw-g-sunlit' }),
          detailedLeafSvg({ x: -60, y: 810, len: 870, wid: 340, rot: -14, grad: 'lw-g-sunlit', dew: 2 }),
          fernSvg({ x: -30, y: 720, len: 700, rot: -8, count: 18 }),
        ].join(''),
      },
      {
        layer: 'front', bx: 860, by: -60, bw: 1300, bh: 1200, dx: 1100, dy: 0, rotOut: 9, delay: 0.05,
        body: [
          detailedLeafSvg({ x: 1980, y: 270, len: 880, wid: 350, rot: 168, grad: 'lw-g-emerald', dew: 3 }),
          fernSvg({ x: 1960, y: 390, len: 740, rot: 174, count: 20 }),
          detailedLeafSvg({ x: 1990, y: 540, len: 950, wid: 375, rot: 179, grad: 'lw-g-goldleaf', dew: 3 }),
          monsteraSvg({ x: 1950, y: 630, size: 490, rot: 192, grad: 'lw-g-sunlit' }),
          detailedLeafSvg({ x: 1980, y: 810, len: 870, wid: 340, rot: 194, grad: 'lw-g-sunlit', dew: 2 }),
          fernSvg({ x: 1950, y: 720, len: 700, rot: 188, count: 18 }),
        ].join(''),
      },
    ];
  }

  function buildCrestSvgString() {
    let wings = '';
    for (const s of [-1, 1]) {
      wings += `<g transform="translate(320,162) scale(${s},1)">
        <path d="M 36,-18 C 110,-96 225,-106 276,-54 C 288,-16 232,32 138,34 C 92,34 54,18 36,-18 Z" fill="url(#lw-wing-grad)" stroke="#F4B43E" stroke-width="2.4"/>
        <path d="M 42,6 C 112,-14 196,-10 232,28 C 228,60 174,80 106,62 C 74,52 52,32 42,6 Z" fill="url(#lw-wing-grad)" stroke="#E09A1E" stroke-width="2" opacity="0.88"/>
        <path d="M 48,-14 Q 145,-58 250,-44" fill="none" stroke="#FFF2B2" stroke-width="1.6" opacity="0.72"/>
        <path d="M 54,-4 Q 152,-18 228,18" fill="none" stroke="#FFF2B2" stroke-width="1.6" opacity="0.72"/>
        <path d="M 50,12 Q 130,36 196,46" fill="none" stroke="#FFF2B2" stroke-width="1.6" opacity="0.72"/>
        <path d="M 54,74 C 102,94 152,82 184,48 C 146,44 106,54 54,74 Z" fill="url(#lw-g-sunlit)" stroke="#F4B43E" stroke-width="2.2"/>
        <path d="M 58,72 Q 118,74 176,50" fill="none" stroke="#FFF2B2" stroke-width="1.8" opacity="0.75"/>
      </g>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
      ${sharedDefsXml(true)}
      <g filter="url(#lw-sh-crest)">
        ${wings}
        <path d="M 320,44 C 378,56 416,58 430,66 C 434,154 414,228 320,274 C 226,228 206,154 210,66 C 224,58 262,56 320,44 Z" fill="url(#lw-gold-rim)" stroke="#5C3202" stroke-width="3"/>
        <path d="M 320,58 C 370,69 402,71 414,78 C 417,154 399,216 320,257 C 241,216 223,154 226,78 C 238,71 270,69 320,58 Z" fill="url(#lw-shield-core)" stroke="url(#lw-gold-bevel)" stroke-width="4"/>
        <path d="M 320,86 C 344,104 352,130 340,152 C 332,164 308,164 300,152 C 288,130 296,104 320,86 Z" fill="url(#lw-gold-bevel)" stroke="#5C3202" stroke-width="2"/>
        <path d="M 294,106 Q 320,90 346,106 L 340,120 Q 320,109 300,120 Z" fill="#7E4704" stroke="#FFD54F" stroke-width="1.8"/>
        <path d="M 296,50 C 282,28 290,14 308,22 C 314,32 316,42 320,46 C 324,42 326,32 332,22 C 350,14 358,28 344,50 Z" fill="url(#lw-gold-rim)" stroke="#5C3202" stroke-width="2.4"/>
        <circle cx="320" cy="44" r="9" fill="#FFE082" stroke="#7A4404" stroke-width="2.5"/>
        <path d="M 54,192 L 122,188 L 106,216 L 124,244 L 54,238 C 72,218 72,212 54,192 Z M 586,192 L 518,188 L 534,216 L 516,244 L 586,238 C 568,218 568,212 586,192 Z" fill="url(#lw-gold-bevel)" stroke="#5C3202" stroke-width="2.5"/>
        <path d="M 98,176 C 218,162 422,162 542,176 L 530,248 C 414,236 226,236 110,248 Z" fill="url(#lw-banner-grad)" stroke="url(#lw-gold-rim)" stroke-width="4.5" stroke-linejoin="round"/>
        <circle cx="118" cy="190" r="4.5" fill="#FFD54F" stroke="#6E3E02" stroke-width="1.5"/>
        <circle cx="522" cy="190" r="4.5" fill="#FFD54F" stroke="#6E3E02" stroke-width="1.5"/>
        <circle cx="124" cy="232" r="4.5" fill="#FFD54F" stroke="#6E3E02" stroke-width="1.5"/>
        <circle cx="516" cy="232" r="4.5" fill="#FFD54F" stroke="#6E3E02" stroke-width="1.5"/>
      </g>
    </svg>`;
  }

  function bakeSvgToCanvas(svgStr, canvasEl, targetW, targetH) {
    canvasEl.width = targetW;
    canvasEl.height = targetH;
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const ctx = canvasEl.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);
        }
        resolve();
      };
      img.onerror = () => resolve();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
    });
  }

  function makeGlowSprite(rgb) {
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 48;
    const gctx = c.getContext('2d');
    const g = gctx.createRadialGradient(24, 24, 0, 24, 24, 24);
    g.addColorStop(0, 'rgba(255,252,220,0.96)');
    g.addColorStop(0.28, `rgba(${rgb},0.56)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    gctx.fillStyle = g;
    gctx.fillRect(0, 0, 48, 48);
    return c;
  }

  function easeOutQuart(t) { return 1 - Math.pow(1 - t, 4); }
  function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  const LeafTransitionController = {
    _mounted: false,
    _busy: false,
    _covered: false,
    _bakePromise: null,
    _root: null,
    _stage: null,
    _seal: null,
    _layers: [],
    _crestWrap: null,
    _titleEl: null,
    _subEl: null,
    _canvas: null,
    _ctx: null,
    _cw: 1280,
    _ch: 720,
    _particles: [],
    _sprites: null,
    _raf: 0,
    _pTime: 0,

    ensureMounted() {
      if (this._mounted) return;
      this._mounted = true;

      const root = document.createElement('div');
      root.id = 'leaf-wipe-overlay';
      root.className = 'lw-overlay';
      root.setAttribute('aria-hidden', 'true');

      const seal = document.createElement('div');
      seal.className = 'lw-seal-bg';
      root.appendChild(seal);
      this._seal = seal;

      // Virtual 1920x1080 cover stage holding pre-baked GPU <canvas> foliage layers
      const stage = document.createElement('div');
      stage.className = 'lw-stage';
      root.appendChild(stage);
      this._stage = stage;

      const defsHead = sharedDefsXml(true);
      const specs = getSheetSpecs();
      const bakes = [];
      this._layers = [];

      for (const sp of specs) {
        const cv = document.createElement('canvas');
        cv.className = `lw-layer lw-${sp.layer}`;
        cv.style.left = `${sp.bx}px`;
        cv.style.top = `${sp.by}px`;
        cv.style.width = `${sp.bw}px`;
        cv.style.height = `${sp.bh}px`;
        stage.appendChild(cv);

        const cw = Math.max(1, Math.round(sp.bw * BAKE_SCALE));
        const ch = Math.max(1, Math.round(sp.bh * BAKE_SCALE));
        const svgStr = `<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="${ch}" viewBox="${sp.bx} ${sp.by} ${sp.bw} ${sp.bh}">${defsHead}<g filter="url(#lw-sh)">${sp.body}</g></svg>`;
        bakes.push(bakeSvgToCanvas(svgStr, cv, cw, ch));

        this._layers.push({ el: cv, dx: sp.dx, dy: sp.dy, rotOut: sp.rotOut, delay: sp.delay });
      }

      // Zero-allocation firefly & pollen particle canvas
      const pcv = document.createElement('canvas');
      pcv.className = 'lw-particles';
      root.appendChild(pcv);
      this._canvas = pcv;
      this._ctx = pcv.getContext('2d');
      this._sprites = {
        gold: makeGlowSprite('255,222,110'),
        green: makeGlowSprite('168,255,140'),
      };

      // Pre-baked ornate shield crest canvas + crisp HTML typography banner
      const crestWrap = document.createElement('div');
      crestWrap.className = 'lw-crest-wrap';
      const crestCanvas = document.createElement('canvas');
      crestCanvas.className = 'lw-crest-svg';
      bakes.push(bakeSvgToCanvas(buildCrestSvgString(), crestCanvas, 640, 360));
      crestWrap.appendChild(crestCanvas);

      const textBox = document.createElement('div');
      textBox.className = 'lw-crest-text';
      const titleEl = document.createElement('div');
      titleEl.className = 'lw-crest-title';
      titleEl.textContent = 'DEFEND THE KINGDOM!';
      const subEl = document.createElement('div');
      subEl.className = 'lw-crest-sub';
      subEl.textContent = 'ROOTHOLD';
      textBox.appendChild(titleEl);
      textBox.appendChild(subEl);
      crestWrap.appendChild(textBox);

      root.appendChild(crestWrap);
      this._crestWrap = crestWrap;
      this._titleEl = titleEl;
      this._subEl = subEl;

      const host = document.getElementById('stage') || document.body;
      host.appendChild(root);
      this._root = root;

      this._bakePromise = Promise.all(bakes);

      this._initParticles();
      this._syncLayout();
      global.addEventListener('resize', () => {
        if (this._busy || this._root.classList.contains('active')) this._syncLayout();
      }, { passive: true });
      this._setProgress(0, false);
    },

    warmUp() {
      this.ensureMounted();
      return this._bakePromise;
    },

    _initParticles() {
      this._particles = [];
      for (let i = 0; i < 32; i++) {
        this._particles.push({
          x: Math.random(),
          y: Math.random(),
          vx: (Math.random() - 0.5) * 0.045,
          vy: -(0.025 + Math.random() * 0.055),
          r: 10 + Math.random() * 14,
          ph: Math.random() * Math.PI * 2,
          sp: 1.8 + Math.random() * 2.8,
          gold: Math.random() < 0.72,
        });
      }
    },

    _syncLayout() {
      if (!this._root || !this._stage || !this._canvas) return;
      const rw = this._root.clientWidth || global.innerWidth || 1280;
      const rh = this._root.clientHeight || global.innerHeight || 720;
      const coverScale = Math.max(rw / VW, rh / VH);
      this._stage.style.transform = `translate3d(-50%, -50%, 0) scale(${coverScale.toFixed(4)})`;

      const cw = Math.max(1, Math.round(rw));
      const ch = Math.max(1, Math.round(rh));
      if (this._canvas.width !== cw || this._canvas.height !== ch) {
        this._canvas.width = cw;
        this._canvas.height = ch;
      }
      this._cw = cw;
      this._ch = ch;
    },

    _renderParticles(dt, alphaScale) {
      const ctx = this._ctx;
      if (!ctx || !this._sprites) return;
      const cw = this._cw;
      const ch = this._ch;
      ctx.clearRect(0, 0, cw, ch);
      if (alphaScale <= 0.01) return;

      this._pTime += dt;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const scale = Math.max(0.75, cw / 1280);
      for (let i = 0; i < this._particles.length; i++) {
        const p = this._particles[i];
        p.x += (p.vx + Math.sin(this._pTime * 1.4 + p.ph) * 0.018) * dt;
        p.y += p.vy * dt;
        if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
        if (p.x < -0.05) p.x = 1.05;
        if (p.x > 1.05) p.x = -0.05;

        const pulse = 0.55 + 0.45 * Math.sin(this._pTime * p.sp + p.ph);
        ctx.globalAlpha = pulse * alphaScale;
        const size = p.r * scale * (1.2 + pulse * 0.35);
        const half = size * 0.5;
        const spr = p.gold ? this._sprites.gold : this._sprites.green;
        ctx.drawImage(spr, p.x * cw - half, p.y * ch - half, size, size);
      }
      ctx.restore();
    },

    _setProgress(progress, opening = false) {
      const p = Math.max(0, Math.min(1, progress));
      for (let i = 0; i < this._layers.length; i++) {
        const c = this._layers[i];
        const span = 1 - c.delay;
        const local = Math.max(0, Math.min(1, (p - c.delay) / Math.max(0.05, span)));
        const eased = opening ? easeInOutCubic(local) : easeOutQuart(local);
        const inv = 1 - eased;
        const tx = c.dx * inv;
        const ty = c.dy * inv;
        const sway = opening
          ? c.rotOut * inv + Math.sin(inv * Math.PI) * (i % 2 ? 3.5 : -3.5)
          : c.rotOut * inv * 0.8 + Math.sin(local * Math.PI) * (i % 2 ? -2.2 : 2.2);
        const sc = 1 + inv * 0.06;
        c.el.style.transform = `translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,0) rotate(${sway.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
      }

      const sealOp = p <= 0.56 ? 0 : Math.min(1, (p - 0.56) / 0.28);
      this._seal.style.opacity = sealOp.toFixed(3);

      const crestK = p <= 0.40 ? 0 : Math.min(1, (p - 0.40) / 0.44);
      const crestEase = easeOutQuart(crestK);
      const crestScale = 0.72 + crestEase * 0.28 + (crestK > 0.7 && crestK < 1 ? Math.sin((crestK - 0.7) / 0.3 * Math.PI) * 0.04 : 0);
      this._crestWrap.style.opacity = crestEase.toFixed(3);
      this._crestWrap.style.transform = `translate3d(0, ${((1 - crestEase) * 16).toFixed(1)}px, 0) scale(${crestScale.toFixed(4)})`;
    },

    isBusy() { return this._busy; },
    isCovered() { return this._covered; },

    play(opts = {}) {
      this.ensureMounted();
      if (this._busy) return false;
      this._busy = true;
      this._covered = false;

      const mode = opts.mode === 'toBuild' ? 'toBuild' : 'toDefense';
      const title = opts.title || (mode === 'toDefense' ? 'DEFEND THE KINGDOM!' : 'REBUILDING KINGDOM...');
      const subtitle = opts.subtitle || (mode === 'toDefense' ? 'Hold the Burrow Borders' : 'Returning to Base');
      const closeMs = opts.closeMs ?? 550;
      const holdMs = opts.holdMs ?? 400;
      const openMs = opts.openMs ?? 550;

      const reduced = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
      const cMs = reduced ? 180 : closeMs;
      const hMs = reduced ? 200 : holdMs;
      const oMs = reduced ? 180 : openMs;

      this._titleEl.textContent = title;
      this._subEl.textContent = subtitle;
      this._root.dataset.mode = mode;

      const beginAnimation = () => {
        this._root.classList.add('active');
        this._root.setAttribute('aria-hidden', 'false');
        this._syncLayout();
        this._setProgress(0, false);

        if (typeof opts.onStart === 'function') opts.onStart(mode);

        let phase = 'close';
        let phaseT0 = performance.now();
        let lastNow = phaseT0;
        let swapped = false;

        const finish = () => {
          cancelAnimationFrame(this._raf);
          this._raf = 0;
          this._covered = false;
          this._setProgress(0, true);
          this._renderParticles(0, 0);
          this._root.classList.remove('active');
          this._root.setAttribute('aria-hidden', 'true');
          this._busy = false;
          if (typeof opts.onComplete === 'function') opts.onComplete(mode);
        };

        const step = (now) => {
          const dt = Math.min(0.034, Math.max(0.001, (now - lastNow) / 1000));
          lastNow = now;
          const elapsed = now - phaseT0;

          if (phase === 'close') {
            const t = Math.min(1, elapsed / cMs);
            this._setProgress(t, false);
            this._renderParticles(dt, Math.min(1, t * 1.4));
            if (t >= 1) {
              this._setProgress(1, false);
              this._covered = true;
              if (!swapped) {
                swapped = true;
                if (typeof opts.onCovered === 'function') {
                  try { opts.onCovered(mode); } catch (e) { console.error(e); }
                }
              }
              // Reset hold timer AFTER synchronous onCovered work finishes so WebGL swap doesn't clip hold/open frames
              phase = 'hold';
              const afterNow = performance.now();
              phaseT0 = afterNow;
              lastNow = afterNow;
            }
          } else if (phase === 'hold') {
            const t = Math.min(1, elapsed / hMs);
            const breath = 1 + Math.sin(t * Math.PI) * 0.025;
            this._crestWrap.style.transform = `translate3d(0, 0, 0) scale(${breath.toFixed(4)})`;
            this._renderParticles(dt, 1);
            if (t >= 1) {
              this._covered = false;
              phase = 'open';
              phaseT0 = now;
            }
          } else if (phase === 'open') {
            const t = Math.min(1, elapsed / oMs);
            const prog = 1 - t;
            this._setProgress(prog, true);
            this._renderParticles(dt, Math.max(0, prog * 1.15));
            if (t >= 1) {
              finish();
              return;
            }
          }

          this._raf = requestAnimationFrame(step);
        };

        this._raf = requestAnimationFrame(step);
      };

      if (this._bakePromise) {
        this._bakePromise.then(beginAnimation);
      } else {
        beginAnimation();
      }
      return true;
    },
  };

  function sharedNightDefsXml(includeBlurShadow) {
    const blur = includeBlurShadow
      ? `<filter id="lw-sh-n" x="-16%" y="-16%" width="132%" height="132%"><feDropShadow dx="0" dy="8" stdDeviation="8" flood-color="#020B12" flood-opacity="0.65"/></filter>`
      : '';
    return `<defs>
      <linearGradient id="lw-n-deep" x1="0%" y1="100%" x2="100%" y2="0%"><stop offset="0%" stop-color="#06161C"/><stop offset="48%" stop-color="#0D3236"/><stop offset="100%" stop-color="#17524C"/></linearGradient>
      <linearGradient id="lw-n-emerald" x1="0%" y1="100%" x2="100%" y2="0%"><stop offset="0%" stop-color="#0B292E"/><stop offset="45%" stop-color="#124744"/><stop offset="82%" stop-color="#1F6F65"/><stop offset="100%" stop-color="#5FEAD8"/></linearGradient>
      <linearGradient id="lw-n-sunlit" x1="5%" y1="95%" x2="95%" y2="5%"><stop offset="0%" stop-color="#0F3A3D"/><stop offset="48%" stop-color="#1C635B"/><stop offset="82%" stop-color="#48B8AA"/><stop offset="100%" stop-color="#9BFFF0"/></linearGradient>
      <linearGradient id="lw-n-goldleaf" x1="0%" y1="100%" x2="100%" y2="10%"><stop offset="0%" stop-color="#10383C"/><stop offset="50%" stop-color="#1E6862"/><stop offset="84%" stop-color="#4CD4C0"/><stop offset="100%" stop-color="#B8FFF4"/></linearGradient>
      <linearGradient id="lw-n-fern" x1="0%" y1="50%" x2="100%" y2="50%"><stop offset="0%" stop-color="#082026"/><stop offset="55%" stop-color="#144947"/><stop offset="88%" stop-color="#277D72"/><stop offset="100%" stop-color="#76F2E3"/></linearGradient>
      <radialGradient id="lw-g-dew" cx="34%" cy="30%" r="68%"><stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.96"/><stop offset="28%" stop-color="#C8FFF8" stop-opacity="0.72"/><stop offset="70%" stop-color="#6FF7EA" stop-opacity="0.34"/><stop offset="100%" stop-color="#0A282D" stop-opacity="0.45"/></radialGradient>
      ${blur}
    </defs>`;
  }

  // Transform day botanical SVG snippet to Starlight Fairy Night moonlit-teal/cyan palette
  function toNightBotanical(svgMarkup) {
    return svgMarkup
      .replace(/lw-g-deep/g, 'lw-n-deep')
      .replace(/lw-g-emerald/g, 'lw-n-emerald')
      .replace(/lw-g-sunlit/g, 'lw-n-sunlit')
      .replace(/lw-g-goldleaf/g, 'lw-n-goldleaf')
      .replace(/lw-g-fern/g, 'lw-n-fern')
      .replace(/#B9F6CA/g, '#76F2E3')
      .replace(/#E6EE9C/g, '#8FFDF0')
      .replace(/#A5D6A7/g, '#6EE8DA')
      .replace(/#C8E6C9/g, '#8CF5EA')
      .replace(/#558B2F/g, '#1E645C')
      .replace(/#103814/g, '#082026')
      .replace(/#0F3813/g, '#082026')
      .replace(/#0D3311/g, '#071B20');
  }

  /* --------------------------------------------------------------------------
   * ANIMATED BORDER LEAVES CONTROLLER (Wind Sway + Starlight Night Blending)
   * Renders 14 overlapping procedural SVG-baked foliage & fern clusters along
   * outer perimeter edges with stem-anchored wind sway, leaving center playable
   * area, Nest, walls, paths & HUD completely clear.
   * -------------------------------------------------------------------------- */
  function getBorderSpecs() {
    return [
      // Top-left corner cluster (tucked high out of top-left coins/nest HUD)
      { x: -34, y: -36, w: 300, h: 250, ox: '12%', oy: '12%', phase: 0.2, speed: 1.05, amp: 2.3, layer: 'back',
        body: [monsteraSvg({ x: 6, y: 12, size: 205, rot: 36, grad: 'lw-g-deep' }), detailedLeafSvg({ x: 32, y: 20, len: 210, wid: 92, rot: 56, grad: 'lw-g-emerald', dew: 1 }), fernSvg({ x: 18, y: 34, len: 225, rot: 20, count: 14 })].join('') },
      // Top-right corner cluster
      { x: 1654, y: -36, w: 300, h: 250, ox: '88%', oy: '12%', phase: 1.4, speed: 1.12, amp: 2.4, layer: 'back',
        body: [monsteraSvg({ x: 294, y: 12, size: 205, rot: 144, grad: 'lw-g-deep' }), detailedLeafSvg({ x: 268, y: 20, len: 210, wid: 92, rot: 124, grad: 'lw-g-sunlit', dew: 1 }), fernSvg({ x: 282, y: 34, len: 225, rot: 160, count: 14 })].join('') },
      // Bottom-left corner cluster
      { x: -36, y: 830, w: 320, h: 280, ox: '12%', oy: '88%', phase: 2.1, speed: 0.96, amp: 2.5, layer: 'front',
        body: [monsteraSvg({ x: 10, y: 268, size: 225, rot: -34, grad: 'lw-g-emerald' }), detailedLeafSvg({ x: 28, y: 258, len: 235, wid: 102, rot: -52, grad: 'lw-g-goldleaf', dew: 2 }), fernSvg({ x: 16, y: 242, len: 245, rot: -16, count: 15 })].join('') },
      // Bottom-right corner cluster
      { x: 1636, y: 830, w: 320, h: 280, ox: '88%', oy: '88%', phase: 3.3, speed: 1.02, amp: 2.4, layer: 'front',
        body: [monsteraSvg({ x: 310, y: 268, size: 225, rot: -146, grad: 'lw-g-sunlit' }), detailedLeafSvg({ x: 292, y: 258, len: 235, wid: 102, rot: -128, grad: 'lw-g-emerald', dew: 2 }), fernSvg({ x: 304, y: 242, len: 245, rot: -164, count: 15 })].join('') },

      // Left edge upper, mid, lower clusters (stay tight against left margin)
      { x: -38, y: 150, w: 210, h: 250, ox: '8%', oy: '48%', phase: 0.9, speed: 1.24, amp: 2.8, layer: 'front',
        body: [detailedLeafSvg({ x: 8, y: 120, len: 165, wid: 74, rot: 14, grad: 'lw-g-sunlit', dew: 1 }), fernSvg({ x: 6, y: 138, len: 175, rot: -14, count: 13 }), detailedLeafSvg({ x: 12, y: 156, len: 140, wid: 62, rot: 36, grad: 'lw-g-emerald', dew: 0 })].join('') },
      { x: -42, y: 390, w: 220, h: 290, ox: '8%', oy: '50%', phase: 2.7, speed: 1.15, amp: 2.7, layer: 'back',
        body: [monsteraSvg({ x: 14, y: 145, size: 175, rot: 4, grad: 'lw-g-deep' }), detailedLeafSvg({ x: 10, y: 132, len: 175, wid: 78, rot: -16, grad: 'lw-g-emerald', dew: 2 }), fernSvg({ x: 12, y: 165, len: 185, rot: 18, count: 14 })].join('') },
      { x: -38, y: 635, w: 210, h: 250, ox: '8%', oy: '54%', phase: 4.1, speed: 1.28, amp: 2.9, layer: 'front',
        body: [detailedLeafSvg({ x: 8, y: 125, len: 165, wid: 72, rot: -12, grad: 'lw-g-goldleaf', dew: 1 }), fernSvg({ x: 6, y: 112, len: 175, rot: 16, count: 13 })].join('') },

      // Right edge upper, mid, lower clusters
      { x: 1748, y: 150, w: 210, h: 250, ox: '92%', oy: '48%', phase: 1.7, speed: 1.21, amp: 2.8, layer: 'front',
        body: [detailedLeafSvg({ x: 202, y: 120, len: 165, wid: 74, rot: 166, grad: 'lw-g-emerald', dew: 1 }), fernSvg({ x: 204, y: 138, len: 175, rot: 194, count: 13 }), detailedLeafSvg({ x: 198, y: 156, len: 140, wid: 62, rot: 144, grad: 'lw-g-sunlit', dew: 0 })].join('') },
      { x: 1742, y: 390, w: 220, h: 290, ox: '92%', oy: '50%', phase: 3.8, speed: 1.14, amp: 2.7, layer: 'back',
        body: [monsteraSvg({ x: 206, y: 145, size: 175, rot: 176, grad: 'lw-g-deep' }), detailedLeafSvg({ x: 210, y: 132, len: 175, wid: 78, rot: 196, grad: 'lw-g-goldleaf', dew: 2 }), fernSvg({ x: 208, y: 165, len: 185, rot: 162, count: 14 })].join('') },
      { x: 1748, y: 635, w: 210, h: 250, ox: '92%', oy: '54%', phase: 5.0, speed: 1.26, amp: 2.9, layer: 'front',
        body: [detailedLeafSvg({ x: 202, y: 125, len: 165, wid: 72, rot: 192, grad: 'lw-g-sunlit', dew: 1 }), fernSvg({ x: 204, y: 112, len: 175, rot: 164, count: 13 })].join('') },

      // Slim upper & lower rim sprigs (tucked right near frame borders so HUD stays clear)
      { x: 420, y: -42, w: 270, h: 125, ox: '50%', oy: '8%', phase: 2.4, speed: 1.35, amp: 2.2, layer: 'back',
        body: [detailedLeafSvg({ x: 118, y: 12, len: 125, wid: 54, rot: 68, grad: 'lw-g-deep', dew: 0 }), fernSvg({ x: 144, y: 10, len: 130, rot: 112, count: 11 })].join('') },
      { x: 1230, y: -42, w: 270, h: 125, ox: '50%', oy: '8%', phase: 4.5, speed: 1.31, amp: 2.2, layer: 'back',
        body: [detailedLeafSvg({ x: 152, y: 12, len: 125, wid: 54, rot: 112, grad: 'lw-g-deep', dew: 0 }), fernSvg({ x: 126, y: 10, len: 130, rot: 68, count: 11 })].join('') },
      { x: 420, y: 998, w: 280, h: 126, ox: '50%', oy: '92%', phase: 1.1, speed: 1.18, amp: 2.4, layer: 'front',
        body: [detailedLeafSvg({ x: 125, y: 114, len: 130, wid: 56, rot: -70, grad: 'lw-g-emerald', dew: 1 }), fernSvg({ x: 155, y: 116, len: 136, rot: -112, count: 12 })].join('') },
      { x: 1220, y: 998, w: 280, h: 126, ox: '50%', oy: '92%', phase: 5.4, speed: 1.22, amp: 2.4, layer: 'front',
        body: [detailedLeafSvg({ x: 155, y: 114, len: 130, wid: 56, rot: -110, grad: 'lw-g-sunlit', dew: 1 }), fernSvg({ x: 125, y: 116, len: 136, rot: -68, count: 12 })].join('') },
    ];
  }

  const BorderLeavesController = {
    _mounted: false,
    _root: null,
    _stage: null,
    _clusters: [],
    _visible: false,
    _nightK: -1,
    _wind: 1,
    _time: 0,

    ensureMounted() {
      if (this._mounted) return;
      this._mounted = true;

      const root = document.createElement('div');
      root.id = 'border-leaves-layer';
      root.className = 'bl-overlay hidden';
      root.setAttribute('aria-hidden', 'true');

      const stage = document.createElement('div');
      stage.className = 'bl-stage';
      root.appendChild(stage);
      this._stage = stage;

      const dayDefs = sharedDefsXml(true);
      const nightDefs = sharedNightDefsXml(true);
      const specs = getBorderSpecs();
      this._clusters = [];

      for (const sp of specs) {
        const wrap = document.createElement('div');
        wrap.className = `bl-cluster bl-${sp.layer}`;
        wrap.style.left = `${sp.x}px`;
        wrap.style.top = `${sp.y}px`;
        wrap.style.width = `${sp.w}px`;
        wrap.style.height = `${sp.h}px`;
        wrap.style.transformOrigin = `${sp.ox} ${sp.oy}`;

        const cw = Math.max(1, Math.round(sp.w * 0.85));
        const ch = Math.max(1, Math.round(sp.h * 0.85));

        const cvDay = document.createElement('canvas');
        cvDay.className = 'bl-cv bl-day';
        const daySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="${ch}" viewBox="0 0 ${sp.w} ${sp.h}">${dayDefs}<g filter="url(#lw-sh)">${sp.body}</g></svg>`;
        bakeSvgToCanvas(daySvg, cvDay, cw, ch);

        const cvNight = document.createElement('canvas');
        cvNight.className = 'bl-cv bl-night';
        cvNight.style.opacity = '0';
        const nightBody = toNightBotanical(sp.body);
        const nightSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="${ch}" viewBox="0 0 ${sp.w} ${sp.h}">${nightDefs}<g filter="url(#lw-sh-n)">${nightBody}</g></svg>`;
        bakeSvgToCanvas(nightSvg, cvNight, cw, ch);

        wrap.appendChild(cvDay);
        wrap.appendChild(cvNight);
        stage.appendChild(wrap);

        this._clusters.push({
          el: wrap,
          nightEl: cvNight,
          phase: sp.phase,
          speed: sp.speed,
          amp: sp.amp,
        });
      }

      const host = document.getElementById('stage') || document.body;
      host.appendChild(root);
      this._root = root;
      this._syncLayout();
      global.addEventListener('resize', () => this._syncLayout(), { passive: true });
    },

    _syncLayout() {
      if (!this._root || !this._stage) return;
      const rw = this._root.clientWidth || global.innerWidth || 1280;
      const rh = this._root.clientHeight || global.innerHeight || 720;
      const sx = rw / VW;
      const sy = rh / VH;
      this._stage.style.transform = `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    },

    setVisible(vis) {
      this.ensureMounted();
      const v = !!vis;
      if (this._visible === v) return;
      this._visible = v;
      this._root.classList.toggle('hidden', !v);
      if (v) this._syncLayout();
    },

    setNightMix(k) {
      if (!this._mounted) return;
      const nk = Math.max(0, Math.min(1, k || 0));
      if (Math.abs(nk - this._nightK) < 0.004) return;
      this._nightK = nk;
      const op = nk.toFixed(3);
      for (let i = 0; i < this._clusters.length; i++) {
        this._clusters[i].nightEl.style.opacity = op;
      }
    },

    update(dt, opts) {
      if (!this._mounted || !this._visible) return;
      if (opts) {
        if (typeof opts.nightK === 'number') this.setNightMix(opts.nightK);
        if (typeof opts.wind === 'number') this._wind += (opts.wind - this._wind) * Math.min(1, dt * 3);
      }
      this._time += dt;
      const t = this._time;
      const windAmp = this._wind;
      const windRate = 1 + (windAmp - 1) * 0.45;
      for (let i = 0; i < this._clusters.length; i++) {
        const c = this._clusters[i];
        const ang = Math.sin(t * c.speed * windRate + c.phase) * c.amp * windAmp
          + Math.sin(t * c.speed * 1.9 + c.phase * 1.7) * (c.amp * 0.25) * windAmp;
        c.el.style.transform = `rotate3d(0,0,1,${ang.toFixed(2)}deg)`;
      }
    },
  };

  // Pre-bake procedural foliage textures during startup idle time so first transition starts in 0ms
  const scheduleWarm = () => {
    setTimeout(() => {
      LeafTransitionController.warmUp();
      BorderLeavesController.ensureMounted();
    }, 40);
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scheduleWarm, { once: true });
  } else {
    scheduleWarm();
  }

  global.LeafTransitionController = LeafTransitionController;
  global.BorderLeavesController = BorderLeavesController;
  global.RootholdFoliage = {
    sharedDefsXml,
    sharedNightDefsXml,
    toNightBotanical,
    detailedLeafSvg,
    monsteraSvg,
    fernSvg,
    vineSvg,
    bakeSvgToCanvas,
  };
})(window);
