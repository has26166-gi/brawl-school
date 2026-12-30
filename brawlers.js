// Brawler Definitions & Human-Like 2D Character Renderer
// Based closely on the uploaded photos of 조은찬, 현민준, 문채환!
(function () {
  const BRAWLERS = {
    eunchan: {
      id: 'eunchan',
      name: '조은찬',
      role: '음파 서포터 / 풍선 마스터',
      tag: '음파 · 풍선',
      photo: 'assets/eunchan.jpg',
      color: '#38bdf8',
      desc: '검은 롱패딩과 황금 풍선이 트레이드마크! 넓은 음파로 적을 압박하고 노이즈캔슬링으로 탄환을 차단합니다.',
      maxHp: 5200,
      speed: 1.85,
      reloadTime: 1.15,
      attack: {
        name: '일반공격: 음파 공격',
        desc: '부채꼴로 퍼지는 관통 음파 웨이브를 발사해 여러 적을 동시에 타격합니다. (피해 640)',
        damage: 640,
        range: 235
      },
      superSkill: {
        name: '특수공격: 황금풍선 공습',
        icon: '🎈',
        desc: '3개의 황금 풍선을 타고 공중으로 떠올라 무적이 된 뒤, 목표 지점에 폭탄 풍선 3발을 투하합니다! (폭발당 880)',
        damage: 880
      },
      gadget: {
        name: '가젯: 노이즈 캔슬링',
        icon: '🎧',
        desc: '3.5초간 노이즈 캔슬링 돔을 펼쳐 받는 피해를 65% 줄이고 주변 적 탄환을 즉시 소멸시킵니다!',
        duration: 3.5
      }
    },

    minjun: {
      id: 'minjun',
      name: '현민준',
      role: '농구 스트라이커 / 브루저',
      tag: '노란 농구공',
      photo: 'assets/minjun1.jpg',
      color: '#facc15',
      desc: 'Hana 맨투맨과 회색 후드를 즐겨 입는 농구광! 묵직한 노란색 농구공과 화려한 덩크로 코트를 지배합니다.',
      maxHp: 5800,
      speed: 1.95,
      reloadTime: 1.05,
      attack: {
        name: '일반공격: 옐로우 농구공 슛',
        desc: '벽에 1회 튕기는 강력한 노란색 농구공을 던집니다! (피해 760)',
        damage: 760,
        range: 280
      },
      superSkill: {
        name: '특수공격: 에어 덩크 스매시',
        icon: '🏀',
        desc: '노란 농구공을 쥐고 목표 지점으로 도약해 내리찍으며 광역 충격파와 기절을 입힙니다! (피해 1150)',
        damage: 1150
      },
      gadget: {
        name: '가젯: 페이드어웨이 3점슛',
        icon: '👟',
        desc: '즉시 뒤로 살짝 점프하며 부채꼴로 노란 농구공 3개를 동시에 발사합니다!',
        duration: 0.4
      }
    },

    chaehwan: {
      id: 'chaehwan',
      name: '문채환',
      role: '과학·물리 전략가 / 컨트롤러',
      tag: '물리 · 중력',
      photo: 'assets/chaehwan.jpg',
      color: '#a855f7',
      desc: 'Harion 3선 져지와 노란 슬리퍼 차림의 물리 천재! 전자기 파동과 중력장으로 적의 움직임을 지배합니다.',
      maxHp: 4800,
      speed: 1.8,
      reloadTime: 1.1,
      attack: {
        name: '일반공격: 전자기 파동탄',
        desc: '빠르게 날아가며 적중 시 주변에 물리 공명 스파크를 일으키는 고에너지 탄환! (피해 680)',
        damage: 680,
        range: 310
      },
      superSkill: {
        name: '특수공격: 특이점 중력장',
        icon: '⚛️',
        desc: '목표 지점에 3.5초간 지속되는 블랙홀 중력장을 생성해 적을 중심으로 끌어당기며 지속 피해를 줍니다!',
        damage: 220
      },
      gadget: {
        name: '가젯: 관성 반발력 쉴드',
        icon: '🧲',
        desc: '물리적 반발 파동을 방출해 주변 적을 강하게 밀어내고 2.5초간 이동 속도가 35% 증가합니다!',
        duration: 2.5
      }
    }
  };

  // Preload real photo images so we can optionally draw circular photo badges or crisp portraits
  const photoCache = {};
  Object.values(BRAWLERS).forEach((b) => {
    const img = new Image();
    img.src = b.photo;
    photoCache[b.id] = img;
  });

  // Draw a modern, smooth, human-proportioned Brawl-style character!
  // Facing angle in radians is used for subtle directional look & weapon/arm pose
  function drawBrawler(ctx, brawlerId, x, y, opts = {}) {
    const {
      aimAngle = 0,
      walkPhase = 0,
      isMoving = false,
      isAirborne = false,
      airHeight = 0,
      noiseCancel = false,
      repulseShield = false,
      scale = 1,
      teamColor = '#38bdf8'
    } = opts;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Ground shadow (stays on ground even when airborne!)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 22, 16 - Math.min(6, airHeight * 0.1), 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Team ring under feet
    ctx.strokeStyle = teamColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 21, 18, 8, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Lift character up if jumping/flying!
    ctx.translate(0, -airHeight);

    // Active Noise Cancelling Dome (Jo Eun-chan Gadget)
    if (noiseCancel) {
      ctx.save();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -2, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Active Repulsion Shield (Moon Chae-hwan Gadget)
    if (repulseShield) {
      ctx.save();
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(0, -2, 29, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const legSwing = isMoving ? Math.sin(walkPhase) * 5 : 0;
    const facingLeft = Math.cos(aimAngle) < 0;
    const dir = facingLeft ? -1 : 1;

    // 1) LEGS & SHOES (Human proportions)
    drawHumanLegs(ctx, brawlerId, legSwing);

    // 2) TORSO & EXACT PHOTO OUTFIT
    drawHumanTorso(ctx, brawlerId, dir, aimAngle);

    // 3) HUMAN HEAD & FACE (Matching each person's photo!)
    drawHumanHead(ctx, brawlerId, dir, noiseCancel);

    // 4) GOLDEN BALLOONS IF EUNCHAN IS AIRBORNE IN SUPER!
    if (brawlerId === 'eunchan' && isAirborne) {
      drawThreeGoldenBalloons(ctx, walkPhase);
    }

    // 5) YELLOW BASKETBALL IN HAND FOR MINJUN!
    if (brawlerId === 'minjun') {
      const handX = Math.cos(aimAngle) * 16;
      const handY = 2 + Math.sin(aimAngle) * 10;
      drawYellowBasketball(ctx, handX, handY, 7.5);
    }

    ctx.restore();
  }

  function drawHumanLegs(ctx, id, swing) {
    if (id === 'chaehwan') {
      // Navy shorts + bare knees + white Nike socks + yellow/beige slippers!
      ctx.fillStyle = '#172038';
      ctx.fillRect(-10, 8, 9, 8);
      ctx.fillRect(1, 8, 9, 8);

      // Bare legs
      ctx.fillStyle = '#f2c19e';
      ctx.fillRect(-8, 15 + swing * 0.4, 6, 6);
      ctx.fillRect(2, 15 - swing * 0.4, 6, 6);

      // White socks
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-8, 19 + swing * 0.4, 6, 4);
      ctx.fillRect(2, 19 - swing * 0.4, 6, 4);

      // Yellow/beige slippers
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.roundRect(-9, 22 + swing * 0.4, 8, 4, 2);
      ctx.roundRect(1, 22 - swing * 0.4, 8, 4, 2);
      ctx.fill();
    } else {
      // Black pants & sneakers with white soles (Eunchan & Minjun)
      ctx.fillStyle = '#161822';
      ctx.fillRect(-9, 10 + swing * 0.5, 7, 11);
      ctx.fillRect(2, 10 - swing * 0.5, 7, 11);

      // Shoes
      ctx.fillStyle = '#0f1017';
      ctx.beginPath();
      ctx.roundRect(-10, 19 + swing * 0.5, 9, 5, 2);
      ctx.roundRect(1, 19 - swing * 0.5, 9, 5, 2);
      ctx.fill();
      // White sole
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(-10, 23 + swing * 0.5, 9, 1.5);
      ctx.fillRect(1, 23 - swing * 0.5, 9, 1.5);
    }
  }

  function drawHumanTorso(ctx, id, dir, aimAngle) {
    if (id === 'eunchan') {
      // Long Black Padded Coat (롱패딩) + Grey Hoodie Collar + White Left Chest Emblem
      ctx.fillStyle = '#181a24';
      ctx.beginPath();
      ctx.roundRect(-14, -7, 28, 25, 6);
      ctx.fill();
      ctx.strokeStyle = '#0b0c12';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Puffer horizontal seams
      ctx.strokeStyle = '#2c3040';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-12, 0); ctx.lineTo(12, 0);
      ctx.moveTo(-12, 7); ctx.lineTo(12, 7);
      ctx.moveTo(0, -5); ctx.lineTo(0, 17); // zipper
      ctx.stroke();

      // Grey hoodie collar
      ctx.fillStyle = '#8b93a1';
      ctx.beginPath();
      ctx.roundRect(-8, -9, 16, 6, 3);
      ctx.fill();

      // White school emblem on left chest
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(6, -1, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Arms
      ctx.fillStyle = '#181a24';
      ctx.beginPath();
      ctx.roundRect(-18, -5, 6, 14, 3);
      ctx.roundRect(12, -5, 6, 14, 3);
      ctx.fill();
      // Hands
      ctx.fillStyle = '#f5c6a5';
      ctx.beginPath();
      ctx.arc(-15, 10, 3, 0, Math.PI * 2);
      ctx.arc(15, 10, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'minjun') {
      // "Hana" Grey + Navy Raglan Sweatshirt + Backpack straps (from photo 2!)
      ctx.fillStyle = '#cbd5e1'; // light grey torso
      ctx.beginPath();
      ctx.roundRect(-13, -7, 26, 20, 5);
      ctx.fill();

      // Navy raglan sleeves
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect(-17, -6, 7, 15, 3);
      ctx.roundRect(10, -6, 7, 15, 3);
      ctx.fill();

      // Backpack straps
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-10, -7, 3, 16);
      ctx.fillRect(7, -7, 3, 16);

      // "Hana" green chest text!
      ctx.fillStyle = '#14532d';
      ctx.font = 'bold 7px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Hana', 0, 4);

      // Hands
      ctx.fillStyle = '#eab38f';
      ctx.beginPath();
      ctx.arc(-14, 10, 3, 0, Math.PI * 2);
      ctx.arc(14, 10, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 문채환: Black 3-stripe track jacket ("Harion") zipped up to neck!
      ctx.fillStyle = '#11131a';
      ctx.beginPath();
      ctx.roundRect(-13, -7, 26, 20, 5);
      ctx.fill();

      // High zip-up collar
      ctx.fillStyle = '#1c1f29';
      ctx.fillRect(-6, -10, 12, 5);

      // Arms with iconic white 3 stripes!
      ctx.fillStyle = '#11131a';
      ctx.beginPath();
      ctx.roundRect(-17, -6, 6, 15, 3);
      ctx.roundRect(11, -6, 6, 15, 3);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-16, -5, 1.2, 12);
      ctx.fillRect(-14, -5, 1.2, 12);
      ctx.fillRect(13, -5, 1.2, 12);
      ctx.fillRect(15, -5, 1.2, 12);

      // "Harion" chest logo
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'italic bold 5.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Harion', 5, 1);

      // Hands
      ctx.fillStyle = '#f2c19e';
      ctx.beginPath();
      ctx.arc(-14, 10, 3, 0, Math.PI * 2);
      ctx.arc(14, 10, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHumanHead(ctx, id, dir, noiseCancel) {
    // Realistic human oval head + ears + neck + distinct hair & face!
    const skin = id === 'minjun' ? '#eab58f' : '#f7cbb0';
    const skinShade = id === 'minjun' ? '#d49a73' : '#dfa888';

    // Ears
    ctx.fillStyle = skinShade;
    ctx.beginPath();
    ctx.arc(-11, -18, 2.8, 0, Math.PI * 2);
    ctx.arc(11, -18, 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Face oval
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(0, -18, 10.5, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (id === 'eunchan') {
      // Full dark bangs slightly parted + bright happy smile!
      ctx.fillStyle = '#181820';
      ctx.beginPath();
      ctx.ellipse(0, -24, 11.2, 7.5, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      // Bang strands
      ctx.beginPath();
      ctx.moveTo(-11, -23);
      ctx.lineTo(-6, -18);
      ctx.lineTo(-2, -21);
      ctx.lineTo(2, -18);
      ctx.lineTo(6, -21);
      ctx.lineTo(11, -23);
      ctx.closePath();
      ctx.fill();

      // Eyebrows & cheerful eyes
      ctx.fillStyle = '#181820';
      ctx.fillRect(-6, -20, 4, 1.3);
      ctx.fillRect(2, -20, 4, 1.3);
      ctx.beginPath();
      ctx.arc(-4 + dir * 0.8, -17.5, 1.6, 0, Math.PI * 2);
      ctx.arc(4 + dir * 0.8, -17.5, 1.6, 0, Math.PI * 2);
      ctx.fill();
      // Nose
      ctx.fillStyle = skinShade;
      ctx.fillRect(-0.8, -16, 1.6, 2.5);
      // Big bright teeth smile (from photo!)
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, -12.5, 4, 0, Math.PI);
      ctx.fill();
      ctx.strokeStyle = '#9e4747';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      // Noise-Cancelling Headphones when Gadget active!
      if (noiseCancel) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, -19, 12.5, Math.PI, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#0ea5e9';
        ctx.beginPath();
        ctx.roundRect(-14, -22, 4, 8, 2);
        ctx.roundRect(10, -22, 4, 8, 2);
        ctx.fill();
      }
    } else if (id === 'minjun') {
      // Short spiky crop / two-block hair + sharp expressive eyes + cool expression!
      ctx.fillStyle = '#181920';
      ctx.beginPath();
      ctx.ellipse(0, -26, 10.5, 6, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      // Spiky short top texture
      for (let i = -8; i <= 8; i += 4) {
        ctx.beginPath();
        ctx.moveTo(i - 2, -28);
        ctx.lineTo(i, -32);
        ctx.lineTo(i + 2, -28);
        ctx.fill();
      }

      // Sharp eyebrows & expressive eyes
      ctx.strokeStyle = '#181920';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-6, -21); ctx.lineTo(-2, -19.8);
      ctx.moveTo(6, -21); ctx.lineTo(2, -19.8);
      ctx.stroke();

      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(-4, -18, 2.3, 1.8, 0, 0, Math.PI * 2);
      ctx.ellipse(4, -18, 2.3, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(-4 + dir * 0.7, -18, 1.2, 0, Math.PI * 2);
      ctx.arc(4 + dir * 0.7, -18, 1.2, 0, Math.PI * 2);
      ctx.fill();

      // Nose & signature pout/smirk
      ctx.fillStyle = skinShade;
      ctx.fillRect(-0.8, -16, 1.8, 2.5);
      ctx.fillStyle = '#a85a52';
      ctx.beginPath();
      ctx.ellipse(0, -12, 2.5, 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 문채환: Fuller rounded bangs parted slightly + calm smart eyes!
      ctx.fillStyle = '#191a22';
      ctx.beginPath();
      ctx.ellipse(0, -24, 12, 8.5, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      // Fuller curved bangs
      ctx.beginPath();
      ctx.moveTo(-12, -22);
      ctx.quadraticCurveTo(-5, -16, 0, -20);
      ctx.quadraticCurveTo(5, -16, 12, -22);
      ctx.lineTo(11, -27);
      ctx.lineTo(-11, -27);
      ctx.closePath();
      ctx.fill();

      // Calm half-lidded cool eyes
      ctx.fillStyle = '#181820';
      ctx.fillRect(-6, -18.5, 4, 1.6);
      ctx.fillRect(2, -18.5, 4, 1.6);
      ctx.fillRect(-5, -19.8, 3, 1);
      ctx.fillRect(2, -19.8, 3, 1);

      // Nose & calm mouth
      ctx.fillStyle = skinShade;
      ctx.fillRect(-1, -16, 2, 2.5);
      ctx.strokeStyle = '#9c5b54';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-2.5, -12);
      ctx.lineTo(2.5, -12);
      ctx.stroke();
    }
  }

  function drawYellowBasketball(ctx, x, y, r = 8) {
    ctx.save();
    ctx.translate(x, y);
    // Bright yellow basketball!
    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.15, 0, 0, r);
    grad.addColorStop(0, '#fef08a');
    grad.addColorStop(0.6, '#facc15');
    grad.addColorStop(1, '#ca8a04');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#422006';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Basketball seams
    ctx.beginPath();
    ctx.moveTo(-r, 0); ctx.lineTo(r, 0);
    ctx.moveTo(0, -r); ctx.lineTo(0, r);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-r * 0.75, 0, r * 0.65, -0.7, 0.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.75, 0, r * 0.65, Math.PI - 0.7, Math.PI + 0.7);
    ctx.stroke();
    ctx.restore();
  }

  function drawThreeGoldenBalloons(ctx, t) {
    const offsets = [
      { bx: -14, by: -48 + Math.sin(t) * 2 },
      { bx: 0, by: -54 + Math.cos(t) * 2 },
      { bx: 14, by: -48 + Math.sin(t + 1.4) * 2 }
    ];
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 1;
    offsets.forEach((o) => {
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(o.bx, o.by + 9);
      ctx.stroke();

      const grad = ctx.createRadialGradient(o.bx - 2, o.by - 3, 1, o.bx, o.by, 10);
      grad.addColorStop(0, '#fef9c3');
      grad.addColorStop(0.55, '#facc15');
      grad.addColorStop(1, '#b45309');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(o.bx, o.by, 7.5, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  window.BrawlerData = {
    BRAWLERS,
    photoCache,
    drawBrawler,
    drawYellowBasketball,
    drawThreeGoldenBalloons
  };
})();
