(() => {
  const canvases = [...document.querySelectorAll('canvas.fox-density')];
  if (!canvases.length) return;

  const PALETTE = '   ...:::---+++***◦◦••▢▣';
  const CELL = 16;
  const FONT_SIZE = 13;
  const FOX_STRENGTH = 0.61;
  const LAYOUTS = [
    { size: 0.72, y: 0.50, phase: 0 },
    { size: 0.28, y: 0.22, speed: 0.12, phase: 1.2 },
    { size: 0.24, y: 0.79, speed: 0.10, phase: 3.4 }
  ];
  const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
  let maskPixels = null, maskWidth = 0, maskHeight = 0;
  let maskInk = 0, maskPale = 0, maskPink = 0;
  let lastT = 18, raf = 0, pending = null, running = false, frame = 0;
  let t0 = performance.now();

  function sampleMask(u, v) {
    maskInk = 0; maskPale = 0; maskPink = 0;
    if (!maskPixels || u < 0 || v < 0 || u > maskWidth - 1 || v > maskHeight - 1) return 0;
    const x0 = Math.floor(u), y0 = Math.floor(v);
    const x1 = Math.min(x0 + 1, maskWidth - 1), y1 = Math.min(y0 + 1, maskHeight - 1);
    const fx = u - x0, fy = v - y0;
    const alpha = (x, y) => maskPixels[(y * maskWidth + x) * 4 + 3] / 255;
    const top = alpha(x0, y0) * (1 - fx) + alpha(x1, y0) * fx;
    const bottom = alpha(x0, y1) * (1 - fx) + alpha(x1, y1) * fx;
    const sampleX = Math.max(0, Math.min(maskWidth - 1, Math.round(u)));
    const sampleY = Math.max(0, Math.min(maskHeight - 1, Math.round(v)));
    const index = (sampleY * maskWidth + sampleX) * 4;
    if (maskPixels[index + 3] > 64) {
      const red = maskPixels[index], green = maskPixels[index + 1], blue = maskPixels[index + 2];
      const luminance = red * 0.2126 + green * 0.7152 + blue * 0.0722;
      maskInk = clamp((150 - luminance) / 95);
      maskPale = clamp((luminance - 185) / 60);
      maskPink = red > 180 && blue > 140 && red - green > 25 && blue - green > 10
        ? clamp((red - green) / 100) : 0;
    }
    return top * (1 - fy) + bottom * fy;
  }

  function measureTextRight(canvas) {
    const slide = canvas.closest('.slide');
    if (!slide) return canvas.__w * 0.42;
    const canvasRect = canvas.getBoundingClientRect();
    const elements = slide.querySelectorAll('h1[data-anim="title"], h2.kpi-thin, .lead[data-anim="lead"], .half.b-accent .t-body');
    let right = canvasRect.left;
    elements.forEach(element => {
      const range = document.createRange();
      range.selectNodeContents(element);
      for (const rect of range.getClientRects()) right = Math.max(right, rect.right);
      range.detach();
    });
    return clamp(right - canvasRect.left, 0, canvasRect.width * 0.58);
  }

  function layoutFor(canvas, t) {
    const slot = Number(canvas.dataset.foxSlot) || 0;
    const config = LAYOUTS[slot];
    const w = canvas.__w, h = canvas.__h;
    const margin = CELL;

    if (slot === 0) {
      const textRight = Number.isFinite(canvas.__textRight) ? canvas.__textRight : w * 0.42;
      const freeWidth = Math.max(1, w - textRight);
      const gap = Math.min(56, freeWidth * 0.12);
      const size = Math.max(0, Math.min(w * 0.72, h * 0.72, freeWidth - gap * 2, w - margin * 2, h - margin * 2));
      const centerX = clamp(
        textRight + freeWidth / 2 - Math.min(32, w * 0.025),
        size / 2 + margin,
        w - size / 2 - margin
      );
      const centerY = h * 0.46;
      const half = size / 2;
      return { size, centerX, centerY, left: centerX - half, top: centerY - half, right: centerX + half, bottom: centerY + half };
    }

    const size = Math.max(0, Math.min(w * config.size, h * config.size, w - margin * 2, h - margin * 2));
    const half = size / 2;
    const minX = half + margin, maxX = w - half - margin;
    const minY = half + margin, maxY = h - half - margin;
    const travel = 0.5 + 0.5 * Math.sin(t * config.speed * 1.8 + config.phase);
    const centerX = minX <= maxX ? minX + travel * (maxX - minX) : w / 2;
    const desiredY = config.y * h + Math.sin(t * 0.09 + config.phase * 0.7) * h * 0.018;
    const centerY = minY <= maxY ? clamp(desiredY, minY, maxY) : h / 2;
    return { size, centerX, centerY, left: centerX - half, top: centerY - half, right: centerX + half, bottom: centerY + half };
  }

  function setup(canvas) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    canvas.__w = rect.width;
    canvas.__h = rect.height;
    canvas.__textRight = measureTextRight(canvas);
    const context = canvas.getContext('2d');
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    const mono = (getComputedStyle(document.documentElement).getPropertyValue('--mono') || 'JetBrains Mono, monospace').trim();
    context.font = `500 ${FONT_SIZE}px ${mono}`;
    context.textBaseline = 'top';
    canvas.__ctx = context;
    return true;
  }

  function draw(canvas, t) {
    if (!canvas.__ctx || !maskPixels) return;
    const context = canvas.__ctx, w = canvas.__w, h = canvas.__h;
    context.clearRect(0, 0, w, h);
    const layout = layoutFor(canvas, t);
    if (!layout.size) return;
    const cols = Math.ceil(w / CELL), rows = Math.ceil(h / CELL);
    const phase = LAYOUTS[Number(canvas.dataset.foxSlot) || 0].phase;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * CELL, y = r * CELL;
        const u = (x - layout.left) / layout.size * maskWidth;
        const v = (y - layout.top) / layout.size * maskHeight;
        if (u < 0 || v < 0 || u > maskWidth - 1 || v > maskHeight - 1) continue;
        const mask = sampleMask(u, v) * FOX_STRENGTH;
        if (mask < 0.005) continue;
        const n = (
          Math.sin(c * 0.18 + t) +
          Math.sin(r * 0.24 - t * 0.7) +
          Math.sin((c + r) * 0.12 + t * 0.45) +
          Math.sin(Math.hypot(c - cols * 0.5, r - rows * 0.5) * 0.16 - t * 0.55)
        ) / 4;
        const base = (n + 1) / 2;
        const flow = (Math.sin(c * 0.29 - (t + phase) * 1.05 + Math.sin(r * 0.16 + (t + phase) * 0.38)) + 1) / 2;
        const interior = mask * ((flow - 0.5) * 0.16 + maskInk * 0.24 - maskPale * 0.14 + maskPink * 0.06);
        const value = clamp(base + mask * (0.46 + (1 - base) * 0.16) + interior);
        const cutoff = 0.22 - mask * 0.23;
        if (value < cutoff) continue;
        const index = Math.min(PALETTE.length - 1, Math.floor(value * PALETTE.length));
        const character = PALETTE[index];
        if (character === ' ') continue;
        const alpha = 0.08 + (value - cutoff) * 0.55;
        context.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
        context.fillText(character, x, y);
      }
    }
  }

  function drawAll(t) {
    lastT = t;
    canvases.forEach(canvas => draw(canvas, t));
  }

  function tick(now) {
    if (!running || window.__lowPowerMode) { running = false; raf = 0; return; }
    const t = (now - t0) / 1000 * 0.55;
    lastT = t;
    frame++;
    canvases.forEach(canvas => {
      const slide = canvas.closest('.slide');
      const rect = slide ? slide.getBoundingClientRect() : null;
      const onscreen = rect && rect.right > 0 && rect.left < window.innerWidth;
      if (!onscreen && (frame & 3) !== 0) return;
      draw(canvas, t);
    });
    raf = requestAnimationFrame(tick);
  }

  function start() {
    if (running || window.__lowPowerMode || !maskPixels) return;
    t0 = performance.now();
    running = true;
    raf = requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    if (pending) cancelAnimationFrame(pending);
    raf = 0;
    pending = null;
    drawAll(18); // Low-power mode keeps complete static foxes instead of clearing them.
  }

  function resizeAll() {
    canvases.forEach(setup);
    drawAll(lastT);
  }

  // Read-only diagnostics used by layout verification; every result must be complete.
  window.__foxDensityInspect = (time = lastT) => canvases.map(canvas => {
    const layout = layoutFor(canvas, time);
    const slot = Number(canvas.dataset.foxSlot) || 0;
    const textRight = Number.isFinite(canvas.__textRight) ? canvas.__textRight : null;
    return {
      slot,
      width: canvas.__w,
      height: canvas.__h,
      ...layout,
      leftGap: slot === 0 && textRight !== null ? layout.left - textRight : null,
      rightGap: slot === 0 ? canvas.__w - layout.right : null,
      complete: layout.left >= 0 && layout.top >= 0 && layout.right <= canvas.__w && layout.bottom <= canvas.__h
    };
  });

  const maskImage = new Image();
  maskImage.onload = () => {
    try {
      const sampler = document.createElement('canvas');
      sampler.width = maskImage.naturalWidth;
      sampler.height = maskImage.naturalHeight;
      const samplerContext = sampler.getContext('2d', { willReadFrequently: true });
      samplerContext.drawImage(maskImage, 0, 0);
      maskWidth = sampler.width;
      maskHeight = sampler.height;
      maskPixels = samplerContext.getImageData(0, 0, maskWidth, maskHeight).data;
      resizeAll();
      if (window.__lowPowerMode) drawAll(18); else start();
    } catch (_) { maskPixels = null; }
  };
  maskImage.src = 'assets/fox-mask.png';

  window.addEventListener('resize', () => {
    if (pending) cancelAnimationFrame(pending);
    pending = requestAnimationFrame(resizeAll);
  }, { passive: true });
  window.addEventListener('swiss-low-power-change', event => { event.detail.on ? stop() : start(); });
})();
