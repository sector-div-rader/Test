/* ============================================================================
   js/audio.js — 自家 Web Audio API 合成陽光木琴音樂與 9 種情境聲效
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
      masterGain.gain.value = 0.85;

      bgmGain = ctx.createGain();
      bgmGain.gain.value = 0.26;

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
        if (desiredBGM !== 'off' && !bgmTimer) {
          setBGM(desiredBGM, true);
        }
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
      if (desiredBGM !== 'off' && !bgmTimer) {
        setBGM(desiredBGM, true);
      }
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
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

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
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ac.createBufferSource();
    noise.buffer = buffer;

    const filter = ac.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      filter.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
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
      data[i] *= 2.4;
    }

    oceanNoiseNode = ac.createBufferSource();
    oceanNoiseNode.buffer = buffer;
    oceanNoiseNode.loop = true;

    oceanFilter = ac.createBiquadFilter();
    oceanFilter.type = 'lowpass';
    oceanFilter.frequency.value = 340;

    const surfGain = ac.createGain();
    surfGain.gain.value = 0.13;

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
          const waveFreq = 260 + Math.sin(stepIndex * 0.25) * 120;
          oceanFilter.frequency.setTargetAtTime(waveFreq, ac.currentTime, 0.2);
        }

        if (idx % 8 === 0) {
          const bassNote = EXPLORE_BASS[(idx / 8) % EXPLORE_BASS.length];
          playTone(bassNote, 1.3, { type: 'sine', gain: 0.14, target: bgmGain });
        }

        if (note > 0) {
          playTone(note, 0.42, { type: 'sine', gain: 0.16, target: bgmGain });
          playTone(note * 2, 0.18, { type: 'triangle', gain: 0.04, target: bgmGain });
        }
        stepIndex++;
      }, 360);
    } else if (mode === 'quiz') {
      stopOceanAmbience();
      bgmTimer = setInterval(() => {
        if (currentBGM !== 'quiz') return;
        const idx = stepIndex % QUIZ_MELODY.length;
        const note = QUIZ_MELODY[idx];

        if (idx % 4 === 0) {
          playTone(261.63, 0.22, { type: 'triangle', gain: 0.11, target: bgmGain });
        } else if (idx % 4 === 2) {
          playTone(392.0, 0.18, { type: 'triangle', gain: 0.08, target: bgmGain });
        }

        if (note > 0) {
          playTone(note, 0.26, { type: 'triangle', gain: 0.14, target: bgmGain });
        }
        stepIndex++;
      }, 270);
    }
  }

  function playSFX(type) {
    unlock();
    const ac = ensureContext();
    if (!ac) return;

    switch (type) {
      case 'click':
        playTone(620, 0.075, { type: 'sine', gain: 0.26 });
        playTone(930, 0.055, { type: 'triangle', gain: 0.12, delay: 0.015 });
        break;
      case 'sail':
        playNoiseBurst(0.45, { filterType: 'bandpass', freq: 420, endFreq: 1200, gain: 0.22 });
        playTone(261.63, 0.35, { type: 'triangle', gain: 0.2, delay: 0.08 });
        playTone(392.0, 0.42, { type: 'triangle', gain: 0.22, delay: 0.14 });
        break;
      case 'scroll':
        playNoiseBurst(0.22, { filterType: 'highpass', freq: 1800, gain: 0.14 });
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          playTone(f, 0.24, { type: 'sine', gain: 0.14, delay: i * 0.045 });
        });
        break;
      case 'hint':
        [1318.5, 1567.98, 1975.53, 2349.32].forEach((f, i) => {
          playTone(f, 0.35, { type: 'sine', gain: 0.16, delay: i * 0.065 });
        });
        break;
      case 'correct':
        playTone(523.25, 0.18, { type: 'triangle', gain: 0.28, delay: 0 });
        playTone(659.25, 0.18, { type: 'triangle', gain: 0.28, delay: 0.09 });
        playTone(783.99, 0.22, { type: 'triangle', gain: 0.3, delay: 0.18 });
        playTone(1046.5, 0.48, { type: 'sine', gain: 0.34, delay: 0.27 });
        playTone(2093.0, 0.32, { type: 'sine', gain: 0.12, delay: 0.32 });
        break;
      case 'wrong':
        playTone(329.63, 0.22, { type: 'sine', gain: 0.25, slideTo: 293.66, delay: 0 });
        playTone(261.63, 0.32, { type: 'sine', gain: 0.25, slideTo: 220.0, delay: 0.18 });
        break;
      case 'build':
        // 建築升級敲擊＋星光落成和弦
        playNoiseBurst(0.1, { filterType: 'bandpass', freq: 700, gain: 0.24, delay: 0 });
        playNoiseBurst(0.1, { filterType: 'bandpass', freq: 880, gain: 0.24, delay: 0.14 });
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
          playTone(f, 0.45, { type: 'triangle', gain: 0.26, delay: 0.28 + i * 0.08 });
        });
        break;
      case 'fanfare':
        const notes = [523.25, 659.25, 783.99, 1046.5];
        const times = [0, 0.13, 0.26, 0.42];
        const durs = [0.22, 0.22, 0.22, 0.75];
        notes.forEach((n, i) => {
          playTone(n, durs[i], { type: 'triangle', gain: 0.32, delay: times[i] });
          playTone(n * 0.5, durs[i], { type: 'sine', gain: 0.22, delay: times[i] });
        });
        playNoiseBurst(0.55, { filterType: 'highpass', freq: 2400, gain: 0.14, delay: 0.45 });
        break;
      case 'chest':
        playTone(196.0, 0.25, { type: 'sawtooth', gain: 0.15, slideTo: 293.66, delay: 0 });
        [783.99, 987.77, 1174.66, 1567.98, 1975.53, 2349.32].forEach((f, i) => {
          playTone(f, 0.32, { type: 'sine', gain: 0.2, delay: 0.16 + i * 0.07 });
        });
        break;
      default:
        playTone(587.33, 0.08, { type: 'sine', gain: 0.2 });
    }
  }

  return {
    setBGM,
    playSFX,
    unlock
  };
})();
