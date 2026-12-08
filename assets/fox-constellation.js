(() => {
  const canvases = [...document.querySelectorAll('canvas.fox-constellation')];
  if (!canvases.length) return;

  // A fox-head constellation sampled as tiny ASCII-like squares. It shares the
  // existing canvas-mode visual language instead of replacing it with an image.
  const segments = [
    { type: 'M', p: [20, 35] },
    { type: 'Q', c: [16, 20], p: [14, 5] },
    { type: 'Q', c: [25, 18], p: [34, 28] },
    { type: 'Q', c: [42, 22], p: [50, 24] },
    { type: 'Q', c: [58, 22], p: [66, 28] },
    { type: 'Q', c: [75, 18], p: [86, 5] },
    { type: 'Q', c: [88, 20], p: [80, 35] },
    { type: 'Q', c: [90, 44], p: [88, 58] },
    { type: 'Q', c: [84, 72], p: [68, 78] },
    { type: 'Q', c: [58, 84], p: [50, 86] },
    { type: 'Q', c: [42, 84], p: [32, 78] },
    { type: 'Q', c: [16, 72], p: [12, 58] },
    { type: 'Q', c: [12, 44], p: [20, 35] },
    { type: 'M', p: [30, 50], type: 'L', q: [39, 52] },
    { type: 'M', p: [61, 52], type: 'L', q: [70, 50] },
    { type: 'M', p: [48, 62], type: 'L', q: [50, 66], type2: 'L', q2: [54, 62] },
    { type: 'M', p: [42, 68], type: 'Q', c: [46, 74], p: [50, 70] },
    { type: 'M', p: [50, 70], type: 'Q', c: [54, 74], p: [58, 68] },
    { type: 'M', p: [22, 58], type: 'L', q: [39, 60] },
    { type: 'M', p: [22, 66], type: 'L', q: [39, 64] },
    { type: 'M', p: [61, 60], type: 'L', q: [78, 58] },
    { type: 'M', p: [61, 64], type: 'L', q: [78, 66] }
  ];

  function cubic(a, b, c, d, t) {
    const u = 1 - t;
    return [u*u*u*a[0] + 3*u*u*t*b[0] + 3*u*t*t*c[0] + t*t*t*d[0], u*u*u*a[1] + 3*u*u*t*b[1] + 3*u*t*t*c[1] + t*t*t*d[1]];
  }
  function sampleSegment(segment, start) {
    const end = segment.q || segment.p || start;
    const points = [];
    if (segment.type === 'Q') {
      for (let i = 0; i <= 42; i++) points.push(cubic(start, segment.c, end, end, i / 42));
    } else if (segment.type === 'L') {
      for (let i = 0; i <= 8; i++) points.push([start[0] + (end[0] - start[0]) * i / 8, start[1] + (end[1] - start[1]) * i / 8]);
      if (segment.q2) points.push([segment.q2[0], segment.q2[1]]);
    }
    return { points, end };
  }
  const points = [];
  let cursor = null;
  for (const segment of segments) {
    if (segment.type === 'M') { cursor = segment.p; continue; }
    const sampled = sampleSegment(segment, cursor);
    points.push(...sampled.points);
    cursor = sampled.end;
  }

  let raf = 0;
  let running = false;
  let startTime = performance.now();
  const dpr = Math.min(devicePixelRatio || 1, 2);
  function setup(canvas) {
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    canvas.__w = rect.width;
    canvas.__h = rect.height;
    canvas.__ctx = canvas.getContext('2d');
    canvas.__ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function draw(canvas, seconds) {
    if (!canvas.__ctx) return;
    const ctx = canvas.__ctx;
    const w = canvas.__w, h = canvas.__h;
    ctx.clearRect(0, 0, w, h);
    const rect = canvas.getBoundingClientRect();
    const onscreen = rect && rect.right > 0 && rect.left < innerWidth;
    if (!onscreen) return;
    const scale = Math.min(w * 0.008, h * 0.0075);
    const progress = (seconds % 55) / 55;
    const startX = -w * 0.24 + progress * w * 1.48;
    const baseY = h * 0.51 - 45 * scale + Math.sin(seconds * 0.18) * h * 0.035;
    const alpha = 0.18 + Math.sin(seconds * 0.32) * 0.035;
    ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
    const size = Math.max(1.4, scale * 0.22);
    for (const point of points) {
      const x = startX + point[0] * scale;
      const y = baseY + point[1] * scale;
      ctx.fillRect(x, y, size, size);
    }
  }
  function drawAll(seconds) { canvases.forEach(canvas => draw(canvas, seconds)); }
  function tick(now) {
    if (!running || window.__lowPowerMode) { running = false; raf = 0; return; }
    drawAll((now - startTime) / 1000);
    raf = requestAnimationFrame(tick);
  }
  function start() {
    if (running || window.__lowPowerMode) return;
    running = true;
    startTime = performance.now();
    raf = requestAnimationFrame(tick);
  }
  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    drawAll(20);
  }
  canvases.forEach(setup);
  addEventListener('resize', () => { canvases.forEach(setup); drawAll(20); }, { passive: true });
  addEventListener('swiss-low-power-change', event => { event.detail.on ? stop() : start(); });
  if (window.__lowPowerMode) drawAll(20); else start();
})();
