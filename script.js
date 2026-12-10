/* Tempos */
const TIMING = {
  sceneTransition: .42,
  printer: {
    jerkDuration: .06,
    jerkRepeats: 5,
    jerkEnd: .6,
    slowStart: .6,
    pauseAt: 3,
    resumeAt: 4.2,
    accelerateEnd: 8,
    failureEnd: 9.5,
    cutEnd: 10.5,
    slowPaperY: 90,
    fastPaperY: 66,
    slowBurstMs: 245,
    fastBurstMs: 34,
    noiseLength: .045,
    buzzerLength: .42,
    headerExit: .34,
    reducedReceiptDelay: .9,
    reducedReceiptSteps: 4,
    reducedReceiptStepMs: 150,
    reducedDonePause: 1.15,
    reducedErrorPause: 1.05,
    restartDisplayDelay: .18,
    counterStartDelay: .38,
  },
  final: {
    wipe: .78,
    messageDecode: .9,
    wordImpact: .46,
    wordStaggerOverlap: .04,
    shakeDuration: .028,
    shakeRepeats: 3,
    glitchPass: .34
  },
  ui: { photoEnter: .42, photoThrow: .34, photoReturn: .38, glitchFlash: .26, messageReveal: .25, messageOverlap: .05, glitchFade: .08, micCandleStaggerMs: 95, loadingDelay: .28, loadingFade: .22, flameNoiseMinMs: 45, flameNoiseRangeMs: 90, meterRamp: 8 }
};

(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const gsap = window.gsap;
  const scenes = [...document.querySelectorAll('.scene')];
  const introScreen = document.getElementById('introScreen');
  const openPresent = document.getElementById('openPresent');
  const sceneCount = document.getElementById('sceneCount');
  const music = document.getElementById('music');
  const musicToggle = document.getElementById('musicToggle');
  const musicLabel = document.getElementById('musicLabel');
  const printerDisplay = document.getElementById('printerDisplay');
  const printerLed = document.getElementById('printerLed');
  const printerTrack = document.getElementById('receiptTrack');
  const receiptCounter = document.getElementById('receiptCounter');
  const printerHardware = document.getElementById('printerHardware');
  const printerStage = document.getElementById('printerStage');
  const printerButton = document.getElementById('printButton');
  const printerFx = document.getElementById('printerFx');
  const printerFxContext = printerFx.getContext('2d');
  const scenesNames = ['', '', '', ''];
  const sceneKeys = ['printer', 'cake', 'photos', 'final'];
  const photoGlitchClasses = ['capri-glitch-a', 'capri-glitch-b', 'passaro-glitch', 'jane-glitch'];
  const photoRecords = [
    { src: './fotos/memoria-final.png' },
    { src: './fotos/memoria-04.png' },
    { src: './fotos/memoria-03-jpeg.jpeg' },
    { src: './fotos/memoria-02.png' },
    { src: './fotos/memoria-01.png' }
  ];

  let currentScene = 0;
  let printerStarted = false;
  let finalDecoded = false;
  let photoIndex = 0;
  let activePhoto = null;
  let drag = null;
  let memoryBugTimer = 0;
  let soundContext = null;
  let printSoundMode = 'off';
  let printSoundTimer = 0;
  let accelerationStartedAt = 0;
  let failureOscillator = null;
  let failureGain = null;
  let cakeParticles = [];
  let micStream = null;
  let micContext = null;
  let analyser = null;
  let micFrame = 0;
  let meterTween = null;
  let extinguished = 0;
  let fxParticles = [];
  let printerFrame = 0;
  let finalTimeline = null;
  let transitionTween = null;
  let introStarted = false;
  let reducedPrintTimers = [];
  if (gsap) gsap.set(printerTrack, { yPercent: 100 });
  else printerTrack.style.transform = 'translateY(100%)';

  const speedLines = document.getElementById('receiptSpeedLines');
  for (let i = 0; i < 100; i++) {
    const row = document.createElement('div');
    row.className = 'receipt-bar-row';
    const label = document.createElement('span');
    label.className = 'receipt-quality-number';
    label.textContent = `QUALIDADE ${String(i + 4).padStart(4, '0')}`;
    const blocks = document.createElement('span');
    blocks.className = 'receipt-quality-blocks';
    blocks.setAttribute('aria-hidden', 'true');
    const blockCount = 3 + Math.floor(Math.random() * 3);
    for (let block = 0; block < blockCount; block++) blocks.append(document.createElement('i'));
    const blur = document.createElement('span');
    blur.className = 'receipt-blurred-text';
    blur.style.width = `${48 + Math.random() * 48}%`;
    blur.setAttribute('aria-hidden', 'true');
    row.append(label, blocks, blur);
    speedLines.append(row);
  }
  function goToScene(index) {
    if (index < 0 || index >= scenes.length || index === currentScene) return;
    const previous = scenes[currentScene];
    const next = scenes[index];
    transitionTween?.kill();
    currentScene = index;
    sceneCount.textContent = scenesNames[index];
    document.body.dataset.scene = sceneKeys[index];
    previous.setAttribute('aria-hidden', 'true');
    next.setAttribute('aria-hidden', 'false');
    next.classList.add('is-active');
    const finish = () => {
      previous.classList.remove('is-active');
      gsap?.set(previous, { clearProps: 'transform,filter' });
      enterScene(index);
    };
    if (!gsap || reduceMotion) {
      previous.classList.remove('is-active');
      enterScene(index);
    } else {
      transitionTween = gsap.fromTo(next, { autoAlpha: 0, x: 20, filter: 'brightness(1.6)' }, {
        autoAlpha: 1, x: 0, filter: 'brightness(1)', duration: TIMING.sceneTransition,
        ease: 'power2.out', onComplete: () => { transitionTween = null; finish(); }
      });
    }
  }

  function enterScene(index) {
    if (index === 0) resetPrinter();
    if (index === 1) { resetCakeScene(); startPartyMeter(); }
    if (index === 2) resetPhotosScene();
    if (index === 3) { resetFinalScene(); decodeFinalMessage(); }
  }

  async function startMusic() {
    try {
      if (music.paused) await music.play();
    } catch (_) {
      musicLabel.textContent = 'SOM';
      musicToggle.setAttribute('aria-label', 'Áudio indisponível; tente novamente');
    }
  }
  function updateMusicButton() {
    const playing = !music.paused;
    musicLabel.textContent = playing ? 'MUTE' : 'SOM';
    musicToggle.setAttribute('aria-label', playing ? 'Silenciar música' : 'Ativar música');
    musicToggle.setAttribute('aria-pressed', String(playing));
  }
  musicToggle.addEventListener('click', async () => {
    if (music.paused) await startMusic(); else music.pause();
  });
  music.addEventListener('play', updateMusicButton);
  music.addEventListener('pause', updateMusicButton);

  /* Áudio */
  function unlockSound() {
    if (!soundContext) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) soundContext = new AudioContext();
    }
    if (soundContext?.state === 'suspended') soundContext.resume().catch(() => {});
  }
  function playIntroWhoosh() {
    unlockSound();
    if (!soundContext) return;
    const now = soundContext.currentTime;
    const duration = reduceMotion ? 3.2 : 5.2;
    const length = Math.floor(soundContext.sampleRate * duration);
    const buffer = soundContext.createBuffer(1, length, soundContext.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const envelope = Math.min(1, t * 7, (1 - t) * 6);
      samples[i] = (Math.random() * 2 - 1) * envelope;
    }
    const noise = soundContext.createBufferSource(); noise.buffer = buffer;
    const filter = soundContext.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = .7;
    filter.frequency.setValueAtTime(180, now);
    filter.frequency.exponentialRampToValueAtTime(2600, now + duration * .55);
    filter.frequency.exponentialRampToValueAtTime(320, now + duration);
    const noiseGain = soundContext.createGain();
    noiseGain.gain.setValueAtTime(.0001, now);
    noiseGain.gain.exponentialRampToValueAtTime(.045, now + Math.min(.65, duration * .2));
    noiseGain.gain.setValueAtTime(.028, now + duration * .68);
    noiseGain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    noise.connect(filter); filter.connect(noiseGain); noiseGain.connect(soundContext.destination);
    noise.start(now); noise.stop(now + duration);

    if (!reduceMotion) {
      const oscillator = soundContext.createOscillator(); const toneGain = soundContext.createGain();
      oscillator.type = 'sawtooth'; oscillator.frequency.setValueAtTime(90, now);
      oscillator.frequency.exponentialRampToValueAtTime(460, now + 1.25);
      oscillator.frequency.exponentialRampToValueAtTime(75, now + duration);
      toneGain.gain.setValueAtTime(.0001, now); toneGain.gain.exponentialRampToValueAtTime(.009, now + .5);
      toneGain.gain.exponentialRampToValueAtTime(.0001, now + duration);
      oscillator.connect(toneGain); toneGain.connect(soundContext.destination);
      oscillator.start(now); oscillator.stop(now + duration);
    }
  }
  function finishIntro() {
    document.body.dataset.scene = 'printer';
    document.getElementById('scenePrinter').setAttribute('aria-hidden', 'false');
    introScreen.remove();
  }
  openPresent.addEventListener('click', () => {
    if (introStarted) return;
    introStarted = true;
    openPresent.disabled = true;
    introScreen.classList.add('is-opening', 'is-glitching');
    playIntroWhoosh();
    const fadeAt = reduceMotion ? 3300 : 5350;
    const finishAt = reduceMotion ? 3750 : 5850;
    setTimeout(() => introScreen.classList.add('is-reduced-open'), fadeAt);
    setTimeout(finishIntro, finishAt);
  });
  function paperBurst(progress = 0) {
    if (!soundContext || soundContext.state !== 'running') return;
    const ctx = soundContext;
    const length = Math.max(128, Math.floor(ctx.sampleRate * TIMING.printer.noiseLength));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource(); source.buffer = buffer;
    const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 480 + progress * 1550; filter.Q.value = 1.2;
    const gain = ctx.createGain(); gain.gain.setValueAtTime(.0001, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(.032 + progress * .025, ctx.currentTime + .006); gain.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + TIMING.printer.noiseLength);
    source.connect(filter); filter.connect(gain); gain.connect(ctx.destination); source.start(); source.stop(ctx.currentTime + TIMING.printer.noiseLength);
  }
  function stopPrintSounds() {
    printSoundMode = 'off';
    clearTimeout(printSoundTimer);
    printSoundTimer = 0;
  }
  function schedulePrintSound() {
    if (printSoundMode === 'off') return;
    const now = performance.now();
    const progress = printSoundMode === 'fast' ? Math.min(1, (now - accelerationStartedAt) / ((TIMING.printer.accelerateEnd - TIMING.printer.resumeAt) * 1000)) : 0;
    paperBurst(progress);
    const interval = printSoundMode === 'slow'
      ? TIMING.printer.slowBurstMs
      : TIMING.printer.fastBurstMs + (TIMING.printer.slowBurstMs - TIMING.printer.fastBurstMs) * Math.pow(1 - progress, 1.6);
    printSoundTimer = setTimeout(schedulePrintSound, interval);
  }
  function startPrintSounds(mode) {
    stopPrintSounds();
    printSoundMode = mode;
    if (mode === 'fast') accelerationStartedAt = performance.now();
    schedulePrintSound();
  }
  function failureBuzz() {
    if (!soundContext || soundContext.state !== 'running') return;
    const ctx = soundContext;
    failureOscillator = ctx.createOscillator(); failureGain = ctx.createGain();
    failureOscillator.type = 'sawtooth'; failureOscillator.frequency.setValueAtTime(92, ctx.currentTime); failureOscillator.frequency.exponentialRampToValueAtTime(42, ctx.currentTime + TIMING.printer.buzzerLength);
    failureGain.gain.setValueAtTime(.001, ctx.currentTime); failureGain.gain.exponentialRampToValueAtTime(.11, ctx.currentTime + .035); failureGain.gain.setValueAtTime(.11, ctx.currentTime + TIMING.printer.buzzerLength - .05); failureGain.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + TIMING.printer.buzzerLength);
    failureOscillator.connect(failureGain); failureGain.connect(ctx.destination); failureOscillator.start(); failureOscillator.stop(ctx.currentTime + TIMING.printer.buzzerLength);
  }

  function setPrinterState(display, led) {
    printerDisplay.textContent = display;
    printerDisplay.classList.toggle('display-error', led === 'red');
    printerDisplay.classList.toggle('display-ellipsis', display === '...');
    printerLed.classList.remove('is-idle', 'is-yellow', 'is-green', 'is-red');
    printerLed.classList.add(`is-${led}`);
  }
  function formatCounter(value) {
    const n = Math.floor(value);
    if (n >= 1000) return `QUALIDADES ${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
    return `QUALIDADE ${String(n).padStart(4, '0')}`;
  }
  function formatPraiseTotal(value) {
    const n = Math.floor(value);
    const formatted = n >= 1000 ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : String(n).padStart(4, '0');
    return `QUANTIDADE DE QUALIDADES: ${formatted}`;
  }

  function resetPrinter() {
    cancelAnimationFrame(printerFrame);
    printerFrame = 0;
    reducedPrintTimers.forEach(clearTimeout);
    reducedPrintTimers = [];
    stopPrintSounds();
    printerStarted = false;
    printerButton.disabled = false;
    printerButton.style.opacity = '1';
    printerButton.style.visibility = 'visible';
    document.getElementById('printerNext').classList.add('hidden');
    document.getElementById('scenePrinter').classList.remove('is-failing', 'is-cutting');
    printerDisplay.classList.remove('display-error');
    setPrinterState('PRONTO', 'idle');
    receiptCounter.classList.remove('is-counting');
    receiptCounter.textContent = formatPraiseTotal(0);
    if (gsap) gsap.killTweensOf([printerTrack, printerStage, printerHardware, '.printer-title,.print-button']);
    printerTrack.style.transform = 'translateY(100%)';
    printerStage.style.transform = '';
    printerHardware.style.transform = 'translateX(-50%)';
    document.querySelectorAll('.printer-title,.print-button').forEach(el => { el.style.opacity = '1'; el.style.visibility = 'visible'; });
    document.getElementById('printerGlitch').style.opacity = '0';
    document.querySelectorAll('.printer-glitch i').forEach(el => el.style.transform = 'translateX(-110%)');
    document.querySelectorAll('.receipt-bar-row').forEach(row => row.style.opacity = '.78');
  }

  function beginPrinter() {
    if (printerStarted) return;
    printerStarted = true;
    printerButton.disabled = true;
    unlockSound();
    setPrinterState('QUALIDADES_GUILHERMINO.LOG', 'yellow');
    printerHardware.classList.remove('printer-idle');
    reducedPrintTimers = [];

    if (reduceMotion) {
      startPrintSounds('slow');
      for (let step = 1; step <= TIMING.printer.reducedReceiptSteps; step++) {
        reducedPrintTimers.push(setTimeout(() => {
          if (!printerStarted) return;
          const progress = step / TIMING.printer.reducedReceiptSteps;
          const y = 100 + (TIMING.printer.slowPaperY - 100) * progress;
          printerTrack.style.transform = `translateY(${y}%)`;
        }, step * TIMING.printer.reducedReceiptStepMs));
      }
      reducedPrintTimers.push(setTimeout(() => {
        stopPrintSounds(); setPrinterState('CONCLUÍDO ✓', 'green');
        reducedPrintTimers.push(setTimeout(() => {
          setPrinterState('...', 'yellow');
          reducedPrintTimers.push(setTimeout(() => {
            if (printerStarted) {
              printerDisplay.classList.remove('display-ellipsis');
              printerDisplay.textContent = 'CARREGANDO MAIS QUALIDADES';
            }
          }, TIMING.printer.restartDisplayDelay * 1000));
          runReducedAcceleration();
        }, TIMING.printer.reducedDonePause * 1000));
      }, TIMING.printer.reducedReceiptDelay * 1000));
      return;
    }
    runPrinterTimeline(performance.now());
  }

  /* Impressora com movimento reduzido */
  function runReducedAcceleration() {
    startPrintSounds('fast');
    const checkpoints = [
      { delay: 850, value: 47, paper: 82 },
      { delay: 700, value: 391, paper: 76 },
      { delay: 550, value: 2877, paper: 71 },
      { delay: 450, value: 18402, paper: 66 }
    ];
    let elapsed = 0;
    checkpoints.forEach(mark => {
      elapsed += mark.delay;
      reducedPrintTimers.push(setTimeout(() => {
        if (!printerStarted) return;
        printerDisplay.textContent = formatCounter(mark.value);
        receiptCounter.textContent = formatPraiseTotal(mark.value);
        receiptCounter.classList.add('is-counting');
        printerTrack.style.transform = `translateY(${mark.paper}%)`;
      }, elapsed));
    });
    reducedPrintTimers.push(setTimeout(() => {
      if (!printerStarted) return;
      stopPrintSounds();
      printerHardware.style.transform = 'translateX(-50%)';
      setPrinterState('ERRO: PAPEL\nINSUFICIENTE\nPARA TANTA QUALIDADE', 'red');
      document.getElementById('scenePrinter').classList.add('is-failing');
      emitPrinterPanic(); failureBuzz();
      reducedPrintTimers.push(setTimeout(() => {
        if (printerStarted) document.getElementById('printerNext').classList.remove('hidden');
      }, TIMING.printer.reducedErrorPause * 1000));
    }, elapsed + 170));
  }

  /* Impressora */
  function runPrinterTimeline(startedAt) {
    let slowSound = false, comedyPause = false, fastStart = false, loadingShown = false;
    let failed = false, cut = false;
    const step = now => {
      if (!printerStarted) return;
      const t = (now - startedAt) / 1000;
      const P = TIMING.printer;
      const clamp = n => Math.max(0, Math.min(1, n));
      const easeIn = n => n * n * n;

      if (t < P.slowStart) {
        const decay = 1 - clamp(t / P.jerkEnd);
        const kick = t < P.jerkEnd ? Math.sin(t * Math.PI * 2 / P.jerkDuration) * 4 * decay : 0;
        printerHardware.style.transform = `translateX(calc(-50% + ${kick}px))`;
      }
      if (t >= P.slowStart && t < P.pauseAt) {
        if (!slowSound) { slowSound = true; printerHardware.style.transform = 'translateX(-50%)'; startPrintSounds('slow'); }
        const progress = clamp((t - P.slowStart) / (P.pauseAt - P.slowStart));
        const stepped = Math.floor(progress * 10) / 10;
        printerTrack.style.transform = `translateY(${100 - (100 - P.slowPaperY) * stepped}%)`;
      }
      if (t >= P.pauseAt && !comedyPause) {
        comedyPause = true;
        stopPrintSounds(); setPrinterState('CONCLUÍDO ✓', 'green');
      }
      if (t >= P.resumeAt && !fastStart) {
        fastStart = true;
        setPrinterState('...', 'yellow'); startPrintSounds('fast');
      }
      if (fastStart && !loadingShown && t >= P.resumeAt + P.restartDisplayDelay) {
        loadingShown = true; printerDisplay.classList.remove('display-ellipsis'); printerDisplay.textContent = 'CARREGANDO MAIS QUALIDADES';
      }
      if (t >= P.resumeAt && t < P.accelerateEnd) {
        const progress = clamp((t - P.resumeAt) / (P.accelerateEnd - P.resumeAt));
        const eased = easeIn(progress);
        printerTrack.style.transform = `translateY(${P.slowPaperY + (P.fastPaperY - P.slowPaperY) * eased}%)`;
        const titleAlpha = 1 - clamp((t - P.resumeAt) / P.headerExit);
        document.querySelectorAll('.printer-title,.print-button').forEach(el => { el.style.opacity = String(titleAlpha); el.style.visibility = titleAlpha ? 'visible' : 'hidden'; });
        const paperCount = Math.floor(18402 * Math.pow(clamp((t - P.resumeAt - P.counterStartDelay) / (P.accelerateEnd - P.resumeAt - P.counterStartDelay)), 3));
        if (t >= P.resumeAt + P.counterStartDelay) {
          const counterText = formatCounter(paperCount);
          printerDisplay.textContent = counterText;
          receiptCounter.textContent = formatPraiseTotal(paperCount);
          receiptCounter.classList.add('is-counting');
        }
        const shake = eased * 9;
        printerHardware.style.transform = `translateX(calc(-50% + ${(Math.random() - .5) * shake}px)) translateY(${(Math.random() - .5) * shake}px) rotate(${(Math.random() - .5) * eased * 2.2}deg)`;
      }
      if (t >= P.accelerateEnd && !failed) {
        failed = true; stopPrintSounds();
        printerHardware.style.transform = 'translateX(-50%)';
        setPrinterState('ERRO: PAPEL\nINSUFICIENTE\nPARA TANTA QUALIDADE', 'red');
        document.getElementById('scenePrinter').classList.add('is-failing');
        emitPrinterPanic(); failureBuzz();
      }
      if (t >= P.failureEnd && !cut) {
        cut = true; document.getElementById('scenePrinter').classList.add('is-cutting');
      }
      if (t >= P.cutEnd) {
        printerFrame = 0; stopPrintSounds();
        document.getElementById('printerNext').classList.remove('hidden');
        return;
      }
      printerFrame = requestAnimationFrame(step);
    };
    printerFrame = requestAnimationFrame(step);
  }
  printerButton.addEventListener('click', beginPrinter);
  document.getElementById('printerNext').addEventListener('click', () => goToScene(1));

  /* Partículas */
  function resizeCanvas(canvas, ctx) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
    canvas.style.width = `${innerWidth}px`; canvas.style.height = `${innerHeight}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeCanvas(printerFx, printerFxContext);
  const sparkCanvas = document.getElementById('sparkCanvas');
  resizeCanvas(sparkCanvas, sparkCanvas.getContext('2d'));
  const memoryCanvas = document.getElementById('memoryGlitch');
  resizeCanvas(memoryCanvas, memoryCanvas.getContext('2d'));
  function emitPrinterPanic() {
    const rect = document.querySelector('.printer-slot').getBoundingClientRect();
    for (let i = 0; i < 72; i++) {
      const angle = Math.random() * Math.PI * 2; const spark = i < 48;
      fxParticles.push({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, vx: (Math.random() - .5) * (spark ? 8 : 1.7), vy: (Math.random() - .7) * (spark ? 8 : 2.4), life: spark ? .5 + Math.random() * .7 : 1.2 + Math.random(), max: spark ? 1.2 : 2.2, size: spark ? 2 + Math.random() * 4 : 13 + Math.random() * 16, color: spark ? (Math.random() > .5 ? '#FCEE0A' : '#FF003C') : '#85838c', smoke: !spark, angle });
    }
  }
  function emitCandleSparks(x, y, amount) {
    for (let i = 0; i < amount; i++) cakeParticles.push({ x, y, vx: (Math.random() - .5) * 7, vy: -1 - Math.random() * 5, life: .45 + Math.random() * .6, max: 1.1, size: 2 + Math.random() * 4, color: ['#FCEE0A', '#00F0FF', '#FF2A6D'][i % 3], smoke: false, angle: Math.random() * 6 });
  }
  function drawParticleSet(ctx, particles) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of particles) {
      p.x += p.vx; p.y += p.vy; p.vy += p.smoke ? -.018 : .09; p.vx *= p.smoke ? .99 : .986; p.life -= .018;
      ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.max)); ctx.translate(p.x, p.y); ctx.rotate(p.angle); ctx.fillStyle = p.color; ctx.shadowBlur = p.smoke ? 14 : 10; ctx.shadowColor = p.color;
      if (p.smoke) { ctx.beginPath(); ctx.ellipse(0, 0, p.size * .7, p.size, 0, 0, Math.PI * 2); ctx.fill(); } else ctx.fillRect(-p.size / 2, -1, p.size, 2);
      ctx.restore();
    }
    return particles.filter(p => p.life > 0);
  }
  function drawFx() {
    fxParticles = drawParticleSet(printerFxContext, fxParticles);
    cakeParticles = drawParticleSet(sparkCanvas.getContext('2d'), cakeParticles);
    requestAnimationFrame(drawFx);
  }
  drawFx();

  function ambientCandleNoise() {
    const cake = document.getElementById('sceneCake');
    if (!reduceMotion && cake.classList.contains('is-active') && !cake.classList.contains('mic-active')) {
      document.querySelectorAll('.candle:not(.is-out) .flame').forEach(flame => {
        const sx = .88 + Math.random() * .22; const sy = .87 + Math.random() * .24; const rotation = (Math.random() - .5) * 13;
        if (gsap) gsap.set(flame, { scaleX: sx, scaleY: sy, rotation });
        else flame.style.transform = `scale(${sx},${sy}) rotate(${rotation}deg)`;
      });
    }
    setTimeout(ambientCandleNoise, TIMING.ui.flameNoiseMinMs + Math.random() * TIMING.ui.flameNoiseRangeMs);
  }
  ambientCandleNoise();

  /* Bolo */
  const candles = [...document.querySelectorAll('.candle')];
  function stopMic() {
    cancelAnimationFrame(micFrame);
    micStream?.getTracks().forEach(track => track.stop());
    micStream = null; analyser = null;
    if (micContext && micContext.state !== 'closed') micContext.close();
    micContext = null;
    document.getElementById('sceneCake').classList.remove('mic-active');
  }
  function setPartyLevel(value, animate = false) {
    const percent = Math.max(0, Math.min(145, value));
    const meter = document.getElementById('partyMeter');
    const fill = document.getElementById('meterFill');
    const overdrive = percent > 100;
    meter.classList.toggle('is-overdrive', overdrive);
    document.getElementById('meterMode').classList.toggle('hidden', !overdrive);
    document.getElementById('meterPercent').textContent = `${Math.round(percent)}%`;
    if (gsap && animate) {
      gsap.killTweensOf(fill);
      gsap.to(fill, { scaleX: percent / 100, transformOrigin: 'left center', duration: overdrive ? (reduceMotion ? .38 : .72) : .32, ease: overdrive ? (reduceMotion ? 'power2.out' : 'back.out(1.7)') : 'power2.out' });
    } else if (gsap) gsap.set(fill, { scaleX: percent / 100, transformOrigin: 'left center' });
    else fill.style.transform = `scaleX(${percent / 100})`;
    if (percent >= 78) document.getElementById('cyberWarning').style.opacity = '1';
  }
  function startPartyMeter() {
    if (meterTween) meterTween.kill();
    meterTween = null;
    setPartyLevel(0);
  }
  function resetCakeScene() {
    stopMic();
    meterTween?.kill(); meterTween = null;
    extinguished = 0;
    candles.forEach(c => c.classList.remove('is-out'));
    cakeParticles = [];
    const cake = document.getElementById('sceneCake');
    cake.classList.remove('celebrated', 'mic-active');
    document.querySelectorAll('.party-meter,.mic-button').forEach(el => el.classList.remove('celebrated-hide'));
    document.getElementById('toPhotos').classList.add('hidden');
    const micButton = document.getElementById('micButton');
    micButton.disabled = false; micButton.textContent = 'ATIVAR MICROFONE ↗';
    document.getElementById('cakeInstruction').innerHTML = 'Ative o microfone e sopre no celular.<br><span>Ou toque nas chamas, uma a uma.</span>';
    document.getElementById('cyberWarning').style.opacity = '0';
    setPartyLevel(0);
  }
  function extinguishCandle(candle) {
    if (!candle || candle.classList.contains('is-out')) return;
    meterTween?.kill(); meterTween = null;
    const flame = candle.querySelector('.flame').getBoundingClientRect();
    candle.classList.add('is-out'); extinguished++;
    emitCandleSparks(flame.left + flame.width / 2, flame.top + flame.height / 2, 26);
    setPartyLevel(Math.min(135, 42 + extinguished * 19), true);
    if (extinguished >= candles.length) {
      stopMic();
      document.getElementById('cakeInstruction').textContent = 'DESEJO REGISTRADO.';
      document.getElementById('toPhotos').classList.remove('hidden');
      document.querySelectorAll('.party-meter,.mic-button').forEach(el => el.classList.add('celebrated-hide'));
      setPartyLevel(135);
    }
  }
  candles.forEach(candle => candle.addEventListener('click', () => extinguishCandle(candle)));

  async function enableMic() {
    const button = document.getElementById('micButton'); const instruction = document.getElementById('cakeInstruction');
    if (!navigator.mediaDevices?.getUserMedia) {
      instruction.innerHTML = 'MICROFONE INDISPONÍVEL.<br><span>Toque nas chamas para apagá-las.</span>';
      button.textContent = 'TOQUE NAS VELAS'; return;
    }
    button.disabled = true; button.textContent = 'AGUARDANDO SOPRO...';
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false });
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      micContext = new AudioContext(); await micContext.resume();
      const source = micContext.createMediaStreamSource(micStream); analyser = micContext.createAnalyser(); analyser.fftSize = 512; source.connect(analyser);
      instruction.innerHTML = 'SOPRE NO CELULAR.<br><span>As chamas acompanham o seu sopro.</span>';
      document.getElementById('sceneCake').classList.add('mic-active'); button.textContent = 'MICROFONE ATIVO';
      const values = new Uint8Array(analyser.frequencyBinCount); let hits = 0;
      const listen = () => {
        if (!analyser) return;
        analyser.getByteTimeDomainData(values); let sum = 0;
        for (let i = 0; i < values.length; i++) { const sample = (values[i] - 128) / 128; sum += sample * sample; }
        const volume = Math.sqrt(sum / values.length); const flutter = Math.min(1, volume * 15);
        document.querySelectorAll('.candle:not(.is-out) .flame').forEach(flame => gsap?.set(flame, { scaleX: .88 + Math.random() * .2 + flutter * .35, scaleY: .9 + Math.random() * .2 + flutter * .3, rotation: (Math.random() - .5) * (8 + flutter * 34) }));
        if (volume > .11) {
        if (++hits > 11) { candles.filter(c => !c.classList.contains('is-out')).forEach((c, i) => setTimeout(() => extinguishCandle(c), i * TIMING.ui.micCandleStaggerMs)); return; }
          setPartyLevel(Math.min(138, 70 + Math.round(volume * 500)));
        } else hits = Math.max(0, hits - 2);
        micFrame = requestAnimationFrame(listen);
      };
      listen();
    } catch (_) {
      stopMic(); instruction.innerHTML = 'ACESSO AO MICROFONE INDISPONÍVEL.<br><span>Toque em cada chama para apagar uma vela.</span>';
      button.textContent = 'TOQUE NAS VELAS'; button.disabled = true;
    }
  }
  document.getElementById('micButton').addEventListener('click', enableMic);

  /* Memórias */
  function buildPhotos() {
    const stack = document.getElementById('photoStack'); stack.replaceChildren(); photoIndex = 0;
    photoRecords.forEach((record, index) => {
      const card = document.createElement('article'); card.className = 'photo-card';
      card.dataset.photoIndex = String(index);
      const box = document.createElement('div'); box.className = 'photo-image';
      const placeholder = document.createElement('div'); placeholder.className = 'photo-placeholder';
      placeholder.innerHTML = `MEMÓRIA ${String(index + 1).padStart(2, '0')}<br><span>FOTO AINDA NÃO CARREGADA</span>`;
      const image = document.createElement('img'); image.src = record.src; image.alt = `Foto ${index + 1}`; image.draggable = false; image.loading = 'lazy';
      image.addEventListener('load', () => { placeholder.hidden = true; }); image.addEventListener('error', () => { image.hidden = true; placeholder.hidden = false; });
      box.append(image, placeholder);
      const caption = document.createElement('div'); caption.className = 'photo-caption'; caption.innerHTML = '<span>記憶</span>';
      card.style.zIndex = String(index + 1);
      card.append(box, caption); card.addEventListener('pointerdown', photoDown); card.addEventListener('pointermove', photoMove); card.addEventListener('pointerup', photoUp); card.addEventListener('pointercancel', photoUp); stack.append(card);
    });
    showTopPhoto();
  }
  function resetPhotosScene() {
    if (gsap) gsap.killTweensOf('.photo-card');
    drag = null; photoIndex = 0; activePhoto = null;
    clearTimeout(memoryBugTimer); memoryBugTimer = 0;
    document.getElementById('scenePhotos').classList.remove(...photoGlitchClasses);
    document.getElementById('loadingMemory').style.opacity = '0';
    document.getElementById('toFinal').classList.add('hidden');
    const canvas = document.getElementById('memoryGlitch');
    canvas.style.opacity = '0'; canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    buildPhotos();
  }
  function topPhoto() { return document.querySelector('.photo-card:last-child'); }
  function showTopPhoto() {
    const cards = [...document.querySelectorAll('.photo-card')]; activePhoto = topPhoto();
    cards.forEach((card, index) => { card.style.zIndex = String(index + 1); });
    document.querySelectorAll('.file-chip').forEach(chip => {
      const selected = activePhoto && Number(chip.dataset.fileIndex) === Number(activePhoto.dataset.photoIndex);
      chip.classList.toggle('is-current', Boolean(selected));
      if (selected) chip.setAttribute('aria-current', 'true'); else chip.removeAttribute('aria-current');
    });
    document.getElementById('fileCount').textContent = `${String(cards.length).padStart(2, '0')} ITENS`;
    document.getElementById('fileSelection').textContent = activePhoto
      ? `MEM_${String(Number(activePhoto.dataset.photoIndex) + 1).padStart(3, '0')} ABERTO`
      : 'PASTA VAZIA';
    document.getElementById('toFinal').classList.toggle('hidden', cards.length > 0);
    if (activePhoto && gsap && !reduceMotion) gsap.fromTo(activePhoto, { scale: .94, rotation: (Math.random() - .5) * 8, opacity: .6, filter: 'brightness(1.6)' }, { scale: 1, rotation: (Math.random() - .5) * 2, opacity: 1, filter: 'brightness(1)', duration: TIMING.ui.photoEnter, ease: 'back.out(1.5)' });
  }
  function photoDown(event) {
    if (event.currentTarget !== activePhoto) return;
    drag = { card: activePhoto, x: event.clientX, y: event.clientY, time: performance.now(), dx: 0 };
    activePhoto.classList.add('is-dragging');
    activePhoto.setPointerCapture(event.pointerId);
  }
  function photoMove(event) {
    if (!drag || drag.card !== event.currentTarget) return;
    drag.dx = event.clientX - drag.x; const dy = event.clientY - drag.y; const rotate = Math.max(-19, Math.min(19, drag.dx * .075));
    gsap?.set(drag.card, { x: drag.dx, y: dy * .35, rotation: rotate });
    if (!gsap) drag.card.style.transform = `translate(${drag.dx}px,${dy * .35}px) rotate(${rotate}deg)`;
  }
  function photoUp(event) {
    if (!drag || drag.card !== event.currentTarget) return;
    const { card, dx, time } = drag; drag = null;
    const quickFlick = Math.abs(dx) > 42 && performance.now() - time < 260;
    if (Math.abs(dx) > 88 || quickFlick) discardPhoto(card, Math.sign(dx || 1));
    else if (gsap) gsap.to(card, { x: 0, y: 0, rotation: 0, filter: 'brightness(1)', duration: TIMING.ui.photoReturn, ease: 'elastic.out(1,.55)', onComplete: () => card.classList.remove('is-dragging') });
    else { card.style.transform = ''; card.classList.remove('is-dragging'); }
  }
  function flashMemoryGlitch() {
    const scene = document.getElementById('scenePhotos');
    clearTimeout(memoryBugTimer);
    scene.classList.remove(...photoGlitchClasses);
    void scene.offsetWidth;
    const bugClass = photoGlitchClasses[(photoIndex - 1) % photoGlitchClasses.length];
    scene.classList.add(bugClass);
    memoryBugTimer = setTimeout(() => scene.classList.remove(bugClass), 480);
    const canvas = document.getElementById('memoryGlitch'); const ctx = canvas.getContext('2d'); resizeCanvas(canvas, ctx); ctx.clearRect(0, 0, innerWidth, innerHeight);
    const colors = ['#00F0FF', '#FF2A6D', '#FCEE0A'];
    for (let burst = 0; burst < 3; burst++) {
      colors.forEach(color => {
        ctx.fillStyle = color; ctx.globalAlpha = .5;
        ctx.fillRect((Math.random() - .5) * 28, Math.random() * innerHeight, innerWidth * (.3 + Math.random() * .65), 2 + Math.random() * 8);
      });
      for (let block = 0; block < 9; block++) {
        ctx.fillStyle = colors[block % colors.length]; ctx.globalAlpha = .35 + Math.random() * .3;
        ctx.fillRect(Math.random() * innerWidth, Math.random() * innerHeight, 8 + Math.random() * 70, 3 + Math.random() * 20);
      }
    }
    ctx.globalAlpha = 1;
    if (gsap && !reduceMotion) gsap.fromTo(canvas, { opacity: .96, x: -3 }, { opacity: 0, x: 3, duration: TIMING.ui.glitchFlash * 1.65, ease: 'steps(5)', yoyo: true, repeat: 1, onComplete: () => gsap.set(canvas, { x: 0 }) });
    else { canvas.style.opacity = '.92'; setTimeout(() => { canvas.style.opacity = '.45'; }, 90); setTimeout(() => { canvas.style.opacity = '0'; }, 210); }
  }
  function discardPhoto(card, direction) {
    photoIndex++;
    card.classList.add('glitching');
    const done = () => {
      card.remove(); const loading = document.getElementById('loadingMemory'); loading.style.opacity = '1';
      if (gsap) gsap.to(loading, { opacity: 0, delay: TIMING.ui.loadingDelay, duration: TIMING.ui.loadingFade });
      if (photoIndex >= photoRecords.length) document.getElementById('toFinal').classList.remove('hidden');
      showTopPhoto(); flashMemoryGlitch();
    };
    if (gsap && !reduceMotion) gsap.to(card, { x: direction * (innerWidth * .9), y: -30 + Math.random() * 80, rotation: direction * (13 + Math.random() * 14), opacity: 0, filter: 'brightness(1.8)', duration: TIMING.ui.photoThrow, ease: 'power2.in', onComplete: done });
    else { card.style.opacity = '0'; done(); }
  }
  document.getElementById('toPhotos').addEventListener('click', () => goToScene(2));
  document.getElementById('toFinal').addEventListener('click', () => goToScene(3));

  function scramble(element, finalText, duration) {
    if (reduceMotion || duration <= 0) { element.textContent = finalText; return Promise.resolve(); }
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$%'; const start = performance.now();
    return new Promise(resolve => {
      const draw = now => {
        const progress = Math.min(1, (now - start) / (duration * 1000)); const stable = Math.floor(progress * finalText.length);
        element.textContent = [...finalText].map((ch, i) => i < stable || ch === ' ' || ch === '\n' || ch === '[' || ch === ']' || ch === ':' ? ch : chars[Math.floor(Math.random() * chars.length)]).join('');
        if (progress < 1) requestAnimationFrame(draw); else { element.textContent = finalText; resolve(); }
      };
      requestAnimationFrame(draw);
    });
  }
  function fitFinalTitle() {
    const width = document.querySelector('.final-title').clientWidth;
    document.querySelectorAll('.slam-word').forEach(word => {
      word.style.fontSize = '';
      const natural = word.scrollWidth;
      const base = parseFloat(getComputedStyle(word).fontSize);
      if (natural > width) word.style.fontSize = `${base * width / natural}px`;
    });
  }
  function fitFinalMessage() {
    const wrap = document.querySelector('.final-message-wrap');
    const message = document.getElementById('finalMessage');
    if (!wrap || !message || !wrap.clientHeight) return;
    let size = 15;
    message.style.fontSize = `${size}px`;
    while (message.scrollHeight > wrap.clientHeight && size > 9) {
      size -= .5;
      message.style.fontSize = `${size}px`;
    }
  }
  function decodeFinalMessage() {
    if (finalDecoded) return; finalDecoded = true;
    const scene = document.getElementById('sceneFinal'); const diagonal = document.getElementById('finalDiagonal');
    const messageWrap = document.querySelector('.final-message-wrap'); const message = document.getElementById('finalMessage');
    const title = document.querySelector('.final-title-wrap'); const words = [...document.querySelectorAll('.slam-word')];
    const glitch = document.getElementById('finalGlitchLine');
    fitFinalTitle(); fitFinalMessage(); scene.style.backgroundColor = '#0A0A12'; messageWrap.style.opacity = '0'; title.style.opacity = '0'; glitch.style.opacity = '0'; diagonal.style.display = 'block';
    if (!gsap || reduceMotion) {
      scene.style.backgroundColor = 'var(--yellow)'; diagonal.style.opacity = '0'; messageWrap.style.opacity = '1'; title.style.opacity = '1';
      scramble(message, message.dataset.text, 0); return;
    }
    gsap.set(diagonal, { scaleX: .012, rotation: 15, transformOrigin: 'center' });
    gsap.set(words, { opacity: 0, scale: 1.4, y: -12 });
    const tl = finalTimeline = gsap.timeline({ onComplete: () => { finalTimeline = null; } });
    tl.to(diagonal, { scaleX: 1.16, duration: TIMING.final.wipe, ease: 'power4.inOut', onComplete: () => { scene.style.backgroundColor = 'var(--yellow)'; gsap.set(diagonal, { opacity: 0 }); } })
        .to(messageWrap, { opacity: 1, y: 0, duration: TIMING.ui.messageReveal, ease: 'power1.out' }, `-=${TIMING.ui.messageOverlap}`)
      .call(() => { scramble(message, message.dataset.text, TIMING.final.messageDecode); })
      .to({}, { duration: TIMING.final.messageDecode })
      .to(title, { opacity: 1, duration: .01 });
    words.forEach((word, index) => tl.fromTo(word, { opacity: 0, scale: 1.4, y: -12 }, {
      opacity: 1, scale: 1, y: 0, duration: TIMING.final.wordImpact, ease: 'back.out(3)',
      onStart: () => gsap.fromTo(scene, { x: -4 }, { x: 4, duration: TIMING.final.shakeDuration, repeat: TIMING.final.shakeRepeats, yoyo: true, onComplete: () => gsap.set(scene, { x: 0 }) })
    }, index === 0 ? undefined : `-=${TIMING.final.wordStaggerOverlap}`));
    tl.fromTo(glitch, { y: -8, opacity: 0 }, { y: innerHeight + 8, opacity: 1, duration: TIMING.final.glitchPass, ease: 'none' })
      .to(glitch, { opacity: 0, duration: TIMING.ui.glitchFade });
  }

  function resetFinalScene() {
    finalTimeline?.kill(); finalTimeline = null; finalDecoded = false;
    const scene = document.getElementById('sceneFinal');
    const diagonal = document.getElementById('finalDiagonal');
    scene.style.backgroundColor = '#0A0A12';
    diagonal.style.display = 'block'; diagonal.style.opacity = '1';
    document.querySelector('.final-message-wrap').style.opacity = '0';
    document.querySelector('.final-title-wrap').style.opacity = '0';
    document.getElementById('finalGlitchLine').style.opacity = '0';
    const message = document.getElementById('finalMessage');
    message.textContent = message.dataset.text;
    if (gsap) {
      gsap.set(diagonal, { clearProps: 'transform,opacity' });
      gsap.set('.slam-word', { clearProps: 'all' });
      gsap.set(scene, { clearProps: 'transform' });
    }
  }

  window.addEventListener('resize', () => {
    resizeCanvas(printerFx, printerFxContext);
    const canvas = document.getElementById('sparkCanvas'); resizeCanvas(canvas, canvas.getContext('2d'));
    const memory = document.getElementById('memoryGlitch'); resizeCanvas(memory, memory.getContext('2d'));
    fitFinalTitle(); fitFinalMessage();
  });
  window.addEventListener('pagehide', stopMic);
  document.fonts?.ready.then(() => { fitFinalTitle(); fitFinalMessage(); });
  resetPrinter(); printerHardware.classList.add('printer-idle');
  sceneCount.textContent = scenesNames[0];
  document.body.dataset.scene = 'intro';
  fitFinalTitle();
})();
