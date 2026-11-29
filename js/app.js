/* ============================================================================
   js/app.js — 遊戲主邏輯、3D/2D 視圖切換、音效即時喚醒與存檔系統
   ============================================================================ */
(function () {
  const STORAGE_KEY = 'p1_island_explorer_v2';

  window.AppState = {
    setupDone: false,
    name: '小探險家',
    className: '1B',
    role: 'captain',
    equippedGear: 'compass',
    unlockedGear: ['compass'],
    stars: 0,
    clearedLevels: {},
    chestOpened: false,
    currentIslandId: 'chi',
    bgmOn: true,
    sfxOn: true
  };

  const ROLE_LABELS = {
    captain: '海島小船長',
    mage: '森林小法師',
    pilot: '天空飛行員'
  };

  function getRoleSVG(role) {
    if (role === 'mage') {
      return `<svg viewBox="0 0 64 64" width="44" height="44">
        <defs><linearGradient id="gMage" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#8b5cf6"/><stop offset="100%" stop-color="#4c1d95"/></linearGradient></defs>
        <circle cx="32" cy="36" r="16" fill="#fed7aa"/>
        <circle cx="26" cy="35" r="2.2" fill="#1e293b"/><circle cx="38" cy="35" r="2.2" fill="#1e293b"/>
        <path d="M27 42 Q32 46 37 42" stroke="#b45309" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        <path d="M12 25 L52 25 L34 4 Z" fill="url(#gMage)"/>
        <ellipse cx="32" cy="25" rx="22" ry="4.5" fill="#6d28d9"/>
        <polygon points="34,11 35.5,15 39.5,15 36.2,17.5 37.5,21.5 34,19 30.5,21.5 31.8,17.5 28.5,15 32.5,15" fill="#fbbf24"/>
      </svg>`;
    }
    if (role === 'pilot') {
      return `<svg viewBox="0 0 64 64" width="44" height="44">
        <circle cx="32" cy="35" r="16" fill="#fed7aa"/>
        <path d="M16 34 C16 17, 48 17, 48 34 L48 42 L43 42 L43 32 L21 32 L21 42 L16 42 Z" fill="#92400e"/>
        <rect x="19" y="20" width="11" height="8" rx="3" fill="#38bdf8" stroke="#f8fafc" stroke-width="2"/>
        <rect x="34" y="20" width="11" height="8" rx="3" fill="#38bdf8" stroke="#f8fafc" stroke-width="2"/>
        <circle cx="26" cy="36" r="2.2" fill="#1e293b"/><circle cx="38" cy="36" r="2.2" fill="#1e293b"/>
        <path d="M27 43 Q32 47 37 43" stroke="#b45309" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        <path d="M20 50 L44 50 L49 58 L36 53 L20 53 Z" fill="#f8fafc"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 64 64" width="44" height="44">
      <circle cx="32" cy="36" r="16" fill="#fed7aa"/>
      <circle cx="26" cy="35" r="2.2" fill="#1e293b"/><circle cx="38" cy="35" r="2.2" fill="#1e293b"/>
      <circle cx="22" cy="39" r="2.5" fill="#fb7185" opacity="0.55"/><circle cx="42" cy="39" r="2.5" fill="#fb7185" opacity="0.55"/>
      <path d="M27 42 Q32 46 37 42" stroke="#b45309" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <path d="M12 24 Q32 8 52 24 L47 28 L17 28 Z" fill="#1e3a8a"/>
      <rect x="15" y="25" width="34" height="4" rx="2" fill="#fbbf24"/>
      <circle cx="32" cy="18" r="3.5" fill="#fbbf24"/>
    </svg>`;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        window.AppState = { ...window.AppState, ...JSON.parse(raw) };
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
    if (Array.isArray(banks[lvl.id]) && banks[lvl.id].length > 0) {
      return banks[lvl.id];
    }
    if (Array.isArray(lvl.questions) && lvl.questions.length > 0) {
      return lvl.questions;
    }
    return [];
  }

  function sfx(type) {
    if (window.AudioEngine && window.AppState.sfxOn) {
      window.AudioEngine.playSFX(type);
    }
  }

  function buildLevelCardsHTML(island) {
    const st = window.AppState;
    return island.levels
      .map(lvl => {
        const qList = getQuestionsForLevel(lvl);
        const isAvailable = qList.length > 0;
        const bestPct = st.clearedLevels[lvl.id];
        return `
          <div class="level-card ${bestPct ? 'cleared' : ''}">
            <div class="level-header">
              <div class="level-num">${bestPct ? '★' : lvl.num}</div>
              <div class="level-title-wrap">
                <div class="level-title">${lvl.title}</div>
                <div class="level-desc">${lvl.desc}</div>
              </div>
              <div class="level-stamp-tag">
                <span>${lvl.stamp.emoji}</span>
                <span>${bestPct ? '已獲郵票 ' + bestPct + '%' : lvl.stamp.name}</span>
              </div>
            </div>
            <div class="level-footer">
              ${
                isAvailable
                  ? `
                <button class="play-btn quick btn-3d" data-isl="${island.id}" data-lvl="${lvl.id}" data-cnt="10">⚡ 快速挑戰 (10題)</button>
                <button class="play-btn full btn-3d" data-isl="${island.id}" data-lvl="${lvl.id}" data-cnt="${qList.length}">🔥 全制霸 (${qList.length}題)</button>
              `
                  : `
                <button class="play-btn locked" disabled>🔒 待擴充題庫（${island.book}）</button>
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
        openGuideModal(btn.dataset.isl, btn.dataset.lvl, parseInt(btn.dataset.cnt, 10));
      };
    });
  }

  function updateAudioButtonsUI() {
    const bgmBtn = document.getElementById('btn-bgm');
    const sfxBtn = document.getElementById('btn-sfx');
    if (bgmBtn) {
      bgmBtn.textContent = window.AppState.bgmOn ? '🎶 音樂開' : '🔇 音樂關';
      bgmBtn.classList.toggle('muted-hint', !window.AppState.bgmOn);
    }
    if (sfxBtn) {
      sfxBtn.textContent = window.AppState.sfxOn ? '🔊 音效開' : '🔈 音效關';
      sfxBtn.classList.toggle('muted-hint', !window.AppState.sfxOn);
    }
  }

  function renderDashboard() {
    const st = window.AppState;
    const islands = window.ISLANDS_CONFIG || [];
    const gears = window.GEAR_ITEMS || [];
    const banks = window.QUESTION_BANKS || {};

    document.getElementById('player-name-text').textContent = st.name;
    document.getElementById('player-class-text').textContent = st.className;
    document.getElementById('player-role-badge').textContent = ROLE_LABELS[st.role] || '海島小船長';
    document.getElementById('player-avatar-svg').innerHTML = getRoleSVG(st.role);

    const gearObj = gears.find(g => g.id === st.equippedGear) || gears[0];
    if (gearObj) {
      document.getElementById('player-gear-icon').textContent = gearObj.emoji;
    }

    document.getElementById('star-count').textContent = st.stars;
    const clearedCount = Object.keys(st.clearedLevels).length;
    document.getElementById('stamp-count').textContent = `${clearedCount}/24`;

    let openLevelCount = 0;
    islands.forEach(isl => {
      isl.levels.forEach(l => {
        if (getQuestionsForLevel(l).length > 0) openLevelCount++;
      });
    });
    const progressPct = openLevelCount > 0 ? Math.min(100, Math.round((clearedCount / openLevelCount) * 100)) : 0;
    document.getElementById('total-progress-text').textContent = `${progressPct}%`;

    const chestBanner = document.getElementById('chest-banner');
    if (chestBanner) {
      chestBanner.style.display = st.chestOpened ? 'none' : 'flex';
    }

    const tabsWrap = document.getElementById('island-tabs');
    tabsWrap.innerHTML = '';
    islands.forEach(isl => {
      const isReady = isl.ready || isl.levels.some(l => getQuestionsForLevel(l).length > 0);
      const clearedInIsl = isl.levels.filter(l => st.clearedLevels[l.id]).length;
      const btn = document.createElement('button');
      btn.className = 'tab-btn btn-3d' + (isl.id === st.currentIslandId ? ' active' : '');
      btn.innerHTML = `
        <span class="tab-ico">${isl.icon}</span>
        <span>${isl.name}</span>
        <span class="tab-badge">${isReady ? clearedInIsl + '/4' : '預告'}</span>
      `;
      btn.onclick = () => selectIsland(isl.id, false);
      tabsWrap.appendChild(btn);
    });

    const currentIsland = islands.find(i => i.id === st.currentIslandId) || islands[0];
    const levelsWrap = document.getElementById('levels-container');
    if (currentIsland && levelsWrap) {
      levelsWrap.innerHTML = buildLevelCardsHTML(currentIsland);
      bindLevelButtons(levelsWrap, false);
    }

    updateAudioButtonsUI();

    if (window.Scene3D) {
      window.Scene3D.syncState(st, islands, banks);
    }
  }

  function selectIsland(islandId, openPopup = false) {
    sfx('sail');
    window.AppState.currentIslandId = islandId;
    saveState();
    if (window.Scene3D) {
      window.Scene3D.sailToIsland(islandId);
    }
    renderDashboard();

    if (openPopup) {
      const isl = (window.ISLANDS_CONFIG || []).find(i => i.id === islandId);
      if (!isl) return;
      const isReady = isl.ready || isl.levels.some(l => getQuestionsForLevel(l).length > 0);
      document.getElementById('modal-island-title').textContent = `${isl.icon} ${isl.name}｜關卡挑戰`;
      document.getElementById('modal-island-sub').textContent = isReady
        ? '請選擇要挑戰的關卡（答對達 70% 即可收集紀念郵票）：'
        : `【${isl.book}】即將開放，你可以先選擇中文島、數學島或音樂島進行挑戰喔！`;
      const listEl = document.getElementById('modal-levels-list');
      listEl.innerHTML = buildLevelCardsHTML(isl);
      bindLevelButtons(listEl, true);
      document.getElementById('island-levels-modal').classList.add('open');
    }
  }

  function handleDirect3DLevelClick(islandId, levelId) {
    selectIsland(islandId, false);
    const isl = (window.ISLANDS_CONFIG || []).find(i => i.id === islandId);
    if (!isl) return;
    const lvl = isl.levels.find(l => l.id === levelId);
    if (!lvl) return;
    const qList = getQuestionsForLevel(lvl);
    if (qList.length > 0) {
      openGuideModal(islandId, levelId, 10);
    } else {
      selectIsland(islandId, true);
    }
  }

  /* --------------------------------------------------------------------------
     兩步建立冒險者視窗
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
    document.getElementById('btn-setup-next').textContent = '下一步：建立名牌 ➔';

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
        if (window.Scene3D) window.Scene3D.setCharacterRole(selectedRole);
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
        document.getElementById('btn-setup-next').textContent = '⛵ 啟航出發！';
      } else {
        const nameVal = document.getElementById('input-name').value.trim();
        const classVal = document.getElementById('input-class').value.trim();
        window.AppState.name = nameVal || '小探險家';
        window.AppState.className = classVal || '1B';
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
      document.getElementById('btn-setup-next').textContent = '下一步：建立名牌 ➔';
    };
  }

  /* --------------------------------------------------------------------------
     冒險錦囊與三段式漸進提示答題系統
     -------------------------------------------------------------------------- */
  let activeQuiz = {
    island: null,
    level: null,
    questions: [],
    currentIndex: 0,
    correctCount: 0,
    hintLevel: 0,
    answered: false
  };

  function openGuideModal(islandId, levelId, count) {
    sfx('scroll');
    const isl = (window.ISLANDS_CONFIG || []).find(i => i.id === islandId);
    const lvl = isl.levels.find(l => l.id === levelId);
    const qBank = getQuestionsForLevel(lvl);

    document.getElementById('guide-title').textContent = `${isl.icon} ${isl.name}・第 ${lvl.num} 關｜冒險錦囊`;
    const tipsList = document.getElementById('guide-tips-list');
    const tips = lvl.tips || ['仔細閱讀題目，善用貓頭鷹博士的三段提示喔！'];
    tipsList.innerHTML = tips.map(t => `<li>${t}</li>`).join('');

    document.getElementById('guide-stamp-emoji').textContent = lvl.stamp.emoji;
    document.getElementById('guide-stamp-name').textContent = `【${lvl.stamp.name}】`;
    document.getElementById('guide-mode-desc').textContent =
      count >= qBank.length
        ? `全制霸模式：挑戰本關全部 ${qBank.length} 題！`
        : `快速挑戰模式：從 ${qBank.length} 題庫中隨機抽取 ${count} 題！`;

    document.getElementById('btn-start-quiz').onclick = () => {
      closeModal('guide-modal');
      startQuiz(isl, lvl, qBank, count);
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

  function startQuiz(isl, lvl, qBank, count) {
    sfx('sail');
    if (window.AudioEngine && window.AppState.bgmOn) {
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
        hints: hints || ['留意題目裡的關鍵字詞。', '回想冒險錦囊裡的小規則。', '再仔細對比最符合題意的選項！']
      };
    });

    activeQuiz = {
      island: isl,
      level: lvl,
      questions: prepared,
      currentIndex: 0,
      correctCount: 0,
      hintLevel: 0,
      answered: false
    };

    document.getElementById('quiz-header-title').textContent = `${isl.icon} ${isl.name}・第 ${lvl.num} 關`;
    document.getElementById('quiz-modal').classList.add('open');
    renderCurrentQuestion();
  }

  function renderCurrentQuestion() {
    const q = activeQuiz.questions[activeQuiz.currentIndex];
    const total = activeQuiz.questions.length;
    activeQuiz.hintLevel = 0;
    activeQuiz.answered = false;

    document.getElementById('quiz-counter').textContent = `${activeQuiz.currentIndex + 1} / ${total}`;
    document.getElementById('quiz-progress-fill').style.width = `${((activeQuiz.currentIndex + 1) / total) * 100}%`;
    document.getElementById('question-text').textContent = q.text;

    document.getElementById('hint-steps').innerHTML = '';
    const hintBtn = document.getElementById('btn-next-hint');
    hintBtn.disabled = false;
    hintBtn.textContent = '💡 查看提示 (0/3)';

    document.getElementById('quiz-feedback').innerHTML = '';
    document.getElementById('btn-next-question').style.display = 'none';

    const optGrid = document.getElementById('options-grid');
    optGrid.innerHTML = '';
    const letters = ['A', 'B', 'C', 'D'];
    q.options.forEach((optText, idx) => {
      const btn = document.createElement('button');
      btn.className = 'option-btn btn-3d';
      btn.innerHTML = `<span class="opt-letter">${letters[idx]}</span><span>${optText}</span>`;
      btn.onclick = () => submitAnswer(idx, btn);
      optGrid.appendChild(btn);
    });
  }

  function submitAnswer(selectedIdx, btnEl) {
    if (activeQuiz.answered) return;
    activeQuiz.answered = true;

    const q = activeQuiz.questions[activeQuiz.currentIndex];
    const allBtns = document.querySelectorAll('#options-grid .option-btn');
    allBtns.forEach(b => (b.disabled = true));

    const feedback = document.getElementById('quiz-feedback');
    if (selectedIdx === q.correctIndex) {
      btnEl.classList.add('correct');
      activeQuiz.correctCount++;
      window.AppState.stars += 1;
      sfx('correct');
      feedback.innerHTML = '<span class="fb-good">✨ 答對啦！獲得 1 顆星星 ⭐</span>';
    } else {
      btnEl.classList.add('wrong');
      allBtns[q.correctIndex].classList.add('correct');
      sfx('wrong');
      feedback.innerHTML = `<span class="fb-bad">💪 差一點點！正確答案是「${q.options[q.correctIndex]}」</span>`;
    }

    saveState();
    renderDashboard();

    const nextBtn = document.getElementById('btn-next-question');
    nextBtn.style.display = 'inline-flex';
    nextBtn.textContent =
      activeQuiz.currentIndex + 1 >= activeQuiz.questions.length ? '查看探險成績 🏆' : '下一題 ➔';
  }

  function finishQuiz() {
    closeModal('quiz-modal');
    if (window.AudioEngine && window.AppState.bgmOn) {
      window.AudioEngine.setBGM('explore', true);
    }

    const total = activeQuiz.questions.length;
    const pct = Math.round((activeQuiz.correctCount / total) * 100);
    const passed = pct >= 70;

    document.getElementById('result-emoji').textContent = passed ? '🏆' : '⛵';
    document.getElementById('result-heading').textContent = passed
      ? '太厲害啦！成功點亮小島關卡！'
      : '繼續加油！再試一次就能點亮小島！';
    document.getElementById('result-score-text').textContent = `答對 ${activeQuiz.correctCount} / ${total} 題（正確率 ${pct}%）`;

    const rewardBox = document.getElementById('result-reward-box');
    if (passed) {
      sfx('fanfare');
      const st = window.AppState;
      const prevBest = st.clearedLevels[activeQuiz.level.id] || 0;
      st.clearedLevels[activeQuiz.level.id] = Math.max(prevBest, pct);
      st.stars += 3;

      const clearedTotal = Object.keys(st.clearedLevels).length;
      if (clearedTotal >= 2 && !st.unlockedGear.includes('crown')) st.unlockedGear.push('crown');
      if (clearedTotal >= 4 && !st.unlockedGear.includes('rocket')) st.unlockedGear.push('rocket');
      if (clearedTotal >= 8 && !st.unlockedGear.includes('trophy')) st.unlockedGear.push('trophy');

      saveState();
      renderDashboard();
      if (window.Scene3D) {
        window.Scene3D.triggerCelebration(activeQuiz.island.id);
      }

      rewardBox.innerHTML = `
        <div style="font-size:40px;">${activeQuiz.level.stamp.emoji}</div>
        <div>
          <div style="font-size:12px; color:#34d399; font-weight:800;">獲得紀念郵票 ＋ 額外 3 顆星星！</div>
          <div style="font-size:16px; font-weight:900; color:#fff;">${activeQuiz.level.stamp.name}</div>
        </div>
      `;
    } else {
      sfx('click');
      rewardBox.innerHTML = `
        <div style="font-size:34px;">🦉</div>
        <div style="font-size:13px; color:#cbd5e1;">答對達 70% 即可收集<strong>【${activeQuiz.level.stamp.name}】</strong>，答題時記得善用「三段提示」喔！</div>
      `;
    }

    document.getElementById('result-modal').classList.add('open');
  }

  function openMysteryChest() {
    const st = window.AppState;
    if (st.chestOpened) return;
    sfx('chest');

    st.chestOpened = true;
    st.stars += 5;
    if (!st.unlockedGear.includes('spyglass')) st.unlockedGear.push('spyglass');
    if (!st.unlockedGear.includes('lantern')) st.unlockedGear.push('lantern');
    saveState();
    renderDashboard();

    if (window.Scene3D) {
      window.Scene3D.triggerCelebration(st.currentIslandId);
    }

    document.getElementById('result-emoji').textContent = '🎁';
    document.getElementById('result-heading').textContent = '開啟海上神秘寶箱！';
    document.getElementById('result-score-text').textContent = '獲得獎勵：5 顆冒險星星 ⭐ ＋ 兩件稀有裝備！';
    document.getElementById('result-reward-box').innerHTML = `
      <div style="font-size:38px;">🔭🏮</div>
      <div>
        <div style="font-size:12px; color:#fbbf24; font-weight:800;">解鎖探險裝備！</div>
        <div style="font-size:15px; font-weight:900; color:#fff;">星光望遠鏡 ＋ 寶島祝福燈籠</div>
        <div style="font-size:12px; color:#cbd5e1;">可於下方「裝備櫃」隨時換上！</div>
      </div>
    `;
    document.getElementById('result-modal').classList.add('open');
  }

  function openStampBook() {
    sfx('scroll');
    const st = window.AppState;
    document.getElementById('collection-title').textContent = '📮 島嶼紀念郵票收集冊';
    document.getElementById('collection-desc').textContent =
      '每成功點亮一座島嶼關卡（正確率 70% 以上），即可收集該關專屬紀念郵票！';
    const grid = document.getElementById('collection-grid');
    grid.innerHTML = '';

    (window.ISLANDS_CONFIG || []).forEach(isl => {
      isl.levels.forEach(lvl => {
        const unlocked = !!st.clearedLevels[lvl.id];
        const card = document.createElement('div');
        card.className = 'collect-card' + (unlocked ? ' unlocked' : '');
        card.innerHTML = `
          <div style="font-size:32px;">${lvl.stamp.emoji}</div>
          <div style="font-size:12px; font-weight:800; margin-top:4px; color:#fff;">${lvl.stamp.name}</div>
          <div style="font-size:10px; color:#94a3b8; margin-top:2px;">${isl.name}・第${lvl.num}關</div>
        `;
        grid.appendChild(card);
      });
    });

    document.getElementById('collection-modal').classList.add('open');
  }

  function openGearLocker() {
    sfx('scroll');
    const st = window.AppState;
    document.getElementById('collection-title').textContent = '🎒 探險隊員裝備櫃';
    document.getElementById('collection-desc').textContent = '點擊已解鎖的裝備，即可佩戴在你的冒險者名牌上！';
    const grid = document.getElementById('collection-grid');
    grid.innerHTML = '';

    (window.GEAR_ITEMS || []).forEach(g => {
      const unlocked = st.unlockedGear.includes(g.id);
      const equipped = st.equippedGear === g.id;
      const card = document.createElement('div');
      card.className = 'collect-card' + (unlocked ? ' unlocked' : '') + (equipped ? ' equipped' : '');
      card.style.cursor = unlocked ? 'pointer' : 'default';
      card.innerHTML = `
        <div style="font-size:34px;">${g.emoji}</div>
        <div style="font-size:13px; font-weight:800; margin-top:4px; color:#fff;">${g.name}</div>
        <div style="font-size:11px; color:#cbd5e1; margin-top:2px;">${unlocked ? (equipped ? '✅ 佩戴中' : '點擊佩戴') : g.desc}</div>
      `;
      if (unlocked) {
        card.onclick = () => {
          sfx('click');
          st.equippedGear = g.id;
          saveState();
          renderDashboard();
          openGearLocker();
        };
      }
      grid.appendChild(card);
    });

    document.getElementById('collection-modal').classList.add('open');
  }

  window.closeModal = function (id) {
    sfx('click');
    document.getElementById(id).classList.remove('open');
  };

  window.addEventListener('DOMContentLoaded', () => {
    loadState();
    bindSetupEvents();

    document.getElementById('btn-next-hint').onclick = () => {
      const q = activeQuiz.questions[activeQuiz.currentIndex];
      if (!q || activeQuiz.hintLevel >= 3) return;
      sfx('hint');
      const labels = ['🌱 提示 1/3（生活例子）', '🧭 提示 2/3（解題規則）', '🔑 提示 3/3（關鍵線索）'];
      const div = document.createElement('div');
      div.className = 'hint-step-item';
      div.innerHTML = `<strong>${labels[activeQuiz.hintLevel]}：</strong>${q.hints[activeQuiz.hintLevel]}`;
      document.getElementById('hint-steps').appendChild(div);
      activeQuiz.hintLevel++;
      const btn = document.getElementById('btn-next-hint');
      btn.textContent = `💡 查看提示 (${activeQuiz.hintLevel}/3)`;
      if (activeQuiz.hintLevel >= 3) btn.disabled = true;
    };

    document.getElementById('btn-next-question').onclick = () => {
      sfx('click');
      if (activeQuiz.currentIndex + 1 < activeQuiz.questions.length) {
        activeQuiz.currentIndex++;
        renderCurrentQuestion();
      } else {
        finishQuiz();
      }
    };

    document.getElementById('btn-quit-quiz').onclick = () => {
      sfx('click');
      if (confirm('確定要中途離開這一關嗎？')) {
        closeModal('quiz-modal');
        if (window.AudioEngine && window.AppState.bgmOn) {
          window.AudioEngine.setBGM('explore', true);
        }
      }
    };

    document.getElementById('chest-banner').onclick = openMysteryChest;
    document.getElementById('btn-open-stamps').onclick = openStampBook;
    document.getElementById('btn-open-gear').onclick = openGearLocker;
    document.getElementById('player-avatar-btn').onclick = openSetupModal;

    document.getElementById('btn-reset-cam').onclick = () => {
      sfx('click');
      if (window.Scene3D) window.Scene3D.resetCamera();
    };

    const toggleViewBtn = document.getElementById('btn-toggle-view');
    if (toggleViewBtn) {
      toggleViewBtn.onclick = () => {
        sfx('click');
        if (window.Scene3D) {
          const now3D = window.Scene3D.toggleViewMode();
          toggleViewBtn.textContent = now3D ? '🌐 2D海圖' : '🧊 3D海域';
        }
      };
    }

    document.getElementById('btn-bgm').onclick = () => {
      window.AppState.bgmOn = !window.AppState.bgmOn;
      saveState();
      updateAudioButtonsUI();
      if (window.AudioEngine) {
        window.AudioEngine.unlock();
        window.AudioEngine.setBGM(window.AppState.bgmOn ? 'explore' : 'off', true);
      }
    };

    document.getElementById('btn-sfx').onclick = () => {
      window.AppState.sfxOn = !window.AppState.sfxOn;
      saveState();
      updateAudioButtonsUI();
      if (window.AppState.sfxOn) sfx('click');
    };

    if (window.AudioEngine && window.AppState.bgmOn) {
      window.AudioEngine.setBGM('explore');
    }

    if (window.Scene3D) {
      window.Scene3D.init('three-canvas', 'map-section', 'island-labels', {
        onSelectIsland: selectIsland,
        onSelectLevel: handleDirect3DLevelClick,
        onOpenChest: openMysteryChest
      });
      if (toggleViewBtn) {
        toggleViewBtn.textContent = window.Scene3D.is3DActive() ? '🌐 2D海圖' : '🧊 3D海域';
      }
      window.Scene3D.sailToIsland(window.AppState.currentIslandId);
    }

    renderDashboard();
    if (!window.AppState.setupDone) {
      openSetupModal();
    }
  });
})();
