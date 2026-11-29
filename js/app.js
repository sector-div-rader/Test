/* ============================================================================
   js/app.js — 次世代學習王國主控：粵語自動讀題、三玩法引擎、升級工坊與神獸系統
   ============================================================================ */
(function () {
  const STORAGE_KEY = 'p1_island_kingdom_v3';

  window.AppState = {
    setupDone: false,
    name: '小探險家',
    className: '1B',
    role: 'captain',
    coins: 120,
    clearedLevels: {},
    unlockedBeasts: [],
    activeBeast: null,
    upgrades: {
      cannon: 1,
      shield: 1,
      hourglass: 1,
      magnet: 1
    },
    chestOpened: false,
    currentIslandId: 'chi',
    ttsOn: true,
    bgmOn: true,
    sfxOn: true
  };

  const ROLE_LABELS = {
    captain: '海島小船長',
    mage: '森林小法師',
    pilot: '天空飛行員'
  };

  /* 每座島 4 關對應的遊戲玩法定義 */
  const LEVEL_MODES = [
    { key: 'lane',  badge: '🚤 極速航道衝刺', tip: '左右點擊航道或選項，駕駛小船衝入正確答案水門！' },
    { key: 'td',    badge: '🗼 島嶼水晶塔防', tip: '答對題目啟動三座元素砲塔，轟飛進攻海怪守護水晶！' },
    { key: 'beast', badge: '🐉 守護神獸進化', tip: '餵食正確能量果實，見證守護神獸進化並收服為夥伴！' },
    { key: 'boss',  badge: '⚔️ 海戰 Boss 對決', tip: '知識即彈藥！答題開砲轟擊海怪，儲滿 3 連擊釋放必殺技！' }
  ];

  /* 六大島嶼守護神獸設定 */
  const ISLAND_BEASTS = {
    chi:  { id: 'chi',  name: '文昌小麒麟', emoji: '🐉', skill: '每場自動排除 1 個錯誤選項' },
    math: { id: 'math', name: '算術機甲龍', emoji: '🦖', skill: '主砲與砲塔攻擊力額外 +20%' },
    mus:  { id: 'mus',  name: '旋律獨角獸', emoji: '🦄', skill: '通關獲得冒險金幣額外 +30%' },
    eng:  { id: 'eng',  name: '英倫黃金獅', emoji: '🦁', skill: '每場開局額外獲得 +1 聖光護盾' },
    hum:  { id: 'hum',  name: '陽光小鳳凰', emoji: '🐦', skill: '連續答對時額外回復 1 格護盾' },
    sci:  { id: 'sci',  name: '星際火箭龜', emoji: '🐢', skill: '航道與海怪速度額外減慢 15%' }
  };

  /* 角色與戰船升級項目 */
  const UPGRADE_CATALOG = [
    { key: 'cannon',    name: '魔導主砲', icon: '🔥', desc: '提升 Boss 戰砲擊傷害與砲塔威力' },
    { key: 'shield',    name: '聖光護盾', icon: '🛡️', desc: '增加每場護盾次數，答錯自動抵銷傷害' },
    { key: 'hourglass', name: '時光沙漏', icon: '⏳', desc: '減慢航道船速與海怪行進速度' },
    { key: 'magnet',    name: '幸運磁鐵', icon: '🧲', desc: '提高每題答對與通關金幣掉落倍率' }
  ];

  function getRoleSVG(role) {
    if (role === 'mage') {
      return `<svg viewBox="0 0 64 64" width="44" height="44">
        <circle cx="32" cy="37" r="16" fill="#fed7aa"/>
        <g class="svg-eye-blink">
          <circle cx="26" cy="35" r="2.4" fill="#1e293b"/>
          <circle cx="38" cy="35" r="2.4" fill="#1e293b"/>
        </g>
        <path d="M27 42 Q32 47 37 42" stroke="#b45309" stroke-width="2.4" fill="none" stroke-linecap="round"/>
        <path d="M12 25 L52 25 L34 4 Z" fill="#7c3aed"/>
        <ellipse cx="32" cy="25" rx="22" ry="4.5" fill="#6d28d9"/>
      </svg>`;
    }
    if (role === 'pilot') {
      return `<svg viewBox="0 0 64 64" width="44" height="44">
        <circle cx="32" cy="36" r="16" fill="#fed7aa"/>
        <path d="M16 34 C16 17, 48 17, 48 34 L48 42 L43 42 L43 32 L21 32 L21 42 L16 42 Z" fill="#b45309"/>
        <rect x="19" y="20" width="11" height="8" rx="3" fill="#38bdf8" stroke="#ffffff" stroke-width="2"/>
        <rect x="34" y="20" width="11" height="8" rx="3" fill="#38bdf8" stroke="#ffffff" stroke-width="2"/>
        <g class="svg-eye-blink">
          <circle cx="26" cy="36" r="2.4" fill="#1e293b"/>
          <circle cx="38" cy="36" r="2.4" fill="#1e293b"/>
        </g>
        <path d="M27 43 Q32 48 37 43" stroke="#b45309" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 64 64" width="44" height="44">
      <circle cx="32" cy="37" r="16" fill="#fed7aa"/>
      <g class="svg-eye-blink">
        <circle cx="26" cy="35" r="2.4" fill="#1e293b"/>
        <circle cx="38" cy="35" r="2.4" fill="#1e293b"/>
      </g>
      <path d="M27 42 Q32 47 37 42" stroke="#b45309" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <path d="M12 24 Q32 7 52 24 L47 28 L17 28 Z" fill="#0284c7"/>
      <rect x="15" y="25" width="34" height="4.5" rx="2" fill="#fbbf24"/>
    </svg>`;
  }

  function getOwlMascotSVG() {
    return `<svg viewBox="0 0 64 64" width="46" height="46">
      <ellipse cx="32" cy="38" rx="18" ry="19" fill="#d97706"/>
      <ellipse cx="32" cy="43" rx="12" ry="13" fill="#fef3c7"/>
      <g class="svg-eye-blink">
        <circle cx="25" cy="30" r="6.5" fill="#ffffff" stroke="#92400e" stroke-width="1.5"/>
        <circle cx="39" cy="30" r="6.5" fill="#ffffff" stroke="#92400e" stroke-width="1.5"/>
        <circle cx="25.5" cy="30" r="3" fill="#0f172a"/>
        <circle cx="39.5" cy="30" r="3" fill="#0f172a"/>
      </g>
      <polygon points="32,33 28.5,38 35.5,38" fill="#f59e0b"/>
      <polygon points="15,17 32,10 49,17 32,23" fill="#1e293b"/>
    </svg>`;
  }

  function setOwlSpeech(text) {
    const el = document.getElementById('owl-speech-text');
    if (el) el.textContent = text;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        window.AppState = {
          ...window.AppState,
          ...parsed,
          upgrades: { ...window.AppState.upgrades, ...(parsed.upgrades || {}) }
        };
      }
    } catch (e) {}
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(window.AppState));
    } catch (e) {}
  }

  function getQuestionsForLevel(lvl) {
    const banks = window.QUESTION_BANKS || {};
    if (Array.isArray(banks[lvl.id]) && banks[lvl.id].length > 0) return banks[lvl.id];
    if (Array.isArray(lvl.questions) && lvl.questions.length > 0) return lvl.questions;
    return [];
  }

  function sfx(type) {
    if (window.AudioEngine && window.AppState.sfxOn) {
      window.AudioEngine.playSFX(type);
    }
  }

  function updateTopToggleButtons() {
    const ttsBtn = document.getElementById('btn-tts');
    const bgmBtn = document.getElementById('btn-bgm');
    const sfxBtn = document.getElementById('btn-sfx');
    if (ttsBtn) {
      ttsBtn.textContent = window.AppState.ttsOn ? '🗣️ 粵語讀題開' : '🔇 粵語讀題關';
      ttsBtn.classList.toggle('muted-hint', !window.AppState.ttsOn);
    }
    if (bgmBtn) {
      bgmBtn.textContent = window.AppState.bgmOn ? '🎶 音樂開' : '🔇 音樂關';
      bgmBtn.classList.toggle('muted-hint', !window.AppState.bgmOn);
    }
    if (sfxBtn) {
      sfxBtn.textContent = window.AppState.sfxOn ? '🔊 音效開' : '🔈 音效關';
      sfxBtn.classList.toggle('muted-hint', !window.AppState.sfxOn);
    }
  }

  function buildLevelCardsHTML(island) {
    const st = window.AppState;
    return (island.levels || [])
      .map((lvl, idx) => {
        const qList = getQuestionsForLevel(lvl);
        const isAvailable = qList.length > 0;
        const bestPct = st.clearedLevels[lvl.id];
        const modeInfo = LEVEL_MODES[idx] || LEVEL_MODES[0];

        return `
          <div class="level-card ${bestPct ? 'cleared' : ''}">
            <div class="level-header">
              <div class="level-num">${bestPct ? '★' : lvl.num}</div>
              <div class="level-title-wrap">
                <div class="level-title">${lvl.title}</div>
                <div class="level-desc">${lvl.desc}</div>
              </div>
              <div class="mode-badge-tag">${modeInfo.badge}</div>
            </div>
            <div class="level-footer">
              ${
                isAvailable
                  ? `
                <button class="play-btn quick btn-jelly" data-isl="${island.id}" data-lvl="${lvl.id}" data-idx="${idx}" data-cnt="10">⚡ 快速闖關 (10題)</button>
                <button class="play-btn full btn-jelly" data-isl="${island.id}" data-lvl="${lvl.id}" data-idx="${idx}" data-cnt="${qList.length}">🔥 全制霸 (${qList.length}題)</button>
              `
                  : `
                <button class="play-btn locked" disabled>🔒 新島嶼題庫籌備中（${island.book}）</button>
              `
              }
            </div>
          </div>
        `;
      })
      .join('');
  }

  function bindLevelButtons(containerEl, closePopupBeforeStart = false) {
    containerEl.querySelectorAll('.play-btn[data-lvl]').forEach(btn => {
      btn.onclick = () => {
        if (closePopupBeforeStart) {
          document.getElementById('island-levels-modal').classList.remove('open');
        }
        openGuideModal(
          btn.dataset.isl,
          btn.dataset.lvl,
          parseInt(btn.dataset.idx, 10),
          parseInt(btn.dataset.cnt, 10)
        );
      };
    });
  }

  function renderDashboard() {
    const st = window.AppState;
    const islands = window.ISLANDS_CONFIG || [];
    const banks = window.QUESTION_BANKS || {};

    document.getElementById('player-name-text').textContent = st.name;
    document.getElementById('player-class-text').textContent = st.className;
    document.getElementById('player-role-badge').textContent = ROLE_LABELS[st.role] || '海島小船長';
    document.getElementById('player-avatar-svg').innerHTML = getRoleSVG(st.role);

    const activeBeastObj = ISLAND_BEASTS[st.activeBeast];
    document.getElementById('player-beast-icon').textContent = activeBeastObj ? activeBeastObj.emoji : '🥚';

    const owlAvatar = document.getElementById('owl-mascot-svg');
    if (owlAvatar && !owlAvatar.innerHTML) owlAvatar.innerHTML = getOwlMascotSVG();

    document.getElementById('coin-count').textContent = st.coins;
    document.getElementById('beast-count').textContent = `${st.unlockedBeasts.length}/6`;
    document.getElementById('stamp-count').textContent = `${Object.keys(st.clearedLevels).length}/24`;

    const chestBanner = document.getElementById('chest-banner');
    if (chestBanner) chestBanner.style.display = st.chestOpened ? 'none' : 'flex';

    const tabsWrap = document.getElementById('island-tabs');
    tabsWrap.innerHTML = '';
    islands.forEach(isl => {
      const isReady = isl.ready || (isl.levels || []).some(l => getQuestionsForLevel(l).length > 0);
      const clearedInIsl = (isl.levels || []).filter(l => st.clearedLevels[l.id]).length;
      const btn = document.createElement('button');
      btn.className = 'tab-btn btn-jelly' + (isl.id === st.currentIslandId ? ' active' : '');
      btn.innerHTML = `
        <span>${isl.icon}</span>
        <span>${isl.name}</span>
        <span class="tab-badge">${isReady ? 'Lv.' + clearedInIsl : '預告'}</span>
      `;
      btn.onclick = () => selectIsland(isl.id, false);
      tabsWrap.appendChild(btn);
    });

    const currentIsland = islands.find(i => i.id === st.currentIslandId) || islands[0];
    const buildCard = document.getElementById('island-build-card');
    if (currentIsland && buildCard) {
      const stage = (currentIsland.levels || []).filter(l => st.clearedLevels[l.id]).length;
      const beast = ISLAND_BEASTS[currentIsland.id];
      const hasBeast = st.unlockedBeasts.includes(currentIsland.id);
      const barPct = Math.round((stage / 4) * 100);
      buildCard.innerHTML = `
        <div class="build-top-row">
          <div class="build-stage-title">${currentIsland.icon} ${currentIsland.name}王國建設（Lv.${stage}/4）</div>
          <span class="build-lv-pill">${beast.emoji} ${hasBeast ? '已收服' + beast.name : '第3關解鎖' + beast.name}</span>
        </div>
        <div class="build-bar-track">
          <div class="build-bar-fill" style="width: ${barPct}%;"></div>
        </div>
        <div class="build-next-hint">⚔️ 戰船主砲 Lv.${st.upgrades.cannon} ｜ 🛡️ 聖光護盾 Lv.${st.upgrades.shield}</div>
      `;
    }

    const levelsWrap = document.getElementById('levels-container');
    if (currentIsland && levelsWrap) {
      levelsWrap.innerHTML = buildLevelCardsHTML(currentIsland);
      bindLevelButtons(levelsWrap, false);
    }

    updateTopToggleButtons();

    if (window.Scene3D) {
      window.Scene3D.syncState(st, islands, banks);
    }
  }

  function selectIsland(islandId, openPopup = false) {
    sfx('sail');
    window.AppState.currentIslandId = islandId;
    saveState();
    if (window.Scene3D) window.Scene3D.sailToIsland(islandId);
    renderDashboard();

    const isl = (window.ISLANDS_CONFIG || []).find(i => i.id === islandId);
    if (!isl) return;
    const isReady = isl.ready || (isl.levels || []).some(l => getQuestionsForLevel(l).length > 0);
    setOwlSpeech(
      isReady
        ? `已航行到【${isl.name}】！第1關航道衝刺、第2關水晶塔防、第3關神獸進化、第4關海戰Boss等你挑戰！`
        : `【${isl.name}】正在建設中，先挑戰中文島、數學島或音樂島賺取金幣升級戰船吧！`
    );

    if (openPopup) {
      document.getElementById('modal-island-title').textContent = `${isl.icon} ${isl.name}｜四大遊戲關卡`;
      document.getElementById('modal-island-sub').textContent = isReady
        ? '每關採用不同動作／策略玩法，答對達 70% 即可贏取金幣與收藏品：'
        : `【${isl.book}】即將開放，請先選擇中文島、數學島或音樂島！`;
      const listEl = document.getElementById('modal-levels-list');
      listEl.innerHTML = buildLevelCardsHTML(isl);
      bindLevelButtons(listEl, true);
      document.getElementById('island-levels-modal').classList.add('open');
    }
  }

  /* --------------------------------------------------------------------------
     建立冒險者護照
     -------------------------------------------------------------------------- */
  let setupStep = 1;
  let selectedRole = 'captain';

  function openSetupModal() {
    sfx('scroll');
    const st = window.AppState;
    setupStep = 1;
    selectedRole = st.role || 'captain';

    document.getElementById('setup-step-1').style.display = 'block';
    document.getElementById('setup-step-2').style.display = 'none';
    document.getElementById('step-pill-1').classList.add('active');
    document.getElementById('step-pill-2').classList.remove('active');
    document.getElementById('btn-setup-prev').style.display = 'none';
    document.getElementById('btn-setup-next').textContent = '下一步：填寫護照 ➔';

    document.getElementById('input-name').value = st.name === '小探險家' ? '' : st.name;
    document.getElementById('input-class').value = st.className;

    document.querySelectorAll('.role-card').forEach(card => {
      const r = card.dataset.role;
      const svgHolder = card.querySelector('.role-svg-box');
      if (svgHolder) svgHolder.innerHTML = getRoleSVG(r);
      card.classList.toggle('selected', r === selectedRole);
    });

    document.getElementById('setup-modal').classList.add('open');
  }

  function bindSetupEvents() {
    document.querySelectorAll('.role-card').forEach(card => {
      card.onclick = () => {
        sfx('click');
        selectedRole = card.dataset.role;
        document.querySelectorAll('.role-card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
      };
    });

    document.getElementById('btn-setup-next').onclick = () => {
      sfx('click');
      if (setupStep === 1) {
        setupStep = 2;
        document.getElementById('setup-step-1').style.display = 'none';
        document.getElementById('setup-step-2').style.display = 'block';
        document.getElementById('step-pill-1').classList.remove('active');
        document.getElementById('step-pill-2').classList.add('active');
        document.getElementById('btn-setup-prev').style.display = 'inline-flex';
        document.getElementById('btn-setup-next').textContent = '⛵ 揚帆啟航！';
      } else {
        window.AppState.name = document.getElementById('input-name').value.trim() || '小探險家';
        window.AppState.className = document.getElementById('input-class').value.trim() || '1B';
        window.AppState.role = selectedRole;
        window.AppState.setupDone = true;
        saveState();
        closeModal('setup-modal');
        renderDashboard();
        sfx('fanfare');
        if (window.AudioEngine && window.AppState.bgmOn) {
          window.AudioEngine.setBGM('explore', true);
        }
      }
    };

    document.getElementById('btn-setup-prev').onclick = () => {
      sfx('click');
      setupStep = 1;
      document.getElementById('setup-step-1').style.display = 'block';
      document.getElementById('setup-step-2').style.display = 'none';
      document.getElementById('step-pill-1').classList.add('active');
      document.getElementById('step-pill-2').classList.remove('active');
      document.getElementById('btn-setup-prev').style.display = 'none';
      document.getElementById('btn-setup-next').textContent = '下一步：填寫護照 ➔';
    };
  }

  /* --------------------------------------------------------------------------
     入關冒險錦囊與三玩法對戰艙主控
     -------------------------------------------------------------------------- */
  let activeBattle = {
    island: null,
    level: null,
    levelIdx: 0,
    modeInfo: null,
    questions: [],
    currentIndex: 0,
    correctCount: 0,
    combo: 0,
    shields: 3,
    beastSkillUsed: false,
    hintLevel: 0,
    answered: false,
    coinsEarned: 0
  };

  function openGuideModal(islandId, levelId, levelIdx, count) {
    sfx('scroll');
    const isl = (window.ISLANDS_CONFIG || []).find(i => i.id === islandId);
    const lvl = (isl.levels || []).find(l => l.id === levelId);
    const qBank = getQuestionsForLevel(lvl);
    const modeInfo = LEVEL_MODES[levelIdx] || LEVEL_MODES[0];

    document.getElementById('guide-title').textContent = `${isl.icon} ${isl.name}・第 ${lvl.num} 關`;
    document.getElementById('guide-mode-banner').textContent = `${modeInfo.badge}：${modeInfo.tip}`;

    const tipsList = document.getElementById('guide-tips-list');
    const tips = lvl.tips || ['仔細聆聽粵語讀題，善用三段提示與守護神獸技能！'];
    tipsList.innerHTML = tips.map(t => `<li>${t}</li>`).join('');

    document.getElementById('guide-stamp-emoji').textContent = levelIdx === 2 ? ISLAND_BEASTS[isl.id].emoji : lvl.stamp.emoji;
    document.getElementById('guide-stamp-name').textContent =
      levelIdx === 2
        ? `收服守護神獸【${ISLAND_BEASTS[isl.id].name}】＋ 金幣獎勵`
        : `【${lvl.stamp.name}】＋ 金幣獎勵`;
    document.getElementById('guide-mode-desc').textContent =
      count >= qBank.length ? `全制霸挑戰：全部 ${qBank.length} 題！` : `快速挑戰：隨機抽取 ${count} 題！`;

    document.getElementById('btn-start-quiz').onclick = () => {
      closeModal('guide-modal');
      startBattleRound(isl, lvl, levelIdx, qBank, count);
    };

    document.getElementById('guide-modal').classList.add('open');
  }

  function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function startBattleRound(isl, lvl, levelIdx, qBank, count) {
    sfx('sail');
    const st = window.AppState;
    if (window.AudioEngine && st.bgmOn) {
      window.AudioEngine.setBGM('quiz', true);
    }

    const picked = shuffleArray(qBank).slice(0, Math.min(count, qBank.length));
    const prepared = picked.map(item => {
      const [qText, opts, ansIdx, hints] = item;
      const tagged = opts.map((text, idx) => ({ text, isCorrect: idx === ansIdx }));
      const mixed = shuffleArray(tagged);
      return {
        text: qText,
        options: mixed.map(o => o.text),
        correctIndex: mixed.findIndex(o => o.isCorrect),
        hints: hints || ['留意題目裡的關鍵字詞。', '回想冒險錦囊裡的小規則。', '再對比最符合題意的選項！']
      };
    });

    const baseShields = 2 + (st.upgrades.shield || 1) + (st.activeBeast === 'eng' ? 1 : 0);
    const modeInfo = LEVEL_MODES[levelIdx] || LEVEL_MODES[0];

    activeBattle = {
      island: isl,
      level: lvl,
      levelIdx,
      modeInfo,
      questions: prepared,
      currentIndex: 0,
      correctCount: 0,
      combo: 0,
      shields: baseShields,
      beastSkillUsed: false,
      hintLevel: 0,
      answered: false,
      coinsEarned: 0
    };

    document.getElementById('arena-header-title').textContent = `${isl.icon} ${isl.name}・第 ${lvl.num} 關`;
    document.getElementById('arena-mode-pill').textContent = modeInfo.badge;
    document.getElementById('game-arena-modal').classList.add('open');
    renderBattleTurn();
  }

  function updateBattleHUD() {
    const total = activeBattle.questions.length;
    document.getElementById('arena-shield-display').textContent = `🛡️ ${activeBattle.shields}`;
    document.getElementById('arena-combo-badge').textContent = `🔥 ${activeBattle.combo}連擊`;
    document.getElementById('arena-counter').textContent = `${activeBattle.currentIndex + 1}/${total}`;

    const beastBtn = document.getElementById('btn-beast-skill');
    const hasBeast = !!window.AppState.activeBeast || window.AppState.unlockedBeasts.length > 0;
    beastBtn.disabled = activeBattle.beastSkillUsed || activeBattle.answered || !hasBeast;
    beastBtn.textContent = hasBeast
      ? activeBattle.beastSkillUsed
        ? '🐉 已用神獸技'
        : '🐉 神獸排除 (1次)'
      : '🐉 未裝備神獸';

    const ultBtn = document.getElementById('btn-ultimate-skill');
    const ultReady = activeBattle.combo >= 3 && !activeBattle.answered;
    ultBtn.disabled = !ultReady;
    ultBtn.textContent = ultReady ? '⚡ 釋放全屏必殺技！' : `⚡ 必殺技 (${Math.min(3, activeBattle.combo)}/3連擊)`;
  }

  function renderBattleTurn() {
    const q = activeBattle.questions[activeBattle.currentIndex];
    activeBattle.hintLevel = 0;
    activeBattle.answered = false;

    document.getElementById('arena-question-text').textContent = q.text;
    document.getElementById('hint-steps').innerHTML = '';

    const hintBtn = document.getElementById('btn-next-hint');
    hintBtn.disabled = false;
    hintBtn.textContent = '💡 提示 (0/3)';

    document.getElementById('arena-feedback').innerHTML = '';
    document.getElementById('btn-next-question').style.display = 'none';

    updateBattleHUD();

    // 粵語／英語自動讀題
    if (window.AudioEngine && window.AppState.ttsOn) {
      const langHint = activeBattle.island.id === 'eng' ? 'en' : 'zh-HK';
      window.AudioEngine.speak(q.text, langHint);
    }

    // 啟動對應遊戲畫布回合
    if (window.Scene3D && window.Scene3D.ArenaEngine) {
      const maxHp = activeBattle.questions.length * 20;
      const curHp = Math.max(20, maxHp - activeBattle.correctCount * 20);
      window.Scene3D.ArenaEngine.startRound({
        mode: activeBattle.modeInfo.key,
        question: q,
        upgrades: window.AppState.upgrades,
        island: activeBattle.island,
        beastStage: Math.min(3, Math.floor((activeBattle.currentIndex / activeBattle.questions.length) * 3) + 1),
        bossHP: curHp,
        bossMaxHP: maxHp,
        onSelectOption: idx => submitBattleAnswer(idx)
      });
    }

    const optGrid = document.getElementById('arena-options-grid');
    optGrid.innerHTML = '';
    const letters = ['A', 'B', 'C', 'D'];
    q.options.forEach((optText, idx) => {
      const btn = document.createElement('button');
      btn.className = 'option-btn btn-jelly';
      btn.dataset.optIdx = idx;
      btn.innerHTML = `<span class="opt-letter">${letters[idx]}</span><span>${optText}</span>`;
      btn.onclick = () => submitBattleAnswer(idx);
      optGrid.appendChild(btn);
    });
  }

  function submitBattleAnswer(selectedIdx) {
    if (activeBattle.answered) return;
    activeBattle.answered = true;

    const q = activeBattle.questions[activeBattle.currentIndex];
    const isCorrect = selectedIdx === q.correctIndex;
    const allBtns = document.querySelectorAll('#arena-options-grid .option-btn');
    allBtns.forEach(b => (b.disabled = true));

    if (window.Scene3D && window.Scene3D.ArenaEngine) {
      window.Scene3D.ArenaEngine.resolveAnswer(selectedIdx, isCorrect);
    }

    const feedback = document.getElementById('arena-feedback');
    const st = window.AppState;
    const coinMult = 1 + (st.upgrades.magnet - 1) * 0.25 + (st.activeBeast === 'mus' ? 0.3 : 0);

    if (isCorrect) {
      allBtns[selectedIdx].classList.add('correct');
      activeBattle.correctCount++;
      activeBattle.combo++;
      if (st.activeBeast === 'hum' && activeBattle.combo % 3 === 0) {
        activeBattle.shields++;
      }
      const gained = Math.round(12 * coinMult);
      activeBattle.coinsEarned += gained;
      st.coins += gained;
      sfx(activeBattle.modeInfo.key === 'boss' ? 'cannon' : 'correct');
      feedback.innerHTML = `<span class="fb-good">✨ 漂亮一擊！賺取 +${gained} 🪙 金幣（${activeBattle.combo} 連擊）</span>`;
    } else {
      allBtns[selectedIdx].classList.add('wrong');
      allBtns[q.correctIndex].classList.add('correct');
      activeBattle.combo = 0;
      if (activeBattle.shields > 0) activeBattle.shields--;
      sfx('wrong');
      feedback.innerHTML = `<span class="fb-bad">🛡️ 護盾抵擋！正確答案係「${q.options[q.correctIndex]}」</span>`;
    }

    saveState();
    renderDashboard();
    updateBattleHUD();

    const nextBtn = document.getElementById('btn-next-question');
    nextBtn.style.display = 'inline-flex';
    nextBtn.textContent =
      activeBattle.currentIndex + 1 >= activeBattle.questions.length ? '結算戰利品 🏆' : '下一回合 ➔';
  }

  function finishBattleRound() {
    if (window.Scene3D && window.Scene3D.ArenaEngine) {
      window.Scene3D.ArenaEngine.stop();
    }
    if (window.AudioEngine) {
      window.AudioEngine.stopSpeak();
      if (window.AppState.bgmOn) window.AudioEngine.setBGM('explore', true);
    }
    closeModal('game-arena-modal');

    const total = activeBattle.questions.length;
    const pct = Math.round((activeBattle.correctCount / total) * 100);
    const passed = pct >= 70;
    const st = window.AppState;

    const rewardBox = document.getElementById('result-reward-box');
    if (passed) {
      const prevBest = st.clearedLevels[activeBattle.level.id] || 0;
      st.clearedLevels[activeBattle.level.id] = Math.max(prevBest, pct);
      const bonusCoins = 50;
      st.coins += bonusCoins;
      activeBattle.coinsEarned += bonusCoins;

      let unlockedNewBeast = null;
      if (activeBattle.levelIdx === 2 && !st.unlockedBeasts.includes(activeBattle.island.id)) {
        st.unlockedBeasts.push(activeBattle.island.id);
        if (!st.activeBeast) st.activeBeast = activeBattle.island.id;
        unlockedNewBeast = ISLAND_BEASTS[activeBattle.island.id];
      }

      saveState();
      renderDashboard();
      sfx('fanfare');
      if (window.Scene3D) window.Scene3D.triggerCelebration(activeBattle.island.id);

      document.getElementById('result-emoji').textContent = unlockedNewBeast ? unlockedNewBeast.emoji : '🏆';
      document.getElementById('result-heading').textContent = unlockedNewBeast
        ? `成功收服守護神獸【${unlockedNewBeast.name}】！`
        : '大獲全勝！小島王國繁榮度提升！';
      document.getElementById('result-score-text').textContent = `答對 ${activeBattle.correctCount} / ${total} 題（正確率 ${pct}%）`;

      rewardBox.innerHTML = `
        <div style="font-size:40px;">${activeBattle.level.stamp.emoji}</div>
        <div>
          <div style="font-size:12px; color:#059669; font-weight:900;">共獲得 +${activeBattle.coinsEarned} 🪙 金幣（可到升級工坊強化戰船！）</div>
          <div style="font-size:15px; font-weight:900; color:#0f172a;">解鎖收藏品：【${activeBattle.level.stamp.name}】</div>
        </div>
      `;
    } else {
      sfx('click');
      document.getElementById('result-emoji').textContent = '⛵';
      document.getElementById('result-heading').textContent = '再接再厲！差一點就攻克關卡！';
      document.getElementById('result-score-text').textContent = `答對 ${activeBattle.correctCount} / ${total} 題（正確率 ${pct}%）`;
      rewardBox.innerHTML = `
        <div style="font-size:36px;">⚔️</div>
        <div style="font-size:13px; color:#334155;">本次獲得 <strong>+${activeBattle.coinsEarned} 🪙</strong>，可先到「升級工坊」強化護盾與時光沙漏再挑戰！</div>
      `;
    }

    document.getElementById('result-modal').classList.add('open');
  }

  /* --------------------------------------------------------------------------
     角色與戰船升級工坊 / 守護神獸館 / 寶物郵票冊
     -------------------------------------------------------------------------- */
  function openUpgradeModal() {
    sfx('scroll');
    const st = window.AppState;
    document.getElementById('upgrade-coin-balance').textContent = st.coins;
    const grid = document.getElementById('upgrade-grid');
    grid.innerHTML = '';

    UPGRADE_CATALOG.forEach(item => {
      const lv = st.upgrades[item.key] || 1;
      const isMax = lv >= 10;
      const cost = lv * 60;
      const card = document.createElement('div');
      card.className = 'upgrade-item-card';
      card.innerHTML = `
        <div class="upg-head">
          <div class="upg-ico">${item.icon}</div>
          <div>
            <div class="upg-name">${item.name}</div>
            <div class="upg-lv">目前等級：Lv.${lv} / 10</div>
          </div>
        </div>
        <div class="upg-desc">${item.desc}</div>
        <button class="upg-btn btn-jelly" ${isMax || st.coins < cost ? 'disabled' : ''}>
          ${isMax ? '✨ 已達最高等級' : `🪙 花費 ${cost} 金幣升級`}
        </button>
      `;
      const btn = card.querySelector('button');
      btn.onclick = () => {
        if (isMax || st.coins < cost) return;
        st.coins -= cost;
        st.upgrades[item.key] = lv + 1;
        saveState();
        sfx('upgrade');
        renderDashboard();
        openUpgradeModal();
      };
      grid.appendChild(card);
    });

    document.getElementById('upgrade-modal').classList.add('open');
  }

  function openBeastsModal() {
    sfx('scroll');
    const st = window.AppState;
    document.getElementById('collection-title').textContent = '🐉 守護神獸夥伴館';
    document.getElementById('collection-desc').textContent =
      '通關各島第 3 關即可收服專屬神獸！點擊已收服神獸可派牠隨船出戰：';
    const grid = document.getElementById('collection-grid');
    grid.innerHTML = '';

    Object.values(ISLAND_BEASTS).forEach(b => {
      const unlocked = st.unlockedBeasts.includes(b.id);
      const equipped = st.activeBeast === b.id;
      const card = document.createElement('div');
      card.className = 'collect-card' + (unlocked ? ' unlocked' : '') + (equipped ? ' equipped' : '');
      card.style.cursor = unlocked ? 'pointer' : 'default';
      card.innerHTML = `
        <div style="font-size:38px;">${b.emoji}</div>
        <div style="font-size:13px; font-weight:900; margin-top:4px;">${b.name}</div>
        <div style="font-size:11px; color:#0284c7; font-weight:800; margin-top:3px;">${b.skill}</div>
        <div style="font-size:11px; color:#475569; margin-top:4px;">${unlocked ? (equipped ? '✅ 隨船出戰中' : '點擊派牠出戰') : '🔒 尚未收服'}</div>
      `;
      if (unlocked) {
        card.onclick = () => {
          sfx('click');
          st.activeBeast = b.id;
          saveState();
          renderDashboard();
          openBeastsModal();
        };
      }
      grid.appendChild(card);
    });

    document.getElementById('collection-modal').classList.add('open');
  }

  function openStampBook() {
    sfx('scroll');
    const st = window.AppState;
    document.getElementById('collection-title').textContent = '🏆 寶物與紀念郵票博物館';
    document.getElementById('collection-desc').textContent =
      '通關各島四大遊戲關卡（正確率 70% 以上），即可點亮對應的稀世寶物郵票！';
    const grid = document.getElementById('collection-grid');
    grid.innerHTML = '';

    (window.ISLANDS_CONFIG || []).forEach(isl => {
      (isl.levels || []).forEach(lvl => {
        const unlocked = !!st.clearedLevels[lvl.id];
        const card = document.createElement('div');
        card.className = 'collect-card' + (unlocked ? ' unlocked' : '');
        card.innerHTML = `
          <div style="font-size:32px;">${lvl.stamp.emoji}</div>
          <div style="font-size:12px; font-weight:900; margin-top:4px;">${lvl.stamp.name}</div>
          <div style="font-size:10px; color:#64748b; margin-top:2px;">${isl.name}・第${lvl.num}關</div>
        `;
        grid.appendChild(card);
      });
    });

    document.getElementById('collection-modal').classList.add('open');
  }

  function openMysteryChest() {
    const st = window.AppState;
    if (st.chestOpened) return;
    sfx('chest');
    st.chestOpened = true;
    st.coins += 150;
    saveState();
    renderDashboard();
    if (window.Scene3D) window.Scene3D.triggerCelebration(st.currentIslandId);

    document.getElementById('result-emoji').textContent = '🎁';
    document.getElementById('result-heading').textContent = '開啟海上補給寶箱！';
    document.getElementById('result-score-text').textContent = '獲得獎勵：+150 🪙 冒險金幣！';
    document.getElementById('result-reward-box').innerHTML = `
      <div style="font-size:38px;">⚔️🛡️</div>
      <div style="font-size:13px; color:#0f172a;">快點擊右下角<strong>「⚔️ 升級工坊」</strong>強化你的魔導主砲與聖光護盾吧！</div>
    `;
    document.getElementById('result-modal').classList.add('open');
  }

  window.closeModal = function (id) {
    sfx('click');
    document.getElementById(id).classList.remove('open');
  };

  window.addEventListener('DOMContentLoaded', () => {
    loadState();
    bindSetupEvents();

    // 粵語讀題重播按鈕
    document.getElementById('btn-speak-question').onclick = () => {
      const q = activeBattle.questions[activeBattle.currentIndex];
      if (!q || !window.AudioEngine) return;
      const langHint = activeBattle.island && activeBattle.island.id === 'eng' ? 'en' : 'zh-HK';
      window.AudioEngine.speak(q.text, langHint);
    };

    // 神獸排除錯項技能
    document.getElementById('btn-beast-skill').onclick = () => {
      if (activeBattle.beastSkillUsed || activeBattle.answered) return;
      const q = activeBattle.questions[activeBattle.currentIndex];
      const wrongIndices = q.options.map((_, i) => i).filter(i => i !== q.correctIndex);
      if (wrongIndices.length === 0) return;
      const pickWrong = wrongIndices[Math.floor(Math.random() * wrongIndices.length)];

      activeBattle.beastSkillUsed = true;
      sfx('hint');
      const btn = document.querySelector(`#arena-options-grid .option-btn[data-opt-idx="${pickWrong}"]`);
      if (btn) btn.classList.add('eliminated');
      if (window.Scene3D && window.Scene3D.ArenaEngine) {
        window.Scene3D.ArenaEngine.eliminateOneWrong(pickWrong);
      }
      updateBattleHUD();
    };

    // 三連擊全屏必殺技
    document.getElementById('btn-ultimate-skill').onclick = () => {
      if (activeBattle.combo < 3 || activeBattle.answered) return;
      activeBattle.combo = 0;
      sfx('ultimate');
      if (window.Scene3D && window.Scene3D.ArenaEngine) {
        window.Scene3D.ArenaEngine.triggerUltimate();
      }
      const bonus = 25;
      activeBattle.coinsEarned += bonus;
      window.AppState.coins += bonus;
      saveState();
      renderDashboard();
      updateBattleHUD();
    };

    // 三段提示按鈕
    document.getElementById('btn-next-hint').onclick = () => {
      const q = activeBattle.questions[activeBattle.currentIndex];
      if (!q || activeBattle.hintLevel >= 3) return;
      sfx('hint');
      const labels = ['🌱 提示 1/3', '🧭 提示 2/3', '🔑 提示 3/3'];
      const hintText = q.hints[activeBattle.hintLevel];
      const div = document.createElement('div');
      div.className = 'hint-step-item';
      div.innerHTML = `<strong>${labels[activeBattle.hintLevel]}：</strong>${hintText}`;
      document.getElementById('hint-steps').appendChild(div);
      activeBattle.hintLevel++;
      const btn = document.getElementById('btn-next-hint');
      btn.textContent = `💡 提示 (${activeBattle.hintLevel}/3)`;
      if (activeBattle.hintLevel >= 3) btn.disabled = true;

      if (window.AudioEngine && window.AppState.ttsOn) {
        window.AudioEngine.speak(hintText, 'zh-HK');
      }
    };

    document.getElementById('btn-next-question').onclick = () => {
      sfx('click');
      if (activeBattle.currentIndex + 1 < activeBattle.questions.length) {
        activeBattle.currentIndex++;
        renderBattleTurn();
      } else {
        finishBattleRound();
      }
    };

    document.getElementById('btn-quit-quiz').onclick = () => {
      sfx('click');
      if (confirm('確定要中途撤退離開這一關嗎？')) {
        if (window.Scene3D && window.Scene3D.ArenaEngine) window.Scene3D.ArenaEngine.stop();
        if (window.AudioEngine) {
          window.AudioEngine.stopSpeak();
          if (window.AppState.bgmOn) window.AudioEngine.setBGM('explore', true);
        }
        closeModal('game-arena-modal');
      }
    };

    document.getElementById('chest-banner').onclick = openMysteryChest;
    document.getElementById('btn-open-upgrade').onclick = openUpgradeModal;
    document.getElementById('btn-open-beasts').onclick = openBeastsModal;
    document.getElementById('btn-open-stamps').onclick = openStampBook;
    document.getElementById('player-avatar-btn').onclick = openSetupModal;

    document.getElementById('btn-tts').onclick = () => {
      window.AppState.ttsOn = !window.AppState.ttsOn;
      saveState();
      updateTopToggleButtons();
      if (window.AudioEngine) {
        if (window.AppState.ttsOn) window.AudioEngine.speak('粵語讀題已經開啟啦！', 'zh-HK');
        else window.AudioEngine.stopSpeak();
      }
    };

    document.getElementById('btn-bgm').onclick = () => {
      window.AppState.bgmOn = !window.AppState.bgmOn;
      saveState();
      updateTopToggleButtons();
      if (window.AudioEngine) {
        window.AudioEngine.unlock();
        window.AudioEngine.setBGM(window.AppState.bgmOn ? 'explore' : 'off', true);
      }
    };

    document.getElementById('btn-sfx').onclick = () => {
      window.AppState.sfxOn = !window.AppState.sfxOn;
      saveState();
      updateTopToggleButtons();
      if (window.AppState.sfxOn) sfx('click');
    };

    if (window.AudioEngine && window.AppState.bgmOn) {
      window.AudioEngine.setBGM('explore');
    }

    if (window.Scene3D) {
      window.Scene3D.init('archipelago-canvas', 'map-section', 'island-labels', {
        onSelectIsland: selectIsland,
        onOpenChest: openMysteryChest
      });
      window.Scene3D.sailToIsland(window.AppState.currentIslandId);
    }

    renderDashboard();
    if (!window.AppState.setupDone) {
      openSetupModal();
    }
  });
})();
