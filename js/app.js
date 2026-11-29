/* ============================================================================
   js/app.js — 陽光繪本商業版主邏輯：4階段建築升級、貓頭鷹互動語音、飛星特效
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

  /* 六大島嶼 4 階段建築進化藍圖 */
  const BUILDING_BLUEPRINTS = {
    chi: [
      { name: 'Lv.0 荒蕪小沙洲', icon: '🏕️', next: '通關第 1 關即可興建【竹林探險碼頭】！' },
      { name: 'Lv.1 竹林探險碼頭', icon: '⛵', next: '再通關 1 關即可興建【紅柱詩詞涼亭】！' },
      { name: 'Lv.2 紅柱詩詞涼亭', icon: '🏯', next: '再通關 1 關即可興建【飛簷藏書閣】！' },
      { name: 'Lv.3 飛簷藏書閣', icon: '📚', next: '最後 1 關！衝刺興建【黃金翰林書院】！' },
      { name: 'Lv.4 黃金翰林書院（王國落成）', icon: '👑', next: '太厲害啦！中文島已建設成最高等級王國！' }
    ],
    math: [
      { name: 'Lv.0 幾何小沙洲', icon: '🏕️', next: '通關第 1 關即可興建【積木小碼頭】！' },
      { name: 'Lv.1 積木小碼頭', icon: '🌉', next: '再通關 1 關即可興建【彩虹算術拱橋】！' },
      { name: 'Lv.2 彩虹算術拱橋', icon: '🔮', next: '再通關 1 關即可興建【旋轉水晶天文台】！' },
      { name: 'Lv.3 旋轉水晶天文台', icon: '🔭', next: '最後 1 關！衝刺興建【智慧齒輪城堡】！' },
      { name: 'Lv.4 智慧齒輪城堡（王國落成）', icon: '🏰', next: '太厲害啦！數學島已建設成最高等級王國！' }
    ],
    mus: [
      { name: 'Lv.0 貝殼小沙洲', icon: '🐚', next: '通關第 1 關即可興建【琴鍵木棧道】！' },
      { name: 'Lv.1 琴鍵木棧道', icon: '🎹', next: '再通關 1 關即可興建【海風豎琴涼亭】！' },
      { name: 'Lv.2 海風豎琴涼亭', icon: '🎶', next: '再通關 1 關即可興建【珍珠貝殼音樂廳】！' },
      { name: 'Lv.3 珍珠貝殼音樂廳', icon: '🎻', next: '最後 1 關！衝刺興建【夢幻音符摩天輪】！' },
      { name: 'Lv.4 夢幻音符摩天輪（王國落成）', icon: '🎡', next: '太厲害啦！音樂島已建設成最高等級王國！' }
    ],
    eng: [
      { name: 'Lv.0 字母小沙洲', icon: '🪧', next: '敬請期待英文島題庫解鎖！' },
      { name: 'Lv.1 紅色雙層巴士站', icon: '🚌', next: '繼續收集英倫地標！' },
      { name: 'Lv.2 英倫電話亭廣場', icon: '☎️', next: '繼續收集英倫地標！' },
      { name: 'Lv.3 大笨鐘鐘樓', icon: '🕰️', next: '繼續收集英倫地標！' },
      { name: 'Lv.4 皇家童話城堡', icon: '👑', next: '英文島王國落成！' }
    ],
    hum: [
      { name: 'Lv.0 青草小沙洲', icon: '🌱', next: '敬請期待人文島題庫解鎖！' },
      { name: 'Lv.1 向日葵小花園', icon: '🌻', next: '繼續收集社區地標！' },
      { name: 'Lv.2 溫馨紅磚小屋', icon: '🏡', next: '繼續收集社區地標！' },
      { name: 'Lv.3 風車社區中心', icon: '🌬️', next: '繼續收集社區地標！' },
      { name: 'Lv.4 陽光和平廣場', icon: '☀️', next: '人文島王國落成！' }
    ],
    sci: [
      { name: 'Lv.0 星塵小沙洲', icon: '🔍', next: '敬請期待科學島題庫解鎖！' },
      { name: 'Lv.1 放大鏡探險營', icon: '⛺', next: '繼續收集科學基地！' },
      { name: 'Lv.2 玻璃溫室植物園', icon: '🌿', next: '繼續收集科學基地！' },
      { name: 'Lv.3 火箭發射台', icon: '🚀', next: '繼續收集科學基地！' },
      { name: 'Lv.4 太空探索基地', icon: '🛸', next: '科學島王國落成！' }
    ]
  };

  /* 精緻多層眨眼矢量公仔插畫 */
  function getRoleSVG(role) {
    if (role === 'mage') {
      return `<svg viewBox="0 0 64 64" width="44" height="44">
        <defs><linearGradient id="gMage" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#a78bfa"/><stop offset="100%" stop-color="#6d28d9"/></linearGradient></defs>
        <circle cx="32" cy="37" r="16" fill="#fed7aa"/>
        <circle cx="22" cy="40" r="2.6" fill="#fb7185" opacity="0.55"/>
        <circle cx="42" cy="40" r="2.6" fill="#fb7185" opacity="0.55"/>
        <g class="svg-eye-blink">
          <circle cx="26" cy="35" r="2.4" fill="#1e293b"/>
          <circle cx="38" cy="35" r="2.4" fill="#1e293b"/>
          <circle cx="26.8" cy="34.2" r="0.8" fill="#ffffff"/>
          <circle cx="38.8" cy="34.2" r="0.8" fill="#ffffff"/>
        </g>
        <path d="M27 42 Q32 47 37 42" stroke="#b45309" stroke-width="2.4" fill="none" stroke-linecap="round"/>
        <path d="M12 25 L52 25 L34 4 Z" fill="url(#gMage)"/>
        <ellipse cx="32" cy="25" rx="22" ry="4.5" fill="#7c3aed"/>
        <polygon points="34,10 35.5,14.5 40,14.5 36.4,17.2 37.8,21.5 34,18.8 30.2,21.5 31.6,17.2 28,14.5 32.5,14.5" fill="#fde047"/>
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
          <circle cx="26.8" cy="35.2" r="0.8" fill="#ffffff"/>
          <circle cx="38.8" cy="35.2" r="0.8" fill="#ffffff"/>
        </g>
        <path d="M27 43 Q32 48 37 43" stroke="#b45309" stroke-width="2.4" fill="none" stroke-linecap="round"/>
        <path d="M20 50 L44 50 L50 58 L36 53 L20 53 Z" fill="#ffffff"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 64 64" width="44" height="44">
      <circle cx="32" cy="37" r="16" fill="#fed7aa"/>
      <circle cx="22" cy="40" r="2.6" fill="#fb7185" opacity="0.6"/>
      <circle cx="42" cy="40" r="2.6" fill="#fb7185" opacity="0.6"/>
      <g class="svg-eye-blink">
        <circle cx="26" cy="35" r="2.4" fill="#1e293b"/>
        <circle cx="38" cy="35" r="2.4" fill="#1e293b"/>
        <circle cx="26.8" cy="34.2" r="0.8" fill="#ffffff"/>
        <circle cx="38.8" cy="34.2" r="0.8" fill="#ffffff"/>
      </g>
      <path d="M27 42 Q32 47 37 42" stroke="#b45309" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <path d="M12 24 Q32 7 52 24 L47 28 L17 28 Z" fill="#0284c7"/>
      <rect x="15" y="25" width="34" height="4.5" rx="2" fill="#fbbf24"/>
      <circle cx="32" cy="18" r="3.8" fill="#fde047"/>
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
        <circle cx="26.5" cy="29" r="1" fill="#ffffff"/>
        <circle cx="40.5" cy="29" r="1" fill="#ffffff"/>
      </g>
      <polygon points="32,33 28.5,38 35.5,38" fill="#f59e0b"/>
      <polygon points="15,17 32,10 49,17 32,23" fill="#1e293b"/>
      <line x1="46" y1="17" x2="49" y2="26" stroke="#fbbf24" stroke-width="2"/>
    </svg>`;
  }

  function setOwlSpeech(text) {
    const el = document.getElementById('owl-speech-text');
    if (el) el.textContent = text;
  }

  function spawnFlyingStar(fromEl) {
    const targetEl = document.getElementById('star-count');
    if (!fromEl || !targetEl) return;

    const r1 = fromEl.getBoundingClientRect();
    const r2 = targetEl.getBoundingClientRect();

    const star = document.createElement('div');
    star.className = 'flying-star';
    star.textContent = '⭐';
    star.style.left = `${r1.left + r1.width / 2}px`;
    star.style.top = `${r1.top + r1.height / 2}px`;
    document.body.appendChild(star);

    requestAnimationFrame(() => {
      const dx = r2.left - r1.left;
      const dy = r2.top - r1.top;
      star.style.transform = `translate(${dx}px, ${dy}px) scale(0.5) rotate(360deg)`;
      star.style.opacity = '0.2';
    });

    setTimeout(() => {
      if (star.parentNode) star.parentNode.removeChild(star);
    }, 800);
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
    const bpList = BUILDING_BLUEPRINTS[island.id] || [];
    return (island.levels || [])
      .map((lvl, idx) => {
        const qList = getQuestionsForLevel(lvl);
        const isAvailable = qList.length > 0;
        const bestPct = st.clearedLevels[lvl.id];
        const targetBuilding = bpList[idx + 1] ? bpList[idx + 1].name.replace(/^Lv\.\d+\s*/, '') : '地標建築';

        return `
          <div class="level-card ${bestPct ? 'cleared' : ''}">
            <div class="level-header">
              <div class="level-num">${bestPct ? '★' : lvl.num}</div>
              <div class="level-title-wrap">
                <div class="level-title">${lvl.title}</div>
                <div class="level-desc">${lvl.desc}（解鎖：${targetBuilding}）</div>
              </div>
              <div class="level-stamp-tag">
                <span>${lvl.stamp.emoji}</span>
                <span>${bestPct ? '已建成 ' + bestPct + '%' : lvl.stamp.name}</span>
              </div>
            </div>
            <div class="level-footer">
              ${
                isAvailable
                  ? `
                <button class="play-btn quick btn-jelly" data-isl="${island.id}" data-lvl="${lvl.id}" data-cnt="10">⚡ 快速興建 (10題)</button>
                <button class="play-btn full btn-jelly" data-isl="${island.id}" data-lvl="${lvl.id}" data-cnt="${qList.length}">🔥 全制霸 (${qList.length}題)</button>
              `
                  : `
                <button class="play-btn locked" disabled>🔒 施工籌備中（${island.book}）</button>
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

    const owlAvatar = document.getElementById('owl-mascot-svg');
    if (owlAvatar && !owlAvatar.innerHTML) {
      owlAvatar.innerHTML = getOwlMascotSVG();
    }

    const gearObj = gears.find(g => g.id === st.equippedGear) || gears[0];
    if (gearObj) {
      document.getElementById('player-gear-icon').textContent = gearObj.emoji;
    }

    document.getElementById('star-count').textContent = st.stars;
    const clearedCount = Object.keys(st.clearedLevels).length;
    document.getElementById('stamp-count').textContent = `${clearedCount}/24`;

    let openLevelCount = 0;
    islands.forEach(isl => {
      (isl.levels || []).forEach(l => {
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
      const isReady = isl.ready || (isl.levels || []).some(l => getQuestionsForLevel(l).length > 0);
      const clearedInIsl = (isl.levels || []).filter(l => st.clearedLevels[l.id]).length;
      const btn = document.createElement('button');
      btn.className = 'tab-btn btn-jelly' + (isl.id === st.currentIslandId ? ' active' : '');
      btn.innerHTML = `
        <span class="tab-ico">${isl.icon}</span>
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
      const bpList = BUILDING_BLUEPRINTS[currentIsland.id] || [];
      const bp = bpList[stage] || { name: `Lv.${stage} 島嶼建設`, icon: currentIsland.icon, next: '繼續挑戰升級建築！' };
      const barPct = Math.round((stage / 4) * 100);
      buildCard.innerHTML = `
        <div class="build-top-row">
          <div class="build-stage-title">${bp.icon} ${currentIsland.name}目前建築：${bp.name}</div>
          <span class="build-lv-pill">繁榮度 ${stage}/4</span>
        </div>
        <div class="build-bar-track">
          <div class="build-bar-fill" style="width: ${barPct}%;"></div>
        </div>
        <div class="build-next-hint">✨ ${bp.next}</div>
      `;
    }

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

    const isl = (window.ISLANDS_CONFIG || []).find(i => i.id === islandId);
    if (!isl) return;
    const isReady = isl.ready || (isl.levels || []).some(l => getQuestionsForLevel(l).length > 0);
    setOwlSpeech(
      isReady
        ? `小船已抵達【${isl.name}】！挑選下方關卡答題，把小島建築升級成黃金王國吧！`
        : `【${isl.name}】的工匠正在準備新題庫，你可以先到中文島、數學島或音樂島建設喔！`
    );

    if (openPopup) {
      document.getElementById('modal-island-title').textContent = `${isl.icon} ${isl.name}｜王國興建`;
      document.getElementById('modal-island-sub').textContent = isReady
        ? '請選擇要挑戰的關卡（答對達 70% 即可升級建築並收集紀念郵票）：'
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
    const lvl = (isl.levels || []).find(l => l.id === levelId);
    if (!lvl) return;
    const qList = getQuestionsForLevel(lvl);
    if (qList.length > 0) {
      openGuideModal(islandId, levelId, 10);
    } else {
      selectIsland(islandId, true);
    }
  }

  /* --------------------------------------------------------------------------
     兩步建立冒險者護照視窗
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
        document.getElementById('btn-setup-next').textContent = '⛵ 揚帆啟航！';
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
        setOwlSpeech(`歡迎你，${window.AppState.name}！點擊任何小島開始答題，把荒蕪沙洲變成黃金王國吧！`);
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
    const lvl = (isl.levels || []).find(l => l.id === levelId);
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
        : `快速興建模式：從 ${qBank.length} 題庫中隨機抽取 ${count} 題！`;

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
      btn.className = 'option-btn btn-jelly';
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
      spawnFlyingStar(btnEl);
      feedback.innerHTML = '<span class="fb-good">✨ 答對啦！收集到建築星星 ⭐</span>';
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
      activeQuiz.currentIndex + 1 >= activeQuiz.questions.length ? '查看建築興建成果 🏰' : '下一題 ➔';
  }

  function finishQuiz() {
    closeModal('quiz-modal');
    if (window.AudioEngine && window.AppState.bgmOn) {
      window.AudioEngine.setBGM('explore', true);
    }

    const total = activeQuiz.questions.length;
    const pct = Math.round((activeQuiz.correctCount / total) * 100);
    const passed = pct >= 70;

    const rewardBox = document.getElementById('result-reward-box');
    if (passed) {
      const st = window.AppState;
      const prevStage = (activeQuiz.island.levels || []).filter(l => st.clearedLevels[l.id]).length;
      const prevBest = st.clearedLevels[activeQuiz.level.id] || 0;
      st.clearedLevels[activeQuiz.level.id] = Math.max(prevBest, pct);
      st.stars += 3;

      const newStage = (activeQuiz.island.levels || []).filter(l => st.clearedLevels[l.id]).length;
      const bpList = BUILDING_BLUEPRINTS[activeQuiz.island.id] || [];
      const newBuilding = bpList[newStage] || { name: `Lv.${newStage} 新地標`, icon: '🏰' };

      const clearedTotal = Object.keys(st.clearedLevels).length;
      if (clearedTotal >= 2 && !st.unlockedGear.includes('crown')) st.unlockedGear.push('crown');
      if (clearedTotal >= 4 && !st.unlockedGear.includes('rocket')) st.unlockedGear.push('rocket');
      if (clearedTotal >= 8 && !st.unlockedGear.includes('trophy')) st.unlockedGear.push('trophy');

      saveState();
      renderDashboard();
      sfx('build');

      if (window.Scene3D) {
        window.Scene3D.triggerCelebration(activeQuiz.island.id);
      }

      document.getElementById('result-emoji').textContent = newBuilding.icon;
      document.getElementById('result-heading').textContent =
        newStage > prevStage
          ? `建築升級落成！解鎖【${newBuilding.name}】`
          : '太厲害啦！成功守護小島建築！';
      document.getElementById('result-score-text').textContent = `答對 ${activeQuiz.correctCount} / ${total} 題（正確率 ${pct}%）`;

      setOwlSpeech(`太棒了！${activeQuiz.island.name}已成功升級為【${newBuilding.name}】，快去海圖看看新建築吧！`);

      rewardBox.innerHTML = `
        <div style="font-size:42px;">${activeQuiz.level.stamp.emoji}</div>
        <div>
          <div style="font-size:12px; color:#059669; font-weight:900;">建築落成 ＋ 紀念郵票 ＋ 額外 3 顆星星！</div>
          <div style="font-size:16px; font-weight:900; color:#0f172a;">${activeQuiz.level.stamp.name}</div>
        </div>
      `;
    } else {
      sfx('click');
      document.getElementById('result-emoji').textContent = '⛵';
      document.getElementById('result-heading').textContent = '繼續加油！再集齊建材就能升級建築！';
      document.getElementById('result-score-text').textContent = `答對 ${activeQuiz.correctCount} / ${total} 題（正確率 ${pct}%）`;
      setOwlSpeech('差一點就夠建材啦！答題時記得按「查看提示」，我會一步步教你解題！');

      rewardBox.innerHTML = `
        <div style="font-size:36px;">🦉</div>
        <div style="font-size:13px; color:#334155;">答對達 70% 即可升級小島建築並收集<strong>【${activeQuiz.level.stamp.name}】</strong>，再挑戰一次吧！</div>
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
    setOwlSpeech('哇！你打開了海上的神秘寶箱，獲得 5 顆星星同兩件稀有探險裝備！');

    if (window.Scene3D) {
      window.Scene3D.triggerCelebration(st.currentIslandId);
    }

    document.getElementById('result-emoji').textContent = '🎁';
    document.getElementById('result-heading').textContent = '開啟海上神秘寶箱！';
    document.getElementById('result-score-text').textContent = '獲得獎勵：5 顆冒險星星 ⭐ ＋ 兩件稀有裝備！';
    document.getElementById('result-reward-box').innerHTML = `
      <div style="font-size:38px;">🔭🏮</div>
      <div>
        <div style="font-size:12px; color:#d97706; font-weight:900;">解鎖探險裝備！</div>
        <div style="font-size:15px; font-weight:900; color:#0f172a;">星光望遠鏡 ＋ 寶島祝福燈籠</div>
        <div style="font-size:12px; color:#475569;">可於下方「探險裝備櫃」隨時佩戴！</div>
      </div>
    `;
    document.getElementById('result-modal').classList.add('open');
  }

  function openStampBook() {
    sfx('scroll');
    const st = window.AppState;
    document.getElementById('collection-title').textContent = '📮 島嶼紀念郵票收集冊';
    document.getElementById('collection-desc').textContent =
      '每成功興建一座島嶼建築（正確率 70% 以上），即可收集該關專屬紀念郵票！';
    const grid = document.getElementById('collection-grid');
    grid.innerHTML = '';

    (window.ISLANDS_CONFIG || []).forEach(isl => {
      (isl.levels || []).forEach(lvl => {
        const unlocked = !!st.clearedLevels[lvl.id];
        const card = document.createElement('div');
        card.className = 'collect-card' + (unlocked ? ' unlocked' : '');
        card.innerHTML = `
          <div style="font-size:32px;">${lvl.stamp.emoji}</div>
          <div style="font-size:12px; font-weight:900; margin-top:4px; color:#0f172a;">${lvl.stamp.name}</div>
          <div style="font-size:10px; color:#64748b; margin-top:2px;">${isl.name}・第${lvl.num}關</div>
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
    document.getElementById('collection-desc').textContent = '點擊已解鎖的裝備，即可佩戴在你的冒險者護照上！';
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
        <div style="font-size:13px; font-weight:900; margin-top:4px; color:#0f172a;">${g.name}</div>
        <div style="font-size:11px; color:#475569; margin-top:2px;">${unlocked ? (equipped ? '✅ 佩戴中' : '點擊佩戴') : g.desc}</div>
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
          toggleViewBtn.textContent = now3D ? '🗺️ 2.5D海圖' : '🧊 3D海域';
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
        toggleViewBtn.textContent = window.Scene3D.is3DActive() ? '🗺️ 2.5D海圖' : '🧊 3D海域';
      }
      window.Scene3D.sailToIsland(window.AppState.currentIslandId);
    }

    renderDashboard();
    if (!window.AppState.setupDone) {
      openSetupModal();
    }
  });
})();
