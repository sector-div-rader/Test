/* ============================================================================
   js/scene3d.js — 商業繪本 2.5D 動態群島海圖 ＋ 4大動作／策略遊戲畫布引擎
   ============================================================================ */
window.Scene3D = (function () {
  /* --------------------------------------------------------------------------
     第一部分：2.5D 商業繪本群島地圖引擎（自然礁湖漸層、S型海浪、4階建築）
     -------------------------------------------------------------------------- */
  let mapCanvas = null;
  let mapCtx = null;
  let mapW = 0;
  let mapH = 0;

  let cachedState = null;
  let cachedIslands = [];
  let cachedBanks = {};

  let boatPos = { x: 0.24, y: 0.34 };
  let boatTarget = { x: 0.24, y: 0.34 };
  let boatAngle = 0;
  let wakeTrail = [];
  let celebrationParticles = [];

  let callbacks = {
    onSelectIsland: null,
    onOpenChest: null
  };

  const ISLAND_LAYOUT = {
    chi:  { rx: 0.23, ry: 0.32, sand: '#fde047', grass: '#22c55e', cliff: '#15803d', roof: '#ef4444' },
    math: { rx: 0.50, ry: 0.20, sand: '#fef08a', grass: '#10b981', cliff: '#047857', roof: '#3b82f6' },
    eng:  { rx: 0.77, ry: 0.32, sand: '#fde047', grass: '#34d399', cliff: '#059669', roof: '#f43f5e' },
    hum:  { rx: 0.23, ry: 0.65, sand: '#fef08a', grass: '#4ade80', cliff: '#16a34a', roof: '#f97316' },
    sci:  { rx: 0.77, ry: 0.65, sand: '#fde047', grass: '#2dd4bf', cliff: '#0f766e', roof: '#8b5cf6' },
    mus:  { rx: 0.50, ry: 0.79, sand: '#fef08a', grass: '#38bdf8', cliff: '#0369a1', roof: '#ec4899' }
  };

  const CLOUDS = [
    { x: 0.12, y: 0.11, s: 1.0, spd: 0.008 },
    { x: 0.68, y: 0.09, s: 0.85, spd: 0.006 },
    { x: 0.85, y: 0.48, s: 0.9, spd: 0.007 },
    { x: 0.15, y: 0.86, s: 0.8, spd: 0.005 }
  ];

  function getBuildStage(isl, state) {
    if (!isl || !state || !state.clearedLevels) return 0;
    return (isl.levels || []).filter(l => !!state.clearedLevels[l.id]).length;
  }

  function init(canvasId, containerId, labelsContainerId, userCallbacks) {
    callbacks = { ...callbacks, ...userCallbacks };
    cachedIslands = window.ISLANDS_CONFIG || [];
    mapCanvas = document.getElementById('archipelago-canvas');
    if (!mapCanvas) return;
    mapCtx = mapCanvas.getContext('2d');

    resizeMapCanvas();
    window.addEventListener('resize', resizeMapCanvas);
    createIslandTags(labelsContainerId);

    mapCanvas.addEventListener('pointerdown', e => {
      const rect = mapCanvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      // 檢查是否點擊神秘寶箱
      if (cachedState && !cachedState.chestOpened) {
        const cx = mapW * 0.5;
        const cy = mapH * 0.63;
        if (Math.hypot(px - cx, py - cy) < 34 && callbacks.onOpenChest) {
          callbacks.onOpenChest();
          return;
        }
      }

      // 檢查是否點擊任何島嶼
      for (const isl of cachedIslands) {
        const lay = ISLAND_LAYOUT[isl.id];
        if (!lay) continue;
        const ix = mapW * lay.rx;
        const iy = mapH * lay.ry;
        if (Math.hypot(px - ix, py - iy) < 56) {
          if (callbacks.onSelectIsland) callbacks.onSelectIsland(isl.id, true);
          return;
        }
      }
    });

    requestAnimationFrame(renderMapLoop);
  }

  function resizeMapCanvas() {
    if (!mapCanvas) return;
    const parent = mapCanvas.parentElement;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    mapW = parent.clientWidth || 360;
    mapH = parent.clientHeight || 300;
    mapCanvas.width = mapW * dpr;
    mapCanvas.height = mapH * dpr;
    mapCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function createIslandTags(labelsContainerId) {
    const wrap = document.getElementById(labelsContainerId);
    if (!wrap) return;
    wrap.innerHTML = '';
    (window.ISLANDS_CONFIG || []).forEach(isl => {
      const tag = document.createElement('div');
      tag.className = 'island-tag';
      tag.id = 'tag-' + isl.id;
      tag.innerHTML = `<span>${isl.icon}</span><span>${isl.name}</span><span class="lv-chip" id="lv-chip-${isl.id}">Lv.0</span>`;
      tag.onclick = e => {
        e.stopPropagation();
        if (callbacks.onSelectIsland) callbacks.onSelectIsland(isl.id, true);
      };
      wrap.appendChild(tag);
    });
  }

  function renderMapLoop(nowMs) {
    requestAnimationFrame(renderMapLoop);
    if (!mapCtx || !mapW || !mapH) return;
    const t = nowMs * 0.001;

    // 1. 熱帶礁湖多層漸層海面
    const seaGrad = mapCtx.createRadialGradient(
      mapW * 0.5, mapH * 0.45, 20,
      mapW * 0.5, mapH * 0.5, Math.max(mapW, mapH) * 0.75
    );
    seaGrad.addColorStop(0, '#5eead4');
    seaGrad.addColorStop(0.38, '#22d3ee');
    seaGrad.addColorStop(0.75, '#0284c7');
    seaGrad.addColorStop(1, '#0369a1');
    mapCtx.fillStyle = seaGrad;
    mapCtx.fillRect(0, 0, mapW, mapH);

    // 2. 自然 S 型流動海浪絲帶（取代假波點）
    mapCtx.lineCap = 'round';
    for (let row = 0; row < 9; row++) {
      const baseY = (mapH / 9) * (row + 0.5);
      mapCtx.beginPath();
      for (let x = -20; x <= mapW + 20; x += 18) {
        const y = baseY + Math.sin(x * 0.025 + t * 1.4 + row * 1.3) * 5;
        if (x === -20) mapCtx.moveTo(x, y);
        else mapCtx.lineTo(x, y);
      }
      mapCtx.strokeStyle = row % 2 === 0 ? 'rgba(255, 255, 255, 0.16)' : 'rgba(186, 230, 253, 0.12)';
      mapCtx.lineWidth = 2.5;
      mapCtx.stroke();
    }

    // 3. 中央貓頭鷹智慧燈塔
    drawLighthouse(mapCtx, mapW * 0.5, mapH * 0.46, t);

    // 4. 六座繪本插畫島嶼（沙灘、峭壁陰影、海岸白浪、4階建築）
    const st = cachedState || { currentIslandId: 'chi', clearedLevels: {}, chestOpened: false };
    cachedIslands.forEach((isl, idx) => {
      const lay = ISLAND_LAYOUT[isl.id];
      if (!lay) return;
      const ix = mapW * lay.rx;
      const iy = mapH * lay.ry;
      const isReady = isl.ready || (isl.levels || []).some(
        l => (cachedBanks[l.id] && cachedBanks[l.id].length > 0) || (l.questions && l.questions.length > 0)
      );
      const stage = getBuildStage(isl, st);
      const isSelected = st.currentIslandId === isl.id;

      drawStorybookIsland(mapCtx, ix, iy, lay, isReady, stage, isSelected, t + idx);

      // 同步更新浮動名牌位置
      const tagEl = document.getElementById('tag-' + isl.id);
      if (tagEl) {
        tagEl.style.left = `${ix}px`;
        tagEl.style.top = `${iy + 30}px`;
        tagEl.classList.toggle('active', isSelected);
        const chip = document.getElementById('lv-chip-' + isl.id);
        if (chip) chip.textContent = isReady ? `Lv.${stage}` : '預告';
      }
    });

    // 5. 海上神秘補給寶箱
    if (!st.chestOpened) {
      drawFloatingChest(mapCtx, mapW * 0.5, mapH * 0.63, t);
    }

    // 6. 探險小船航行與白色尾跡
    updateAndDrawBoat(mapCtx, t);

    // 7. 柔和飄動雲朵與海鷗
    drawCloudsAndGulls(mapCtx, t);

    // 8. 慶典彩帶煙花粒子
    updateCelebrationParticles(mapCtx);
  }

  function drawLighthouse(ctx, x, y, t) {
    // 燈塔礁石淺灘
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y + 10, 34, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.ellipse(x, y + 8, 25, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // 旋轉光束
    ctx.save();
    ctx.translate(x, y - 22);
    ctx.rotate(Math.sin(t * 0.9) * 0.85);
    const beamGrad = ctx.createLinearGradient(0, 0, 95, 0);
    beamGrad.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
    beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(95, -24);
    ctx.lineTo(95, 24);
    ctx.lineTo(0, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 紅白燈塔塔身
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(x - 10, y + 6);
    ctx.lineTo(x - 6, y - 20);
    ctx.lineTo(x + 6, y - 20);
    ctx.lineTo(x + 10, y + 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(x - 8, y - 10, 16, 7);

    // 燈室與尖頂
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(x - 5, y - 26, 10, 6);
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 26);
    ctx.lineTo(x, y - 35);
    ctx.lineTo(x + 8, y - 26);
    ctx.closePath();
    ctx.fill();
  }

  function drawStorybookIsland(ctx, x, y, lay, isReady, stage, isSelected, phase) {
    const breathe = Math.sin(phase * 2.2) * 3;

    // 選中光環
    if (isSelected) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.9)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(x, y + 4, 56 + breathe * 0.5, 34 + breathe * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 呼吸白色浪花圈
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 5, 51 + breathe, 30 + breathe * 0.6, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 海岸峭壁陰影
    ctx.fillStyle = isReady ? lay.cliff : '#475569';
    ctx.beginPath();
    ctx.ellipse(x, y + 8, 44, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    // 暖金色軟沙灘
    ctx.fillStyle = lay.sand;
    ctx.beginPath();
    ctx.ellipse(x, y + 3, 44, 23, 0, 0, Math.PI * 2);
    ctx.fill();

    // 翠綠草坪山丘
    ctx.fillStyle = isReady ? lay.grass : '#94a3b8';
    ctx.beginPath();
    ctx.ellipse(x, y - 1, 35, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // 兩棵小椰樹
    drawMiniPalm(ctx, x - 24, y - 4);
    drawMiniPalm(ctx, x + 24, y - 4);

    // 4 階段王國地標建築插畫
    drawIslandCastle(ctx, x, y - 5, lay.roof, stage, isReady);
  }

  function drawMiniPalm(ctx, x, y) {
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - 2, y - 8, x, y - 14);
    ctx.stroke();

    ctx.fillStyle = '#15803d';
    [[-6, -2], [6, -2], [-4, -6], [4, -6]].forEach(([dx, dy]) => {
      ctx.beginPath();
      ctx.ellipse(x + dx, y - 14 + dy, 5, 2.2, dx * 0.12, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawIslandCastle(ctx, x, y, roofColor, stage, isReady) {
    if (!isReady || stage === 0) {
      // Lv.0 探險帳篷
      ctx.fillStyle = isReady ? roofColor : '#64748b';
      ctx.beginPath();
      ctx.moveTo(x - 11, y + 2);
      ctx.lineTo(x, y - 14);
      ctx.lineTo(x + 11, y + 2);
      ctx.closePath();
      ctx.fill();
      return;
    }

    // Lv.1+ 主殿底座
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(x - 13, y - 12, 26, 14);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x - 13, y - 12, 26, 14);

    // 屋頂
    ctx.fillStyle = roofColor;
    ctx.beginPath();
    ctx.moveTo(x - 16, y - 12);
    ctx.lineTo(x, y - 24);
    ctx.lineTo(x + 16, y - 12);
    ctx.closePath();
    ctx.fill();

    // Lv.2+ 雙側塔樓
    if (stage >= 2) {
      [-15, 15].forEach(ox => {
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(x + ox - 4, y - 18, 8, 18);
        ctx.fillStyle = roofColor;
        ctx.beginPath();
        ctx.moveTo(x + ox - 6, y - 18);
        ctx.lineTo(x + ox, y - 27);
        ctx.lineTo(x + ox + 6, y - 18);
        ctx.closePath();
        ctx.fill();
      });
    }

    // Lv.3+ 中央高閣
    if (stage >= 3) {
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(x - 8, y - 29, 16, 10);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(x - 10, y - 29);
      ctx.lineTo(x, y - 39);
      ctx.lineTo(x + 10, y - 29);
      ctx.closePath();
      ctx.fill();
    }

    // Lv.4 黃金王冠閃星
    if (stage >= 4) {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(x, y - 44, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawFloatingChest(ctx, x, y, t) {
    const bob = Math.sin(t * 3) * 3;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.ellipse(x, y + 10, 18, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(x - 11, y - 8 + bob, 22, 15);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 11, y - 8 + bob, 22, 15);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(x - 3, y - 3 + bob, 6, 6);
  }

  function updateAndDrawBoat(ctx, t) {
    const dx = boatTarget.x - boatPos.x;
    const dy = boatTarget.y - boatPos.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 0.003) {
      boatPos.x += dx * 0.06;
      boatPos.y += dy * 0.06;
      boatAngle = Math.atan2(dy, dx);
      if (Math.random() < 0.45) {
        wakeTrail.push({ x: boatPos.x * mapW, y: boatPos.y * mapH, r: 4, alpha: 0.75 });
      }
    }

    for (let i = wakeTrail.length - 1; i >= 0; i--) {
      const w = wakeTrail[i];
      w.r += 0.45;
      w.alpha -= 0.025;
      if (w.alpha <= 0) {
        wakeTrail.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = `rgba(255, 255, 255, ${w.alpha})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    const bx = boatPos.x * mapW;
    const by = boatPos.y * mapH + Math.sin(t * 3.5) * 2.5;

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(Math.sin(t * 3) * 0.06);

    // 木船身
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(14, 0);
    ctx.lineTo(9, 8);
    ctx.lineTo(-9, 8);
    ctx.closePath();
    ctx.fill();

    // 桅杆與白帆
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-1, -18);
    ctx.lineTo(12, -2);
    ctx.lineTo(-1, -2);
    ctx.closePath();
    ctx.fill();

    // 小紅旗
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(-7, -21, 6, 4);
    ctx.restore();
  }

  function drawCloudsAndGulls(ctx, t) {
    CLOUDS.forEach(c => {
      const cx = ((c.x + t * c.spd) % 1.2 - 0.1) * mapW;
      const cy = c.y * mapH;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.beginPath();
      ctx.arc(cx, cy, 14 * c.s, 0, Math.PI * 2);
      ctx.arc(cx + 12 * c.s, cy - 3 * c.s, 11 * c.s, 0, Math.PI * 2);
      ctx.arc(cx - 11 * c.s, cy + 1 * c.s, 10 * c.s, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function updateCelebrationParticles(ctx) {
    for (let i = celebrationParticles.length - 1; i >= 0; i--) {
      const p = celebrationParticles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.18;
      p.life -= 0.02;
      if (p.life <= 0) {
        celebrationParticles.splice(i, 1);
        continue;
      }
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.life;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function triggerCelebration(islandId) {
    const lay = ISLAND_LAYOUT[islandId] || { rx: 0.5, ry: 0.5 };
    const ox = mapW * lay.rx;
    const oy = mapH * lay.ry;
    const colors = ['#fde047', '#34d399', '#38bdf8', '#fb7185', '#a78bfa'];
    for (let i = 0; i < 45; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2 + Math.random() * 4.5;
      celebrationParticles.push({
        x: ox,
        y: oy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 2.5,
        color: colors[i % colors.length],
        life: 1.0
      });
    }
  }

  function syncState(state, islandsConfig, questionBanks) {
    cachedState = state;
    cachedIslands = islandsConfig;
    cachedBanks = questionBanks;
  }

  function sailToIsland(islandId) {
    const lay = ISLAND_LAYOUT[islandId];
    if (lay) {
      boatTarget = { x: lay.rx, y: lay.ry + 0.06 };
    }
  }

  /* --------------------------------------------------------------------------
     第二部分：四大遊戲戰鬥畫布引擎（航道衝刺 / 水晶塔防 / 神獸進化 / Boss戰）
     -------------------------------------------------------------------------- */
  const ArenaEngine = (function () {
    let canvas = null;
    let ctx = null;
    let rafId = null;
    let active = false;

    let mode = 'lane'; // 'lane' | 'td' | 'beast' | 'boss'
    let question = null;
    let answered = false;
    let selectedIdx = -1;
    let eliminatedSet = new Set();

    let upgrades = { cannon: 1, shield: 1, hourglass: 1, magnet: 1 };
    let islandMeta = { id: 'chi', icon: '🏮', name: '中文島' };
    let beastStage = 1;

    // 動畫狀態變數
    let shipLane = 0;
    let shipVisualX = 0;
    let gateProgress = 0; // 0 -> 1
    let boostTimer = 0;

    let monsters = [];
    let projectiles = [];
    let floatTexts = [];
    let bossHP = 100;
    let bossMaxHP = 100;
    let bossShake = 0;
    let ultFlash = 0;
    let feedBeamTimer = 0;

    let onSelectOptionCallback = null;

    function startRound(config) {
      canvas = document.getElementById('game-canvas');
      if (!canvas) return;
      ctx = canvas.getContext('2d');

      mode = config.mode || 'lane';
      question = config.question;
      upgrades = config.upgrades || upgrades;
      islandMeta = config.island || islandMeta;
      beastStage = config.beastStage || 1;
      bossHP = config.bossHP ?? 100;
      bossMaxHP = config.bossMaxHP ?? 100;
      onSelectOptionCallback = config.onSelectOption;

      answered = false;
      selectedIdx = -1;
      eliminatedSet = new Set();
      gateProgress = 0;
      boostTimer = 0;
      feedBeamTimer = 0;
      ultFlash = 0;
      projectiles = [];
      floatTexts = [];

      const count = question.options.length;
      shipLane = Math.floor(count / 2);
      shipVisualX = shipLane;

      if (mode === 'td') {
        monsters = [
          { t: 0.05, hp: 3, maxHp: 3, emoji: '🦀' },
          { t: 0.22, hp: 3, maxHp: 3, emoji: '🐙' },
          { t: 0.40, hp: 4, maxHp: 4, emoji: '🦈' }
        ];
      }

      resizeArenaCanvas();
      canvas.onclick = handleCanvasTap;

      if (!active) {
        active = true;
        rafId = requestAnimationFrame(loop);
      }
    }

    function stop() {
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
    }

    function resizeArenaCanvas() {
      if (!canvas || !canvas.parentElement) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.parentElement.clientWidth || 340;
      const h = canvas.parentElement.clientHeight || 200;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function eliminateOneWrong(wrongIdx) {
      eliminatedSet.add(wrongIdx);
    }

    function resolveAnswer(idx, isCorrect) {
      answered = true;
      selectedIdx = idx;
      shipLane = idx;

      const w = canvas ? canvas.parentElement.clientWidth : 340;
      const h = canvas ? canvas.parentElement.clientHeight : 200;

      if (mode === 'lane') {
        gateProgress = 0.86;
        if (isCorrect) boostTimer = 1.2;
      } else if (mode === 'td') {
        if (isCorrect) {
          monsters.forEach((m, i) => {
            projectiles.push({
              x: w * (0.25 + i * 0.22),
              y: h * 0.28,
              tx: w * (0.15 + m.t * 0.7),
              ty: h * 0.65,
              color: i === 0 ? '#f97316' : i === 1 ? '#38bdf8' : '#a855f7',
              life: 1.0
            });
          });
          floatTexts.push({ x: w * 0.5, y: h * 0.4, text: '💥 砲塔齊射！擊退海怪！', color: '#fde047', life: 1.3 });
        } else {
          floatTexts.push({ x: w * 0.5, y: h * 0.4, text: '🛡️ 護盾擋住怪獸衝擊！', color: '#fda4af', life: 1.3 });
        }
      } else if (mode === 'beast') {
        if (isCorrect) {
          feedBeamTimer = 1.2;
          beastStage = Math.min(3, beastStage + 1);
          floatTexts.push({ x: w * 0.5, y: h * 0.35, text: '✨ 吸收能量果！神獸力量大增！', color: '#fde047', life: 1.3 });
        }
      } else if (mode === 'boss') {
        if (isCorrect) {
          const dmg = 18 + (upgrades.cannon || 1) * 5;
          bossHP = Math.max(0, bossHP - dmg);
          bossShake = 1.0;
          projectiles.push({
            x: w * 0.24,
            y: h * 0.56,
            tx: w * 0.76,
            ty: h * 0.52,
            color: '#fbbf24',
            life: 1.0
          });
          floatTexts.push({ x: w * 0.74, y: h * 0.3, text: `💥 -${dmg} HP`, color: '#fde047', life: 1.3 });
        } else {
          projectiles.push({
            x: w * 0.74,
            y: h * 0.52,
            tx: w * 0.24,
            ty: h * 0.56,
            color: '#f43f5e',
            life: 1.0
          });
          floatTexts.push({ x: w * 0.26, y: h * 0.32, text: '🛡️ 護盾抵擋海怪反擊！', color: '#fda4af', life: 1.3 });
        }
      }
    }

    function triggerUltimate() {
      if (!canvas) return;
      const w = canvas.parentElement.clientWidth;
      const h = canvas.parentElement.clientHeight;
      ultFlash = 1.0;
      bossHP = Math.max(0, bossHP - 30);
      bossShake = 1.2;
      floatTexts.push({ x: w * 0.5, y: h * 0.35, text: '⚡ 全屏雷電必殺技！暴擊 -30！', color: '#fde047', life: 1.5 });
    }

    function handleCanvasTap(e) {
      if (!question || answered) return;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const w = rect.width;
      const count = question.options.length;
      const laneIdx = Math.min(count - 1, Math.max(0, Math.floor((px / w) * count)));
      if (eliminatedSet.has(laneIdx)) return;

      shipLane = laneIdx;
      if (onSelectOptionCallback) {
        onSelectOptionCallback(laneIdx);
      }
    }

    function loop(now) {
      if (!active) return;
      rafId = requestAnimationFrame(loop);
      if (!ctx || !canvas || !question) return;

      const w = canvas.parentElement.clientWidth || 340;
      const h = canvas.parentElement.clientHeight || 200;
      const t = now * 0.001;

      if (mode === 'lane') drawLaneMode(ctx, w, h, t);
      else if (mode === 'td') drawTowerDefenseMode(ctx, w, h, t);
      else if (mode === 'beast') drawBeastMode(ctx, w, h, t);
      else drawBossMode(ctx, w, h, t);

      // 繪製砲彈與飄浮傷害文字
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        p.life -= 0.045;
        if (p.life <= 0) {
          projectiles.splice(i, 1);
          continue;
        }
        const prog = 1 - p.life;
        const cx = p.x + (p.tx - p.x) * prog;
        const cy = p.y + (p.ty - p.y) * prog - Math.sin(prog * Math.PI) * 35;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = floatTexts.length - 1; i >= 0; i--) {
        const ft = floatTexts[i];
        ft.y -= 0.6;
        ft.life -= 0.025;
        if (ft.life <= 0) {
          floatTexts.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.min(1, ft.life);
        ctx.font = '900 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0f172a';
        ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      if (ultFlash > 0) {
        ctx.fillStyle = `rgba(254, 240, 138, ${ultFlash * 0.55})`;
        ctx.fillRect(0, 0, w, h);
        ultFlash -= 0.05;
      }
    }

    /* 玩法 1：極速航道衝刺 */
    function drawLaneMode(ctx, w, h, t) {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, '#38bdf8');
      skyGrad.addColorStop(0.35, '#0284c7');
      skyGrad.addColorStop(1, '#0c4a6e');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      const count = question.options.length;
      const laneW = w / count;

      // 速度線
      const speedMult = boostTimer > 0 ? 2.4 : Math.max(0.55, 1.1 - (upgrades.hourglass - 1) * 0.05);
      if (boostTimer > 0) boostTimer -= 0.02;

      for (let i = 1; i < count; i++) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.setLineDash([12, 10]);
        ctx.lineDashOffset = -t * 140 * speedMult;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(i * laneW, 0);
        ctx.lineTo(i * laneW, h);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // 緩緩推進的水門
      if (!answered) {
        gateProgress = Math.min(0.76, gateProgress + 0.0012 * speedMult);
      }
      const gateY = 34 + gateProgress * (h - 92);
      const letters = ['A', 'B', 'C', 'D'];

      for (let i = 0; i < count; i++) {
        const gx = i * laneW + laneW * 0.5;
        const isElim = eliminatedSet.has(i);
        ctx.save();
        if (isElim) ctx.globalAlpha = 0.25;

        // 水門拱柱
        ctx.fillStyle =
          answered && i === question.correctIndex
            ? '#10b981'
            : answered && i === selectedIdx
            ? '#f43f5e'
            : '#fbbf24';
        ctx.beginPath();
        ctx.roundRect(i * laneW + 8, gateY - 18, laneW - 16, 34, 10);
        ctx.fill();

        ctx.fillStyle = '#0f172a';
        ctx.font = '900 13px sans-serif';
        ctx.textAlign = 'center';
        const label = `${letters[i]}. ${question.options[i]}`;
        ctx.fillText(label.length > 9 ? label.slice(0, 8) + '…' : label, gx, gateY + 4);
        ctx.restore();
      }

      // 探險小船
      shipVisualX += (shipLane - shipVisualX) * 0.22;
      const sx = shipVisualX * laneW + laneW * 0.5;
      const sy = h - 30 + Math.sin(t * 8) * 2;
      ctx.font = '32px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(boostTimer > 0 ? '🚀' : '⛵', sx, sy);
    }

    /* 玩法 2：島嶼水晶塔防 */
    function drawTowerDefenseMode(ctx, w, h, t) {
      ctx.fillStyle = '#15803d';
      ctx.fillRect(0, 0, w, h);

      // 沙石彎曲小徑
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 28;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(20, h * 0.68);
      ctx.quadraticCurveTo(w * 0.5, h * 0.55, w - 36, h * 0.68);
      ctx.stroke();

      // 三座元素砲塔
      const towerIcons = ['🔥', '❄️', '🎵'];
      [0.24, 0.5, 0.76].forEach((rx, idx) => {
        const tx = w * rx;
        const ty = h * 0.3;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(tx, ty, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '22px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(towerIcons[idx], tx, ty + 8);
      });

      // 島心守護水晶
      ctx.font = '34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💎', w - 34, h * 0.72 + Math.sin(t * 4) * 3);

      // 進攻海怪
      const slowFactor = Math.max(0.45, 1 - (upgrades.hourglass - 1) * 0.06);
      monsters.forEach(m => {
        if (!answered) {
          m.t += 0.0007 * slowFactor;
          if (m.t > 0.82) m.t = 0.05;
        }
        const mx = 28 + m.t * (w - 85);
        const my = h * 0.68 + Math.sin(t * 6 + m.t * 10) * 3;
        ctx.font = '26px sans-serif';
        ctx.fillText(m.emoji, mx, my);
      });
    }

    /* 玩法 3：守護神獸進化 */
    function drawBeastMode(ctx, w, h, t) {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#4c1d95');
      bg.addColorStop(1, '#1e1b4b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 魔法陣光環
      const cx = w * 0.5;
      const cy = h * 0.72;
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.65)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 12, 58 + Math.sin(t * 3) * 4, 18, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 神獸形態（隨階段進化）
      const beastForms = ['🥚', '🐣', '🐉', '🦄'];
      const icon = beastForms[Math.min(3, beastStage)] || '🐉';
      ctx.font = `${44 + beastStage * 4}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(icon, cx, cy + Math.sin(t * 4) * 4);

      // 漂浮能量果實
      const count = question.options.length;
      const letters = ['A', 'B', 'C', 'D'];
      question.options.forEach((opt, i) => {
        if (eliminatedSet.has(i)) return;
        const fx = (w / (count + 1)) * (i + 1);
        const fy = h * 0.26 + Math.sin(t * 3 + i * 1.4) * 6;

        ctx.fillStyle = answered && i === question.correctIndex ? '#10b981' : '#f59e0b';
        ctx.beginPath();
        ctx.arc(fx, fy, 22, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 13px sans-serif';
        ctx.fillText(letters[i], fx, fy + 4);
      });

      if (feedBeamTimer > 0) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(cx, h * 0.25);
        ctx.lineTo(cx, cy - 15);
        ctx.stroke();
        feedBeamTimer -= 0.03;
      }
    }

    /* 玩法 4：海戰 Boss 終極對決 */
    function drawBossMode(ctx, w, h, t) {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#0369a1');
      sky.addColorStop(0.6, '#0284c7');
      sky.addColorStop(1, '#0f172a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // 波浪
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fillRect(0, h * 0.72, w, h * 0.28);

      // 我方戰船
      const px = w * 0.22;
      const py = h * 0.65 + Math.sin(t * 4) * 3;
      ctx.font = '42px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⛵', px, py);

      // 巨型海怪 Boss
      const shakeX = bossShake > 0 ? Math.sin(t * 45) * 6 : 0;
      if (bossShake > 0) bossShake -= 0.04;
      const bx = w * 0.76 + shakeX;
      const by = h * 0.64 + Math.cos(t * 3) * 4;
      ctx.font = '54px sans-serif';
      ctx.fillText('🐙', bx, by);

      // Boss 血條
      const barW = 110;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.fillRect(bx - barW / 2, by - 58, barW, 10);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(bx - barW / 2, by - 58, barW * (bossHP / bossMaxHP), 10);
    }

    return {
      startRound,
      stop,
      resolveAnswer,
      eliminateOneWrong,
      triggerUltimate,
      getBossHP: () => bossHP
    };
  })();

  return {
    init,
    syncState,
    sailToIsland,
    triggerCelebration,
    ArenaEngine
  };
})();
