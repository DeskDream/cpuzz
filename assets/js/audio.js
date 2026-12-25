(function () {
  const el = id => document.getElementById(id);
  const t = key => window.t(key);

  const MIN_F = 20, MAX_F = 20000;
  let ac = null;
  let osc = null;
  let gainNode = null;
  let panner = null;
  let channel = 0;
  let state = 'idle'; // idle | tone | sweep
  let sweepStart = 0;
  let sweepRAF = 0;
  let freq = 1000;
  let volume = 0.35;
  let speakerUsed = false;
  let micUsed = false;

  let micStream = null;
  let analyser = null;
  let micRAF = 0;
  let recorder = null;
  let recTimer = null;
  let recChunks = [];
  let recUrl = null;

  function sliderToFreq(v) { return MIN_F * Math.pow(MAX_F / MIN_F, v / 1000); }
  function freqToSlider(f) { return 1000 * Math.log(f / MIN_F) / Math.log(MAX_F / MIN_F); }

  function paintFreq(f) {
    const big = el('freqBig');
    if (f >= 1000) big.innerHTML = (f / 1000).toFixed(2) + '<span>kHz</span>';
    else big.innerHTML = Math.round(f) + '<span>Hz</span>';
  }

  function ensureCtx() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ac = new AC();
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }

  function updateButtons() {
    el('playBtn').textContent = t(state === 'tone' ? 'audio.stop' : 'audio.play');
    el('sweepBtn').textContent = t(state === 'sweep' ? 'audio.stop' : 'audio.sweep');
  }

  function saveResult() {
    if (!speakerUsed && !micUsed) return;
    window.CpStore.set('audio', { speaker: speakerUsed, mic: micUsed });
    renderPills();
  }

  function renderPills() {
    document.querySelectorAll('[data-status]').forEach(p => {
      const done = !!window.CpStore.get(p.getAttribute('data-status'));
      p.className = 'pill' + (done ? ' done' : '');
      p.textContent = t(done ? 'common.done' : 'common.todo');
    });
  }

  function stopSound() {
    if (sweepRAF) { cancelAnimationFrame(sweepRAF); sweepRAF = 0; }
    if (osc) {
      try { osc.onended = null; osc.stop(); } catch (e) {}
      try { osc.disconnect(); } catch (e) {}
      osc = null;
    }
    if (gainNode) { try { gainNode.disconnect(); } catch (e) {} gainNode = null; }
    if (panner) { try { panner.disconnect(); } catch (e) {} panner = null; }
    state = 'idle';
    updateButtons();
  }

  function hookOutput(c) {
    if (c.createStereoPanner) {
      panner = c.createStereoPanner();
      panner.pan.value = channel;
      gainNode.connect(panner);
      panner.connect(c.destination);
    } else {
      panner = null;
      gainNode.connect(c.destination);
    }
  }

  function paintChannels() {
    document.querySelectorAll('[data-channel]').forEach(btn => {
      btn.classList.toggle('on', Number(btn.getAttribute('data-channel')) === channel);
    });
  }

  function setChannel(v) {
    channel = v;
    if (panner) {
      try { panner.pan.value = v; } catch (e) {}
    }
    paintChannels();
  }

  function gainValue() { return volume * 0.46; }

  function startTone(f) {
    stopSound();
    const c = ensureCtx();
    osc = c.createOscillator();
    gainNode = c.createGain();
    osc.type = 'sine';
    osc.frequency.value = f;
    gainNode.gain.value = gainValue();
    osc.connect(gainNode);
    hookOutput(c);
    osc.start();
    state = 'tone';
    speakerUsed = true;
    saveResult();
    updateButtons();
  }

  function startSweep() {
    stopSound();
    const c = ensureCtx();
    osc = c.createOscillator();
    gainNode = c.createGain();
    osc.type = 'sine';
    gainNode.gain.value = gainValue();
    osc.connect(gainNode);
    hookOutput(c);
    const DUR = 8;
    sweepStart = c.currentTime;
    osc.frequency.setValueAtTime(MIN_F, sweepStart);
    osc.frequency.exponentialRampToValueAtTime(MAX_F, sweepStart + DUR);
    osc.onended = () => { if (state === 'sweep') stopSound(); };
    osc.start();
    osc.stop(sweepStart + DUR);
    state = 'sweep';
    speakerUsed = true;
    saveResult();
    updateButtons();

    const tick = () => {
      if (state !== 'sweep') return;
      const now = c.currentTime;
      const p = Math.min(1, Math.max(0, (now - sweepStart) / DUR));
      const f = MIN_F * Math.pow(MAX_F / MIN_F, p);
      paintFreq(f);
      el('freqSlider').value = Math.round(freqToSlider(f));
      if (p >= 1) { stopSound(); return; }
      sweepRAF = requestAnimationFrame(tick);
    };
    sweepRAF = requestAnimationFrame(tick);
  }

  function onSlider() {
    const f = sliderToFreq(Number(el('freqSlider').value));
    freq = f;
    paintFreq(f);
    if (state === 'sweep') { stopSound(); return; }
    if (state === 'tone' && osc && ac) osc.frequency.setValueAtTime(f, ac.currentTime);
  }

  function paintVolume() {
    const pct = Math.round(volume * 100);
    el('volVal').textContent = pct + '%';
    el('volSlider').value = String(pct);
  }

  function initSpeaker() {
    paintFreq(freq);
    paintChannels();
    paintVolume();
    el('volSlider').addEventListener('input', () => {
      volume = Number(el('volSlider').value) / 100;
      el('volVal').textContent = Math.round(volume * 100) + '%';
      if (gainNode && ac) gainNode.gain.setTargetAtTime(gainValue(), ac.currentTime, 0.015);
    });
    el('freqSlider').addEventListener('input', onSlider);
    document.querySelectorAll('[data-channel]').forEach(btn => {
      btn.addEventListener('click', () => {
        const v = Number(btn.getAttribute('data-channel'));
        setChannel(v);
        if (state === 'idle') {
          freq = sliderToFreq(Number(el('freqSlider').value));
          startTone(freq);
        }
      });
    });
    el('playBtn').addEventListener('click', () => {
      if (state === 'tone') { stopSound(); return; }
      freq = sliderToFreq(Number(el('freqSlider').value));
      startTone(freq);
    });
    el('sweepBtn').addEventListener('click', () => {
      if (state === 'sweep') { stopSound(); return; }
      startSweep();
    });
    document.querySelectorAll('[data-setfreq]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (state === 'sweep') stopSound();
        freq = Number(btn.getAttribute('data-setfreq'));
        el('freqSlider').value = Math.round(freqToSlider(freq));
        paintFreq(freq);
        if (state === 'tone' && osc && ac) osc.frequency.setValueAtTime(freq, ac.currentTime);
      });
    });
  }

  function setLevel(pct) {
    el('levelVal').textContent = pct + '%';
    el('meterFill').style.width = pct + '%';
  }

  function micLoop() {
    if (!analyser) return;
    const buf = new Uint8Array(analyser.fftSize);
    const tick = () => {
      if (!analyser) return;
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / buf.length);
      const db = 20 * Math.log10(Math.max(rms, 1e-5));
      setLevel(Math.max(0, Math.min(100, Math.round((db + 60) / 60 * 100))));
      micRAF = requestAnimationFrame(tick);
    };
    micRAF = requestAnimationFrame(tick);
  }

  async function startMic() {
    el('micMsg').textContent = '';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      el('micMsg').textContent = t('audio.denied');
      return;
    }
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const c = ensureCtx();
      const src = c.createMediaStreamSource(micStream);
      analyser = c.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.55;
      src.connect(analyser);
      micUsed = true;
      saveResult();
      el('micBtn').textContent = t('audio.stopMic');
      el('micBtn').classList.add('btn-danger');
      el('recBtn').disabled = false;
      micLoop();
    } catch (e) {
      el('micMsg').textContent = t('audio.denied');
    }
  }

  function stopMic() {
    if (micRAF) { cancelAnimationFrame(micRAF); micRAF = 0; }
    analyser = null;
    if (recorder && recorder.state !== 'inactive') { try { recorder.stop(); } catch (e) {} }
    clearTimeout(recTimer);
    if (micStream) {
      micStream.getTracks().forEach(tr => tr.stop());
      micStream = null;
    }
    setLevel(0);
    el('micBtn').textContent = t('audio.grant');
    el('micBtn').classList.remove('btn-danger');
    el('recBtn').disabled = true;
    el('recBtn').textContent = t('audio.record');
  }

  function startRecording() {
    if (!micStream) return;
    if (typeof MediaRecorder === 'undefined') {
      el('micMsg').textContent = t('audio.recUnsupported');
      return;
    }
    el('micMsg').textContent = '';
    recChunks = [];
    try {
      recorder = new MediaRecorder(micStream);
    } catch (e) { return; }
    recorder.ondataavailable = e => { if (e.data && e.data.size) recChunks.push(e.data); };
    recorder.onstop = () => {
      if (recChunks.length) {
        if (recUrl) URL.revokeObjectURL(recUrl);
        const blob = new Blob(recChunks, { type: recorder.mimeType || 'audio/webm' });
        recUrl = URL.createObjectURL(blob);
        const audio = el('recAudio');
        audio.src = recUrl;
        audio.classList.remove('hidden');
        el('playRecBtn').disabled = false;
      }
      el('recBtn').textContent = t('audio.record');
      el('recBtn').disabled = !micStream;
    };
    recorder.start();
    el('recBtn').textContent = t('audio.recording');
    el('recBtn').disabled = true;
    clearTimeout(recTimer);
    recTimer = setTimeout(() => {
      if (recorder && recorder.state !== 'inactive') { try { recorder.stop(); } catch (e) {} }
    }, 3000);
  }

  function initMic() {
    el('micBtn').addEventListener('click', () => {
      if (micStream) stopMic(); else startMic();
    });
    el('recBtn').addEventListener('click', startRecording);
    el('playRecBtn').addEventListener('click', () => {
      const audio = el('recAudio');
      if (audio.src) { audio.currentTime = 0; audio.play().catch(() => {}); }
    });
  }

  function init() {
    renderPills();
    initSpeaker();
    initMic();
    updateButtons();
    window.addEventListener('cpuzz:lang', () => {
      updateButtons();
      renderPills();
      if (micStream) el('micBtn').textContent = t('audio.stopMic');
      if (recorder && recorder.state === 'recording') el('recBtn').textContent = t('audio.recording');
    });
    window.addEventListener('cpuzz:results', renderPills);
    window.addEventListener('pagehide', () => { stopSound(); stopMic(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
