// 燈籠牌局 — 音效與背景音樂（全部用 Web Audio 即時合成，沒有外部音檔）
(function () {
  const LS = { sfx: 'lanternhand.sfx', music: 'lanternhand.music' };
  const state = {
    ctx: null,
    master: null,
    sfx: null,
    music: null,
    noiseBuf: null,
    sfxOn: localStorage.getItem(LS.sfx) !== '0',
    musicOn: localStorage.getItem(LS.music) !== '0',
    musicTimer: null,
    nextBeat: 0,
    beat: 0,
    melodyStep: 2,
  };

  // 五聲音階（宮商角徵羽），帶一點夜市小調的感覺
  const PENTA = [0, 2, 4, 7, 9];
  const BASE = 261.63; // C4
  const note = (i, base = BASE) => {
    const oct = Math.floor(i / 5);
    const deg = ((i % 5) + 5) % 5;
    return base * Math.pow(2, (oct * 12 + PENTA[deg]) / 12);
  };

  function ensure() {
    if (!state.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC();
      state.ctx = ctx;
      state.master = ctx.createGain();
      state.master.gain.value = 0.8;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      state.master.connect(comp).connect(ctx.destination);
      state.sfx = ctx.createGain();
      state.sfx.gain.value = state.sfxOn ? 1 : 0;
      state.sfx.connect(state.master);
      state.music = ctx.createGain();
      state.music.gain.value = state.musicOn ? 0.55 : 0;
      state.music.connect(state.master);
      const len = ctx.sampleRate;
      state.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = state.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    wake();
    return state.ctx;
  }

  // 聲音被系統暫停或打斷時叫醒它；叫不醒（iPhone 偶爾會這樣）就整個重建
  let stuckSince = 0;
  let napping = false; // 省電模式切到背景時，聲音整個停下來
  function wake() {
    const ctx = state.ctx;
    if (!ctx || napping) return;
    if (ctx.state === 'running') {
      stuckSince = 0;
      return;
    }
    if (ctx.state === 'closed') return rebuild();
    const p = ctx.resume();
    if (p && p.catch) p.catch(() => {});
    if (!stuckSince) stuckSince = performance.now();
    else if (performance.now() - stuckSince > 1500 && document.visibilityState === 'visible') rebuild();
  }
  function rebuild() {
    const old = state.ctx;
    const wasPlaying = !!state.musicTimer;
    stopMusic();
    state.ctx = null;
    stuckSince = 0;
    try { old && old.state !== 'closed' && old.close(); } catch (e) { /* 舊的關不掉也沒關係 */ }
    ensure();
    if (wasPlaying || state.musicOn) startMusic();
  }

  function tone({ freq, type = 'sine', dur = 0.15, vol = 0.2, attack = 0.005, slideTo, delay = 0, dest, detune = 0, filter }) {
    const ctx = ensure();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.detune.value = detune;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o;
    if (filter) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filter;
      node = node.connect(f);
    }
    node.connect(g).connect(dest || state.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function noise({ dur = 0.1, vol = 0.2, freq = 2000, type = 'bandpass', q = 1, delay = 0, sweepTo, dest }) {
    const ctx = ensure();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = state.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest || state.sfx);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  // 鑼聲：幾個不成倍數的泛音
  function bell(freq, { vol = 0.12, dur = 1.2, delay = 0 } = {}) {
    [1, 2.76, 5.4].forEach((m, i) => tone({ freq: freq * m, type: 'sine', vol: vol / (i + 1), dur: dur / (i * 0.6 + 1), delay }));
  }

  const sfx = {
    click() { tone({ freq: 900, type: 'triangle', dur: 0.05, vol: 0.08 }); },
    select() {
      tone({ freq: 520, slideTo: 700, type: 'triangle', dur: 0.08, vol: 0.12 });
      noise({ dur: 0.03, vol: 0.06, freq: 5000, type: 'highpass' });
    },
    deselect() { tone({ freq: 480, slideTo: 360, type: 'triangle', dur: 0.08, vol: 0.1 }); },
    deal(i = 0) {
      noise({ dur: 0.09, vol: 0.12, freq: 2500 + Math.random() * 1500, q: 0.8, delay: i * 0.045, sweepTo: 1200 });
    },
    play() {
      noise({ dur: 0.18, vol: 0.25, freq: 500, type: 'lowpass', sweepTo: 120 });
      tone({ freq: 140, slideTo: 60, dur: 0.2, vol: 0.25 });
    },
    leave() { noise({ dur: 0.25, vol: 0.1, freq: 1500, sweepTo: 4000, q: 0.6 }); },
    // 每一步計分音高往上爬，越連越爽
    pts(step = 0) {
      const f = note(Math.min(step, 18));
      tone({ freq: f, type: 'triangle', dur: 0.14, vol: 0.14 });
      tone({ freq: f * 2, type: 'sine', dur: 0.08, vol: 0.05 });
      noise({ dur: 0.025, vol: 0.05, freq: 7000, type: 'highpass' });
    },
    heat(step = 0) {
      const f = note(Math.min(step, 18) + 3);
      tone({ freq: f, type: 'sawtooth', dur: 0.16, vol: 0.06, filter: 2400 });
      tone({ freq: f, type: 'sine', dur: 0.18, vol: 0.12 });
      noise({ dur: 0.14, vol: 0.05, freq: 6000, type: 'highpass' });
    },
    xheat(step = 0) {
      const f = note(Math.min(step, 15) + 5);
      [1, 1.5, 2].forEach((m) => tone({ freq: f * m, type: 'sawtooth', dur: 0.45, vol: 0.05, slideTo: f * m * 1.06, filter: 3000 }));
      tone({ freq: 90, slideTo: 40, dur: 0.35, vol: 0.3 });
      noise({ dur: 0.3, vol: 0.12, freq: 800, sweepTo: 5000 });
    },
    money() {
      tone({ freq: 1318, type: 'square', dur: 0.07, vol: 0.05, filter: 5000 });
      tone({ freq: 1760, type: 'square', dur: 0.28, vol: 0.05, delay: 0.07, filter: 5000 });
    },
    dud() { tone({ freq: 160, slideTo: 90, type: 'square', dur: 0.15, vol: 0.06, filter: 600 }); },
    total(mag = 0.3) {
      noise({ dur: 0.45, vol: 0.15, freq: 300, sweepTo: 3500, q: 0.7 });
      bell(note(5 + Math.round(mag * 8)), { vol: 0.14, dur: 1.4, delay: 0.1 });
    },
    stageWin() {
      [0, 2, 4, 5, 7, 10].forEach((n, i) => tone({ freq: note(n + 5), type: 'triangle', dur: 0.25, vol: 0.12, delay: i * 0.08 }));
      [0, 2, 4].forEach((n) => tone({ freq: note(n + 10), type: 'triangle', dur: 0.9, vol: 0.08, delay: 0.5 }));
      bell(note(10), { delay: 0.5, vol: 0.1 });
    },
    lose() {
      [7, 5, 3, 0].forEach((n, i) => tone({ freq: note(n + 3), type: 'sine', dur: 0.5, vol: 0.13, delay: i * 0.22, slideTo: note(n + 3) * 0.97 }));
      tone({ freq: 70, slideTo: 40, dur: 1.4, vol: 0.2, delay: 0.8 });
    },
    buy() {
      noise({ dur: 0.05, vol: 0.15, freq: 3000, type: 'highpass' });
      tone({ freq: 1568, type: 'square', dur: 0.08, vol: 0.05, filter: 5000, delay: 0.04 });
      tone({ freq: 2093, type: 'square', dur: 0.35, vol: 0.05, filter: 5000, delay: 0.11 });
    },
    sell() {
      tone({ freq: 1046, type: 'square', dur: 0.08, vol: 0.05, filter: 4000 });
      tone({ freq: 784, type: 'square', dur: 0.2, vol: 0.05, filter: 4000, delay: 0.08 });
    },
    reroll() { [0, 1, 2, 3, 4].forEach((n, i) => tone({ freq: note(n + 7), type: 'triangle', dur: 0.06, vol: 0.08, delay: i * 0.035 })); },
    magic() {
      [0, 2, 4, 5, 7].forEach((n, i) => tone({ freq: note(n + 10), type: 'sine', dur: 0.5, vol: 0.07, delay: i * 0.05, detune: (Math.random() - 0.5) * 20 }));
      noise({ dur: 0.6, vol: 0.05, freq: 8000, type: 'highpass' });
    },
    start() {
      [0, 0.16].forEach((d) => { noise({ dur: 0.15, vol: 0.25, freq: 300, type: 'lowpass', delay: d }); tone({ freq: 150, slideTo: 60, dur: 0.18, vol: 0.25, delay: d }); });
      bell(note(2), { delay: 0.32, vol: 0.12 });
    },
    boss() {
      [0, 0.22, 0.44].forEach((d) => { noise({ dur: 0.2, vol: 0.3, freq: 200, type: 'lowpass', delay: d }); tone({ freq: 110, slideTo: 45, dur: 0.25, vol: 0.3, delay: d }); });
      tone({ freq: 233, type: 'sawtooth', dur: 1.2, vol: 0.06, delay: 0.66, filter: 900 });
      tone({ freq: 247, type: 'sawtooth', dur: 1.2, vol: 0.06, delay: 0.66, filter: 900 });
    },
    pop() {
      noise({ dur: 0.25, vol: 0.18, freq: 1200, type: 'lowpass' });
      noise({ dur: 0.6, vol: 0.05, freq: 6000, type: 'highpass', delay: 0.05 });
    },
    error() { tone({ freq: 200, type: 'square', dur: 0.12, vol: 0.06, filter: 800 }); },
  };

  // ---------- 背景音樂：慢板五聲音階 lo-fi 夜市 ----------
  const BPM = 84;
  const CHORDS = [
    [0, 2, 4], // C
    [-2, 0, 2], // Am 感覺
    [-3, -1, 1], // F 感覺
    [-1, 1, 3], // G 感覺
  ];
  function scheduleBeat(t, beat) {
    const dest = state.music;
    const eighth = 60 / BPM / 2;
    const bar = Math.floor(beat / 8) % CHORDS.length;
    const chord = CHORDS[bar];
    const pos = beat % 8;
    const at = (fn) => fn(Math.max(0, t - state.ctx.currentTime));
    if (pos === 0) at((d) => chord.forEach((n) => tone({ freq: note(n, BASE / 2), type: 'triangle', dur: eighth * 7.5, vol: 0.035, attack: 0.3, delay: d, dest, filter: 1200 })));
    if (pos === 0 || pos === 4) at((d) => tone({ freq: note(chord[0], BASE / 4), type: 'sine', dur: eighth * 3, vol: 0.12, delay: d, dest }));
    if (pos % 2 === 1) at((d) => noise({ dur: 0.04, vol: 0.025, freq: 8000, type: 'highpass', delay: d, dest }));
    if (pos === 4) at((d) => noise({ dur: 0.08, vol: 0.04, freq: 1800, q: 2, delay: d, dest }));
    // 旋律：在和弦附近隨機遊走，有時休止
    if (Math.random() < (pos % 2 === 0 ? 0.7 : 0.35)) {
      state.melodyStep += Math.floor(Math.random() * 5) - 2;
      state.melodyStep = Math.max(3, Math.min(11, state.melodyStep));
      if (pos === 0) state.melodyStep = chord[Math.floor(Math.random() * 3)] + 5;
      const f = note(state.melodyStep);
      at((d) => {
        tone({ freq: f, type: 'triangle', dur: eighth * 1.8, vol: 0.06, delay: d, dest });
        tone({ freq: f * 2, type: 'sine', dur: eighth, vol: 0.015, delay: d, dest });
      });
    }
  }
  function musicTick() {
    const ctx = state.ctx;
    const eighth = 60 / BPM / 2;
    if (ctx.state !== 'running') return;
    if (state.nextBeat < ctx.currentTime - 0.2) state.nextBeat = ctx.currentTime + 0.05;
    while (state.nextBeat < ctx.currentTime + 0.3) {
      scheduleBeat(state.nextBeat, state.beat);
      state.nextBeat += eighth;
      state.beat += 1;
    }
  }
  function startMusic() {
    if (!ensure() || state.musicTimer) return;
    state.nextBeat = state.ctx.currentTime + 0.1;
    state.beat = 0;
    state.musicTimer = setInterval(musicTick, 100);
  }
  function stopMusic() {
    clearInterval(state.musicTimer);
    state.musicTimer = null;
  }

  function setSfx(on) {
    state.sfxOn = on;
    localStorage.setItem(LS.sfx, on ? '1' : '0');
    if (state.sfx) state.sfx.gain.value = on ? 1 : 0;
  }
  function setMusic(on) {
    state.musicOn = on;
    localStorage.setItem(LS.music, on ? '1' : '0');
    if (state.music) state.music.gain.value = on ? 0.55 : 0;
    if (on) startMusic();
    else stopMusic();
  }

  // 瀏覽器要求使用者先互動才能出聲
  function unlock() {
    ensure();
    if (state.musicOn) startMusic();
  }
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
    window.addEventListener(type, unlock, { capture: true, passive: true });
  }
  function comeBack() {
    napping = false;
    if (!state.ctx) return;
    wake();
    if (state.musicOn) startMusic();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') return comeBack();
    if (!state.ctx || !window.FX || window.FX.power === 'normal') return;
    napping = true;
    stopMusic();
    const p = state.ctx.state === 'running' && state.ctx.suspend();
    if (p && p.catch) p.catch(() => {});
  });
  window.addEventListener('pageshow', comeBack);

  window.Sound = {
    play(name, ...args) {
      if (!state.sfxOn || napping) return;
      try {
        sfx[name] && sfx[name](...args);
      } catch (e) {
        /* 音效失敗不影響遊戲 */
      }
    },
    get sfxOn() { return state.sfxOn; },
    get musicOn() { return state.musicOn; },
    setSfx,
    setMusic,
  };
})();
