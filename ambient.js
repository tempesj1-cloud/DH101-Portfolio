// Ambient space pad, generated live with the Web Audio API (no audio files).
// Home page: plays at the top and fades out as you scroll down.
// Projects page: plays while the project list is on screen and fades out
// when a project is clicked.
// Browsers only allow sound after a tap, click, or key press, so it starts on
// the visitor's first interaction. The floating button mutes it for good.
(function () {
  const script = document.currentScript;
  const mode = (script && script.dataset.mode) || 'home';
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;

  const MAX_VOLUME = 0.16;
  const PREF_KEY = 'ambientSound';

  let enabled = true;
  try { enabled = localStorage.getItem(PREF_KEY) !== 'off'; } catch (e) {}

  let ctx = null;
  let master = null;
  let padBus = null;
  let started = false;
  let chordTimer = null;
  let sparkleTimer = null;
  let sleepTimer = null;
  let clickedAway = false; // projects page: a project was clicked

  // ---------- Sound toggle button ----------
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'sound-toggle';
  document.body.appendChild(btn);

  function setLabel() {
    btn.innerHTML = enabled
      ? '<span aria-hidden="true">♪</span> Sound on'
      : '<span aria-hidden="true">♪</span> Sound off';
    btn.setAttribute('aria-pressed', String(enabled));
    btn.setAttribute('aria-label', enabled ? 'Background sound is on. Turn it off.' : 'Background sound is off. Turn it on.');
    btn.classList.toggle('is-off', !enabled);
  }
  setLabel();

  // ---------- Audio graph ----------
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

  function makeImpulse(seconds, decay) {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  function build() {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    // Long, soft reverb for the "space" feel
    const verb = ctx.createConvolver();
    verb.buffer = makeImpulse(5, 2.4);
    const wet = ctx.createGain();
    wet.gain.value = 0.7;
    const dry = ctx.createGain();
    dry.gain.value = 0.45;
    verb.connect(wet).connect(master);

    // Slowly breathing low-pass filter on the pad
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1100;
    filter.Q.value = 0.4;
    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    lfo.frequency.value = 0.05;
    lfoDepth.gain.value = 450;
    lfo.connect(lfoDepth).connect(filter.frequency);
    lfo.start();

    padBus = ctx.createGain();
    padBus.gain.value = 1;
    padBus.connect(filter);
    filter.connect(dry).connect(master);
    filter.connect(verb);

    master._verb = verb;
  }

  // Warm, open chords (Amaj9 → F#m11 → Dmaj9 → Esus)
  const CHORDS = [
    [45, 57, 61, 64, 68, 71],
    [42, 54, 57, 61, 64, 71],
    [38, 50, 57, 61, 64, 69],
    [40, 52, 57, 59, 64, 66]
  ];
  const SPARKLE = [76, 78, 81, 83, 85, 88];
  let chordIndex = 0;

  function playChord(notes, length) {
    const now = ctx.currentTime;
    notes.forEach((n, i) => {
      const g = ctx.createGain();
      const level = (i === 0 ? 0.06 : 0.035);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(level, now + 3.5);
      g.gain.setValueAtTime(level, now + length - 1);
      g.gain.linearRampToValueAtTime(0.0001, now + length + 4);
      g.connect(padBus);
      [-6, 6].forEach((cents, k) => {
        const o = ctx.createOscillator();
        o.type = k === 0 ? 'sine' : 'triangle';
        o.frequency.value = midi(n);
        o.detune.value = cents;
        o.connect(g);
        o.start(now);
        o.stop(now + length + 4.2);
      });
    });
  }

  function nextChord() {
    playChord(CHORDS[chordIndex % CHORDS.length], 9);
    chordIndex += 1;
    chordTimer = setTimeout(nextChord, 9000);
  }

  function sparkle() {
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = midi(SPARKLE[Math.floor(Math.random() * SPARKLE.length)]);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.025, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 3.5);
    o.connect(g);
    g.connect(master._verb);
    o.start(now);
    o.stop(now + 3.6);
    sparkleTimer = setTimeout(sparkle, 2500 + Math.random() * 4500);
  }

  function start() {
    if (started || !enabled) return;
    try {
      if (!ctx) build();
      if (ctx.state === 'suspended') ctx.resume();
      started = true;
      nextChord();
      sparkleTimer = setTimeout(sparkle, 3000);
      update();
    } catch (e) {}
  }

  // ---------- Volume from scroll position ----------
  function targetLevel() {
    if (!enabled || document.hidden) return 0;
    if (mode === 'home') {
      const hero = document.querySelector('.hero');
      const fadeOver = hero ? hero.offsetHeight * 0.9 : window.innerHeight;
      return Math.max(0, Math.min(1, 1 - window.scrollY / fadeOver));
    }
    // projects: only while the project list is on screen, and not after a project click
    if (clickedAway || document.querySelector('.timeline-toggle[aria-expanded="true"]')) return 0;
    const areas = document.querySelectorAll('.timeline, #other-projects');
    for (const el of areas) {
      const r = el.getBoundingClientRect();
      if (r.bottom > window.innerHeight * 0.15 && r.top < window.innerHeight * 0.85) return 1;
    }
    return 0;
  }

  function update() {
    if (!started || !ctx) return;
    const level = targetLevel();
    clearTimeout(sleepTimer);
    if (level > 0 && ctx.state === 'suspended') ctx.resume();
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(level * MAX_VOLUME, ctx.currentTime, level > 0 ? 0.6 : 0.35);
    // Save battery: pause the audio engine after it has been silent for a while
    if (level === 0) sleepTimer = setTimeout(() => { if (targetLevel() === 0) ctx.suspend(); }, 4000);
  }

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      if (mode === 'projects' && clickedAway && !document.querySelector('.timeline-toggle[aria-expanded="true"]')) {
        // a preview was closed again: let the sound come back on the next scroll
        clickedAway = false;
      }
      update();
    });
  }, { passive: true });
  document.addEventListener('visibilitychange', update);

  // ---------- First interaction starts the sound ----------
  function isProjectClick(target) {
    return mode === 'projects' && target && target.closest &&
      target.closest('.timeline-item, .project-card, .timeline-toggle');
  }

  function onFirstGesture(e) {
    if (e.target === btn || (btn.contains && btn.contains(e.target))) return;
    if (isProjectClick(e.target)) return;
    start();
  }
  ['pointerdown', 'touchend', 'keydown', 'click'].forEach((type) => {
    document.addEventListener(type, onFirstGesture, { passive: true });
  });

  if (mode === 'projects') {
    document.addEventListener('click', (e) => {
      if (isProjectClick(e.target)) {
        clickedAway = true;
        update();
      }
    });
  }

  btn.addEventListener('click', () => {
    enabled = !enabled;
    try { localStorage.setItem(PREF_KEY, enabled ? 'on' : 'off'); } catch (e) {}
    setLabel();
    if (enabled) {
      clickedAway = false;
      if (!started) start(); else update();
    } else {
      update();
    }
  });
})();
