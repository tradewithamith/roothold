/* ROOTHOLD — Streamlined Upper-Right Menu, Coin-Based War Army & War Matchmaking */
'use strict';

window.UIShell = (() => {
  const byId = (id) => document.getElementById(id);
  const MODAL_IDS = ['notifications', 'battle-modes', 'creatures', 'army-hub', 'pvp-arena', 'pvp-result'];

  const state = {
    objCollapsed: false,
    cmdCollapsed: false,
    creatureTab: 'all',
    pvpTab: 'match',
    cloudRaids: null,
    pvpLoadingRaids: false,
    dismissedNotifs: new Set(),
    lastAdvisorBusy: false,
  };

  function safeFmt(n) {
    if (typeof fmt === 'function') return fmt(n);
    return Math.floor(Number(n) || 0).toLocaleString('en-US');
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function platformLabel(p) {
    if (p === 'crazygames') return 'CrazyGames';
    if (p === 'android') return 'Android';
    if (p === 'steam') return 'Steam';
    return 'Web';
  }

  function xpForLevel(lv) {
    return Math.round(120 * Math.pow(1.18, Math.max(0, lv - 1)));
  }

  function getSnapshot() {
    const inMenu = typeof Game === 'undefined' || Game.mode === 'menu';
    const sv = inMenu && typeof readSave === 'function' ? readSave() : null;
    const coins = inMenu ? (sv ? (sv.coins || 0) : (typeof START_COINS !== 'undefined' ? START_COINS : 400)) : (Game.coins || 0);
    const nestLv = inMenu ? (sv ? (sv.nest || 1) : 1) : (Game.nest ? Game.nest.level : 1);
    const royal = inMenu ? (sv ? (sv.royal || 0) : 0) : (Game.royal || 0);
    const battle = inMenu ? (sv ? (sv.battle || 1) : 1) : (Game.battle || 1);
    const stats = inMenu ? (sv && sv.stats ? sv.stats : {}) : (Game.stats || {});
    const power = inMenu
      ? (stats.bestPower || 0)
      : (typeof kingdomPower === 'function' ? kingdomPower() : (Game.power || 0));
    const profile = inMenu
      ? (sv && sv.profile ? sv.profile : { level: Math.max(1, 1 + Math.floor((nestLv - 1) / 3)), xp: 0, name: 'Sovereign' })
      : (Game.profile || { level: 1, xp: 0, name: 'Sovereign' });
    const ants = inMenu ? (sv && sv.ants ? sv.ants : { worker: 1, soldier: 0, leader: 0, queen: 0 }) : (Game.ants || { worker: 1, soldier: 0, leader: 0, queen: 0 });
    const creatureUnlocks = inMenu ? (sv && sv.creatureUnlocks ? sv.creatureUnlocks : {}) : (Game.creatureUnlocks || {});
    const username = (typeof Leaderboard !== 'undefined' && Leaderboard.user && Leaderboard.user.username)
      ? Leaderboard.user.username
      : (profile.name || 'Sovereign');
    return { inMenu, hasSave: !!sv, sv, coins, nestLv, royal, battle, stats, power, profile, ants, creatureUnlocks, username };
  }

  function collectNotifications() {
    const snap = getSnapshot();
    const list = [];
    if (typeof Daily !== 'undefined') {
      const d = Daily.state();
      if (d.ready && !state.dismissedNotifs.has('daily')) {
        list.push({
          id: 'daily',
          title: 'Daily Royal Gift Available',
          desc: `Day ${(d.idx % 7) + 1} reward is ready to claim in the treasury.`,
          actionLabel: 'Open Gifts',
          run: () => { closeAllModals(); Daily.open(); },
        });
      }
    }
    if (!snap.inMenu && typeof NestCfg !== 'undefined' && typeof nestUpCost === 'function') {
      const cost = nestUpCost();
      if (snap.coins >= cost && !state.dismissedNotifs.has(`nest-${snap.nestLv}`)) {
        list.push({
          id: `nest-${snap.nestLv}`,
          title: 'Nest Upgrade Ready',
          desc: `Upgrade Queen's Nest to Lv ${snap.nestLv + 1} for ${safeFmt(cost)} coins.`,
          actionLabel: 'Inspect Nest',
          run: () => { closeAllModals(); if (typeof selectNest === 'function') selectNest(); },
        });
      }
    }
    if (typeof Quests !== 'undefined') {
      const qReady = Quests.readyCount();
      if (qReady > 0 && !state.dismissedNotifs.has('quests')) {
        list.push({
          id: 'quests',
          title: `${qReady} Quest Reward${qReady > 1 ? 's' : ''} Ready`,
          desc: 'Claim bonus coins from completed Royal Quests and Achievements.',
          actionLabel: 'View Quests',
          run: () => { closeAllModals(); Quests.open(); },
        });
      }
    }
    if (typeof Story !== 'undefined') {
      if (Story.hasPending() && !state.dismissedNotifs.has('story')) {
        list.push({
          id: 'story',
          title: 'Chronicle Update',
          desc: "Queen Myrra's Story Chronicle has an unread chapter or unclaimed reward.",
          actionLabel: 'Open Story',
          run: () => { closeAllModals(); Story.open(); },
        });
      }
    }
    if (typeof BattleCfg !== 'undefined') {
      const bosses = BattleCfg.bosses(snap.battle);
      if (bosses.length && !state.dismissedNotifs.has(`boss-${snap.battle}`)) {
        const bNames = bosses.map((k) => (typeof ENEMY !== 'undefined' && ENEMY[k] ? ENEMY[k].name : k)).join(', ');
        list.push({
          id: `boss-${snap.battle}`,
          title: `Boss Alert · Battle ${snap.battle}`,
          desc: `Incoming siege leader: ${bNames}. Reinforce walls and hero skills.`,
          actionLabel: 'Acknowledge',
          run: () => { closeAllModals(); },
        });
      }
    }
    return list;
  }

  function refreshNotificationBadges() {
    const items = collectNotifications();
    const btn = byId('btn-notif');
    if (btn) btn.classList.toggle('ready', items.length > 0);
  }

  function refreshMenu() {
    refreshNotificationBadges();
  }

  function closeHub() {}
  function toggleHub() {}

  function openHubSection(key) {
    if (typeof Audio !== 'undefined') { Audio.init(); Audio.sfx('click'); }
    if (key === 'shop') {
      if (typeof UI !== 'undefined' && UI.openShop) UI.openShop();
    } else if (key === 'colony') {
      if (typeof UI !== 'undefined' && UI.openColony) UI.openColony();
    } else if (key === 'army') {
      openArmyHub();
    } else if (key === 'skins') {
      if (typeof SkinsUI !== 'undefined' && SkinsUI.open) SkinsUI.open();
    } else if (key === 'raids') {
      openPvPArena('raids');
    }
  }

  function hasBlockingOverlay() {
    const panelEl = byId('panel');
    if (panelEl && !panelEl.classList.contains('hidden')) return true;
    if (typeof UI !== 'undefined' && UI.anyModal && UI.anyModal()) return true;
    const fxBars = byId('fx-bars');
    if (fxBars && fxBars.classList.contains('show')) return true;
    const stepSpec = (typeof Advisor !== 'undefined' && Advisor.isTouring() && typeof TOUR_STEPS !== 'undefined')
      ? TOUR_STEPS[Advisor.tut]
      : null;
    const touringHub = !!(stepSpec && stepSpec.glowId === 'hub-wrap');
    const advEl = byId('advisor');
    const advVisible = ((typeof Advisor !== 'undefined' && (Advisor.showing || Advisor.isTouring()))
      || (advEl && !advEl.classList.contains('hidden'))) && !touringHub;
    return !!advVisible;
  }

  function syncRightHud() {
    const hubWrap = byId('hub-wrap');
    if (hubWrap && typeof Game !== 'undefined') {
      const showHub = Game.mode === 'build' && !Game.placing && !hasBlockingOverlay();
      hubWrap.classList.toggle('hidden', !showHub);
    }
    const wrap = byId('right-hud');
    const objBox = byId('hud-objectives');
    const cmdBox = byId('hud-command');
    if (!wrap || typeof Game === 'undefined') return;

    if (Game.mode === 'menu' || Game.mode === 'result' || Game.mode === 'pvp' || hasBlockingOverlay()) {
      wrap.classList.add('hidden');
      if (objBox) objBox.classList.add('hidden');
      if (cmdBox) cmdBox.classList.add('hidden');
      return;
    }

    wrap.classList.remove('hidden');
    if (objBox) {
      objBox.classList.remove('hidden');
      objBox.classList.toggle('collapsed', state.objCollapsed);
    }
    if (cmdBox) {
      cmdBox.classList.remove('hidden');
      const stepSpec = (typeof Advisor !== 'undefined' && Advisor.isTouring() && typeof TOUR_STEPS !== 'undefined')
        ? TOUR_STEPS[Advisor.tut]
        : null;
      const touringHub = !!(stepSpec && stepSpec.glowId === 'hub-wrap');
      cmdBox.classList.toggle('collapsed', state.cmdCollapsed && !touringHub);
    }
  }

  function refreshCommandDrawer() {
    const snap = getSnapshot();
    const hubCol = byId('hub-sub-colony');
    const hubArmy = byId('hub-sub-army');
    const hubCardArmy = document.querySelector('.hub-card[data-hub="army"]');
    const buildings = typeof Game !== 'undefined' && Array.isArray(Game.buildings) ? Game.buildings : [];

    if (typeof TroopCapCfg !== 'undefined') {
      const cap = TroopCapCfg.snapshot(snap.nestLv, snap.royal, snap.ants, buildings);
      if (hubCol) hubCol.textContent = `${cap.pveCur}/${cap.pveMax} Guards`;

      const hasDual = typeof DualArmy !== 'undefined';
      const used = hasDual && !snap.inMenu ? DualArmy.ownedSlots(Game) : 0;
      const units = hasDual && !snap.inMenu ? DualArmy.totalOwnedUnits(Game) : 0;
      if (hubArmy) hubArmy.textContent = `${used}/${cap.warCap} Slots · ${units} Units`;

      if (hubCardArmy && hasDual && !snap.inMenu && typeof CreatureUnlockCfg !== 'undefined') {
        const freeSlots = Math.max(0, cap.warCap - used);
        const canBuy = CreatureUnlockCfg.order.some((k) => {
          const cfg = DualArmy.unitCfg(k);
          return cfg && DualArmy.isSpeciesUnlocked(k, Game) && DualArmy.slotCost(k) <= freeSlots && snap.coins >= cfg.recruitCost;
        });
        hubCardArmy.classList.toggle('ready', canBuy);
      } else if (hubCardArmy) {
        hubCardArmy.classList.remove('ready');
      }
    }
  }

  function refreshHUD() {
    const snap = getSnapshot();
    const lvEl = byId('hud-prof-lv');
    const nameEl = byId('hud-prof-name');
    const fillEl = byId('hud-prof-xp-fill');
    const imgEl = byId('hud-prof-img');
    const lv = snap.profile.level || 1;
    const need = xpForLevel(lv);
    const curXp = Math.min(need, snap.profile.xp || 0);
    if (lvEl) lvEl.textContent = `Lv ${lv}`;
    if (nameEl) nameEl.textContent = snap.username;
    if (fillEl) fillEl.style.width = `${Math.round((curXp / need) * 100)}%`;
    if (imgEl && typeof queenConceptArt === 'function') imgEl.src = queenConceptArt();

    refreshCommandDrawer();
    refreshObjectives();
    refreshNotificationBadges();
  }

  function refreshObjectives() {
    const box = byId('hud-objectives');
    const listEl = byId('obj-list');
    if (!box || !listEl || typeof Game === 'undefined') return;

    syncRightHud();
    if (hasBlockingOverlay() || Game.mode === 'menu' || Game.mode === 'result' || state.objCollapsed) return;

    const rows = [];
    if (Game.mode === 'battle') {
      const rem = (Game.enemies ? Game.enemies.length : 0) + (Game.spawnQueue ? Game.spawnQueue.length : 0);
      const bosses = typeof BattleCfg !== 'undefined' ? BattleCfg.bosses(Game.battle) : [];
      rows.push({
        label: bosses.length ? `Boss Siege · Battle ${Game.battle}` : `Defend Clearing · Battle ${Game.battle}`,
        meta: `${rem} left`,
        pct: Math.max(8, Math.min(100, Math.round(100 - rem * 2))),
        tone: 'warn',
      });
      const hpPct = Game.nest ? Math.round((Game.nest.hp / Math.max(1, Game.nest.maxHp)) * 100) : 100;
      rows.push({
        label: "Queen's Nest HP",
        meta: `${hpPct}%`,
        pct: hpPct,
        tone: hpPct < 40 ? 'danger' : 'good',
      });
    } else {
      const bCount = Game.buildings ? Game.buildings.length : 0;
      const bosses = typeof BattleCfg !== 'undefined' ? BattleCfg.bosses(Game.battle) : [];
      rows.push({
        label: bosses.length ? `Boss · Battle ${Game.battle}` : `Prepare · Battle ${Game.battle}`,
        meta: `${bCount} built`,
        pct: Math.min(100, Math.round((bCount / Math.max(3, Game.nest.level + 2)) * 100)),
        tone: 'amber',
        action: () => { if (typeof startBattle === 'function') startBattle(); },
      });

      if (typeof nestUpCost === 'function' && Game.nest) {
        const cost = nestUpCost();
        const ready = Game.coins >= cost;
        rows.push({
          label: `Nest Lv ${Game.nest.level + 1}`,
          meta: ready ? 'Ready' : `${safeFmt(Game.coins)} / ${safeFmt(cost)}`,
          pct: Math.min(100, Math.round((Game.coins / Math.max(1, cost)) * 100)),
          tone: ready ? 'good' : 'amber',
          action: () => { if (typeof selectNest === 'function') selectNest(); },
        });
      }

      if (typeof Quests !== 'undefined') {
        const readyQ = Quests.readyCount();
        const nextQ = Quests.QUESTS.find((q) => !Game.questsClaimed[q.id]);
        if (readyQ > 0) {
          rows.push({
            label: `${readyQ} Quest Reward${readyQ > 1 ? 's' : ''}`,
            meta: 'Claim',
            pct: 100,
            tone: 'good',
            action: () => Quests.open(),
          });
        } else if (nextQ) {
          const cur = Math.min(nextQ.target, nextQ.val());
          rows.push({
            label: nextQ.title,
            meta: `${safeFmt(cur)} / ${safeFmt(nextQ.target)}`,
            pct: Math.round((cur / Math.max(1, nextQ.target)) * 100),
            tone: 'amber',
            action: () => Quests.open(),
          });
        }
      }
    }

    listEl.innerHTML = rows.map((r, i) => `
      <button type="button" class="obj-item ${r.action ? 'clickable' : ''}" data-obj="${i}">
        <div class="obj-top"><span class="obj-name">${r.label}</span><span class="obj-meta">${r.meta}</span></div>
        <div class="obj-bar"><div class="obj-fill tone-${r.tone}" style="width:${r.pct}%"></div></div>
      </button>
    `).join('');

    listEl.querySelectorAll('[data-obj]').forEach((el) => {
      const r = rows[Number(el.dataset.obj)];
      if (r && r.action) {
        el.onclick = () => { if (typeof Audio !== 'undefined') Audio.sfx('click'); r.action(); };
      }
    });
  }

  function closeAllModals(exceptId = null) {
    MODAL_IDS.forEach((id) => {
      if (id === exceptId) return;
      const el = byId(id);
      if (el) el.classList.add('hidden');
    });
    syncRightHud();
    if (typeof Platform !== 'undefined') Platform.syncGameplay();
  }

  function prepareModalOpen(targetId) {
    if (typeof cancelPlacing === 'function') cancelPlacing();
    if (typeof UI !== 'undefined' && typeof UI.closeAllOverlays === 'function') {
      UI.closeAllOverlays(targetId);
    } else {
      closeAllModals(targetId);
      if (typeof UI !== 'undefined') { UI.closePanel(); UI.closeShop(); }
    }
  }

  function openNotifications() {
    const modal = byId('notifications');
    const listEl = byId('notif-list');
    if (!modal || !listEl) return;
    prepareModalOpen('notifications');
    const items = collectNotifications();
    if (!items.length) {
      listEl.innerHTML = '<div class="empty-note">All caught up. Your kingdom has no pending alerts right now.</div>';
    } else {
      listEl.innerHTML = items.map((it, i) => `
        <div class="notif-row">
          <div class="notif-copy">
            <div class="notif-title">${it.title}</div>
            <div class="notif-desc">${it.desc}</div>
          </div>
          <div class="notif-actions">
            <button type="button" class="btn-primary small-btn" data-nact="${i}">${it.actionLabel}</button>
            <button type="button" class="btn-ghost small" data-ndis="${it.id}">Dismiss</button>
          </div>
        </div>
      `).join('');
      listEl.querySelectorAll('[data-nact]').forEach((b) => {
        const it = items[Number(b.dataset.nact)];
        b.onclick = () => { if (typeof Audio !== 'undefined') Audio.sfx('click'); if (it && it.run) it.run(); };
      });
      listEl.querySelectorAll('[data-ndis]').forEach((b) => {
        b.onclick = () => {
          state.dismissedNotifs.add(b.dataset.ndis);
          if (typeof Audio !== 'undefined') Audio.sfx('click');
          openNotifications();
          refreshNotificationBadges();
        };
      });
    }
    modal.classList.remove('hidden');
    if (typeof UI !== 'undefined' && UI.notifEdges) requestAnimationFrame(UI.notifEdges);
    syncRightHud();
    if (typeof Platform !== 'undefined') Platform.syncGameplay();
    if (typeof Audio !== 'undefined') Audio.sfx('click');
  }

  function openBattleModes() {
    const modal = byId('battle-modes');
    if (!modal) return;
    prepareModalOpen('battle-modes');
    const snap = getSnapshot();
    const pveInfo = byId('bm-pve-info');
    const pveBtn = byId('bm-pve-go');
    const pvpInfo = byId('bm-pvp-info');
    if (pveInfo) {
      const boss = typeof BattleCfg !== 'undefined' && BattleCfg.bosses(snap.battle).length > 0;
      pveInfo.textContent = `Current Wave: Battle ${snap.battle}${boss ? ' (Boss Siege)' : ''} · Kingdom Power: ${safeFmt(snap.power)} · Nest Lv ${snap.nestLv}`;
    }
    if (pveBtn) {
      pveBtn.textContent = 'Start Next Battle';
      pveBtn.onclick = () => {
        if (typeof Audio !== 'undefined') Audio.sfx('click');
        closeAllModals();
        if (typeof startBattle === 'function' && Game.mode === 'build') startBattle();
      };
    }
    if (pvpInfo) {
      const pStats = (!snap.inMenu && typeof Game !== 'undefined' && Game.pvp)
        ? Game.pvp
        : { rating: 1000, wins: 0, losses: 0 };
      const ownedN = (!snap.inMenu && typeof DualArmy !== 'undefined') ? DualArmy.totalOwnedUnits(Game) : 0;
      pvpInfo.textContent = `Record: ${pStats.wins}W / ${pStats.losses}L · War Army: ${ownedN} creatures ready.`;
    }
    const pvpArmyBtn = byId('bm-pvp-army');
    if (pvpArmyBtn) {
      pvpArmyBtn.onclick = () => {
        if (typeof Audio !== 'undefined') Audio.sfx('click');
        closeAllModals();
        openArmyHub();
      };
    }
    const pvpBtn = byId('bm-pvp-go');
    if (pvpBtn) {
      pvpBtn.onclick = () => {
        if (typeof Audio !== 'undefined') Audio.sfx('click');
        closeAllModals();
        if (typeof PvPArena !== 'undefined' && PvPArena.startDirectWarMatch) {
          void PvPArena.startDirectWarMatch();
        } else {
          openPvPArena('match');
        }
      };
    }
    modal.classList.remove('hidden');
    syncRightHud();
    if (typeof Platform !== 'undefined') Platform.syncGameplay();
    if (typeof Audio !== 'undefined') Audio.sfx('click');
  }

  function speciesThumb(k) {
    if (typeof CreatureUnlockCfg !== 'undefined' && typeof CreatureUnlockCfg.portraitOf === 'function') {
      const art = CreatureUnlockCfg.portraitOf(k);
      if (art) return art;
    }
    if (typeof SPECIES_PORTRAITS !== 'undefined' && SPECIES_PORTRAITS[k]) {
      return SPECIES_PORTRAITS[k];
    }
    return (typeof THUMBS !== 'undefined' && THUMBS[`enemy:${k}`]) || '';
  }

  function renderCreatures() {
    const grid = byId('creatures-grid');
    if (!grid) return;
    const tabs = byId('creatures-tabs');
    if (tabs) tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.ctab === state.creatureTab));

    const snap = getSnapshot();
    const cards = [];

    if ((state.creatureTab === 'habitats' || state.creatureTab === 'all') && typeof CreatureUnlockCfg !== 'undefined' && typeof ENEMY !== 'undefined') {
      const fakeGame = { nest: { level: snap.nestLv }, battle: snap.battle, coins: snap.coins, stats: snap.stats, creatureUnlocks: snap.creatureUnlocks };
      const pvpTroops = (!snap.inMenu && typeof Game !== 'undefined' && Game.army && Game.army.pvpTroops)
        ? Game.army.pvpTroops
        : ((snap.sv && snap.sv.army && snap.sv.army.pvpTroops) || {});
      CreatureUnlockCfg.order.forEach((k) => {
        const st = CreatureUnlockCfg.status(k, fakeGame);
        if (!st) return;
        const thumb = speciesThumb(k);
        const owned = Number(pvpTroops[k] || 0);
        const unlocked = typeof DualArmy !== 'undefined' ? DualArmy.isSpeciesUnlocked(k, fakeGame) : snap.nestLv >= st.nestReq;
        cards.push({
          badge: unlocked ? 'Unlocked' : `Nest Lv ${st.nestReq}`,
          name: st.def.name,
          role: `${st.cfg.role} · ${st.cfg.slotCost} slot`,
          img: thumb,
          desc: unlocked ? `Ready in War Army (${owned} owned). Upgrade with coins to boost strength.` : `Unlocks automatically when Queen's Nest reaches Lv ${st.nestReq}.`,
          stats: [['Unlock Level', `Nest Lv ${st.nestReq}`], ['War Stock', `${owned} owned`]],
          actionHtml: unlocked
            ? `<button type="button" class="btn-primary creature-cta" data-openarmy="1">Open War Army →</button>`
            : `<button type="button" class="btn-ghost small creature-cta" disabled>Requires Nest Lv ${st.nestReq}</button>`,
          locked: !unlocked,
          kindClass: unlocked ? 'hab-unlocked' : '',
        });
      });
    }

    if ((state.creatureTab === 'all' || state.creatureTab === 'colony') && typeof ANTS !== 'undefined') {
      Object.entries(ANTS).forEach(([k, d]) => {
        const lv = snap.ants[k] || 0;
        const unlocked = snap.nestLv >= d.unlock;
        cards.push({
          badge: unlocked ? (lv ? `Colony Lv ${lv}` : 'Ready to Recruit') : `Nest Lv ${d.unlock}`,
          name: d.name,
          role: 'Colony Defender',
          img: `assets/${d.img}.webp`,
          desc: d.desc,
          stats: [['Unlock', `Nest Lv ${d.unlock}`], ['Status', unlocked ? (lv ? `Active (Lv ${lv})` : 'Unlocked') : 'Locked']],
          locked: !unlocked,
        });
      });
    }

    if ((state.creatureTab === 'all' || state.creatureTab === 'wild') && typeof ENEMY !== 'undefined') {
      Object.entries(ENEMY).forEach(([k, d]) => {
        const encountered = snap.battle >= (d.from || 1) || (snap.stats.seen && snap.stats.seen[k]);
        const eligible = typeof CreatureUnlockCfg !== 'undefined' && CreatureUnlockCfg.isEligible(k);
        const thumb = speciesThumb(k);
        cards.push({
          badge: d.boss ? 'Wild Boss' : (d.air ? 'Wild Flyer' : 'Wild Ground'),
          name: d.name,
          role: d.target === 'nest' ? 'Targets Nest' : d.target === 'wall' ? 'Wall Breaker' : d.target === 'defense' ? 'Tower Hunter' : 'All Targets',
          img: thumb,
          desc: `Speed ${d.speed} · Reward ${d.coin} coins${d.ranged ? ' · Ranged' : ''}${d.blast ? ' · Breacher' : ''}${eligible ? ' · Available in War Army' : ' · Remains Wild'}.`,
          stats: [['Base Health', safeFmt(d.hp)], ['Damage', safeFmt(d.dmg || d.blast || 0)], ['First Wave', d.boss ? 'Boss Wave' : `Battle ${d.from || 1}`]],
          locked: !encountered && !d.boss,
        });
      });
    }

    grid.innerHTML = cards.map((c) => `
      <div class="creature-card${c.locked ? ' locked' : ''}${c.kindClass ? ` ${c.kindClass}` : ''}">
        <div class="creature-head">
          ${c.img ? `<img class="creature-img" src="${c.img}" alt="${c.name}" referrerpolicy="no-referrer">` : '<div class="creature-img fallback"></div>'}
          <div class="creature-meta">
            <div class="creature-name">${c.name}</div>
            <div class="creature-sub">${c.role} · ${c.badge}</div>
          </div>
        </div>
        <p class="creature-desc">${c.desc}</p>
        <div class="creature-stats">${c.stats.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join('')}</div>
        ${c.actionHtml || ''}
      </div>
    `).join('');

    grid.querySelectorAll('[data-openarmy]').forEach((btn) => {
      btn.onclick = () => openArmyHub();
    });
    if (typeof UI !== 'undefined' && UI.creaturesEdges) requestAnimationFrame(UI.creaturesEdges);
  }

  function openCreatures(tab) {
    if (tab) state.creatureTab = tab;
    prepareModalOpen('creatures');
    renderCreatures();
    const modal = byId('creatures');
    if (modal) modal.classList.remove('hidden');
    if (typeof UI !== 'undefined' && UI.creaturesEdges) requestAnimationFrame(UI.creaturesEdges);
    syncRightHud();
    if (typeof Platform !== 'undefined') Platform.syncGameplay();
    if (typeof Audio !== 'undefined') Audio.sfx('click');
  }

  function renderArmyHub() {
    const modal = byId('army-hub');
    if (!modal) return;
    const hasDual = typeof DualArmy !== 'undefined' && typeof Game !== 'undefined';
    if (hasDual) DualArmy.ensureState(Game);

    const snap = getSnapshot();
    const coinsEl = byId('army-coins');
    if (coinsEl) coinsEl.textContent = safeFmt(snap.coins);

    const buildings = typeof Game !== 'undefined' && Array.isArray(Game.buildings) ? Game.buildings : [];
    const cap = typeof TroopCapCfg !== 'undefined'
      ? TroopCapCfg.snapshot(snap.nestLv, snap.royal, snap.ants, buildings)
      : {
          nestLevel: snap.nestLv,
          nextNestLevel: snap.nestLv + 1,
          isMaxNest: false,
          royalRank: snap.royal,
          nextRoyalRank: snap.royal + 1,
          cost: typeof nestUpCost === 'function' ? nestUpCost() : 0,
          warCap: 6,
          nextWarCap: 7,
          warGain: 1,
          pveCur: 2,
          pveMax: 2,
        };
    const inBuild = typeof Game === 'undefined' || Game.mode === 'build';
    const ownedSlots = hasDual ? DualArmy.ownedSlots(Game) : 0;
    const ownedTotal = hasDual ? DualArmy.totalOwnedUnits(Game) : 0;
    const warPower = hasDual ? DualArmy.warPower(false, Game) : 0;

    const metaEl = byId('army-barracks-meta');
    const gridEl = byId('army-barracks-grid');

    if (metaEl) {
      const nestLabel = cap.isMaxNest ? `Royal Rank ${cap.nextRoyalRank}` : `Nest Lv ${cap.nextNestLevel}`;
      metaEl.innerHTML = `
        <div class="army-strip-metrics">
          <span>War Slots<b>${ownedSlots} / ${cap.warCap}</b></span>
          <span>War Troops<b>${ownedTotal} Creatures</b></span>
          <span>War Power<b>${safeFmt(warPower)}</b></span>
          <span>Next Capacity<b>${nestLabel} (${cap.nextWarCap} slots)</b></span>
        </div>
        <div class="army-strip-actions">
          <button type="button" class="btn-ghost small" id="army-open-raids">Raid Log</button>
          <button type="button" class="btn-ghost small" id="army-up-nest" ${!inBuild ? 'disabled' : ''}>Upgrade Nest · ${safeFmt(cap.cost)}</button>
          <button type="button" class="btn-primary small-btn" id="army-go-war" ${!inBuild ? 'disabled' : ''}>Enter War →</button>
        </div>
      `;
      const rBtn = byId('army-open-raids');
      if (rBtn) rBtn.onclick = () => openPvPArena('raids');
      const nBtn = byId('army-up-nest');
      if (nBtn) {
        nBtn.onclick = () => {
          if (typeof upgradeNest === 'function') {
            upgradeNest();
            renderArmyHub();
            refreshHUD();
          }
        };
      }
      const wBtn = byId('army-go-war');
      if (wBtn) {
        wBtn.onclick = () => {
          if (typeof Audio !== 'undefined') Audio.sfx('click');
          closeAllModals();
          if (typeof PvPArena !== 'undefined' && PvPArena.startDirectWarMatch) {
            void PvPArena.startDirectWarMatch();
          } else {
            openPvPArena('match');
          }
        };
      }
    }

    if (gridEl && typeof CreatureUnlockCfg !== 'undefined' && hasDual) {
      gridEl.innerHTML = CreatureUnlockCfg.order.map((k) => {
        const u = DualArmy.unitStats(k, null, Game);
        if (!u) return '';
        const unlocked = DualArmy.isSpeciesUnlocked(k, Game);
        const thumb = speciesThumb(k);
        const owned = DualArmy.ownedCount(k, Game);
        const canSlot = ownedSlots + u.slotCost <= cap.warCap;
        const poorUnit = snap.coins < u.recruitCost;
        const atMaxLv = u.unitLevel >= u.maxUnitLevel;
        const poorUp = !atMaxLv && snap.coins < u.upgradeCost;
        const dismissRefund = Math.round(u.recruitCost * (DualArmyCfg.dismissRefundRate || 0.5));

        let btnsHtml = '';
        if (!unlocked) {
          btnsHtml = `<button type="button" class="btn-ghost small" disabled>Unlocks at Nest Lv ${u.nestReq}</button>`;
        } else {
          const buyLabel = !inBuild
            ? 'Between Battles'
            : !canSlot
              ? `Slots Full (Need ${u.slotCost})`
              : `Buy +1 · <span class="${poorUnit ? 'cost-x' : ''}">${safeFmt(u.recruitCost)}</span>`;
          const upBtn = atMaxLv
            ? `<button type="button" class="btn-ghost small war-up-btn" disabled>Max Level (Lv ${u.maxUnitLevel})</button>`
            : `<button type="button" class="btn-ghost small war-up-btn" data-upunit="${k}" ${!inBuild ? 'disabled' : ''} title="+14% HP &amp; +12% ATK per level">Upgrade Lv ${u.unitLevel + 1} · <span class="${poorUp ? 'cost-x' : ''}">${safeFmt(u.upgradeCost)}</span></button>`;
          btnsHtml = `
            <button type="button" class="btn-primary" data-recruit="${k}" ${(!inBuild || !canSlot) ? 'disabled' : ''}>${buyLabel}</button>
            ${upBtn}
            ${owned > 0 ? `<button type="button" class="btn-ghost small" data-dismiss="${k}" ${!inBuild ? 'disabled' : ''} title="Remove 1 creature for +${safeFmt(dismissRefund)} coins">−1 (+${safeFmt(dismissRefund)})</button>` : ''}
          `;
        }

        return `
          <div class="army-unit-card${!unlocked ? ' locked' : ''}">
            <div class="army-unit-top">
              <img class="creature-img" src="${thumb}" alt="${esc(u.name)}" referrerpolicy="no-referrer">
              <div class="army-unit-meta">
                <div class="creature-name">${esc(u.name)}<span class="army-lv-badge">Lv ${u.unitLevel}/${u.maxUnitLevel}</span></div>
                <div class="creature-sub">${u.slotCost} slot${u.slotCost > 1 ? 's' : ''} · ${unlocked ? 'Ready to Buy' : `Nest Lv ${u.nestReq}`}</div>
              </div>
              <div class="army-unit-owned">${owned}<small>In Army</small></div>
            </div>
            <div class="army-unit-stats">
              <div><span>HP</span><b>${safeFmt(u.hp)}</b></div>
              <div><span>ATK</span><b>${safeFmt(u.dmg)}</b></div>
              <div><span>Speed</span><b>${u.speed}</b></div>
              <div><span>Power</span><b>${safeFmt(u.power)}</b></div>
            </div>
            <div class="army-unit-btns">${btnsHtml}</div>
          </div>
        `;
      }).join('');

      gridEl.querySelectorAll('[data-recruit]').forEach((b) => {
        b.onclick = () => { if (DualArmy.recruit(b.dataset.recruit)) renderArmyHub(); };
      });
      gridEl.querySelectorAll('[data-upunit]').forEach((b) => {
        b.onclick = () => { if (DualArmy.upgradeUnit && DualArmy.upgradeUnit(b.dataset.upunit)) renderArmyHub(); };
      });
      gridEl.querySelectorAll('[data-dismiss]').forEach((b) => {
        b.onclick = () => { if (DualArmy.dismissTroop(b.dataset.dismiss)) renderArmyHub(); };
      });
    }
    if (typeof UI !== 'undefined' && UI.armyBarracksEdges) requestAnimationFrame(UI.armyBarracksEdges);
  }

  function onArmyChanged() {
    const modal = byId('army-hub');
    if (modal && !modal.classList.contains('hidden')) renderArmyHub();
    refreshHUD();
  }

  function openArmyHub() {
    const modal = byId('army-hub');
    if (!modal) return;
    prepareModalOpen('army-hub');
    renderArmyHub();
    modal.classList.remove('hidden');
    syncRightHud();
    if (typeof Advisor !== 'undefined') Advisor.syncTutHighlight();
    if (typeof Tutorial !== 'undefined') setTimeout(() => Tutorial.reposition(), 180);
    if (typeof Platform !== 'undefined') Platform.syncGameplay();
    if (typeof Audio !== 'undefined') Audio.sfx('click');
  }

  function syncPvPTabs() {
    const tabs = byId('pvp-tabs');
    if (tabs) tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.pvptab === state.pvpTab));
    const views = {
      match: byId('pvp-view-match'),
      raids: byId('pvp-view-raids'),
    };
    Object.entries(views).forEach(([k, el]) => {
      if (el) el.classList.toggle('hidden', k !== state.pvpTab);
    });
    const scoutBtn = byId('pvp-scout-btn');
    if (scoutBtn) scoutBtn.classList.toggle('hidden', state.pvpTab !== 'match');
    const footEl = byId('pvp-foot-note');
    if (footEl) {
      if (state.pvpTab === 'raids') {
        footEl.textContent = 'Raid reports show players who attacked your saved base. Hit Revenge to strike back anytime.';
      } else {
        footEl.textContent = 'Matches real players near your Nest Level. Your Home Colony ants are never lost in War.';
      }
    }
  }

  function isCrazyMode(cs) {
    if (typeof IS_CRAZY !== 'undefined') return !!IS_CRAZY;
    return !!(cs && cs.isCrazyGames);
  }

  function effectiveCommanderName(cs) {
    if (typeof Leaderboard !== 'undefined' && Leaderboard.user && Leaderboard.user.username) {
      return Leaderboard.user.username;
    }
    if (typeof Game !== 'undefined' && Game.profile && Game.profile.name && Game.profile.name !== 'Sovereign') {
      return Game.profile.name;
    }
    return (cs && cs.displayName) || 'Sovereign';
  }

  function renderCloudBar() {
    const bar = byId('pvp-cloud-bar');
    if (!bar) return;
    const cs = typeof CloudSync !== 'undefined' ? CloudSync.status() : { signedIn: false, displayName: 'Guest', platform: 'web', isCrazyGames: false, anonBlocked: false };
    const crazy = isCrazyMode(cs);
    const pBadge = `<span class="pvp-plat-badge">${esc(platformLabel(crazy ? 'crazygames' : cs.platform))}</span>`;
    const dispName = effectiveCommanderName(cs);

    if (cs.signedIn) {
      bar.innerHTML = `
        <div class="pvp-cloud-info">
          <span class="pvp-live-badge">${crazy ? 'War Arena Ready' : 'Cloud Synced'}</span>
          ${pBadge}
          <b>${esc(dispName)}</b>
          <span>Kingdom synced for matched War battles &amp; Raid Log</span>
        </div>
        <div class="pvp-cloud-actions">
          <button type="button" class="btn-ghost small" id="pvp-cloud-sync">Sync Kingdom</button>
          ${crazy ? '' : '<button type="button" class="btn-ghost small" id="pvp-cloud-signout">Sign Out</button>'}
        </div>
      `;
      const syncBtn = byId('pvp-cloud-sync');
      if (syncBtn) {
        syncBtn.onclick = async () => {
          syncBtn.disabled = true;
          syncBtn.textContent = 'Syncing...';
          const ok = typeof CloudSync !== 'undefined' ? await CloudSync.publishNow(true) : false;
          if (typeof UI !== 'undefined' && UI.toast) UI.toast(ok ? 'Kingdom synced to War matchmaking' : 'Sync queued — check connection');
          renderPvPArena(true);
        };
      }
      const outBtn = byId('pvp-cloud-signout');
      if (outBtn) {
        outBtn.onclick = async () => {
          if (typeof CloudSync !== 'undefined') await CloudSync.signOut();
          state.cloudRaids = null;
          renderPvPArena(true);
        };
      }
    } else if (crazy) {
      bar.innerHTML = `
        <div class="pvp-cloud-info">
          <span class="pvp-live-badge sim">Connecting</span>
          ${pBadge}
          <span>Connecting to War Arena matchmaking...</span>
        </div>
        <div class="pvp-cloud-actions">
          <button type="button" class="btn-ghost small" id="pvp-crazy-retry">Connect Arena</button>
        </div>
      `;
      const retryBtn = byId('pvp-crazy-retry');
      if (retryBtn) {
        retryBtn.onclick = async () => {
          retryBtn.disabled = true;
          retryBtn.textContent = 'Connecting...';
          if (typeof CloudSync !== 'undefined' && CloudSync.ensureCrazyGamesSession) {
            await CloudSync.ensureCrazyGamesSession();
          }
          renderPvPArena(false);
        };
      }
    } else {
      bar.innerHTML = `
        <div class="pvp-cloud-info">
          <span class="pvp-live-badge sim">Offline Mode</span>
          ${pBadge}
          <span>Sign in with Google to match &amp; battle real players' kingdoms and track Raid Log.</span>
        </div>
        <div class="pvp-cloud-actions">
          <button type="button" class="btn-primary small-btn" id="pvp-cloud-signin">Sign in with Google</button>
        </div>
      `;
      const inBtn = byId('pvp-cloud-signin');
      if (inBtn) {
        inBtn.onclick = async () => {
          if (typeof CloudSync !== 'undefined') await CloudSync.signIn();
        };
      }
    }
  }

  function formatAgo(ms) {
    if (!ms) return 'recently';
    const diff = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  }

  function renderRaidLogTab(skipFetch = false) {
    const listEl = byId('pvp-raids-list');
    if (!listEl) return;
    const cs = typeof CloudSync !== 'undefined' ? CloudSync.status() : { signedIn: false, isCrazyGames: false, anonBlocked: false };
    const crazy = isCrazyMode(cs);
    if (!cs.signedIn || !window.RootholdCloud) {
      if (crazy) {
        if (!cs.anonBlocked && typeof CloudSync !== 'undefined' && CloudSync.ensureCrazyGamesSession) {
          void CloudSync.ensureCrazyGamesSession();
        }
        listEl.innerHTML = `
          <div class="pvp-raid-row">
            <div class="pvp-raid-meta">
              <b>${cs.anonBlocked ? 'Raid Log Unavailable Right Now' : 'Connecting to Raid Log...'}</b>
              <small>${cs.anonBlocked ? 'Online Raid Log requires an active matchmaking session. Please try again shortly.' : 'Syncing your CrazyGames session to load incoming & outgoing base raids.'}</small>
            </div>
            <button type="button" class="btn-ghost small" id="raids-retry-cta">Retry</button>
          </div>
        `;
        const rBtn = byId('raids-retry-cta');
        if (rBtn) rBtn.onclick = () => { if (typeof CloudSync !== 'undefined' && CloudSync.ensureCrazyGamesSession) void CloudSync.ensureCrazyGamesSession().then(() => renderPvPArena(false)); };
        return;
      }
      listEl.innerHTML = `
        <div class="pvp-raid-row">
          <div class="pvp-raid-meta">
            <b>Google Sign-In Required for Raid Log &amp; Revenge</b>
            <small>Sign in so rival players can challenge your saved base and appear in your Defense Log.</small>
          </div>
          <button type="button" class="btn-primary small-btn" id="raids-signin-cta">Sign in with Google</button>
        </div>
      `;
      const btn = byId('raids-signin-cta');
      if (btn) btn.onclick = () => { if (typeof CloudSync !== 'undefined') CloudSync.signIn(); };
      return;
    }

    if (!skipFetch && !state.pvpLoadingRaids) {
      state.pvpLoadingRaids = true;
      window.RootholdCloud.fetchRecentRaids()
        .then((res) => {
          state.cloudRaids = res || { attacks: [], defenses: [] };
        })
        .catch(() => {
          if (!state.cloudRaids) state.cloudRaids = { attacks: [], defenses: [] };
        })
        .finally(() => {
          state.pvpLoadingRaids = false;
          const modal = byId('pvp-arena');
          if (modal && !modal.classList.contains('hidden') && state.pvpTab === 'raids') {
            renderRaidLogTab(true);
          }
        });
    }

    if (state.pvpLoadingRaids && !state.cloudRaids) {
      listEl.innerHTML = '<div class="empty-note">Loading raid history...</div>';
      return;
    }

    const data = state.cloudRaids || { attacks: [], defenses: [] };
    const blocks = [];

    if (data.defenses.length) {
      blocks.push('<div class="mode-kicker">Incoming Attacks on Your Nest (Defense Log)</div>');
      data.defenses.forEach((row) => {
        const stars = '★'.repeat(row.stars || 0) + '☆'.repeat(3 - (row.stars || 0));
        const outcome = row.won ? `Nest Breached (${row.destructionPct}%)` : `Defended (${row.destructionPct}%)`;
        blocks.push(`
          <div class="pvp-raid-row">
            <div class="pvp-raid-meta">
              <b>${esc(row.attackerName)} <span class="pvp-plat-badge">${esc(platformLabel(row.attackerPlatform))}</span></b>
              <small>${stars} · ${outcome} · ${safeFmt(row.coinsLooted)} coins · ${formatAgo(row.createdAtMs)}</small>
            </div>
            <button type="button" class="btn-primary small-btn" data-revenge="${esc(row.attackerUid)}">Revenge →</button>
          </div>
        `);
      });
    } else {
      blocks.push('<div class="empty-note">No incoming attacks recorded yet. Sync your kingdom and attack rivals to join War matchmaking.</div>');
    }

    if (data.attacks.length) {
      blocks.push('<div class="mode-kicker">Your Outgoing War Battles</div>');
      data.attacks.forEach((row) => {
        const stars = '★'.repeat(row.stars || 0) + '☆'.repeat(3 - (row.stars || 0));
        const dSign = row.ratingDelta >= 0 ? `+${row.ratingDelta}` : String(row.ratingDelta);
        blocks.push(`
          <div class="pvp-raid-row">
            <div class="pvp-raid-meta">
              <b>vs ${esc(row.defenderName)} <span class="pvp-plat-badge">${esc(platformLabel(row.defenderPlatform))}</span></b>
              <small>${row.won ? 'Victory' : 'Defeat'} · ${stars} · ${row.destructionPct}% Destroyed · +${safeFmt(row.coinsLooted)} coins · ${dSign} · ${formatAgo(row.createdAtMs)}</small>
            </div>
          </div>
        `);
      });
    }

    listEl.innerHTML = blocks.join('');
    listEl.querySelectorAll('[data-revenge]').forEach((b) => {
      b.onclick = () => {
        if (typeof PvPArena !== 'undefined' && PvPArena.startRevengeMatch) {
          void PvPArena.startRevengeMatch(b.dataset.revenge);
        }
      };
    });
    if (typeof UI !== 'undefined' && UI.pvpRaidsEdges) requestAnimationFrame(UI.pvpRaidsEdges);
  }

  function renderPvPArena(skipFetch = false) {
    if (typeof PvPArena === 'undefined' || typeof DualArmy === 'undefined' || typeof Game === 'undefined') return;
    PvPArena.ensureState(Game);
    DualArmy.ensureState(Game);

    const coinsEl = byId('pvp-coins');
    if (coinsEl) coinsEl.textContent = safeFmt(Game.coins || 0);

    renderCloudBar();
    syncPvPTabs();

    if (state.pvpTab === 'raids') {
      renderRaidLogTab(skipFetch);
      return;
    }

    if (!skipFetch && typeof CloudSync !== 'undefined' && CloudSync.isSignedIn() && PvPArena.refreshRivalsAsync) {
      PvPArena.refreshRivalsAsync(false).then(() => {
        const modal = byId('pvp-arena');
        if (modal && !modal.classList.contains('hidden') && state.pvpTab === 'match') {
          renderPvPArena(true);
        }
      });
    }

    const strip = byId('pvp-squad-strip');
    const grid = byId('pvp-rivals-grid');
    const force = DualArmy.getPvPDeployForce(Game);
    const ownedCount = DualArmy.totalOwnedUnits(Game);
    const ownedSlots = DualArmy.ownedSlots(Game);
    const nestLv = Game.nest ? Game.nest.level : 1;

    if (strip) {
      strip.innerHTML = `
        <div class="army-strip-metrics">
          <span>Your Nest<b>Lv ${nestLv}</b></span>
          <span>War Record<b>${Game.pvp.wins}W · ${Game.pvp.losses}L</b></span>
          <span>War Squad<b>${ownedCount} units (${ownedSlots}/${force.warCap} slots)</b></span>
          <span>War Power<b>${safeFmt(force.power)} Pwr</b></span>
        </div>
        <div class="army-strip-actions">
          <button type="button" class="btn-ghost small" id="pvp-edit-squad">War Army</button>
        </div>
      `;
      const editBtn = byId('pvp-edit-squad');
      if (editBtn) editBtn.onclick = () => { closeAllModals(); openArmyHub(); };
    }

    if (grid) {
      const rivals = PvPArena.getRivals();
      if (!rivals.length) {
        const cs = typeof CloudSync !== 'undefined' ? CloudSync.status() : { signedIn: false };
        const emptyTitle = cs.signedIn ? 'No Matching Kingdom Found' : 'Matchmaking Not Connected Yet';
        const emptyMsg = cs.signedIn
          ? `There is currently no rival kingdom near Nest Lv ${nestLv} available to battle. Check back soon as more players enter War, or check your Raid Log for revenge targets.`
          : 'Connect to online War Arena matchmaking to find real player kingdoms at your Nest Level.';
        grid.innerHTML = `
          <div class="pvp-empty-state">
            <h3>${emptyTitle}</h3>
            <p>${emptyMsg}</p>
            <div class="pvp-empty-actions">
              <button type="button" class="btn-primary small-btn" id="pvp-empty-retry">Search Again</button>
              <button type="button" class="btn-ghost small" id="pvp-empty-raids">Raid Log</button>
              <button type="button" class="btn-ghost small" id="pvp-empty-back">Back to Base</button>
            </div>
          </div>
        `;
        const retryBtn = byId('pvp-empty-retry');
        if (retryBtn) {
          retryBtn.onclick = async () => {
            retryBtn.disabled = true;
            retryBtn.textContent = 'Searching...';
            if (!CloudSync.isSignedIn() && isCrazyMode() && CloudSync.ensureCrazyGamesSession) {
              await CloudSync.ensureCrazyGamesSession();
            }
            if (PvPArena.refreshRivalsAsync) await PvPArena.refreshRivalsAsync(true);
            renderPvPArena(true);
          };
        }
        const raidsBtn = byId('pvp-empty-raids');
        if (raidsBtn) raidsBtn.onclick = () => { state.pvpTab = 'raids'; renderPvPArena(false); };
        const backBtn = byId('pvp-empty-back');
        if (backBtn) backBtn.onclick = () => closeAllModals();
      } else {
        grid.innerHTML = rivals.map((r) => {
          const uLvs = r.unitLevels || {};
          const chips = Object.entries(r.troops)
            .filter(([, n]) => n > 0)
            .map(([sp, n]) => {
              const def = typeof ENEMY !== 'undefined' && ENEMY[sp] ? ENEMY[sp] : { name: sp };
              const lvTag = uLvs[sp] && uLvs[sp] > 1 ? ` Lv${uLvs[sp]}` : '';
              return `
                <div class="pvp-unit-chip">
                  <img src="${speciesThumb(sp)}" alt="${esc(def.name)}" referrerpolicy="no-referrer">
                  <span>${esc(def.name)}${lvTag}</span>
                  <b>×${n}</b>
                </div>
              `;
            }).join('');
          const ctaLabel = ownedCount > 0 ? 'Attack Kingdom →' : 'Buy War Army First';
          const platTag = `<span class="pvp-live-badge">Player Nest</span><span class="pvp-plat-badge">${esc(platformLabel(r.platform))}</span>`;
          const baseSummary = `Nest Lv ${r.nestLevel || 1} · ${r.defenseCount || 0} Defenses · ${r.wallCount || 0} Walls`;
          return `
            <div class="pvp-rival-card tier-${r.idx} real-player">
              <div class="pvp-rival-top">
                <div>
                  <div class="mode-kicker">${esc(r.tier)}</div>
                  <h3>${esc(r.name)}</h3>
                  <div class="pvp-rival-sub">${platTag}<span>${esc(r.league)}</span></div>
                  <div class="pvp-rival-sub">${baseSummary}</div>
                </div>
                <div class="pvp-rival-rating">
                  <b>${safeFmt(r.rating)}</b>
                  <small>Rating</small>
                </div>
              </div>
              <div class="pvp-rival-metrics">
                <div><span>Power</span><b>${safeFmt(r.power)}</b></div>
                <div><span>Max Loot</span><b>+${safeFmt(r.rewardCoins)}</b></div>
                <div><span>Match</span><b>Lv ${r.nestLevel || 1}</b></div>
              </div>
              <div class="pvp-chips-list">${chips}</div>
              <button type="button" class="${ownedCount > 0 ? 'btn-big small-cta' : 'btn-ghost wide'}" data-launch-rival="${r.idx}">${ctaLabel}</button>
            </div>
          `;
        }).join('');

        grid.querySelectorAll('[data-launch-rival]').forEach((b) => {
          b.onclick = () => {
            PvPArena.startMatch(Number(b.dataset.launchRival) || 0);
          };
        });
      }
    }
    if (typeof UI !== 'undefined' && UI.pvpRivalsEdges) requestAnimationFrame(UI.pvpRivalsEdges);
  }

  function openPvPArena(tab) {
    if (typeof Game !== 'undefined' && Game.mode !== 'build') return;
    const modal = byId('pvp-arena');
    if (!modal) return;
    if (tab === 'raids' || tab === 'match') state.pvpTab = tab;
    prepareModalOpen('pvp-arena');
    const cs = typeof CloudSync !== 'undefined' ? CloudSync.status() : { signedIn: false, anonBlocked: false };
    if (isCrazyMode(cs) && !cs.signedIn && !cs.anonBlocked && typeof CloudSync !== 'undefined' && CloudSync.ensureCrazyGamesSession) {
      void CloudSync.ensureCrazyGamesSession().then(() => {
        if (!modal.classList.contains('hidden')) renderPvPArena(false);
      });
    }
    renderPvPArena(false);
    modal.classList.remove('hidden');
    if (typeof UI !== 'undefined') {
      if (state.pvpTab === 'match' && UI.pvpRivalsEdges) requestAnimationFrame(UI.pvpRivalsEdges);
      if (state.pvpTab === 'raids' && UI.pvpRaidsEdges) requestAnimationFrame(UI.pvpRaidsEdges);
    }
    syncRightHud();
    if (typeof Platform !== 'undefined') Platform.syncGameplay();
    if (typeof Audio !== 'undefined') Audio.sfx('click');
  }

  function refreshPvPHud() {
    if (typeof PvPArena === 'undefined' || typeof Game === 'undefined' || Game.mode !== 'pvp') return;
    const m = PvPArena.match;
    if (!m) return;
    const c = PvPArena.counts();
    const aEl = byId('pvp-ally-count');
    const dEl = byId('pvp-dest-pct');
    const eEl = byId('pvp-enemy-count');
    const rEl = byId('pvp-rival-name');
    const tEl = byId('pvp-timer');
    if (aEl) aEl.textContent = String(c.ally);
    if (dEl) dEl.textContent = `${c.destructionPct || 0}%`;
    if (eEl) eEl.textContent = String(c.enemy);
    if (rEl) {
      const stars = '★'.repeat(c.stars || 0) + '☆'.repeat(3 - (c.stars || 0));
      rEl.textContent = `vs ${m.rival.name} · ${stars}`;
    }
    if (tEl) {
      const rem = Math.max(0, Math.ceil(c.maxTime - c.time));
      const mm = Math.floor(rem / 60);
      const ss = rem % 60;
      tEl.textContent = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
    }
    const rallyBtn = byId('btn-pvp-rally');
    const volleyBtn = byId('btn-pvp-volley');
    const rRing = byId('ring-pvp-rally');
    const vRing = byId('ring-pvp-volley');
    const pRally = c.rallyCd > 0 ? Math.round((1 - c.rallyCd / 12) * 100) : 100;
    const pVolley = c.volleyCd > 0 ? Math.round((1 - c.volleyCd / 15) * 100) : 100;
    if (rRing) rRing.style.setProperty('--p', `${pRally}%`);
    if (vRing) vRing.style.setProperty('--p', `${pVolley}%`);
    if (rallyBtn) rallyBtn.disabled = c.rallyCd > 0 || m.ended;
    if (volleyBtn) volleyBtn.disabled = c.volleyCd > 0 || m.ended;
  }

  function showPvPResult(res) {
    const modal = byId('pvp-result');
    if (!modal || !res) return;
    const kEl = byId('pvp-res-kicker');
    const tEl = byId('pvp-res-title');
    const dEl = byId('pvp-res-text');
    const sEl = byId('pvp-res-stats');
    const rEl = byId('pvp-res-roster');
    const starText = '★'.repeat(res.stars || 0) + '☆'.repeat(3 - (res.stars || 0));
    const platNote = `${platformLabel(res.rival && res.rival.platform)} Player Nest`;
    if (kEl) kEl.textContent = `${res.won ? 'War Victory' : (res.reason === 'retreat' ? 'Tactical Withdrawal' : 'War Defeat')} · ${starText}`;
    if (tEl) tEl.textContent = res.won ? (res.nestDestroyed ? "Queen's Nest Sacked!" : 'Rival Nest Breached') : (res.reason === 'retreat' ? 'War Army Withdrawn' : 'Nest Defenses Held');
    if (dEl) {
      const survTotal = Math.max(0, res.totalInit - res.totalLost);
      dEl.textContent = res.won
        ? `Your War Army crushed ${res.destructionPct || 0}% of ${res.rival.name}'s ${platNote} in ${res.duration}s. ${survTotal}/${res.totalInit} War units returned safely.`
        : `${res.rival.name}'s ${platNote} held (${res.destructionPct || 0}% destroyed). ${survTotal}/${res.totalInit} War units returned; your Home Colony stays intact.`;
    }
    if (sEl) {
      const dSign = res.delta >= 0 ? `+${res.delta}` : String(res.delta);
      sEl.innerHTML = `
        <div><b>${starText} · ${res.destructionPct || 0}%</b><span>Destruction</span></div>
        <div><b>${dSign}</b><span>Rating (${safeFmt(res.rating)})</span></div>
        <div><b>+${safeFmt(res.coinsEarned)}</b><span>Looted Coins</span></div>
      `;
    }
    if (rEl && typeof CreatureUnlockCfg !== 'undefined') {
      const rows = CreatureUnlockCfg.order
        .filter((k) => (res.initialAlly[k] || 0) > 0)
        .map((k) => {
          const def = typeof ENEMY !== 'undefined' && ENEMY[k] ? ENEMY[k] : { name: k };
          const initN = res.initialAlly[k] || 0;
          const survN = res.surviving[k] || 0;
          const lostN = res.losses[k] || 0;
          return `
            <div class="pvp-res-unit">
              <img src="${speciesThumb(k)}" alt="${esc(def.name)}" referrerpolicy="no-referrer">
              <div><b>${esc(def.name)}</b><small>${survN} survived · ${lostN} lost (of ${initN})</small></div>
            </div>
          `;
        }).join('');
      rEl.innerHTML = rows;
    }
    modal.classList.remove('hidden');
    syncRightHud();
    if (typeof Platform !== 'undefined') Platform.syncGameplay();
  }

  function bindEvents() {
    const hook = (id, fn) => { const el = byId(id); if (el) el.onclick = fn; };

    hook('btn-notif', openNotifications);
    hook('notif-close', () => closeAllModals());
    hook('notifications', (e) => { if (e.target.id === 'notifications') closeAllModals(); });

    hook('btn-pvp', openBattleModes);
    hook('bm-close', () => closeAllModals());
    hook('battle-modes', (e) => { if (e.target.id === 'battle-modes') closeAllModals(); });

    hook('btn-creatures', () => openCreatures('all'));
    hook('cmd-creatures', () => openCreatures('all'));
    hook('creatures-close', () => closeAllModals());
    hook('creatures', (e) => { if (e.target.id === 'creatures') closeAllModals(); });
    const cTabs = byId('creatures-tabs');
    if (cTabs) {
      cTabs.querySelectorAll('button').forEach((b) => {
        b.onclick = () => {
          state.creatureTab = b.dataset.ctab || 'all';
          if (typeof Audio !== 'undefined') Audio.sfx('click');
          renderCreatures();
        };
      });
    }

    hook('btn-army', () => openArmyHub());
    hook('cmd-army', () => openArmyHub());
    const closeArmy = () => {
      closeAllModals();
      if (typeof Advisor !== 'undefined') Advisor.syncTutHighlight();
    };
    hook('army-close', closeArmy);
    hook('army-hub', (e) => { if (e.target.id === 'army-hub') closeArmy(); });

    hook('btn-colony', () => {
      if (typeof Audio !== 'undefined') { Audio.init(); Audio.sfx('click'); }
      if (typeof UI !== 'undefined') UI.openColony();
    });
    hook('cmd-colony', () => {
      if (typeof Audio !== 'undefined') { Audio.init(); Audio.sfx('click'); }
      if (typeof UI !== 'undefined') UI.openColony();
    });

    hook('pvp-close', () => closeAllModals());
    hook('pvp-arena', (e) => { if (e.target.id === 'pvp-arena') closeAllModals(); });
    const pTabs = byId('pvp-tabs');
    if (pTabs) {
      pTabs.querySelectorAll('button').forEach((b) => {
        b.onclick = () => {
          state.pvpTab = b.dataset.pvptab === 'raids' ? 'raids' : 'match';
          if (typeof Audio !== 'undefined') Audio.sfx('click');
          renderPvPArena(false);
        };
      });
    }
    hook('pvp-scout-btn', () => {
      if (typeof Audio !== 'undefined') Audio.sfx('click');
      if (typeof PvPArena !== 'undefined') {
        PvPArena.refreshRivals();
        if (typeof CloudSync !== 'undefined' && CloudSync.isSignedIn() && PvPArena.refreshRivalsAsync) {
          PvPArena.refreshRivalsAsync(true).then(() => renderPvPArena(true));
        } else {
          renderPvPArena(true);
        }
      }
    });
    hook('btn-pvp-rally', () => { if (typeof PvPArena !== 'undefined') PvPArena.triggerRally(); });
    hook('btn-pvp-volley', () => { if (typeof PvPArena !== 'undefined') PvPArena.triggerVolley(); });
    hook('btn-pvp-retreat', () => { if (typeof PvPArena !== 'undefined') PvPArena.retreat(); });
    hook('pvp-res-exit', () => {
      if (typeof Audio !== 'undefined') Audio.sfx('click');
      if (typeof PvPArena !== 'undefined') PvPArena.exitArena(false);
    });
    hook('pvp-res-next', () => {
      if (typeof Audio !== 'undefined') Audio.sfx('click');
      if (typeof PvPArena !== 'undefined') PvPArena.exitArena(true);
    });

    hook('hud-profile', () => {
      if (typeof selectNest === 'function' && typeof Game !== 'undefined' && Game.mode === 'build') selectNest();
    });

    hook('obj-toggle', () => {
      state.objCollapsed = !state.objCollapsed;
      if (typeof Audio !== 'undefined') Audio.sfx('click');
      refreshObjectives();
    });

    hook('cmd-toggle', () => {
      state.cmdCollapsed = !state.cmdCollapsed;
      if (typeof Audio !== 'undefined') Audio.sfx('click');
      syncRightHud();
    });

    document.querySelectorAll('.hub-card[data-hub]').forEach((card) => {
      card.onclick = () => openHubSection(card.dataset.hub);
    });

    const advEl = byId('advisor');
    if (advEl && typeof MutationObserver !== 'undefined') {
      const obs = new MutationObserver(() => {
        const busy = !advEl.classList.contains('hidden');
        if (busy !== state.lastAdvisorBusy) {
          state.lastAdvisorBusy = busy;
          refreshObjectives();
          syncRightHud();
        }
      });
      obs.observe(advEl, { attributes: true, attributeFilter: ['class'] });
    }
  }

  return {
    MODAL_IDS,
    xpForLevel,
    init() { bindEvents(); },
    refreshMenu,
    refreshHUD,
    refreshObjectives,
    syncRightHud,
    openNotifications,
    openBattleModes,
    openCreatures,
    openArmyHub,
    openPvPArena,
    renderPvPArena,
    refreshPvPHud,
    showPvPResult,
    onArmyChanged,
    closeAllModals,
    toggleHub,
    closeHub,
  };
})();
