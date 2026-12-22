// 燈籠牌局 — 視覺特效：粒子、煙火、金幣、震動、閃光、橫幅
(function () {
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.createElement('canvas');
  canvas.className = 'fx-canvas';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- 省電模式 ----------
  // normal：特效全開；half：平常靜止，只在出牌、計分、過關時播特效；max：特效全關
  const POWER_KEY = 'lanternhand.power';
  const POWERS = ['normal', 'half', 'max'];
  const saved = localStorage.getItem(POWER_KEY);
  let power = POWERS.includes(saved) ? saved : 'normal';
  document.documentElement.dataset.power = power;
  const off = () => power === 'max';
  function setPower(mode) {
    if (!POWERS.includes(mode)) return;
    power = mode;
    localStorage.setItem(POWER_KEY, mode);
    document.documentElement.dataset.power = mode;
    if (off()) parts.length = 0;
    lastTouch = performance.now();
    wake(); // 讓迴圈跑一次，清掉畫面或重新開始
  }

  const parts = [];
  const COLORS = {
    pts: ['#3fb7c9', '#8be4f0', '#ffffff'],
    heat: ['#f0563a', '#ffb347', '#ffe08a'],
    xheat: ['#ff3b2f', '#ffb347', '#fff3b0', '#ff6bd6'],
    money: ['#f2c14e', '#ffe08a', '#fff6c8'],
    gold: ['#f2c14e', '#ffe08a', '#ffffff'],
    party: ['#ff5a4a', '#ffb347', '#f2c14e', '#46c37b', '#3fb7c9', '#b48cff', '#ff6bd6'],
    note: ['#888', '#bbb'],
  };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pickc = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const centerOf = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  };

  // ---------- 粒子種類 ----------
  function add(p) {
    parts.push(p);
    wake();
  }
  function spark(x, y, color, speed = 4, life = 40) {
    const a = rnd(0, Math.PI * 2), s = rnd(speed * 0.3, speed);
    add({ t: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, g: 0.12, life, max: life, size: rnd(1.5, 3.5), color });
  }
  function ring(x, y, color, maxR = 60) {
    add({ t: 'ring', x, y, r: 4, maxR, life: 24, max: 24, color });
  }
  function ember() {
    parts.push({ t: 'ember', x: rnd(0, W), y: H + 10, vx: rnd(-0.3, 0.3), vy: rnd(-0.6, -1.4), life: rnd(250, 500), max: 500, size: rnd(1, 2.6), color: pickc(['#ffb347', '#ff7a45', '#ffd27a']), phase: rnd(0, 6) });
  }
  function confettiPiece(x, y, burst) {
    const a = burst ? rnd(-Math.PI * 0.9, -Math.PI * 0.1) : rnd(Math.PI * 0.3, Math.PI * 0.7);
    const s = burst ? rnd(6, 14) : rnd(1, 3);
    add({ t: 'confetti', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 0.18, drag: 0.985, life: 200, max: 200, w: rnd(5, 9), h: rnd(3, 6), rot: rnd(0, 6), vr: rnd(-0.3, 0.3), color: pickc(COLORS.party) });
  }
  function rocket(x, targetY, colors) {
    add({ t: 'rocket', x, y: H + 10, vx: rnd(-1, 1), vy: -Math.sqrt(2 * 0.15 * (H - targetY)), g: 0.15, life: 200, max: 200, colors });
  }
  function explode(x, y, colors, n = 70) {
    const c = pickc(colors);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, s = rnd(2.5, 5.5);
      add({ t: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 0.06, drag: 0.97, life: rnd(50, 80), max: 80, size: rnd(1.8, 3), color: Math.random() < 0.7 ? c : pickc(colors), trail: true });
    }
    ring(x, y, c, 110);
    if (window.Sound) window.Sound.play('pop');
  }
  function coin(from, to, delay, onArrive) {
    add({ t: 'coin', sx: from.x, sy: from.y, tx: to.x, ty: to.y, cx: (from.x + to.x) / 2 + rnd(-80, 80), cy: Math.min(from.y, to.y) - rnd(60, 160), k: -delay, life: 1, max: 1, onArrive });
  }

  // 火星的光暈先畫好存起來，之後直接貼上，不用每一格重算模糊
  const sprites = new Map();
  function emberSprite(color, size) {
    const s = Math.round(size * 5) / 5;
    const key = `${color}|${s}|${dpr}`;
    let sp = sprites.get(key);
    if (!sp) {
      const half = s + 9;
      const c = document.createElement('canvas');
      c.width = c.height = Math.ceil(half * 2 * dpr);
      const g = c.getContext('2d');
      g.scale(dpr, dpr);
      g.fillStyle = color;
      g.shadowColor = color;
      g.shadowBlur = 8;
      g.beginPath();
      g.arc(half, half, s, 0, Math.PI * 2);
      g.fill();
      sp = { c, half };
      sprites.set(key, sp);
    }
    return sp;
  }

  // ---------- 繪製迴圈 ----------
  // 沒東西要畫就整個停下來；有新粒子或玩家碰畫面時再由 wake() 叫醒
  let last = performance.now();
  let emberAcc = 0;
  let running = false;
  let slowTimer = 0;
  let lastTouch = performance.now();
  const EMBER_IDLE = 4000; // 半省電：停手這麼久就不再冒火星
  function wake() {
    if (!running) {
      running = true;
      last = performance.now();
      canvas.style.display = '';
      requestAnimationFrame(frame);
    } else if (slowTimer) {
      clearTimeout(slowTimer);
      slowTimer = 0;
      requestAnimationFrame(frame);
    }
  }
  for (const type of ['pointerdown', 'keydown']) {
    window.addEventListener(type, () => {
      lastTouch = performance.now();
      if (power === 'half' && !reduce && !running) wake();
    }, { capture: true, passive: true });
  }
  const embersOn = () => !reduce && (power === 'normal' || (power === 'half' && performance.now() - lastTouch < EMBER_IDLE));
  function frame(now) {
    const half = power === 'half';
    const dt = Math.max(0, Math.min(half ? 5 : 3, (now - last) / 16.67));
    last = now;
    ctx.clearRect(0, 0, W, H);
    if (embersOn()) {
      emberAcc += dt * (half ? 0.05 : 0.25);
      while (emberAcc > 1) { emberAcc -= 1; if (parts.filter((p) => p.t === 'ember').length < (half ? 12 : 45)) ember(); }
    } else {
      for (const p of parts) if (p.t === 'ember') p.life = Math.min(p.life, 100); // 剩下的火星快點淡出
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      if (p.t === 'coin') {
        p.k += 0.028 * dt;
        if (p.k >= 1) { parts.splice(i, 1); p.onArrive && p.onArrive(); continue; }
        if (p.k < 0) continue;
        const k = p.k * p.k * (3 - 2 * p.k);
        const x = (1 - k) * (1 - k) * p.sx + 2 * (1 - k) * k * p.cx + k * k * p.tx;
        const y = (1 - k) * (1 - k) * p.sy + 2 * (1 - k) * k * p.cy + k * k * p.ty;
        const squish = Math.abs(Math.cos(p.k * 18));
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(Math.max(0.2, squish), 1);
        ctx.fillStyle = '#f2c14e';
        ctx.strokeStyle = '#a8761a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#7a4d05';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', 0, 1);
        ctx.restore();
        continue;
      }
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      const a = Math.max(0, p.life / p.max);
      if (p.t === 'ring') {
        p.r += (p.maxR - p.r) * 0.18 * dt;
        ctx.globalAlpha = a;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3 * a + 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.stroke();
        continue;
      }
      if (p.t === 'rocket') {
        p.vy += p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ffe08a';
        ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
        if (Math.random() < 0.6) parts.push({ t: 'spark', x: p.x, y: p.y + 4, vx: rnd(-0.4, 0.4), vy: rnd(0.5, 1.5), g: 0.02, life: 20, max: 20, size: 1.6, color: '#ffb347' });
        if (p.vy >= -0.5) { parts.splice(i, 1); explode(p.x, p.y, p.colors); }
        continue;
      }
      if (p.drag) { p.vx *= Math.pow(p.drag, dt); p.vy *= Math.pow(p.drag, dt); }
      if (p.g) p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.t === 'ember') {
        p.phase += 0.05 * dt;
        p.x += Math.sin(p.phase) * 0.3;
        ctx.globalAlpha = Math.min(1, p.life / 80) * (0.5 + 0.5 * Math.sin(p.phase * 3));
        const sp = emberSprite(p.color, p.size);
        ctx.drawImage(sp.c, p.x - sp.half, p.y - sp.half, sp.c.width / dpr, sp.c.height / dpr);
      } else if (p.t === 'confetti') {
        p.rot += p.vr * dt;
        p.vx += Math.sin(p.life * 0.1) * 0.05;
        ctx.globalAlpha = Math.min(1, a * 3);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(p.rot * 2));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      } else {
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        if (p.trail) {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 3, p.y - p.vy * 3);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;
    if (!parts.length && !embersOn()) {
      running = false;
      canvas.style.display = 'none';
      return;
    }
    // 半省電：只剩火星在飄時，每秒畫 15 次就夠
    if (half && parts.every((p) => p.t === 'ember')) {
      slowTimer = setTimeout(() => { slowTimer = 0; requestAnimationFrame(frame); }, 55);
    } else {
      requestAnimationFrame(frame);
    }
  }
  wake();

  // ---------- 畫面震動與閃光 ----------
  let shakeAmt = 0, shaking = false;
  function shake(amount = 6) {
    if (reduce || off()) return;
    shakeAmt = Math.max(shakeAmt, amount);
    if (shaking) return;
    shaking = true;
    const app = document.getElementById('app');
    const step = () => {
      shakeAmt *= 0.86;
      if (shakeAmt < 0.4) {
        app.style.transform = '';
        shaking = false;
        return;
      }
      app.style.transform = `translate(${rnd(-shakeAmt, shakeAmt)}px, ${rnd(-shakeAmt, shakeAmt)}px) rotate(${rnd(-shakeAmt, shakeAmt) * 0.05}deg)`;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function flash(color = 'rgba(255,200,120,0.35)', ms = 260) {
    if (off()) return;
    const d = document.createElement('div');
    d.className = 'fx-flash';
    d.style.background = color;
    d.style.animationDuration = ms + 'ms';
    document.body.appendChild(d);
    setTimeout(() => d.remove(), ms);
  }
  function banner(title, sub, kind = '') {
    const d = document.createElement('div');
    d.className = `fx-banner ${kind}`;
    d.innerHTML = `<div class="fx-banner-inner"><div class="fx-banner-title">${title}</div>${sub ? `<div class="fx-banner-sub">${sub}</div>` : ''}</div>`;
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 1900);
  }

  // ---------- 對外 API ----------
  window.FX = {
    burst(target, kind = 'gold', n = 18, speed = 5) {
      if (!target || off()) return;
      const c = target.nodeType ? centerOf(target) : target;
      const cols = COLORS[kind] || COLORS.gold;
      for (let i = 0; i < (reduce ? n / 3 : n); i++) spark(c.x + rnd(-c.w / 4 || 0, c.w / 4 || 0), c.y + rnd(-10, 10), pickc(cols), speed);
      ring(c.x, c.y, cols[0], Math.max(40, (c.w || 60) * 0.8));
    },
    coins(fromEl, toEl, n = 3, onEach) {
      if (!fromEl || !toEl) return;
      if (off()) {
        for (let i = 0; i < n; i++) onEach && onEach(i);
        return;
      }
      const f = centerOf(fromEl), t = centerOf(toEl);
      for (let i = 0; i < n; i++) coin(f, t, i * 0.12, () => { onEach && onEach(i); spark(t.x, t.y, '#ffe08a', 3, 20); });
    },
    fireworks(count = 5, spread = 1800) {
      if (reduce) count = Math.min(count, 2);
      for (let i = 0; i < count; i++) {
        setTimeout(() => off() || rocket(rnd(W * 0.15, W * 0.85), rnd(H * 0.12, H * 0.4), COLORS.party), (i / count) * spread + rnd(0, 150));
      }
    },
    confetti(n = 120) {
      if (off()) return;
      for (let i = 0; i < (reduce ? n / 4 : n); i++) {
        const fromLeft = i % 2 === 0;
        confettiPiece(fromLeft ? rnd(0, W * 0.15) : rnd(W * 0.85, W), H * 0.75, true);
      }
    },
    rain(n = 80) {
      for (let i = 0; i < n; i++) setTimeout(() => off() || confettiPiece(rnd(0, W), -10, false), i * 25);
    },
    shake,
    flash,
    banner,
    setPower,
    get power() { return power; },
    get reduce() { return reduce || off(); },
  };
})();
