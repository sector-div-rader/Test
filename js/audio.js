/* ============================================================================
   自家 Web Audio API 合成器：背景音樂（海域探索／答題專注雙模式）＋ 8 種情境聲效
   無需任何外部 mp3/wav 檔案，支援離線與手機瀏覽器自動解鎖
   ============================================================================ */
window.AudioEngine = (function () {
  let ctx = null;
  let masterGain = null;
  let bgmTimer = null;
  let stepIndex = 0;

  const state = {
    sfxOn: true,
    bgmOn: true,
    mode: 'sea' // 'sea' | 'quiz'
  };

  // 五聲音階與輕快伴奏音高（Hz）
  const SEA_MELODY = [
    261.63, 0, 329.63, 392.00, 440.00, 0, 392.00, 329.63,
    293.66, 0, 349.23, 440.00, 392.00, 0, 329.63, 0
  ];
  const SEA_BASS = [
    130.81, 0, 0, 0, 174.61, 0, 0, 0,
    146.83, 0, 0, 0, 196.00, 0, 0, 0
  ];

  const QUIZ_MELODY = [
    392.00, 440.00, 523.25, 0, 440.00, 523.25, 659.25, 0,
    587.33, 523.25, 440.00, 392.00, 440.00, 0, 523.25, 0
  ];
  const QUIZ_BASS = [
    196.00, 0, 261.63, 0, 220.00, 0, 261.63, 0,
    174.61, 0, 220.00, 0, 196.00, 0, 261.63, 0
  ];

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.85;
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playNote(freq, { type = 'sine', duration = 0.2, gain = 0.12, delay = 0, slideTo = null } = {}) {
    const ac = ensureContext();
    if (!ac || !freq) return;
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const env = ac.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
    }

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0008, t0 + duration);

    osc.connect(env);
    env.connect(masterGain);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  // 合成白噪音（用於海浪聲、翻書聲、煙花爆裂聲）
  function playFilteredNoise({ duration = 0.5, filterType = 'lowpass', freqStart = 600, freqEnd = 200, gain = 0.06, delay = 0 } = {}) {
    const ac = ensureContext();
    if (!ac) return;
    const sampleRate = ac.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = ac.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const t0 = ac.currentTime + delay;
    const noise = ac.createBufferSource();
    noise.buffer = buffer;

    const filter = ac.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);

    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + duration * 0.25);
    env.gain.exponentialRampToValueAtTime(0.0005, t0 + duration);

    noise.connect(filter);
    filter.connect(env);
    env.connect(masterGain);
    noise.start(t0);
    noise.stop(t0 + duration + 0.02);
  }

  function startBgmLoop() {
    if (bgmTimer) clearInterval(bgmTimer);
    const intervalMs = state.mode === 'quiz' ? 280 : 380;

    bgmTimer = setInterval(() => {
      if (!state.bgmOn) return;
      const ac = ensureContext();
      if (!ac || ac.state !== 'running') return;

      const idx = stepIndex % 16;
      if (state.mode === 'sea') {
        const m = SEA_MELODY[idx];
        const b = SEA_BASS[idx];
        if (m) playNote(m, { type: 'sine', duration: 0.48, gain: 0.042 });
        if (b) playNote(b, { type: 'triangle', duration: 0.85, gain: 0.032 });
        // 每 16 拍加入一次輕柔遠處海浪拍岸聲
        if (idx === 0) {
          playFilteredNoise({ duration: 2.4, filterType: 'lowpass', freqStart: 420, freqEnd: 140, gain: 0.028 });
        }
      } else {
        const m = QUIZ_MELODY[idx];
        const b = QUIZ_BASS[idx];
        if (m) playNote(m, { type: 'triangle', duration: 0.26, gain: 0.036 });
        if (b) playNote(b, { type: 'sine', duration: 0.35, gain: 0.028 });
      }
      stepIndex++;
    }, intervalMs);
  }

  function setBgmMode(mode) {
    if (state.mode === mode && bgmTimer) return;
    state.mode = mode;
    stepIndex = 0;
    startBgmLoop();
  }

  function unlock() {
    ensureContext();
    if (!bgmTimer) startBgmLoop();
  }

  function toggleBgm() {
    state.bgmOn = !state.bgmOn;
    unlock();
    return state.bgmOn;
  }

  function toggleSfx() {
    state.sfxOn = !state.sfxOn;
    if (state.sfxOn) playButton();
    return state.sfxOn;
  }

  /* ========================================================================
     8 種專屬情境互動聲效（SFX）
     ======================================================================== */
  // 1. 通用立體按鍵回饋（清脆木質點擊）
  function playButton() {
    if (!state.sfxOn) return;
    playNote(580, { type: 'triangle', duration: 0.07, gain: 0.13, slideTo: 760 });
  }

  // 2. 選擇島嶼啟航（海浪水花＋風帆呼嘯＋船鐘叮聲）
  function playSail() {
    if (!state.sfxOn) return;
    playFilteredNoise({ duration: 0.55, filterType: 'bandpass', freqStart: 320, freqEnd: 920, gain: 0.09 });
    playNote(880, { type: 'sine', duration: 0.35, gain: 0.09, delay: 0.08 });
    playNote(1318.5, { type: 'sine', duration: 0.45, gain: 0.07, delay: 0.16 });
  }

  // 3. 開啟冒險錦囊（羊皮紙展開＋豎琴滑音）
  function playScrollOpen() {
    if (!state.sfxOn) return;
    playFilteredNoise({ duration: 0.28, filterType: 'highpass', freqStart: 1200, freqEnd: 2400, gain: 0.06 });
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      playNote(f, { type: 'sine', duration: 0.22, gain: 0.08, delay: i * 0.05 });
    });
  }

  // 4. 查看三段漸進提示（魔法風鈴叮噹，隨階段升高音調）
  function playHint(stage = 1) {
    if (!state.sfxOn) return;
    const base = 660 + stage * 110;
    playNote(base, { type: 'sine', duration: 0.18, gain: 0.11 });
    playNote(base * 1.25, { type: 'sine', duration: 0.28, gain: 0.09, delay: 0.08 });
  }

  // 5. 答對題目（明亮三音階上行＋星星閃爍）
  function playCorrect(streak = 1) {
    if (!state.sfxOn) return;
    const boost = Math.min(streak - 1, 5) * 25;
    playNote(523.25 + boost, { type: 'triangle', duration: 0.13, gain: 0.14, delay: 0 });
    playNote(659.25 + boost, { type: 'triangle', duration: 0.13, gain: 0.14, delay: 0.08 });
    playNote(783.99 + boost, { type: 'sine', duration: 0.26, gain: 0.15, delay: 0.16 });
    playNote(1046.5 + boost, { type: 'sine', duration: 0.3, gain: 0.1, delay: 0.24 });
  }

  // 6. 答錯題目（柔和低音彈簧提示，鼓勵小朋友不刺耳）
  function playWrong() {
    if (!state.sfxOn) return;
    playNote(293.66, { type: 'triangle', duration: 0.18, gain: 0.13, slideTo: 246.94, delay: 0 });
    playNote(246.94, { type: 'triangle', duration: 0.25, gain: 0.12, slideTo: 196.00, delay: 0.15 });
  }

  // 7. 關卡過關點亮小島（四聲部勝利號角＋煙花綻放）
  function playVictory() {
    if (!state.sfxOn) return;
    const fanfare = [
      { f: 523.25, d: 0.14, t: 0 },
      { f: 659.25, d: 0.14, t: 0.12 },
      { f: 783.99, d: 0.14, t: 0.24 },
      { f: 1046.5, d: 0.45, t: 0.36 },
      { f: 783.99, d: 0.15, t: 0.56 },
      { f: 1046.5, d: 0.55, t: 0.72 }
    ];
    fanfare.forEach(n => playNote(n.f, { type: 'triangle', duration: n.d, gain: 0.15, delay: n.t }));
    playFilteredNoise({ duration: 0.6, filterType: 'bandpass', freqStart: 900, freqEnd: 2800, gain: 0.07, delay: 0.38 });
  }

  // 8. 開啟神秘寶箱（寶箱蓋開啟＋金幣灑落連響）
  function playChestOpen() {
    if (!state.sfxOn) return;
    playNote(220, { type: 'sawtooth', duration: 0.22, gain: 0.07, slideTo: 360 });
    [987.77, 1318.51, 1567.98, 1975.53, 2637.02].forEach((f, i) => {
      playNote(f, { type: 'sine', duration: 0.22, gain: 0.11, delay: 0.18 + i * 0.07 });
    });
  }

  return {
    state,
    unlock,
    setBgmMode,
    toggleBgm,
    toggleSfx,
    playButton,
    playSail,
    playScrollOpen,
    playHint,
    playCorrect,
    playWrong,
    playVictory,
    playChestOpen
  };
})();
