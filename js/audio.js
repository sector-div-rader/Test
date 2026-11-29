/* ============================================================================
   js/audio.js — 粵語自動讀題語音引擎（zh-HK TTS）＋ 遊戲動作戰鬥聲效
   ============================================================================ */
window.AudioEngine = (function () {
  let ctx = null;
  let masterGain = null;
  let bgmGain = null;
  let sfxGain = null;

  let currentBGM = 'off';
  let desiredBGM = 'off';
  let bgmTimer = null;
  let stepIndex = 0;
  let oceanNoiseNode = null;
  let oceanFilter = null;
  let unlocked = false;

  let cachedVoices = [];

  function loadVoices() {
    if ('speechSynthesis' in window) {
      cachedVoices = window.speechSynthesis.getVoices() || [];
    }
  }

  if ('speechSynthesis' in window) {
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }

  /* 將算式符號及填空括號轉為自然粵語口語 */
  function formatForCantoneseTTS(rawText) {
    if (!rawText) return '';
    return String(rawText)
      .replace(/（\s*）/g, ' 乜嘢 ')
      .replace(/\(\s*\)/g, ' 乜嘢 ')
      .replace(/_{2,}/g, ' 乜嘢 ')
      .replace(/\+/g, ' 加 ')
      .replace(/－|-/g, ' 減 ')
      .replace(/×|\*/g, ' 乘 ')
      .replace(/÷|\//g, ' 除以 ')
      .replace(/=/g, ' 等於 ')
      .replace(/[？?]/g, '？');
  }

  /* 粵語／英語自動朗讀（支援優先選取香港粵語 zh-HK 聲線） */
  function speak(rawText, langHint = 'zh-HK') {
    if (!('speechSynthesis' in window)) return;
    if (window.AppState && window.AppState.ttsOn === false) return;

    try {
      window.speechSynthesis.cancel();
      if (cachedVoices.length === 0) loadVoices();

      const isEnglish = langHint === 'en' || /^[A-Za-z0-9\s.,?!'"-]+$/.test(rawText.trim());
      const cleanText = isEnglish ? rawText : formatForCantoneseTTS(rawText);

      const utter = new SpeechSynthesisUtterance(cleanText);
      if (isEnglish) {
        utter.lang = 'en-GB';
        const enVoice = cachedVoices.find(v => /en-(GB|US)/i.test(v.lang));
        if (enVoice) utter.voice = enVoice;
        utter.rate = 0.88;
        utter.pitch = 1.05;
      } else {
        utter.lang = 'zh-HK';
        const hkVoice =
          cachedVoices.find(v => /zh-HK/i.test(v.lang)) ||
          cachedVoices.find(v => /Cantonese|粵語|香港|Sin-Ji|HiuGaai|HiuMaan/i.test(v.name)) ||
          cachedVoices.find(v => /zh-TW/i.test(v.lang));
        if (hkVoice) utter.voice = hkVoice;
        utter.rate = 0.92;
        utter.pitch = 1.08;
      }

      utter.volume = 1.0;
      window.speechSynthesis.speak(utter);
    } catch (e) {}
  }

  function stopSpeak() {
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (e) {}
    }
  }

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.01;
      compressor.release.value = 0.15;

      masterGain = ctx.createGain();
      masterGain.gain.value = 0.82;

      bgmGain = ctx.createGain();
      bgmGain.gain.value = 0.22;

      sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.65;

      bgmGain.connect(compressor);
      sfxGain.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);
    }

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlock() {
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') {
      ac.resume().then(() => {
        unlocked = true;
        if (desiredBGM !== 'off' && !bgmTimer) setBGM(desiredBGM, true);
      }).catch(() => {});
    } else if (!unlocked) {
      try {
        const silent = ac.createBuffer(1, 1, 22050);
        const src = ac.createBufferSource();
        src.buffer = silent;
        src.connect(ac.destination);
        src.start(0);
        unlocked = true;
      } catch (e) {}
      if (desiredBGM !== 'off' && !bgmTimer) setBGM(desiredBGM, true);
    }
  }

  ['touchstart', 'touchend', 'pointerdown', 'click', 'keydown'].forEach(evt => {
    window.addEventListener(evt, unlock, { passive: true });
  });

  function playTone(freq, duration, options = {}) {
    const ac = ensureContext();
    if (!ac || ac.state !== 'running') return;

    const {
      type = 'sine',
      gain = 0.25,
      attack = 0.012,
      delay = 0,
      slideTo = null,
      target = sfxGain
    } = options;

    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const env = ac.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gain, now + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(env);
    env.connect(target);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  function playNoiseBurst(duration, options = {}) {
    const ac = ensureContext();
    if (!ac || ac.state !== 'running') return;

    const {
      filterType = 'bandpass',
      freq = 900,
      endFreq = null,
      q = 1.2,
      gain = 0.18,
      delay = 0,
      target = sfxGain
    } = options;

    const now = ac.currentTime + delay;
    const bufferSize = Math.max(1, Math.floor(ac.sampleRate * duration));
    const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = ac.createBufferSource();
    noise.buffer = buffer;

    const filter = ac.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    if (endFreq) filter.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    filter.Q.value = q;

    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gain, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    noise.connect(filter);
    filter.connect(env);
    env.connect(target);
    noise.start(now);
    noise.stop(now + duration + 0.02);
  }

  function startOceanAmbience() {
    const ac = ensureContext();
    if (!ac || oceanNoiseNode || ac.state !== 'running') return;

    const length = ac.sampleRate * 4;
    const buffer = ac.createBuffer(1, length, ac.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
      data[i] *= 2.2;
    }

    oceanNoiseNode = ac.createBufferSource();
    oceanNoiseNode.buffer = buffer;
    oceanNoiseNode.loop = true;

    oceanFilter = ac.createBiquadFilter();
    oceanFilter.type = 'lowpass';
    oceanFilter.frequency.value = 320;

    const surfGain = ac.createGain();
    surfGain.gain.value = 0.12;

    oceanNoiseNode.connect(oceanFilter);
    oceanFilter.connect(surfGain);
    surfGain.connect(bgmGain);
    oceanNoiseNode.start();
  }

  function stopOceanAmbience() {
    if (oceanNoiseNode) {
      try {
        oceanNoiseNode.stop();
        oceanNoiseNode.disconnect();
      } catch (e) {}
      oceanNoiseNode = null;
      oceanFilter = null;
    }
  }

  const EXPLORE_MELODY = [
    523.25, 0, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33,
    523.25, 0, 587.33, 659.25, 783.99, 0, 659.25, 0,
    880.0, 783.99, 659.25, 587.33, 523.25, 587.33, 659.25, 783.99,
    659.25, 587.33, 523.25, 0, 392.0, 523.25, 0, 0
  ];
  const EXPLORE_BASS = [261.63, 196.0, 220.0, 196.0];

  const QUIZ_MELODY = [
    523.25, 659.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25,
    587.33, 698.46, 659.25, 587.33, 523.25, 587.33, 659.25, 0,
    659.25, 783.99, 880.0, 783.99, 659.25, 783.99, 587.33, 659.25,
    523.25, 587.33, 659.25, 587.33, 523.25, 0, 523.25, 0
  ];

  function setBGM(mode, forceRestart = false) {
    desiredBGM = mode;
    if (!forceRestart && mode === currentBGM && bgmTimer) return;
    currentBGM = mode;

    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }

    if (mode === 'off') {
      stopOceanAmbience();
      return;
    }

    const ac = ensureContext();
    if (!ac) return;
    stepIndex = 0;

    if (mode === 'explore') {
      startOceanAmbience();
      bgmTimer = setInterval(() => {
        if (currentBGM !== 'explore') return;
        if (ac.state === 'running' && !oceanNoiseNode) startOceanAmbience();
        const idx = stepIndex % EXPLORE_MELODY.length;
        const note = EXPLORE_MELODY[idx];

        if (oceanFilter && ac.state === 'running') {
          const waveFreq = 250 + Math.sin(stepIndex * 0.25) * 110;
          oceanFilter.frequency.setTargetAtTime(waveFreq, ac.currentTime, 0.2);
        }

        if (idx % 8 === 0) {
          const bassNote = EXPLORE_BASS[(idx / 8) % EXPLORE_BASS.length];
          playTone(bassNote, 1.3, { type: 'sine', gain: 0.13, target: bgmGain });
        }

        if (note > 0) {
          playTone(note, 0.42, { type: 'sine', gain: 0.15, target: bgmGain });
        }
        stepIndex++;
      }, 360);
    } else if (mode === 'quiz') {
      stopOceanAmbience();
      bgmTimer = setInterval(() => {
        if (currentBGM !== 'quiz') return;
        const idx = stepIndex % QUIZ_MELODY.length;
        const note = QUIZ_MELODY[idx];

        if (idx % 4 === 0) playTone(261.63, 0.22, { type: 'triangle', gain: 0.1, target: bgmGain });
        if (note > 0) playTone(note, 0.26, { type: 'triangle', gain: 0.12, target: bgmGain });
        stepIndex++;
      }, 275);
    }
  }

  function playSFX(type) {
    unlock();
    const ac = ensureContext();
    if (!ac) return;

    switch (type) {
      case 'click':
        playTone(620, 0.075, { type: 'sine', gain: 0.25 });
        break;
      case 'sail':
        playNoiseBurst(0.4, { filterType: 'bandpass', freq: 420, endFreq: 1150, gain: 0.2 });
        playTone(392.0, 0.35, { type: 'triangle', gain: 0.2, delay: 0.08 });
        break;
      case 'cannon':
        playNoiseBurst(0.28, { filterType: 'lowpass', freq: 650, endFreq: 140, gain: 0.32 });
        playTone(180, 0.22, { type: 'sawtooth', gain: 0.22, slideTo: 65 });
        break;
      case 'ultimate':
        playNoiseBurst(0.55, { filterType: 'bandpass', freq: 1400, endFreq: 320, gain: 0.3 });
        [523.25, 783.99, 1046.5, 1567.98].forEach((f, i) => {
          playTone(f, 0.38, { type: 'sawtooth', gain: 0.2, delay: i * 0.06 });
        });
        break;
      case 'upgrade':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          playTone(f, 0.26, { type: 'triangle', gain: 0.26, delay: i * 0.07 });
        });
        break;
      case 'scroll':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          playTone(f, 0.22, { type: 'sine', gain: 0.14, delay: i * 0.045 });
        });
        break;
      case 'hint':
        [1318.5, 1567.98, 1975.53].forEach((f, i) => {
          playTone(f, 0.32, { type: 'sine', gain: 0.16, delay: i * 0.06 });
        });
        break;
      case 'correct':
        playTone(523.25, 0.16, { type: 'triangle', gain: 0.28, delay: 0 });
        playTone(659.25, 0.16, { type: 'triangle', gain: 0.28, delay: 0.08 });
        playTone(783.99, 0.2, { type: 'triangle', gain: 0.3, delay: 0.16 });
        playTone(1046.5, 0.45, { type: 'sine', gain: 0.34, delay: 0.24 });
        break;
      case 'wrong':
        playTone(311.13, 0.22, { type: 'sine', gain: 0.24, slideTo: 261.63, delay: 0 });
        playTone(233.08, 0.3, { type: 'sine', gain: 0.24, slideTo: 196.0, delay: 0.16 });
        break;
      case 'fanfare':
        [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
          playTone(n, i === 3 ? 0.7 : 0.22, { type: 'triangle', gain: 0.32, delay: i * 0.13 });
        });
        break;
      case 'chest':
        [783.99, 987.77, 1174.66, 1567.98, 2093.0].forEach((f, i) => {
          playTone(f, 0.3, { type: 'sine', gain: 0.2, delay: i * 0.07 });
        });
        break;
      default:
        playTone(587.33, 0.08, { type: 'sine', gain: 0.2 });
    }
  }

  return {
    setBGM,
    playSFX,
    speak,
    stopSpeak,
    unlock
  };
})();
