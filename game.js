// BRAWL SCHOOL! - Brawl Stars-Style Arena Combat Engine
(function () {
  const { BRAWLERS, drawBrawler, drawYellowBasketball } = window.BrawlerData;

  const lobbyScreen = document.getElementById('lobby-screen');
  const arenaScreen = document.getElementById('arena-screen');
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const VIEW_W = canvas.width;   // 1080
  const VIEW_H = canvas.height;  // 640

  const WORLD_W = 1560;
  const WORLD_H = 1040;

  // Lobby state
  let selectedBrawlerId = 'eunchan';
  let selectedMode = 'showdown'; // 'showdown' | 'gemgrab'
  let inGame = false;
  let matchEnded = false;
  let globalTime = 0;

  // Arena entities
  let units = [];
  let player = null;
  let projectiles = [];
  let zones = [];      // gravity fields, explosions, sonic rings
  let crates = [];     // showdown power-cube boxes
  let pickups = [];    // power cubes & gems
  let obstacles = [];  // school lockers, basketball hoops, desks
  let bushes = [];     // hiding bushes
  let particles = [];
  let popups = [];

  let camX = 0;
  let camY = 0;
  let gasMargin = 0;
  let gemMineTimer = 0;
  let countdownTeam = null;
  let countdownTimer = 0;

  // Brawl Ball state
  let ball = null;
  let blueGoals = 0;
  let redGoals = 0;
  let brawlBallTime = 90;
  let goalFreezeTimer = 0;
  let goalBannerText = '';

  // Input state
  const keys = { w: false, a: false, s: false, d: false };
  let mouseX = VIEW_W / 2;
  let mouseY = VIEW_H / 2;

  // Virtual Joystick state (Mobile)
  let joyMoveX = 0;
  let joyMoveY = 0;
  let mobilePadMode = 'auto'; // 'auto' | 'on' | 'off'

  // Online Account & Multiplayer Room state
  const SESSION_USER_KEY = 'brawlSchool_sessionUser_v1';
  let currentAccount = null;
  let authMode = 'login'; // 'login' | 'register'

  let mpRoomCode = null;
  let mpIsHost = false;
  let mpPlayersList = [];
  let mpSyncTimer = null;
  let pendingNetEvents = [];
  let seenNetEventIds = new Set();

  async function apiPost(url, payload) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return res.json();
  }

  function initAuth() {
    const saved = sessionStorage.getItem(SESSION_USER_KEY);
    if (saved) {
      try {
        currentAccount = JSON.parse(saved);
        updateProfileUI();
        return;
      } catch { }
    }
    openAuthModal();
  }

  function setAuthMode(m) {
    authMode = m;
    document.getElementById('tab-login').classList.toggle('active', m === 'login');
    document.getElementById('tab-register').classList.toggle('active', m === 'register');
    document.getElementById('btn-auth-submit').textContent = m === 'login' ? '로그인하기!' : '새 계정 만들기!';
    document.getElementById('auth-error').classList.add('hidden');
  }

  function openAuthModal() {
    document.getElementById('auth-error').classList.add('hidden');
    document.getElementById('input-password').value = '';
    document.getElementById('auth-overlay').classList.remove('hidden');
    setTimeout(() => document.getElementById('input-nickname').focus(), 50);
  }

  async function submitAuth() {
    const nick = document.getElementById('input-nickname').value.trim();
    const pw = document.getElementById('input-password').value;
    const errEl = document.getElementById('auth-error');
    errEl.classList.add('hidden');

    try {
      const endpoint = authMode === 'register' ? '/api/register' : '/api/login';
      const data = await apiPost(endpoint, { nickname: nick, password: pw });
      if (!data.ok) {
        errEl.textContent = data.error || '오류가 발생했습니다.';
        errEl.classList.remove('hidden');
        return;
      }
      currentAccount = data.account;
      sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(currentAccount));
      document.getElementById('auth-overlay').classList.add('hidden');
      updateProfileUI();
    } catch (err) {
      errEl.textContent = '서버에 연결할 수 없습니다.';
      errEl.classList.remove('hidden');
    }
  }

  function updateProfileUI() {
    if (!currentAccount) return;
    document.getElementById('profile-name').textContent = currentAccount.name;
    document.getElementById('profile-trophies').textContent = `🏆 ${currentAccount.trophies || 0}`;
    document.getElementById('profile-avatar').src = BRAWLERS[selectedBrawlerId].photo;
  }

  // ================= LOBBY UI =================
  function initLobby() {
    const cardsEl = document.getElementById('brawler-cards');
    cardsEl.innerHTML = '';

    Object.values(BRAWLERS).forEach((b) => {
      const card = document.createElement('div');
      card.className = 'brawler-card' + (b.id === selectedBrawlerId ? ' selected' : '');
      card.dataset.id = b.id;
      card.innerHTML = `
        <img class="card-photo" src="${b.photo}" alt="${b.name}" />
        <div class="card-meta">
          <div class="card-name-row">
            <span class="card-name">${b.name}</span>
            <span class="card-tag">${b.tag}</span>
          </div>
          <div class="card-sub">${b.role}</div>
          <div class="mini-stats">
            <span>♥ HP ${b.maxHp}</span>
            <span>⚔ 공격 ${b.attack.damage}</span>
          </div>
        </div>
      `;
      card.addEventListener('click', () => {
        selectedBrawlerId = b.id;
        document.querySelectorAll('.brawler-card').forEach((c) => {
          c.classList.toggle('selected', c.dataset.id === b.id);
        });
        updateDetailPanel();
        updateProfileUI();
      });
      cardsEl.appendChild(card);
    });

    document.querySelectorAll('.mode-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('.mode-chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        selectedMode = chip.dataset.mode;
      });
    });

    updateDetailPanel();
  }

  function updateDetailPanel() {
    const b = BRAWLERS[selectedBrawlerId];
    document.getElementById('detail-photo').src = b.photo;
    document.getElementById('detail-role').textContent = b.role;
    document.getElementById('detail-name').textContent = b.name;
    document.getElementById('detail-desc').textContent = b.desc;

    const skillsEl = document.getElementById('skills-list');
    skillsEl.innerHTML = `
      <div class="skill-box">
        <div class="skill-type">일반공격 / 슛 (SPACE)</div>
        <div class="skill-title">${b.attack.name.replace('일반공격: ', '')}</div>
        <div class="skill-desc">${b.attack.desc}</div>
      </div>
      <div class="skill-box is-super">
        <div class="skill-type">특수공격 / 슈퍼슛 (E)</div>
        <div class="skill-title">${b.superSkill.icon} ${b.superSkill.name.replace('특수공격: ', '')}</div>
        <div class="skill-desc">${b.superSkill.desc}</div>
      </div>
      <div class="skill-box is-gadget">
        <div class="skill-type">가젯 (F · 3회)</div>
        <div class="skill-title">${b.gadget.icon} ${b.gadget.name.replace('가젯: ', '')}</div>
        <div class="skill-desc">${b.gadget.desc}</div>
      </div>
    `;
  }

  function renderLobbyPreview(now) {
    if (inGame) return;
    const cv = document.getElementById('detail-preview');
    const pctx = cv.getContext('2d');
    pctx.clearRect(0, 0, cv.width, cv.height);
    drawBrawler(pctx, selectedBrawlerId, 70, 92, {
      aimAngle: Math.sin(now * 0.002) * 0.4,
      walkPhase: now * 0.006,
      isMoving: true,
      scale: 1.55,
      teamColor: BRAWLERS[selectedBrawlerId].color
    });
  }

  // ================= MAP & MATCH SETUP =================
  function buildMap() {
    // Symmetric School Courtyard / Basketball Court Arena
    obstacles = [
      // Center court pillars / lockers
      { x: WORLD_W / 2 - 140, y: WORLD_H / 2 - 90, w: 56, h: 56, kind: 'locker' },
      { x: WORLD_W / 2 + 84, y: WORLD_H / 2 - 90, w: 56, h: 56, kind: 'locker' },
      { x: WORLD_W / 2 - 140, y: WORLD_H / 2 + 34, w: 56, h: 56, kind: 'locker' },
      { x: WORLD_W / 2 + 84, y: WORLD_H / 2 + 34, w: 56, h: 56, kind: 'locker' },

      // Left & Right Basketball Hoops / Desks
      { x: 260, y: 240, w: 68, h: 48, kind: 'desk' },
      { x: 260, y: WORLD_H - 288, w: 68, h: 48, kind: 'desk' },
      { x: WORLD_W - 328, y: 240, w: 68, h: 48, kind: 'desk' },
      { x: WORLD_W - 328, y: WORLD_H - 288, w: 68, h: 48, kind: 'desk' },

      // Mid-lane cover walls
      { x: 480, y: WORLD_H / 2 - 28, w: 48, h: 56, kind: 'locker' },
      { x: WORLD_W - 528, y: WORLD_H / 2 - 28, w: 48, h: 56, kind: 'locker' }
    ];

    bushes = [
      { x: 350, y: 360, w: 110, h: 110 },
      { x: 350, y: WORLD_H - 470, w: 110, h: 110 },
      { x: WORLD_W - 460, y: 360, w: 110, h: 110 },
      { x: WORLD_W - 460, y: WORLD_H - 470, w: 110, h: 110 },
      { x: WORLD_W / 2 - 60, y: 150, w: 120, h: 85 },
      { x: WORLD_W / 2 - 60, y: WORLD_H - 235, w: 120, h: 85 }
    ];
  }

  function createUnit(brawlerId, x, y, team, isPlayer = false, labelSuffix = '') {
    const def = BRAWLERS[brawlerId];
    return {
      brawlerId,
      name: def.name + labelSuffix,
      team, // 0 = blue/player, 1 = red/enemy (in showdown everyone has unique id)
      isPlayer,
      x,
      y,
      vx: 0,
      vy: 0,
      r: 18,
      hp: def.maxHp,
      maxHp: def.maxHp,
      ammo: 3,
      reloadProgress: 0,
      superCharge: 0, // 0..100
      gadgetsLeft: 3,
      gadgetTimer: 0,
      repulseTimer: 0,
      speedBoostTimer: 0,
      airborneTimer: 0,
      airborneMax: 0,
      airStartX: x,
      airStartY: y,
      airTargetX: x,
      airTargetY: y,
      airType: null, // 'balloon' | 'dunk'
      stunTimer: 0,
      cubes: 0,
      gems: 0,
      aimAngle: 0,
      walkPhase: 0,
      isMoving: false,
      healDelay: 0,
      respawnTimer: 0,
      alive: true,
      kills: 0,
      damageDealt: 0,
      aiShootCd: 0.6 + Math.random() * 0.6,
      aiWanderAngle: Math.random() * Math.PI * 2,
      aiWanderTimer: 0.5
    };
  }

  function startMatch() {
    window.BrawlAudio.init();
    lobbyScreen.classList.add('hidden');
    arenaScreen.classList.remove('hidden');
    document.getElementById('result-overlay').classList.add('hidden');

    inGame = true;
    matchEnded = false;
    buildMap();

    units = [];
    projectiles = [];
    zones = [];
    crates = [];
    pickups = [];
    particles = [];
    popups = [];
    document.getElementById('kill-feed').innerHTML = '';

    gasMargin = 0;
    gemMineTimer = 1.5;
    countdownTeam = null;
    countdownTimer = 0;
    blueGoals = 0;
    redGoals = 0;
    brawlBallTime = 90;
    goalFreezeTimer = 0;
    goalBannerText = '';
    ball = null;

    const allIds = ['eunchan', 'minjun', 'chaehwan'];
    const myNick = currentAccount ? currentAccount.name : '조은찬';
    const botPool = ['현민준3점슛', '문채환E=mc2', '야자탈출러', '급식헌터', '노이즈캔슬링', '황금풍선왕'];

    if (selectedMode === 'showdown') {
      // 6-Player School Showdown!
      const spawns = [
        [200, WORLD_H / 2],
        [WORLD_W - 200, WORLD_H / 2],
        [420, 170],
        [WORLD_W - 420, 170],
        [420, WORLD_H - 170],
        [WORLD_W - 420, WORLD_H - 170]
      ];
      player = createUnit(selectedBrawlerId, spawns[0][0], spawns[0][1], 0, true);
      player.name = myNick;
      units.push(player);

      const remotePeers = mpRoomCode ? mpPlayersList.filter((p) => p.name !== myNick) : [];
      for (let i = 1; i < 6; i++) {
        const peer = remotePeers[i - 1];
        if (peer) {
          const ru = createUnit(peer.brawlerId || 'eunchan', spawns[i][0], spawns[i][1], i, false);
          ru.name = peer.name;
          ru.isRemote = true;
          units.push(ru);
        } else {
          const bid = allIds[i % allIds.length];
          const bot = createUnit(bid, spawns[i][0], spawns[i][1], i, false);
          bot.name = botPool[i % botPool.length];
          units.push(bot);
        }
      }

      // Spawn Power Cube Crates!
      const crateSpots = [
        [WORLD_W / 2 - 40, WORLD_H / 2 - 40],
        [WORLD_W / 2 + 40, WORLD_H / 2 - 40],
        [WORLD_W / 2 - 40, WORLD_H / 2 + 40],
        [WORLD_W / 2 + 40, WORLD_H / 2 + 40],
        [340, 170], [WORLD_W - 340, 170],
        [340, WORLD_H - 170], [WORLD_W - 340, WORLD_H - 170]
      ];
      crateSpots.forEach(([cx, cy]) => {
        crates.push({ x: cx - 20, y: cy - 20, w: 40, h: 40, hp: 3200, maxHp: 3200 });
      });

      document.getElementById('hud-cubes').classList.remove('hidden');
      document.getElementById('hud-my-gems').classList.add('hidden');
      document.getElementById('gem-scoreboard').classList.add('hidden');
      document.getElementById('countdown-banner').classList.add('hidden');
    } else {
      // 3v3 Gem Grab!
      const blueIds = [selectedBrawlerId, ...allIds.filter((id) => id !== selectedBrawlerId)];
      const blueSpawns = [[150, WORLD_H / 2], [180, WORLD_H / 2 - 140], [180, WORLD_H / 2 + 140]];
      const redSpawns = [[WORLD_W - 150, WORLD_H / 2], [WORLD_W - 180, WORLD_H / 2 - 140], [WORLD_W - 180, WORLD_H / 2 + 140]];

      const myPeer = mpRoomCode ? mpPlayersList.find((p) => p.name === myNick) : null;
      const myTeam = myPeer ? myPeer.team : 0;
      const mySpawns = myTeam === 0 ? blueSpawns : redSpawns;
      const oppSpawns = myTeam === 0 ? redSpawns : blueSpawns;

      player = createUnit(selectedBrawlerId, mySpawns[0][0], mySpawns[0][1], myTeam, true);
      player.name = myNick;
      units.push(player);

      if (mpRoomCode) {
        let myIdx = 1, oppIdx = 0;
        mpPlayersList.forEach((peer) => {
          if (peer.name === myNick) return;
          const sp = peer.team === myTeam ? mySpawns[myIdx++] : oppSpawns[oppIdx++];
          if (sp) {
            const ru = createUnit(peer.brawlerId || 'eunchan', sp[0], sp[1], peer.team, false);
            ru.name = peer.name;
            ru.isRemote = true;
            units.push(ru);
          }
        });
        while (myIdx < 3) {
          const bot = createUnit(allIds[myIdx % allIds.length], mySpawns[myIdx][0], mySpawns[myIdx][1], myTeam, false);
          units.push(bot);
          myIdx++;
        }
        while (oppIdx < 3) {
          const bot = createUnit(allIds[oppIdx % allIds.length], oppSpawns[oppIdx][0], oppSpawns[oppIdx][1], 1 - myTeam, false);
          bot.name = botPool[oppIdx % botPool.length];
          units.push(bot);
          oppIdx++;
        }
      } else {
        units.push(createUnit(blueIds[1], blueSpawns[1][0], blueSpawns[1][1], 0, false));
        units.push(createUnit(blueIds[2], blueSpawns[2][0], blueSpawns[2][1], 0, false));

        allIds.forEach((id, i) => {
          const enemy = createUnit(id, redSpawns[i][0], redSpawns[i][1], 1, false);
          enemy.name = botPool[i % botPool.length];
          units.push(enemy);
        });
      }

      document.getElementById('hud-cubes').classList.add('hidden');
      document.getElementById('hud-my-gems').classList.toggle('hidden', selectedMode !== 'gemgrab');
      document.getElementById('gem-scoreboard').classList.remove('hidden');

      if (selectedMode === 'brawlball') {
        ball = { x: WORLD_W / 2, y: WORLD_H / 2, vx: 0, vy: 0, r: 12, carrier: null, pickupLock: 0, isSuperShot: false };
      }
    }

    // Setup HUD avatar & icons
    const pDef = BRAWLERS[player.brawlerId];
    document.getElementById('hud-avatar').src = pDef.photo;
    document.getElementById('hud-name').textContent = `${myNick} (${pDef.name})`;
    document.getElementById('super-icon').textContent = pDef.superSkill.icon;
    document.getElementById('gadget-icon').textContent = pDef.gadget.icon;
    syncMobilePadVisibility();

    camX = player.x - VIEW_W / 2;
    camY = player.y - VIEW_H / 2;
    updateArenaHUD();
  }

  // ================= COMBAT ACTIONS =================
  function kickBall(u, angle, isSuper = false) {
    if (!ball || ball.carrier !== u) return false;
    ball.carrier = null;
    ball.pickupLock = 0.28;
    const speed = isSuper ? 16.0 : 11.2;
    ball.vx = Math.cos(angle) * speed;
    ball.vy = Math.sin(angle) * speed;
    ball.isSuperShot = isSuper;
    if (isSuper) u.superCharge = 0;
    else u.ammo = Math.max(0, u.ammo - 1);
    window.BrawlAudio.sfxKick(isSuper);
    addPopup(u.x, u.y - 30, isSuper ? '🔥 슈퍼 슛!!' : '⚽ 슛!', isSuper ? '#facc15' : '#fff');
    return true;
  }

  function fireMainAttack(u, angle, fromNet = false) {
    if (!u.alive || (!fromNet && u.ammo < 1) || u.airborneTimer > 0 || u.stunTimer > 0) return;
    if (selectedMode === 'brawlball' && ball && ball.carrier === u) {
      kickBall(u, angle, false);
      return;
    }
    if (u.isPlayer && mpRoomCode && !fromNet) {
      pendingNetEvents.push({ id: `${u.name}_${Date.now()}_${Math.random()}`, kind: 'attack', angle });
    }
    if (!fromNet) u.ammo -= 1;
    u.healDelay = 2.6;
    const def = BRAWLERS[u.brawlerId];
    const dmgMult = 1 + u.cubes * 0.1;

    if (u.brawlerId === 'eunchan') {
      if (u.isPlayer) window.BrawlAudio.sfxSonicWave();
      // Wide piercing Sonic Wave arc!
      for (let spread = -1; spread <= 1; spread++) {
        const a = angle + spread * 0.16;
        projectiles.push({
          kind: 'sonic',
          owner: u,
          x: u.x + Math.cos(a) * 18,
          y: u.y + Math.sin(a) * 18,
          vx: Math.cos(a) * 7.6,
          vy: Math.sin(a) * 7.6,
          r: 14,
          damage: Math.round(def.attack.damage * dmgMult),
          life: 0.52,
          pierce: true,
          bounces: 0,
          hitIds: new Set(),
          angle: a
        });
      }
    } else if (u.brawlerId === 'minjun') {
      if (u.isPlayer) window.BrawlAudio.sfxBasketball();
      // Yellow Basketball that bounces once off walls!
      projectiles.push({
        kind: 'basketball',
        owner: u,
        x: u.x + Math.cos(angle) * 20,
        y: u.y + Math.sin(angle) * 20,
        vx: Math.cos(angle) * 8.4,
        vy: Math.sin(angle) * 8.4,
        r: 11,
        damage: Math.round(def.attack.damage * dmgMult),
        life: 0.78,
        pierce: false,
        bounces: 1,
        hitIds: new Set(),
        angle
      });
    } else {
      if (u.isPlayer) window.BrawlAudio.sfxPhysicsShot();
      // Physics Electromagnetic Wave Orb!
      projectiles.push({
        kind: 'physics',
        owner: u,
        x: u.x + Math.cos(angle) * 20,
        y: u.y + Math.sin(angle) * 20,
        vx: Math.cos(angle) * 9.2,
        vy: Math.sin(angle) * 9.2,
        r: 10,
        damage: Math.round(def.attack.damage * dmgMult),
        life: 0.65,
        pierce: false,
        bounces: 0,
        hitIds: new Set(),
        angle
      });
    }
  }

  function fireSuper(u, targetX, targetY, fromNet = false) {
    if (!u.alive || (!fromNet && u.superCharge < 100) || u.airborneTimer > 0 || u.stunTimer > 0) return;
    if (selectedMode === 'brawlball' && ball && ball.carrier === u) {
      const a = Math.atan2(targetY - u.y, targetX - u.x);
      kickBall(u, a, true);
      return;
    }
    if (u.isPlayer && mpRoomCode && !fromNet) {
      pendingNetEvents.push({ id: `${u.name}_${Date.now()}_${Math.random()}`, kind: 'super', tx: targetX, ty: targetY });
    }
    if (!fromNet) u.superCharge = 0;
    u.healDelay = 2.6;
    const def = BRAWLERS[u.brawlerId];

    // Clamp target within range 260
    const dx = targetX - u.x;
    const dy = targetY - u.y;
    const dist = Math.hypot(dx, dy);
    const maxRange = 260;
    const tx = dist > maxRange ? u.x + (dx / dist) * maxRange : targetX;
    const ty = dist > maxRange ? u.y + (dy / dist) * maxRange : targetY;

    if (u.brawlerId === 'eunchan') {
      // Golden Balloon Air Raid! Rises up on 3 balloons, glides to target, drops 3 bomb balloons!
      if (u.isPlayer) window.BrawlAudio.sfxBalloonSuper();
      u.airborneTimer = 1.05;
      u.airborneMax = 1.05;
      u.airStartX = u.x;
      u.airStartY = u.y;
      u.airTargetX = Math.max(40, Math.min(WORLD_W - 40, tx));
      u.airTargetY = Math.max(40, Math.min(WORLD_H - 40, ty));
      u.airType = 'balloon';
      addPopup(u.x, u.y - 36, '🎈 황금풍선 공습!!', '#facc15');
    } else if (u.brawlerId === 'minjun') {
      // Air Dunk Smash with Yellow Basketball!
      if (u.isPlayer) window.BrawlAudio.sfxDunk();
      u.airborneTimer = 0.65;
      u.airborneMax = 0.65;
      u.airStartX = u.x;
      u.airStartY = u.y;
      u.airTargetX = Math.max(40, Math.min(WORLD_W - 40, tx));
      u.airTargetY = Math.max(40, Math.min(WORLD_H - 40, ty));
      u.airType = 'dunk';
      addPopup(u.x, u.y - 36, '🏀 에어 덩크!!', '#facc15');
    } else {
      // Moon Chae-hwan: Physics Singularity Gravity Field!
      if (u.isPlayer) window.BrawlAudio.sfxBlackHole();
      zones.push({
        kind: 'gravity',
        owner: u,
        x: Math.max(60, Math.min(WORLD_W - 60, tx)),
        y: Math.max(60, Math.min(WORLD_H - 60, ty)),
        r: 105,
        life: 3.5,
        tickTimer: 0,
        damage: Math.round(def.superSkill.damage * (1 + u.cubes * 0.1))
      });
      addPopup(tx, ty - 25, '⚛️ 특이점 중력장!!', '#c084fc');
    }
  }

  function fireGadget(u, fromNet = false) {
    if (!u.alive || (!fromNet && u.gadgetsLeft <= 0) || u.airborneTimer > 0 || u.stunTimer > 0) return;
    if (u.isPlayer && mpRoomCode && !fromNet) {
      pendingNetEvents.push({ id: `${u.name}_${Date.now()}_${Math.random()}`, kind: 'gadget' });
    }
    if (!fromNet) u.gadgetsLeft--;
    if (u.isPlayer) window.BrawlAudio.sfxGadget();

    if (u.brawlerId === 'eunchan') {
      // Noise Cancelling Dome (3.5s damage reduction + projectile erase!)
      u.gadgetTimer = 3.5;
      addPopup(u.x, u.y - 34, '🎧 노이즈 캔슬링!!', '#38bdf8');
      spawnParticles(u.x, u.y, '#38bdf8', 16);
    } else if (u.brawlerId === 'minjun') {
      // Fadeaway 3-point shot! Hop back + fire 3 yellow basketballs!
      const backAngle = u.aimAngle + Math.PI;
      u.x = Math.max(30, Math.min(WORLD_W - 30, u.x + Math.cos(backAngle) * 42));
      u.y = Math.max(30, Math.min(WORLD_H - 30, u.y + Math.sin(backAngle) * 42));
      for (let s = -1; s <= 1; s++) {
        const a = u.aimAngle + s * 0.22;
        projectiles.push({
          kind: 'basketball',
          owner: u,
          x: u.x + Math.cos(a) * 18,
          y: u.y + Math.sin(a) * 18,
          vx: Math.cos(a) * 8.6,
          vy: Math.sin(a) * 8.6,
          r: 10,
          damage: Math.round(560 * (1 + u.cubes * 0.1)),
          life: 0.7,
          pierce: false,
          bounces: 1,
          hitIds: new Set(),
          angle: a
        });
      }
      addPopup(u.x, u.y - 34, '👟 페이드어웨이 3점슛!', '#facc15');
    } else {
      // Physics Repulsion Pulse + Speed Boost!
      u.repulseTimer = 2.5;
      u.speedBoostTimer = 2.5;
      // Push away nearby enemies & destroy nearby enemy bullets
      units.forEach((other) => {
        if (other !== u && other.alive && other.team !== u.team) {
          const dx = other.x - u.x;
          const dy = other.y - u.y;
          const d = Math.hypot(dx, dy);
          if (d < 130 && d > 1) {
            other.x += (dx / d) * 65;
            other.y += (dy / d) * 65;
            applyDamage(other, 340, u);
          }
        }
      });
      projectiles = projectiles.filter((pr) => {
        if (pr.owner.team === u.team) return true;
        return Math.hypot(pr.x - u.x, pr.y - u.y) > 120;
      });
      spawnParticles(u.x, u.y, '#c084fc', 18);
      addPopup(u.x, u.y - 34, '🧲 관성 반발력!!', '#c084fc');
    }
  }

  function applyDamage(target, amount, attacker) {
    if (!target.alive || target.airborneTimer > 0) return;
    if (target.gadgetTimer > 0 && target.brawlerId === 'eunchan') {
      amount = Math.round(amount * 0.35); // 65% damage reduction from Noise Cancelling!
    }
    target.hp -= amount;
    target.healDelay = 3.0;
    if (attacker && attacker !== target) {
      attacker.damageDealt += amount;
      attacker.superCharge = Math.min(100, attacker.superCharge + (amount / 2100) * 100);
    }
    if (target.isPlayer || (attacker && attacker.isPlayer)) {
      window.BrawlAudio.sfxHit();
    }
    addPopup(target.x, target.y - 28, `-${amount}`, '#ff6b81');

    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      if (ball && ball.carrier === target) {
        ball.carrier = null;
        ball.pickupLock = 0.25;
        ball.vx = (Math.random() - 0.5) * 4;
        ball.vy = (Math.random() - 0.5) * 4;
      }
      window.BrawlAudio.sfxKO();
      spawnParticles(target.x, target.y, '#ffd426', 20);

      if (attacker) {
        attacker.kills++;
        pushKillFeed(`${attacker.name} ⚔ ${target.name}`);
      }

      // Drop Power Cubes or Gems!
      if (selectedMode === 'showdown') {
        const dropCount = Math.max(1, Math.floor(target.cubes / 2) + 1);
        for (let i = 0; i < dropCount; i++) {
          pickups.push({
            kind: 'cube',
            x: target.x + (Math.random() - 0.5) * 32,
            y: target.y + (Math.random() - 0.5) * 32,
            bob: Math.random() * 6
          });
        }
      } else {
        for (let i = 0; i < target.gems; i++) {
          pickups.push({
            kind: 'gem',
            x: target.x + (Math.random() - 0.5) * 36,
            y: target.y + (Math.random() - 0.5) * 36,
            bob: Math.random() * 6
          });
        }
        target.gems = 0;
        target.respawnTimer = 3.2;
      }
    }
  }

  function pushKillFeed(text) {
    const feed = document.getElementById('kill-feed');
    const div = document.createElement('div');
    div.className = 'kill-item';
    div.textContent = text;
    feed.prepend(div);
    while (feed.children.length > 3) feed.lastChild.remove();
  }

  // ================= MAIN UPDATE =================
  function update(dt) {
    globalTime += dt;
    if (!inGame || matchEnded) return;

    // Showdown poison gas shrinking / Gem Grab mine / Brawl Ball timer
    if (selectedMode === 'showdown') {
      gasMargin = Math.min(360, gasMargin + dt * 6.5);
    } else if (selectedMode === 'gemgrab') {
      // Gem Grab Mine Spawner
      gemMineTimer -= dt;
      if (gemMineTimer <= 0) {
        gemMineTimer = 3.2;
        pickups.push({
          kind: 'gem',
          x: WORLD_W / 2 + (Math.random() - 0.5) * 44,
          y: WORLD_H / 2 + (Math.random() - 0.5) * 44,
          bob: 0
        });
      }
    } else if (selectedMode === 'brawlball') {
      if (goalFreezeTimer > 0) {
        goalFreezeTimer -= dt;
        if (goalFreezeTimer <= 0) {
          resetBrawlBallRound();
        }
        return;
      }
      brawlBallTime = Math.max(0, brawlBallTime - dt);
    }

    // Update all units
    units.forEach((u) => {
      if (!u.alive) {
        if ((selectedMode === 'gemgrab' || selectedMode === 'brawlball') && u.respawnTimer > 0) {
          u.respawnTimer -= dt;
          if (u.respawnTimer <= 0) {
            u.alive = true;
            u.hp = u.maxHp;
            u.ammo = 3;
            u.x = u.team === 0 ? 150 : WORLD_W - 150;
            u.y = WORLD_H / 2 + (Math.random() - 0.5) * 180;
            if (u.isPlayer) addPopup(u.x, u.y - 30, '부활 완료!', '#4ade80');
          }
        }
        return;
      }

      if (u.stunTimer > 0) { u.stunTimer -= dt; return; }
      if (u.gadgetTimer > 0) u.gadgetTimer -= dt;
      if (u.repulseTimer > 0) u.repulseTimer -= dt;
      if (u.speedBoostTimer > 0) u.speedBoostTimer -= dt;

      // Ammo reload
      const def = BRAWLERS[u.brawlerId];
      if (u.ammo < 3) {
        u.reloadProgress += dt / def.reloadTime;
        if (u.reloadProgress >= 1) {
          u.ammo++;
          u.reloadProgress = 0;
        }
      }

      // Passive Brawl Stars HP regen out of combat
      if (u.healDelay > 0) {
        u.healDelay -= dt;
      } else if (u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.12 * dt);
      }

      // Airborne Super glide (Eunchan Balloon Air Raid / Minjun Air Dunk)
      if (u.airborneTimer > 0) {
        u.airborneTimer -= dt;
        const p = 1 - Math.max(0, u.airborneTimer / u.airborneMax);
        u.x = u.airStartX + (u.airTargetX - u.airStartX) * p;
        u.y = u.airStartY + (u.airTargetY - u.airStartY) * p;

        if (u.airborneTimer <= 0) {
          if (u.airType === 'balloon') {
            // Drop 3 explosive Golden Balloons!
            window.BrawlAudio.sfxBalloonBoom();
            for (let b = 0; b < 3; b++) {
              const bx = u.x + (b - 1) * 46;
              const by = u.y + (b % 2 === 0 ? -15 : 20);
              zones.push({ kind: 'explosion', x: bx, y: by, r: 58, life: 0.38, maxLife: 0.38, color: '#facc15' });
              units.forEach((other) => {
                if (other.alive && other.team !== u.team && Math.hypot(other.x - bx, other.y - by) < 62) {
                  applyDamage(other, Math.round(def.superSkill.damage * (1 + u.cubes * 0.1)), u);
                }
              });
            }
          } else if (u.airType === 'dunk') {
            // Yellow Basketball Slam Dunk Shockwave!
            window.BrawlAudio.sfxDunk();
            zones.push({ kind: 'explosion', x: u.x, y: u.y, r: 95, life: 0.42, maxLife: 0.42, color: '#facc15' });
            units.forEach((other) => {
              if (other.alive && other.team !== u.team && Math.hypot(other.x - u.x, other.y - u.y) < 100) {
                applyDamage(other, Math.round(def.superSkill.damage * (1 + u.cubes * 0.1)), u);
                other.stunTimer = 0.7;
              }
            });
          }
        }
        return;
      }

      if (u.isRemote) {
        // Remote human player position is synced via /api/room/sync
        return;
      }

      // Movement
      let mx = 0, my = 0;
      if (u.isPlayer) {
        if (keys.w) my -= 1;
        if (keys.s) my += 1;
        if (keys.a) mx -= 1;
        if (keys.d) mx += 1;
        if (Math.abs(joyMoveX) > 0.1 || Math.abs(joyMoveY) > 0.1) {
          mx = joyMoveX;
          my = joyMoveY;
        }
        u.aimAngle = Math.atan2(mouseY + camY - u.y, mouseX + camX - u.x);
      } else {
        const aiMove = runBotAI(u, dt);
        mx = aiMove.mx;
        my = aiMove.my;
      }

      const len = Math.hypot(mx, my);
      u.isMoving = len > 0.05;
      if (u.isMoving) {
        const spd = def.speed * (u.speedBoostTimer > 0 ? 1.35 : 1);
        const nx = (mx / len) * spd;
        const ny = (my / len) * spd;
        u.x += nx;
        resolveObstacleCollisions(u);
        u.y += ny;
        resolveObstacleCollisions(u);
        u.walkPhase += dt * 13;
      }

      u.x = Math.max(24, Math.min(WORLD_W - 24, u.x));
      u.y = Math.max(24, Math.min(WORLD_H - 24, u.y));

      // Showdown Poison Gas damage
      if (selectedMode === 'showdown' && gasMargin > 0) {
        if (u.x < gasMargin || u.x > WORLD_W - gasMargin || u.y < gasMargin || u.y > WORLD_H - gasMargin) {
          u.hp -= 550 * dt;
          if (u.hp <= 0) applyDamage(u, 100, null);
        }
      }
    });

    // Jo Eun-chan Noise Cancelling destroys enemy projectiles inside dome!
    units.forEach((u) => {
      if (u.alive && u.brawlerId === 'eunchan' && u.gadgetTimer > 0) {
        projectiles = projectiles.filter((pr) => {
          if (pr.owner.team === u.team) return true;
          if (Math.hypot(pr.x - u.x, pr.y - u.y) < 34) {
            spawnParticles(pr.x, pr.y, '#38bdf8', 5);
            return false;
          }
          return true;
        });
      }
    });

    // Update Projectiles
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const pr = projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx;
      pr.y += pr.vy;

      // Wall collision (Basketball bounces!)
      let hitWall = false;
      if (pr.x < 12 || pr.x > WORLD_W - 12) {
        if (pr.bounces > 0) { pr.vx = -pr.vx; pr.bounces--; } else hitWall = true;
      }
      if (pr.y < 12 || pr.y > WORLD_H - 12) {
        if (pr.bounces > 0) { pr.vy = -pr.vy; pr.bounces--; } else hitWall = true;
      }
      for (const obs of obstacles) {
        if (pr.x + pr.r > obs.x && pr.x - pr.r < obs.x + obs.w && pr.y + pr.r > obs.y && pr.y - pr.r < obs.y + obs.h) {
          if (pr.bounces > 0) {
            const cx = obs.x + obs.w / 2;
            const cy = obs.y + obs.h / 2;
            if (Math.abs(pr.x - cx) / obs.w > Math.abs(pr.y - cy) / obs.h) pr.vx = -pr.vx;
            else pr.vy = -pr.vy;
            pr.bounces--;
          } else {
            hitWall = true;
          }
          break;
        }
      }

      if (hitWall || pr.life <= 0) {
        projectiles.splice(i, 1);
        continue;
      }

      // Hit crates
      let consumed = false;
      for (let c = crates.length - 1; c >= 0; c--) {
        const cr = crates[c];
        if (pr.x + pr.r > cr.x && pr.x - pr.r < cr.x + cr.w && pr.y + pr.r > cr.y && pr.y - pr.r < cr.y + cr.h) {
          if (!pr.hitIds.has(cr)) {
            pr.hitIds.add(cr);
            cr.hp -= pr.damage;
            spawnParticles(pr.x, pr.y, '#facc15', 5);
            if (cr.hp <= 0) {
              pickups.push({ kind: 'cube', x: cr.x + 20, y: cr.y + 20, bob: 0 });
              crates.splice(c, 1);
            }
            if (!pr.pierce) { consumed = true; break; }
          }
        }
      }
      if (consumed) { projectiles.splice(i, 1); continue; }

      // Hit enemies
      for (const u of units) {
        if (!u.alive || u.team === pr.owner.team || u.airborneTimer > 0) continue;
        if (Math.hypot(u.x - pr.x, u.y - pr.y) < u.r + pr.r) {
          if (!pr.hitIds.has(u)) {
            pr.hitIds.add(u);
            applyDamage(u, pr.damage, pr.owner);
            spawnParticles(pr.x, pr.y, '#fff', 6);
            if (!pr.pierce) { consumed = true; break; }
          }
        }
      }
      if (consumed) projectiles.splice(i, 1);
    }

    // Update Zones (Gravity Black Hole & Explosions)
    for (let i = zones.length - 1; i >= 0; i--) {
      const z = zones[i];
      z.life -= dt;
      if (z.kind === 'gravity') {
        z.tickTimer += dt;
        const doDmg = z.tickTimer >= 0.45;
        if (doDmg) z.tickTimer = 0;

        units.forEach((u) => {
          if (!u.alive || u.team === z.owner.team || u.airborneTimer > 0) return;
          const dx = z.x - u.x;
          const dy = z.y - u.y;
          const d = Math.hypot(dx, dy);
          if (d < z.r) {
            if (d > 8) {
              u.x += (dx / d) * 1.4;
              u.y += (dy / d) * 1.4;
            }
            if (doDmg) applyDamage(u, z.damage, z.owner);
          }
        });
      }
      if (z.life <= 0) zones.splice(i, 1);
    }

    // Update Pickups (Power Cubes & Gems)
    for (let i = pickups.length - 1; i >= 0; i--) {
      const pk = pickups[i];
      pk.bob += dt * 4;
      for (const u of units) {
        if (!u.alive || u.airborneTimer > 0) continue;
        if (Math.hypot(u.x - pk.x, u.y - pk.y) < 28) {
          if (pk.kind === 'cube') {
            u.cubes++;
            u.maxHp += 400;
            u.hp += 400;
            if (u.isPlayer) window.BrawlAudio.sfxPickup();
            addPopup(u.x, u.y - 26, '⚡ 파워큐브 +1', '#4ade80');
          } else {
            u.gems++;
            if (u.isPlayer) window.BrawlAudio.sfxPickup();
            addPopup(u.x, u.y - 26, '💎 +1', '#c084fc');
          }
          pickups.splice(i, 1);
          break;
        }
      }
    }

    // Update Brawl Ball physics & goals!
    if (selectedMode === 'brawlball' && ball) {
      updateBrawlBall(dt);
    }

    // Particles & Popups
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      popups[i].y -= dt * 26;
      popups[i].life -= dt;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }

    // Smooth camera follow
    camX += (player.x - VIEW_W / 2 - camX) * 0.14;
    camY += (player.y - VIEW_H / 2 - camY) * 0.14;
    camX = Math.max(0, Math.min(WORLD_W - VIEW_W, camX));
    camY = Math.max(0, Math.min(WORLD_H - VIEW_H, camY));

    checkMatchWinConditions(dt);
    updateArenaHUD();
  }

  function updateBrawlBall(dt) {
    if (ball.pickupLock > 0) ball.pickupLock -= dt;
    if (ball.carrier) {
      if (!ball.carrier.alive || ball.carrier.stunTimer > 0 || ball.carrier.airborneTimer > 0) {
        ball.carrier = null;
      } else {
        ball.x = ball.carrier.x + Math.cos(ball.carrier.aimAngle) * 20;
        ball.y = ball.carrier.y + Math.sin(ball.carrier.aimAngle) * 20;
        ball.vx = 0;
        ball.vy = 0;
      }
    } else {
      ball.x += ball.vx;
      ball.y += ball.vy;
      ball.vx *= 0.965;
      ball.vy *= 0.965;
      if (Math.hypot(ball.vx, ball.vy) < 2) ball.isSuperShot = false;

      // Wall bounce (leave goal mouth open!)
      const inGoalMouthY = Math.abs(ball.y - WORLD_H / 2) < 92;
      if (ball.y < 20 || ball.y > WORLD_H - 20) {
        ball.vy = -ball.vy;
        ball.y = Math.max(20, Math.min(WORLD_H - 20, ball.y));
      }
      if (!inGoalMouthY) {
        if (ball.x < 20 || ball.x > WORLD_W - 20) {
          ball.vx = -ball.vx;
          ball.x = Math.max(20, Math.min(WORLD_W - 20, ball.x));
        }
      }
      for (const obs of obstacles) {
        if (ball.x + ball.r > obs.x && ball.x - ball.r < obs.x + obs.w && ball.y + ball.r > obs.y && ball.y - ball.r < obs.y + obs.h) {
          const cx = obs.x + obs.w / 2;
          const cy = obs.y + obs.h / 2;
          if (Math.abs(ball.x - cx) / obs.w > Math.abs(ball.y - cy) / obs.h) ball.vx = -ball.vx;
          else ball.vy = -ball.vy;
          ball.x += ball.vx;
          ball.y += ball.vy;
        }
      }

      // Pickup check
      if (ball.pickupLock <= 0) {
        for (const u of units) {
          if (u.alive && u.airborneTimer <= 0 && u.stunTimer <= 0 && Math.hypot(u.x - ball.x, u.y - ball.y) < 26) {
            ball.carrier = u;
            ball.isSuperShot = false;
            window.BrawlAudio.sfxPickup();
            break;
          }
        }
      }
    }

    // Goal Detection (works both on kicked ball AND walking/dribbling directly into the goal!)
    const checkX = ball.carrier ? ball.carrier.x : ball.x;
    const checkY = ball.carrier ? ball.carrier.y : ball.y;
    const inLeftGoal = (Math.abs(ball.y - WORLD_H / 2) < 92 && ball.x < 38) ||
                       (ball.carrier && Math.abs(checkY - WORLD_H / 2) < 92 && checkX < 42);
    const inRightGoal = (Math.abs(ball.y - WORLD_H / 2) < 92 && ball.x > WORLD_W - 38) ||
                        (ball.carrier && Math.abs(checkY - WORLD_H / 2) < 92 && checkX > WORLD_W - 42);

    if (inLeftGoal) {
      redGoals++;
      triggerGoal('상대팀 GOAL!! ⚽');
    } else if (inRightGoal) {
      blueGoals++;
      triggerGoal('우리팀 GOAL!! ⚽🎉');
    }
  }

  function triggerGoal(text) {
    goalFreezeTimer = 1.8;
    goalBannerText = text;
    ball.carrier = null;
    ball.vx = 0;
    ball.vy = 0;
    window.BrawlAudio.sfxGoal();
    spawnParticles(ball.x, ball.y, '#facc15', 26);
    const banner = document.getElementById('countdown-banner');
    banner.classList.remove('hidden');
    banner.textContent = text;
  }

  function resetBrawlBallRound() {
    document.getElementById('countdown-banner').classList.add('hidden');
    goalBannerText = '';
    if (blueGoals >= 2) {
      endMatch(true, '⚽ 2:0 브롤볼 승리!!');
      return;
    }
    if (redGoals >= 2) {
      endMatch(false, '⚽ 상대팀이 먼저 2골을 넣었다...');
      return;
    }
    ball = { x: WORLD_W / 2, y: WORLD_H / 2, vx: 0, vy: 0, r: 12, carrier: null, pickupLock: 0, isSuperShot: false };
    const blueSpawns = [[160, WORLD_H / 2], [200, WORLD_H / 2 - 140], [200, WORLD_H / 2 + 140]];
    const redSpawns = [[WORLD_W - 160, WORLD_H / 2], [WORLD_W - 200, WORLD_H / 2 - 140], [WORLD_W - 200, WORLD_H / 2 + 140]];
    let bi = 0, ri = 0;
    units.forEach((u) => {
      u.alive = true;
      u.hp = u.maxHp;
      u.ammo = 3;
      const sp = u.team === 0 ? blueSpawns[bi++] : redSpawns[ri++];
      u.x = sp[0];
      u.y = sp[1];
    });
  }

  function runBotAI(u, dt) {
    u.aiShootCd -= dt;
    u.aiWanderTimer -= dt;
    if (u.aiWanderTimer <= 0) {
      u.aiWanderTimer = 0.8 + Math.random() * 1.1;
      u.aiWanderAngle = Math.random() * Math.PI * 2;
    }

    // Find nearest visible enemy
    let nearest = null;
    let nearestDist = 9999;
    units.forEach((other) => {
      if (!other.alive || other.team === u.team) return;
      if (isInBush(other) && Math.hypot(other.x - u.x, other.y - u.y) > 95) return;
      const d = Math.hypot(other.x - u.x, other.y - u.y);
      if (d < nearestDist) { nearestDist = d; nearest = other; }
    });

    // Seek nearby pickup if safe
    let targetPickup = null;
    if (pickups.length > 0) {
      let bestD = 260;
      pickups.forEach((pk) => {
        const d = Math.hypot(pk.x - u.x, pk.y - u.y);
        if (d < bestD) { bestD = d; targetPickup = pk; }
      });
    }

    let mx = Math.cos(u.aiWanderAngle) * 0.6;
    let my = Math.sin(u.aiWanderAngle) * 0.6;

    // Brawl Ball AI: dribble & shoot toward enemy goal!
    if (selectedMode === 'brawlball' && ball) {
      if (ball.carrier === u) {
        const goalX = u.team === 0 ? WORLD_W - 25 : 25;
        const goalY = WORLD_H / 2;
        const ga = Math.atan2(goalY - u.y, goalX - u.x);
        u.aimAngle = ga;
        mx = Math.cos(ga);
        my = Math.sin(ga);
        if (Math.hypot(goalX - u.x, goalY - u.y) < 280) {
          kickBall(u, ga, u.superCharge >= 100);
        }
        return { mx, my };
      } else if (!ball.carrier && (!nearest || Math.hypot(ball.x - u.x, ball.y - u.y) < nearestDist + 80)) {
        mx = ball.x - u.x;
        my = ball.y - u.y;
      }
    }

    // Avoid showdown gas
    if (selectedMode === 'showdown') {
      if (u.x < gasMargin + 60) mx = 1;
      if (u.x > WORLD_W - gasMargin - 60) mx = -1;
      if (u.y < gasMargin + 60) my = 1;
      if (u.y > WORLD_H - gasMargin - 60) my = -1;
    }

    if (targetPickup) {
      mx = targetPickup.x - u.x;
      my = targetPickup.y - u.y;
    } else if (nearest) {
      const a = Math.atan2(nearest.y - u.y, nearest.x - u.x);
      u.aimAngle = a;
      if (nearestDist > 210) {
        mx = Math.cos(a);
        my = Math.sin(a);
      } else if (nearestDist < 120) {
        mx = -Math.cos(a);
        my = -Math.sin(a);
      }

      if (u.aiShootCd <= 0 && nearestDist < 290) {
        u.aiShootCd = 0.95 + Math.random() * 0.65;
        if (u.superCharge >= 100) {
          fireSuper(u, nearest.x, nearest.y);
        } else {
          fireMainAttack(u, a + (Math.random() - 0.5) * 0.14);
        }
      }
      if (u.hp < u.maxHp * 0.45 && u.gadgetsLeft > 0 && nearestDist < 160) {
        fireGadget(u);
      }
    }

    return { mx, my };
  }

  function resolveObstacleCollisions(u) {
    for (const obs of obstacles) {
      const closestX = Math.max(obs.x, Math.min(u.x, obs.x + obs.w));
      const closestY = Math.max(obs.y, Math.min(u.y, obs.y + obs.h));
      const dx = u.x - closestX;
      const dy = u.y - closestY;
      const d = Math.hypot(dx, dy);
      if (d < u.r && d > 0.001) {
        u.x += (dx / d) * (u.r - d);
        u.y += (dy / d) * (u.r - d);
      }
    }
  }

  function isInBush(u) {
    return bushes.some((b) => u.x > b.x && u.x < b.x + b.w && u.y > b.y && u.y < b.y + b.h);
  }

  function checkMatchWinConditions(dt) {
    if (selectedMode === 'showdown') {
      const aliveUnits = units.filter((u) => u.alive);
      if (!player.alive) {
        const rank = aliveUnits.length + 1;
        endMatch(false, `${rank}위! 아쉽게 탈락했어요`);
      } else if (aliveUnits.length <= 1) {
        endMatch(true, '🏆 1위! 학교 쇼다운 우승!');
      }
    } else if (selectedMode === 'brawlball') {
      if (brawlBallTime <= 0 && goalFreezeTimer <= 0) {
        if (blueGoals > redGoals) endMatch(true, `⚽ ${blueGoals}:${redGoals} 브롤볼 승리!`);
        else if (redGoals > blueGoals) endMatch(false, `⚽ ${blueGoals}:${redGoals} 아쉽게 패배...`);
        else endMatch(true, `⚽ ${blueGoals}:${redGoals} 무승부!`);
      }
    } else {
      const blueGems = units.filter((u) => u.team === 0 && u.alive).reduce((s, u) => s + u.gems, 0);
      const redGems = units.filter((u) => u.team === 1 && u.alive).reduce((s, u) => s + u.gems, 0);

      if (blueGems >= 10 && blueGems > redGems) {
        if (countdownTeam !== 0) { countdownTeam = 0; countdownTimer = 15; }
      } else if (redGems >= 10 && redGems > blueGems) {
        if (countdownTeam !== 1) { countdownTeam = 1; countdownTimer = 15; }
      } else {
        countdownTeam = null;
      }

      if (countdownTeam !== null) {
        countdownTimer -= dt;
        const banner = document.getElementById('countdown-banner');
        banner.classList.remove('hidden');
        banner.textContent = `${countdownTeam === 0 ? '우리팀' : '상대팀'} 승리까지 ${Math.ceil(countdownTimer)}초!`;
        if (countdownTimer <= 0) {
          endMatch(countdownTeam === 0, countdownTeam === 0 ? '💎 보석 쟁탈전 승리!!' : '상대팀이 보석을 지켜냈다...');
        }
      } else {
        document.getElementById('countdown-banner').classList.add('hidden');
      }
    }
  }

  async function endMatch(victory, titleText) {
    matchEnded = true;
    if (victory) window.BrawlAudio.sfxVictory();
    else window.BrawlAudio.sfxDefeat();

    const trophyDelta = victory ? 10 : Math.max(-3, player.kills - 2);
    if (currentAccount) {
      try {
        const res = await apiPost('/api/stats', {
          nickname: currentAccount.name,
          trophyDelta,
          victory,
          kills: player.kills
        });
        if (res.ok && res.account) {
          currentAccount = res.account;
          sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(currentAccount));
          updateProfileUI();
        }
      } catch { }
    }

    document.getElementById('result-badge').textContent = victory ? 'VICTORY!' : 'DEFEAT...';
    document.getElementById('result-title').textContent = titleText;
    document.getElementById('result-photo').src = BRAWLERS[player.brawlerId].photo;
    document.getElementById('result-stats').innerHTML =
      `플레이어: <strong>${player.name}</strong><br>` +
      `트로피: <strong>${trophyDelta >= 0 ? '+' + trophyDelta : trophyDelta} 🏆</strong><br>` +
      `처치 수: <strong>${player.kills} K.O.</strong> · 피해: <strong>${player.damageDealt.toLocaleString()}</strong>`;
    document.getElementById('result-overlay').classList.remove('hidden');
  }

  function updateArenaHUD() {
    if (!player) return;
    document.getElementById('hud-hp-fill').style.width = `${Math.max(0, (player.hp / player.maxHp) * 100)}%`;
    document.getElementById('hud-hp-text').textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
    document.getElementById('hud-cubes').textContent = `⚡ 파워큐브 ${player.cubes}`;
    document.getElementById('hud-my-gems').textContent = `💎 ${player.gems}`;

    if (selectedMode === 'showdown') {
      const aliveCount = units.filter((u) => u.alive).length;
      document.getElementById('hud-mode-pill').textContent = `생존자 ${aliveCount} / 6`;
    } else if (selectedMode === 'brawlball') {
      document.getElementById('hud-mode-pill').textContent = !player.alive
        ? `부활 대기 ${Math.ceil(player.respawnTimer)}초`
        : `⚽ 브롤볼 ${Math.ceil(brawlBallTime)}초`;
      document.getElementById('score-blue').textContent = blueGoals;
      document.getElementById('score-red').textContent = redGoals;
    } else {
      const blueGems = units.filter((u) => u.team === 0 && u.alive).reduce((s, u) => s + u.gems, 0);
      const redGems = units.filter((u) => u.team === 1 && u.alive).reduce((s, u) => s + u.gems, 0);
      document.getElementById('hud-mode-pill').textContent = !player.alive
        ? `부활 대기 ${Math.ceil(player.respawnTimer)}초`
        : '3v3 젬 그랩';
      document.getElementById('score-blue').textContent = blueGems;
      document.getElementById('score-red').textContent = redGems;
    }

    // 3 Ammo slots
    for (let i = 0; i < 3; i++) {
      const el = document.getElementById(`ammo-${i}`);
      if (i < Math.floor(player.ammo)) {
        el.style.width = '100%';
        el.classList.add('full');
      } else if (i === Math.floor(player.ammo)) {
        el.style.width = `${player.reloadProgress * 100}%`;
        el.classList.remove('full');
      } else {
        el.style.width = '0%';
        el.classList.remove('full');
      }
    }

    // Super ring
    const supPct = Math.floor(player.superCharge);
    document.getElementById('super-pct').textContent = supPct >= 100 ? 'READY [E]' : `${supPct}% [E]`;
    document.getElementById('super-ring-prog').style.strokeDashoffset = 220 - (220 * supPct) / 100;
    document.getElementById('btn-super').classList.toggle('ready', supPct >= 100);

    // Gadget count
    document.getElementById('gadget-count').textContent = player.gadgetsLeft;
    document.getElementById('btn-gadget').classList.toggle('empty', player.gadgetsLeft <= 0);
  }

  // ================= RENDER ARENA =================
  function renderArena() {
    if (!inGame) return;
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);

    ctx.save();
    ctx.translate(-Math.floor(camX), -Math.floor(camY));

    // School Courtyard / Soccer Pitch Floor
    ctx.fillStyle = selectedMode === 'brawlball' ? '#3a9d5c' : '#d9b382';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Subtle court tiles or turf stripes
    if (selectedMode === 'brawlball') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      for (let x = 0; x < WORLD_W; x += 128) {
        ctx.fillRect(x, 0, 64, WORLD_H);
      }
    } else {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.06)';
      ctx.lineWidth = 1;
      for (let x = 0; x < WORLD_W; x += 64) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD_H); ctx.stroke();
      }
      for (let y = 0; y < WORLD_H; y += 64) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD_W, y); ctx.stroke();
      }
    }

    // Center School Circle & Line!
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(WORLD_W / 2, WORLD_H / 2, 110, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(WORLD_W / 2, 40);
    ctx.lineTo(WORLD_W / 2, WORLD_H - 40);
    ctx.stroke();

    // Arena border walls
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 16;
    ctx.strokeRect(0, 0, WORLD_W, WORLD_H);

    // Brawl Ball Goalposts (Realistic 3D Net & White Cylindrical Posts)!
    if (selectedMode === 'brawlball') {
      const gy1 = WORLD_H / 2 - 92;
      const gh = 184;
      // Penalty boxes
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 3;
      ctx.strokeRect(12, WORLD_H / 2 - 155, 130, 310);
      ctx.strokeRect(WORLD_W - 142, WORLD_H / 2 - 155, 130, 310);

      drawRealisticGoal(ctx, 0, gy1, 38, gh, true, '#38bdf8');
      drawRealisticGoal(ctx, WORLD_W - 38, gy1, 38, gh, false, '#ff3b5c');
    }

    // Zones (Gravity Black Hole & Explosions)
    zones.forEach((z) => {
      if (z.kind === 'gravity') {
        const pulse = 0.85 + Math.sin(globalTime * 10) * 0.15;
        const grad = ctx.createRadialGradient(z.x, z.y, 10, z.x, z.y, z.r * pulse);
        grad.addColorStop(0, 'rgba(15, 10, 35, 0.9)');
        grad.addColorStop(0.55, 'rgba(147, 51, 234, 0.45)');
        grad.addColorStop(1, 'rgba(147, 51, 234, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.r * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#d8b4fe';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.r * 0.65, globalTime * 4, globalTime * 4 + Math.PI * 1.4);
        ctx.stroke();
      } else if (z.kind === 'explosion') {
        const alpha = Math.max(0, z.life / z.maxLife);
        ctx.fillStyle = `rgba(250, 204, 21, ${alpha * 0.55})`;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.r * (1.2 - alpha * 0.3), 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Bushes (Realistic layered foliage with shadow, leaf clusters & highlights!)
    bushes.forEach((b) => {
      // Soft ground shadow
      ctx.fillStyle = 'rgba(10, 30, 15, 0.28)';
      ctx.beginPath();
      ctx.roundRect(b.x + 4, b.y + 6, b.w, b.h, 22);
      ctx.fill();

      // Deep dark base foliage
      ctx.fillStyle = '#14532d';
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 20);
      ctx.fill();

      // Mid-tone leaf clusters
      const cols = Math.floor((b.w - 20) / 22);
      const rows = Math.floor((b.h - 20) / 22);
      for (let r = 0; r <= rows; r++) {
        for (let c = 0; c <= cols; c++) {
          const lx = b.x + 15 + c * 22 + ((r % 2) * 5 - 2);
          const ly = b.y + 15 + r * 22 + ((c % 2) * 4 - 2);
          ctx.fillStyle = '#166534';
          ctx.beginPath();
          ctx.arc(lx, ly, 15, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#22c55e';
          ctx.beginPath();
          ctx.arc(lx - 2, ly - 3, 10, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#4ade80';
          ctx.beginPath();
          ctx.arc(lx - 4, ly - 5, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });

    // Obstacles (Realistic 3D School Lockers & Wooden Desks!)
    obstacles.forEach((obs) => {
      // Drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
      ctx.beginPath();
      ctx.roundRect(obs.x + 5, obs.y + 8, obs.w, obs.h, 8);
      ctx.fill();

      if (obs.kind === 'locker') {
        // 3D Metallic School Locker
        const grad = ctx.createLinearGradient(obs.x, obs.y, obs.x, obs.y + obs.h);
        grad.addColorStop(0, '#64748b');
        grad.addColorStop(0.25, '#475569');
        grad.addColorStop(1, '#334155');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(obs.x, obs.y, obs.w, obs.h, 7);
        ctx.fill();

        // Top bevel highlight
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.roundRect(obs.x + 2, obs.y + 2, obs.w - 4, 12, 4);
        ctx.fill();

        // Recessed locker doors (2 doors side-by-side)
        const dw = (obs.w - 12) / 2;
        [obs.x + 4, obs.x + 8 + dw].forEach((dx) => {
          ctx.fillStyle = '#3b495e';
          ctx.fillRect(dx, obs.y + 16, dw, obs.h - 21);
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 1;
          ctx.strokeRect(dx, obs.y + 16, dw, obs.h - 21);
          // Ventilation louvers
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(dx + 4, obs.y + 20, dw - 8, 2);
          ctx.fillRect(dx + 4, obs.y + 24, dw - 8, 2);
          // Chrome handle
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(dx + dw - 4, obs.y + obs.h - 16, 2, 6);
        });

        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(obs.x, obs.y, obs.w, obs.h, 7);
        ctx.stroke();
      } else {
        // 3D Wooden School Desk with steel frame & textbook!
        ctx.fillStyle = '#475569';
        ctx.fillRect(obs.x + 4, obs.y + obs.h - 10, 6, 10);
        ctx.fillRect(obs.x + obs.w - 10, obs.y + obs.h - 10, 6, 10);

        const wood = ctx.createLinearGradient(obs.x, obs.y, obs.x, obs.y + obs.h - 6);
        wood.addColorStop(0, '#eab676');
        wood.addColorStop(0.7, '#c68346');
        wood.addColorStop(1, '#8c5321');
        ctx.fillStyle = wood;
        ctx.beginPath();
        ctx.roundRect(obs.x, obs.y, obs.w, obs.h - 6, 6);
        ctx.fill();

        // Wood grain lines
        ctx.strokeStyle = 'rgba(92, 48, 12, 0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(obs.x + 6, obs.y + 10); ctx.lineTo(obs.x + obs.w - 6, obs.y + 10);
        ctx.moveTo(obs.x + 10, obs.y + 22); ctx.lineTo(obs.x + obs.w - 8, obs.y + 22);
        ctx.stroke();

        // Little blue textbook on top of desk!
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(obs.x + 10, obs.y + 8, 16, 12);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(obs.x + 12, obs.y + 10, 12, 2);

        ctx.strokeStyle = '#5c3412';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(obs.x, obs.y, obs.w, obs.h - 6, 6);
        ctx.stroke();
      }
    });

    // Power Cube Crates
    crates.forEach((cr) => {
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.roundRect(cr.x, cr.y, cr.w, cr.h, 6);
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(cr.hp, cr.x + cr.w / 2, cr.y - 6);
    });

    // Pickups (Power Cubes & Gems)
    pickups.forEach((pk) => {
      const py = pk.y + Math.sin(pk.bob) * 3;
      if (pk.kind === 'cube') {
        ctx.fillStyle = '#22c55e';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(pk.x - 10, py - 10, 20, 20, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⚡', pk.x, py + 4);
      } else {
        ctx.fillStyle = '#a855f7';
        ctx.strokeStyle = '#f3e8ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pk.x, py - 11);
        ctx.lineTo(pk.x + 9, py);
        ctx.lineTo(pk.x, py + 11);
        ctx.lineTo(pk.x - 9, py);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    });

    // Units (sorted by Y for clean depth!)
    const sortedUnits = units.filter((u) => u.alive).sort((a, b) => a.y - b.y);
    const playerInBush = isInBush(player);

    sortedUnits.forEach((u) => {
      const uInBush = isInBush(u);
      // Hide enemies in bushes unless player is also nearby
      if (!u.isPlayer && u.team !== player.team && uInBush && Math.hypot(u.x - player.x, u.y - player.y) > 105) {
        return;
      }

      ctx.save();
      if (uInBush) ctx.globalAlpha = 0.55;

      let airH = 0;
      if (u.airborneTimer > 0) {
        const p = 1 - u.airborneTimer / u.airborneMax;
        airH = Math.sin(p * Math.PI) * 58;
      }

      drawBrawler(ctx, u.brawlerId, u.x, u.y, {
        aimAngle: u.aimAngle,
        walkPhase: u.walkPhase,
        isMoving: u.isMoving,
        isAirborne: u.airborneTimer > 0,
        airHeight: airH,
        noiseCancel: u.gadgetTimer > 0 && u.brawlerId === 'eunchan',
        repulseShield: u.repulseTimer > 0 && u.brawlerId === 'chaehwan',
        teamColor: u.isPlayer ? '#38bdf8' : (u.team === player.team ? '#4ade80' : '#ff3b5c')
      });

      // Overhead Name + HP Bar + Gems/Cubes
      const barY = u.y - 44 - airH;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(u.x - 24, barY, 48, 7);
      ctx.fillStyle = u.isPlayer ? '#38bdf8' : (u.team === player.team ? '#4ade80' : '#ff3b5c');
      ctx.fillRect(u.x - 23, barY + 1, 46 * Math.max(0, u.hp / u.maxHp), 5);

      ctx.font = 'bold 11px Noto Sans KR, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000';
      ctx.fillText(u.name, u.x + 1, barY - 4);
      ctx.fillStyle = '#fff';
      ctx.fillText(u.name, u.x, barY - 5);

      if (u.cubes > 0 || u.gems > 0) {
        ctx.font = 'bold 10px sans-serif';
        ctx.fillStyle = u.cubes > 0 ? '#86efac' : '#e9d5ff';
        ctx.fillText(u.cubes > 0 ? `⚡${u.cubes}` : `💎${u.gems}`, u.x, barY - 17);
      }
      ctx.restore();
    });

    // Projectiles
    projectiles.forEach((pr) => {
      if (pr.kind === 'sonic') {
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(pr.angle);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(-6, 0, pr.r, -0.85, 0.85);
        ctx.stroke();
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(-2, 0, pr.r * 0.7, -0.7, 0.7);
        ctx.stroke();
        ctx.restore();
      } else if (pr.kind === 'basketball') {
        drawYellowBasketball(ctx, pr.x, pr.y, pr.r);
      } else {
        // Physics Electromagnetic Wave Orb
        ctx.fillStyle = '#a855f7';
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f3e8ff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    });

    // Draw Brawl Ball!
    if (selectedMode === 'brawlball' && ball) {
      ctx.save();
      ctx.translate(ball.x, ball.y);
      if (ball.isSuperShot) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.45)';
        ctx.beginPath();
        ctx.arc(0, 0, ball.r + 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Classic soccer pentagon
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-6, -5, 2.5, 0, Math.PI * 2);
      ctx.arc(6, -5, 2.5, 0, Math.PI * 2);
      ctx.arc(-5, 6, 2.5, 0, Math.PI * 2);
      ctx.arc(5, 6, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Showdown Poison Gas border
    if (selectedMode === 'showdown' && gasMargin > 0) {
      ctx.fillStyle = 'rgba(34, 197, 94, 0.28)';
      ctx.fillRect(0, 0, WORLD_W, gasMargin);
      ctx.fillRect(0, WORLD_H - gasMargin, WORLD_W, gasMargin);
      ctx.fillRect(0, gasMargin, gasMargin, WORLD_H - gasMargin * 2);
      ctx.fillRect(WORLD_W - gasMargin, gasMargin, gasMargin, WORLD_H - gasMargin * 2);
    }

    // Aim Reticle Line for player
    if (player && player.alive && player.airborneTimer <= 0) {
      ctx.strokeStyle = player.superCharge >= 100 ? 'rgba(250, 204, 21, 0.35)' : 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(player.x, player.y);
      ctx.lineTo(player.x + Math.cos(player.aimAngle) * 180, player.y + Math.sin(player.aimAngle) * 180);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Particles & Popups
    particles.forEach((pt) => {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    });

    popups.forEach((pop) => {
      ctx.font = 'bold 13px Noto Sans KR, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000';
      ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    });

    ctx.restore();
  }

  function drawRealisticGoal(ctx, x, y, w, h, isLeft, teamColor) {
    ctx.save();
    // Dark turf shadow inside goal
    ctx.fillStyle = 'rgba(10, 25, 18, 0.42)';
    ctx.fillRect(x, y, w, h);

    // Diagonal white soccer net mesh
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 1.2;
    for (let d = -h; d < w + h; d += 10) {
      ctx.beginPath();
      ctx.moveTo(x + d, y);
      ctx.lineTo(x + d + h, y + h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + d + h, y);
      ctx.lineTo(x + d, y + h);
      ctx.stroke();
    }
    ctx.restore();

    // Team-colored goal line
    const frontX = isLeft ? x + w : x;
    ctx.strokeStyle = teamColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(frontX, y);
    ctx.lineTo(frontX, y + h);
    ctx.stroke();

    // 3D White steel goal frame & posts
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 5;
    ctx.strokeRect(x, y, w, h);

    // Cylindrical white corner posts with specular highlight
    [[frontX, y], [frontX, y + h]].forEach(([px, py]) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
    ctx.restore();
  }

  function spawnParticles(x, y, color, count = 8) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 4.5,
        vy: (Math.random() - 0.5) * 4.5,
        color,
        size: 2.5 + Math.random() * 2.5,
        life: 0.35 + Math.random() * 0.25
      });
    }
  }

  function addPopup(x, y, text, color = '#fff') {
    popups.push({ x, y, text, color, life: 0.9 });
  }

  // ================= LOOP & EVENTS =================
  let lastTs = performance.now();
  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    renderLobbyPreview(ts);
    update(dt);
    renderArena();
    requestAnimationFrame(loop);
  }

  function getAutoAimAngle(u) {
    // If carrying the Brawl Ball, auto-shoot toward the enemy goalpost!
    if (selectedMode === 'brawlball' && ball && ball.carrier === u) {
      return Math.atan2(WORLD_H / 2 - u.y, (WORLD_W - 25) - u.x);
    }

    let bestTarget = null;
    let bestDist = Infinity;

    units.forEach((other) => {
      if (!other.alive || other.team === u.team) return;
      if (isInBush(other) && Math.hypot(other.x - u.x, other.y - u.y) > 105) return;
      const d = Math.hypot(other.x - u.x, other.y - u.y);
      if (d < bestDist) {
        bestDist = d;
        bestTarget = other;
      }
    });

    if (bestTarget) {
      return Math.atan2(bestTarget.y - u.y, bestTarget.x - u.x);
    }
    return Math.atan2(mouseY + camY - u.y, mouseX + camX - u.x);
  }

  window.addEventListener('keydown', (e) => {
    const c = e.code;
    if (c === 'KeyW' || c === 'ArrowUp') keys.w = true;
    if (c === 'KeyS' || c === 'ArrowDown') keys.s = true;
    if (c === 'KeyA' || c === 'ArrowLeft') keys.a = true;
    if (c === 'KeyD' || c === 'ArrowRight') keys.d = true;

    if (inGame && !matchEnded && player) {
      if (c === 'Space') {
        e.preventDefault();
        const autoAngle = getAutoAimAngle(player);
        player.aimAngle = autoAngle;
        fireMainAttack(player, autoAngle);
      }
      if (c === 'KeyE') {
        e.preventDefault();
        fireSuper(player, mouseX + camX, mouseY + camY);
      }
      if (c === 'KeyF') {
        e.preventDefault();
        fireGadget(player);
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    const c = e.code;
    if (c === 'KeyW' || c === 'ArrowUp') keys.w = false;
    if (c === 'KeyS' || c === 'ArrowDown') keys.s = false;
    if (c === 'KeyA' || c === 'ArrowLeft') keys.a = false;
    if (c === 'KeyD' || c === 'ArrowRight') keys.d = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = ((e.clientX - rect.left) / rect.width) * VIEW_W;
    mouseY = ((e.clientY - rect.top) / rect.height) * VIEW_H;
  });

  canvas.addEventListener('mousedown', (e) => {
    if (!inGame || matchEnded || !player) return;
    if (e.button === 0) {
      const rect = canvas.getBoundingClientRect();
      mouseX = ((e.clientX - rect.left) / rect.width) * VIEW_W;
      mouseY = ((e.clientY - rect.top) / rect.height) * VIEW_H;
      const angle = Math.atan2(mouseY + camY - player.y, mouseX + camX - player.x);
      player.aimAngle = angle;
      fireMainAttack(player, angle);
    }
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  function startOnlineMatchmaking() {
    if (!currentAccount) {
      openAuthModal();
      return;
    }
    const mmOverlay = document.getElementById('matchmaking-overlay');
    const mmPlayers = document.getElementById('mm-players');
    const mmTitle = document.getElementById('mm-title');
    mmOverlay.classList.remove('hidden');

    const names = [currentAccount.name, '현민준3점슛', '문채환E=mc2', '야자탈출러', '급식헌터', '노이즈캔슬링'];
    mmPlayers.innerHTML = '';
    mmTitle.textContent = '플레이어 찾는 중... (1 / 6)';

    names.forEach((n, idx) => {
      setTimeout(() => {
        const chip = document.createElement('div');
        chip.className = 'mm-chip' + (idx === 0 ? ' is-me' : '');
        chip.textContent = idx === 0 ? `★ ${n} (나)` : n;
        mmPlayers.appendChild(chip);
        mmTitle.textContent = `플레이어 찾는 중... (${idx + 1} / 6)`;
        if (idx === names.length - 1) {
          mmTitle.textContent = '매칭 완료! 학교 아레나 입장!';
          setTimeout(() => {
            mmOverlay.classList.add('hidden');
            startMatch();
          }, 350);
        }
      }, idx * 120);
    });
  }

  async function openLeaderboard() {
    const listEl = document.getElementById('leaderboard-list');
    listEl.innerHTML = '<div class="lb-row"><span>서버 랭킹 불러오는 중...</span></div>';
    document.getElementById('leaderboard-overlay').classList.remove('hidden');

    try {
      const res = await fetch('/api/leaderboard');
      const data = await res.json();
      const rows = (data.ok && data.leaderboard) ? data.leaderboard : [];
      listEl.innerHTML = '';
      if (rows.length === 0) {
        listEl.innerHTML = '<div class="lb-row"><span>아직 등록된 플레이어가 없습니다.</span></div>';
        return;
      }
      rows.forEach((entry, idx) => {
        const isMe = currentAccount && entry.name === currentAccount.name;
        const row = document.createElement('div');
        row.className = 'lb-row' + (isMe ? ' is-me' : '');
        row.innerHTML = `<span>#${idx + 1} ${entry.name}${isMe ? ' (나)' : ''}</span><span>🏆 ${entry.trophies}</span>`;
        listEl.appendChild(row);
      });
    } catch {
      listEl.innerHTML = '<div class="lb-row"><span>랭킹을 불러오지 못했습니다.</span></div>';
    }
  }

  // ================= REALTIME MULTIPLAYER ROOM =================
  async function joinMultiplayerRoom() {
    if (!currentAccount) { openAuthModal(); return; }
    const code = (document.getElementById('input-room-code').value || 'SCHOOL1').trim().toUpperCase();
    try {
      const res = await apiPost('/api/room/join', {
        code,
        nickname: currentAccount.name,
        brawlerId: selectedBrawlerId,
        mode: selectedMode
      });
      if (!res.ok) return;
      mpRoomCode = res.room.code;
      mpPlayersList = res.room.players || [];
      mpIsHost = res.room.host === currentAccount.name;
      renderRoomLobby(res.room);
      document.getElementById('room-overlay').classList.remove('hidden');

      if (mpSyncTimer) clearInterval(mpSyncTimer);
      mpSyncTimer = setInterval(pollRoomSync, 70);
    } catch {
      alert('서버와 연결할 수 없습니다.');
    }
  }

  function renderRoomLobby(room) {
    document.getElementById('room-title').textContent = `방 코드: ${room.code}`;
    const listEl = document.getElementById('room-players');
    listEl.innerHTML = '';
    (room.players || []).forEach((p) => {
      const isMe = currentAccount && p.name === currentAccount.name;
      const chip = document.createElement('div');
      chip.className = 'mm-chip' + (isMe ? ' is-me' : '');
      const bName = (BRAWLERS[p.brawlerId] || BRAWLERS.eunchan).name;
      const role = p.name === room.host ? '👑방장' : (p.team === 0 ? '블루팀' : '레드팀');
      chip.textContent = `${p.name} · ${bName} (${role})`;
      listEl.appendChild(chip);
    });
    const startBtn = document.getElementById('btn-room-start');
    startBtn.style.display = mpIsHost ? 'inline-block' : 'none';
    document.getElementById('room-sub').textContent = mpIsHost
      ? '친구들이 다 들어오면 시작 버튼을 누르세요!'
      : '방장이 게임을 시작할 때까지 기다리는 중...';
  }

  async function pollRoomSync() {
    if (!mpRoomCode || !currentAccount) return;
    const payload = {
      code: mpRoomCode,
      nickname: currentAccount.name,
      brawlerId: selectedBrawlerId
    };

    if (inGame && player) {
      payload.state = {
        x: Math.round(player.x),
        y: Math.round(player.y),
        aimAngle: Number(player.aimAngle.toFixed(2)),
        hp: Math.round(player.hp),
        maxHp: player.maxHp,
        isMoving: player.isMoving,
        walkPhase: Number(player.walkPhase.toFixed(2)),
        airborneTimer: Number(player.airborneTimer.toFixed(2)),
        gadgetTimer: Number(player.gadgetTimer.toFixed(2)),
        repulseTimer: Number(player.repulseTimer.toFixed(2)),
        alive: player.alive
      };
      if (pendingNetEvents.length > 0) {
        payload.events = pendingNetEvents.splice(0, pendingNetEvents.length);
      }
      if (mpIsHost && selectedMode === 'brawlball' && ball) {
        payload.worldSync = {
          ballX: Math.round(ball.x),
          ballY: Math.round(ball.y),
          blueGoals,
          redGoals,
          brawlBallTime: Math.ceil(brawlBallTime)
        };
      }
    }

    try {
      const res = await apiPost('/api/room/sync', payload);
      if (!res.ok) return;
      mpPlayersList = res.players || [];
      mpIsHost = res.host === currentAccount.name;

      if (!inGame) {
        renderRoomLobby({ code: mpRoomCode, host: res.host, players: mpPlayersList });
        if (res.started) {
          selectedMode = res.mode || selectedMode;
          document.getElementById('room-overlay').classList.add('hidden');
          startMatch();
        }
      } else {
        // Sync remote human players
        mpPlayersList.forEach((rp) => {
          if (rp.name === currentAccount.name || !rp.state) return;
          const u = units.find((unit) => unit.isRemote && unit.name === rp.name);
          if (u) {
            u.x += (rp.state.x - u.x) * 0.45;
            u.y += (rp.state.y - u.y) * 0.45;
            u.aimAngle = rp.state.aimAngle;
            u.hp = rp.state.hp;
            u.maxHp = rp.state.maxHp;
            u.isMoving = rp.state.isMoving;
            u.walkPhase = rp.state.walkPhase;
            u.airborneTimer = rp.state.airborneTimer;
            u.gadgetTimer = rp.state.gadgetTimer;
            u.repulseTimer = rp.state.repulseTimer;
            u.alive = rp.state.alive;
          }
        });

        // Process remote combat events
        (res.events || []).forEach((ev) => {
          if (ev.from === currentAccount.name || !ev.data || seenNetEventIds.has(ev.data.id)) return;
          seenNetEventIds.add(ev.data.id);
          const sender = units.find((u) => u.isRemote && u.name === ev.from);
          if (!sender) return;
          if (ev.data.kind === 'attack') fireMainAttack(sender, ev.data.angle, true);
          else if (ev.data.kind === 'super') fireSuper(sender, ev.data.tx, ev.data.ty, true);
          else if (ev.data.kind === 'gadget') fireGadget(sender, true);
        });

        // Non-host syncs ball & score from host in Brawl Ball
        if (!mpIsHost && res.worldSync && selectedMode === 'brawlball' && ball && !ball.carrier) {
          ball.x += (res.worldSync.ballX - ball.x) * 0.4;
          ball.y += (res.worldSync.ballY - ball.y) * 0.4;
          blueGoals = res.worldSync.blueGoals;
          redGoals = res.worldSync.redGoals;
        }
      }
    } catch { }
  }

  async function leaveMultiplayerRoom() {
    if (mpSyncTimer) { clearInterval(mpSyncTimer); mpSyncTimer = null; }
    if (mpRoomCode && currentAccount) {
      try { await apiPost('/api/room/leave', { code: mpRoomCode, nickname: currentAccount.name }); } catch { }
    }
    mpRoomCode = null;
    mpIsHost = false;
    document.getElementById('room-overlay').classList.add('hidden');
  }

  function syncMobilePadVisibility() {
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 820;
    const show = mobilePadMode === 'on' || (mobilePadMode === 'auto' && isTouch);
    document.getElementById('mobile-controls').classList.toggle('hidden', !show);
  }

  function initMobileJoysticks() {
    const leftZone = document.getElementById('left-joy-zone');
    const leftStick = document.getElementById('left-joy-stick');
    let leftTouchId = null;

    leftZone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      leftTouchId = e.pointerId;
      leftZone.setPointerCapture(e.pointerId);
      updateLeftJoy(e);
    });
    leftZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== leftTouchId) return;
      updateLeftJoy(e);
    });
    const resetLeft = (e) => {
      if (e.pointerId !== leftTouchId) return;
      leftTouchId = null;
      joyMoveX = 0;
      joyMoveY = 0;
      leftStick.style.transform = 'translate(0px, 0px)';
    };
    leftZone.addEventListener('pointerup', resetLeft);
    leftZone.addEventListener('pointercancel', resetLeft);

    function updateLeftJoy(e) {
      const rect = leftZone.querySelector('.joy-base').getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width / 2 - 12;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > maxR) {
        dx = (dx / d) * maxR;
        dy = (dy / d) * maxR;
      }
      leftStick.style.transform = `translate(${dx}px, ${dy}px)`;
      joyMoveX = dx / maxR;
      joyMoveY = dy / maxR;
    }

    // Right Aim / Fire Joystick (Tap = Auto-Aim, Drag & Release = Manual Aim!)
    const aimZone = document.getElementById('aim-joy-zone');
    const aimStick = document.getElementById('aim-joy-stick');
    let aimTouchId = null;
    let aimDragX = 0, aimDragY = 0;

    aimZone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      aimTouchId = e.pointerId;
      aimZone.setPointerCapture(e.pointerId);
      aimDragX = 0;
      aimDragY = 0;
    });
    aimZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== aimTouchId) return;
      const rect = aimZone.querySelector('.joy-base').getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width / 2 - 12;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > maxR) {
        dx = (dx / d) * maxR;
        dy = (dy / d) * maxR;
      }
      aimStick.style.transform = `translate(${dx}px, ${dy}px)`;
      aimDragX = dx;
      aimDragY = dy;
      if (player && d > 10) {
        player.aimAngle = Math.atan2(dy, dx);
      }
    });
    const releaseAim = (e) => {
      if (e.pointerId !== aimTouchId) return;
      aimTouchId = null;
      aimStick.style.transform = 'translate(0px, 0px)';
      if (inGame && !matchEnded && player) {
        const dragDist = Math.hypot(aimDragX, aimDragY);
        const fireAngle = dragDist > 12 ? Math.atan2(aimDragY, aimDragX) : getAutoAimAngle(player);
        player.aimAngle = fireAngle;
        fireMainAttack(player, fireAngle);
      }
    };
    aimZone.addEventListener('pointerup', releaseAim);
    aimZone.addEventListener('pointercancel', releaseAim);
  }

  document.getElementById('btn-play').addEventListener('click', () => {
    mpRoomCode = null;
    startOnlineMatchmaking();
  });
  document.getElementById('btn-join-room').addEventListener('click', joinMultiplayerRoom);
  document.getElementById('btn-room-start').addEventListener('click', async () => {
    if (!mpRoomCode) return;
    await apiPost('/api/room/start', { code: mpRoomCode, mode: selectedMode });
    document.getElementById('room-overlay').classList.add('hidden');
    startMatch();
  });
  document.getElementById('btn-room-leave').addEventListener('click', leaveMultiplayerRoom);

  document.getElementById('btn-rematch').addEventListener('click', startMatch);
  document.getElementById('btn-back-lobby').addEventListener('click', () => {
    inGame = false;
    leaveMultiplayerRoom();
    arenaScreen.classList.add('hidden');
    lobbyScreen.classList.remove('hidden');
  });
  document.getElementById('btn-exit-game').addEventListener('click', () => {
    inGame = false;
    leaveMultiplayerRoom();
    arenaScreen.classList.add('hidden');
    lobbyScreen.classList.remove('hidden');
  });

  document.getElementById('tab-login').addEventListener('click', () => setAuthMode('login'));
  document.getElementById('tab-register').addEventListener('click', () => setAuthMode('register'));
  document.getElementById('btn-auth-submit').addEventListener('click', submitAuth);
  document.getElementById('input-password').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitAuth();
  });
  document.getElementById('profile-pill').addEventListener('click', openAuthModal);
  document.getElementById('btn-leaderboard').addEventListener('click', openLeaderboard);
  document.getElementById('btn-close-lb').addEventListener('click', () => {
    document.getElementById('leaderboard-overlay').classList.add('hidden');
  });
  document.getElementById('btn-mobile-toggle').addEventListener('click', () => {
    mobilePadMode = mobilePadMode === 'auto' ? 'on' : (mobilePadMode === 'on' ? 'off' : 'auto');
    document.getElementById('btn-mobile-toggle').textContent = `📱 터치패드: ${mobilePadMode.toUpperCase()}`;
    syncMobilePadVisibility();
  });

  document.getElementById('btn-super').addEventListener('click', () => {
    if (inGame && player) fireSuper(player, mouseX + camX, mouseY + camY);
  });
  document.getElementById('btn-gadget').addEventListener('click', () => {
    if (inGame && player) fireGadget(player);
  });

  function toggleMuteAll() {
    const muted = window.BrawlAudio.toggleMute();
    document.getElementById('btn-mute-lobby').textContent = muted ? '🔇 사운드' : '🔊 사운드';
    document.getElementById('btn-mute-game').textContent = muted ? '🔇' : '🔊';
  }
  document.getElementById('btn-mute-lobby').addEventListener('click', toggleMuteAll);
  document.getElementById('btn-mute-game').addEventListener('click', toggleMuteAll);

  initLobby();
  initAuth();
  initMobileJoysticks();
  requestAnimationFrame(loop);
})();
