// Shared page effects: scroll progress, header shadow, scroll reveals,
// card spotlight/tilt, and a back-to-top button.
(function () {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // Scroll progress bar + back-to-top button
  const progress = document.createElement('div');
  progress.className = 'scroll-progress';
  document.body.appendChild(progress);

  const toTop = document.createElement('button');
  toTop.className = 'to-top';
  toTop.type = 'button';
  toTop.setAttribute('aria-label', 'Back to top');
  toTop.textContent = '↑';
  toTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  });
  document.body.appendChild(toTop);

  const header = document.querySelector('.site-header');

  function onScroll() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const y = window.scrollY;
    progress.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    toTop.classList.toggle('is-shown', y > 600);
    if (header) header.classList.toggle('is-scrolled', y > 8);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Scroll reveals, staggered within each parent
  const revealTargets = document.querySelectorAll(
    '.section-header, .project-card, .info-card, .timeline-item, .gallery-item, .reflection-card, .panel-card, .stat-row'
  );

  if (!reduceMotion && 'IntersectionObserver' in window) {
    document.documentElement.classList.add('js-reveal');
    // Reveal items just before they scroll into view. Only items that appear
    // together get a short stagger, so long lists never wait on their position.
    const observer = new IntersectionObserver((entries) => {
      let batch = 0;
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.style.setProperty('--delay', `${Math.min(batch, 3) * 40}ms`);
          batch += 1;
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0, rootMargin: '0px 0px 15% 0px' });

    revealTargets.forEach((el) => {
      el.classList.add('reveal');
      observer.observe(el);
    });
  }

  // Cursor spotlight on cards, plus a gentle 3D tilt on project cards
  if (finePointer) {
    document.querySelectorAll('.project-card, .info-card, .gallery-item, .reflection-card, .panel-card').forEach((card) => {
      const tilt = !reduceMotion && card.classList.contains('project-card');

      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        card.style.setProperty('--mx', `${x * 100}%`);
        card.style.setProperty('--my', `${y * 100}%`);
        if (tilt) {
          card.style.setProperty('--rx', `${(0.5 - y) * 6}deg`);
          card.style.setProperty('--ry', `${(x - 0.5) * 6}deg`);
        }
      });

      card.addEventListener('pointerleave', () => {
        card.style.removeProperty('--rx');
        card.style.removeProperty('--ry');
      });
    });
  }

  // Cursor glow that trails the pointer
  if (finePointer && !reduceMotion) {
    const glow = document.createElement('div');
    glow.className = 'cursor-glow';
    document.body.appendChild(glow);
    let gx = innerWidth / 2, gy = innerHeight / 2, tx = gx, ty = gy;
    window.addEventListener('pointermove', (e) => { tx = e.clientX; ty = e.clientY; }, { passive: true });
    (function follow() {
      gx += (tx - gx) * 0.12;
      gy += (ty - gy) * 0.12;
      glow.style.transform = `translate3d(${gx}px, ${gy}px, 0)`;
      requestAnimationFrame(follow);
    })();
  }

  // Magnetic buttons
  if (finePointer && !reduceMotion) {
    document.querySelectorAll('.btn').forEach((btn) => {
      btn.addEventListener('pointermove', (e) => {
        const r = btn.getBoundingClientRect();
        btn.style.setProperty('--bx', `${(e.clientX - r.left - r.width / 2) * 0.25}px`);
        btn.style.setProperty('--by', `${(e.clientY - r.top - r.height / 2) * 0.35}px`);
      });
      btn.addEventListener('pointerleave', () => {
        btn.style.removeProperty('--bx');
        btn.style.removeProperty('--by');
      });
    });
  }

  // Timeline previews: click a make (or its Preview button) to expand it in place
  document.querySelectorAll('.timeline-item.has-preview').forEach((item) => {
    const btn = item.querySelector('.timeline-toggle');
    const preview = item.querySelector('.timeline-preview');
    preview.inert = true;

    function toggle() {
      const open = item.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', String(open));
      preview.inert = !open;
    }

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggle();
    });
    item.querySelector('.timeline-content').addEventListener('click', (e) => {
      if (!e.target.closest('a, button')) toggle();
    });
  });

  // Count-up stats
  const stats = document.querySelectorAll('.stat-num');
  if (stats.length && !reduceMotion && 'IntersectionObserver' in window) {
    const countObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        countObserver.unobserve(entry.target);
        const el = entry.target;
        const match = el.textContent.match(/^(\d+)(.*)$/);
        if (!match) return;
        const target = Number(match[1]);
        const suffix = match[2];
        const t0 = performance.now();
        (function step(now) {
          const p = Math.min((now - t0) / 1400, 1);
          el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))) + suffix;
          if (p < 1) requestAnimationFrame(step);
        })(t0);
      });
    }, { threshold: 0.6 });
    stats.forEach((el) => countObserver.observe(el));
  }

  // Living network behind each hero: drifting nodes that link up and reach for the cursor
  document.querySelectorAll('.hero').forEach((hero) => {
    const canvas = document.createElement('canvas');
    canvas.className = 'hero-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    hero.prepend(canvas);
    const ctx = canvas.getContext('2d');
    const mouse = { x: -9999, y: -9999 };
    let w = 0, h = 0, nodes = [], palette = [], running = false;

    function readPalette() {
      const css = getComputedStyle(document.documentElement);
      palette = [css.getPropertyValue('--accent').trim(), '#0ea5e9', css.getPropertyValue('--accent-2').trim()];
      nodes.forEach((n) => { n.c = palette[n.k]; });
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = hero.clientWidth;
      h = hero.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(90, (w * h) / 13000));
      nodes = Array.from({ length: count }, () => {
        const k = Math.floor(Math.random() * 3);
        return {
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.4,
          vy: (Math.random() - 0.5) * 0.4,
          r: Math.random() * 1.8 + 1.2,
          k,
          c: palette[k],
        };
      });
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
      const linkDist = 130;

      nodes.forEach((n) => {
        if (!reduceMotion) {
          const dx = n.x - mouse.x, dy = n.y - mouse.y;
          const d = Math.hypot(dx, dy);
          if (d < 120 && d > 0) {
            n.x += (dx / d) * 0.8;
            n.y += (dy / d) * 0.8;
          }
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < 0 || n.x > w) n.vx *= -1;
          if (n.y < 0 || n.y > h) n.vy *= -1;
        }
      });

      ctx.lineWidth = 1;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < linkDist) {
            ctx.globalAlpha = (1 - d / linkDist) * 0.35;
            ctx.strokeStyle = a.c;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
        const dm = Math.hypot(a.x - mouse.x, a.y - mouse.y);
        if (dm < 200) {
          ctx.globalAlpha = (1 - dm / 200) * 0.6;
          ctx.strokeStyle = a.c;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.stroke();
        }
      }

      nodes.forEach((n) => {
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = n.c;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    }

    function loop() {
      if (!running) return;
      draw();
      requestAnimationFrame(loop);
    }

    function setRunning(on) {
      if (reduceMotion) { draw(); return; }
      if (on && !running) { running = true; requestAnimationFrame(loop); }
      if (!on) running = false;
    }

    readPalette();
    resize();
    draw();

    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
    });
    hero.addEventListener('pointerleave', () => { mouse.x = mouse.y = -9999; });

    let resizeTimer;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => { resize(); draw(); }, 150);
    });

    // Recolor when the theme toggles
    new MutationObserver(() => { readPalette(); draw(); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    // Only animate while the hero is on screen and the tab is visible
    let onScreen = true;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        setRunning(onScreen && !document.hidden);
      }).observe(hero);
    }
    document.addEventListener('visibilitychange', () => setRunning(onScreen && !document.hidden));
    setRunning(true);
  });
})();
