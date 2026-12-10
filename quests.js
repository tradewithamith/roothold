'use strict';
const Quests = {
  KEY: 'rootholdquestsv1',
  list: [
    { id:'traps1',  name:'Trap Master I',   desc:'Trigger 1,000 traps',  stat:'traps', goal:1000,  reward:2000 },
    { id:'traps2',  name:'Trap Master II',  desc:'Trigger 10,000 traps', stat:'traps', goal:10000, reward:25000 },
    { id:'kills1',  name:'Raider Hunter',   desc:'Defeat 500 raiders',   stat:'kills', goal:500,   reward:1500 },
    { id:'kills2',  name:'Warlord Slayer',  desc:'Defeat 5,000 raiders', stat:'kills', goal:5000,  reward:15000 },
    { id:'wins1',   name:'First Defender',  desc:'Win 10 battles',       stat:'wins',  goal:10,    reward:1000 },
    { id:'wins2',   name:'Kingdom Guard',   desc:'Win 50 battles',       stat:'wins',  goal:50,    reward:10000 },
    { id:'boss1',   name:'Boss Breaker',    desc:'Defeat a boss',        stat:'bosses',goal:1,     reward:1200 },
    { id:'boss25',  name:'Lv 25 Boss Slayer', desc:'Defeat a boss in battle 25 or later', stat:'boss25', goal:1, reward:8000 },
    { id:'combo',   name:'Chain Reaction',  desc:'Reach a x20 combo',    stat:'combo', goal:20,    reward:3000 },
    { id:'nest25',  name:'Growing Nest',    desc:'Reach Nest Lv 25',     stat:'nest',  goal:25,    reward:5000 }
  ],
  d: { stats:{}, done:{} },

  load() { try { this.d = JSON.parse(localStorage.getItem(this.KEY)) || this.d; } catch (e) {} },
  save() { try { localStorage.setItem(this.KEY, JSON.stringify(this.d)); } catch (e) {} },

  add(stat, n = 1) { this.d.stats[stat] = (this.d.stats[stat] || 0) + n; this.check(); },
  max(stat, v) { if (v > (this.d.stats[stat] || 0)) { this.d.stats[stat] = v; this.check(); } },

  check() {
    for (const q of this.list) {
      if (this.d.done[q.id] || (this.d.stats[q.stat] || 0) < q.goal) continue;
      this.d.done[q.id] = 1;
      if (typeof gainCoins === 'function') gainCoins(q.reward, NEST.x, NEST.y, 120);
      UI.toast('🏆 ' + q.name + '  +' + q.reward.toLocaleString() + ' coins');
      Audio.sfx('win');
    }
    this.save(); this.render();
  },

  render() {
    const box = document.getElementById('quest-list');
    if (!box || box.parentElement.classList.contains('hidden')) return;
    box.innerHTML = this.list.map(q => {
      const v = Math.min(q.goal, this.d.stats[q.stat] || 0), done = this.d.done[q.id];
      return '<div style="margin:8px 0;padding:8px;border-radius:8px;background:#2a1c0e;opacity:' + (done ? .6 : 1) + '">' +
        '<b>' + (done ? '✅ ' : '') + q.name + '</b> <small>+' + q.reward.toLocaleString() + ' coins</small><br>' +
        '<small>' + q.desc + ' (' + v.toLocaleString() + '/' + q.goal.toLocaleString() + ')</small>' +
        '<div style="height:6px;background:#000;border-radius:3px;margin-top:4px"><div style="height:6px;width:' + (v / q.goal * 100) + '%;background:#f4b43e;border-radius:3px"></div></div></div>';
    }).join('');
  },

  build() {
    const btn = document.createElement('button');
    btn.textContent = '🏆';
    btn.style.cssText = 'position:fixed;left:14px;bottom:110px;width:52px;height:52px;border-radius:50%;border:3px solid #f4d27a;background:#3a2814;font-size:24px;z-index:30;touch-action:manipulation';
    const panel = document.createElement('div');
    panel.className = 'hidden';
    panel.style.cssText = 'position:fixed;inset:8% 25%;overflow:auto;background:#1b1209;border:3px solid #f4d27a;border-radius:14px;padding:16px;color:#fff;z-index:60';
    panel.innerHTML = '<h2 style="margin:0 0 6px">Quests & Achievements</h2><div id="quest-list"></div><button id="quest-close" style="margin-top:10px;padding:8px 18px">Close</button>';
    panel.classList.add('hidden');
    const style = document.createElement('style');
    style.textContent = '#quest-panel.hidden{display:none}';
    panel.id = 'quest-panel';
    document.head.appendChild(style);
    document.body.append(btn, panel);
    btn.onclick = () => { Audio.init(); Audio.sfx('click'); panel.classList.toggle('hidden'); this.render(); };
    panel.querySelector('#quest-close').onclick = () => panel.classList.add('hidden');
    setInterval(() => { btn.style.display = (Game.mode === 'build') ? 'block' : 'none'; }, 300);
  }
};
Quests.load(); Quests.build();

const _sfx = Audio.sfx.bind(Audio);
Audio.sfx = function (name) { if (name === 'trap' || name === 'explode' && false) Quests.add('traps'); return _sfx(name); };

const _kill = killEnemy;
killEnemy = function (e) {
  const was = e.dead;
  _kill(e);
  if (!was) {
    Quests.add('kills');
    if (ENEMY[e.type].boss) { Quests.add('bosses'); if (Game.battle >= 25) Quests.max('boss25', 1); }
  }
};

const _end = endBattle;
endBattle = function (won) {
  const was = Game.mode;
  _end(won);
  if (was === 'battle' && won) Quests.add('wins');
  Quests.max('nest', Game.nest.level);
  Quests.max('combo', FX.combo || 0);
};
setInterval(() => { if (Game.mode === 'battle') Quests.max('combo', FX.combo || 0); }, 500);
