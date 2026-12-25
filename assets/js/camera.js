(function () {
  const el = id => document.getElementById(id);
  const t = key => window.t(key);

  let stream = null;
  let facing = 'environment';
  let used = false;
  let starting = false;
  let cameras = [];
  let camIndex = 0;

  function renderPills() {
    document.querySelectorAll('[data-status]').forEach(p => {
      const done = !!window.CpStore.get(p.getAttribute('data-status'));
      p.className = 'pill' + (done ? ' done' : '');
      p.textContent = t(done ? 'common.done' : 'common.todo');
    });
  }

  function currentTrack() {
    return stream && stream.getVideoTracks ? stream.getVideoTracks()[0] : null;
  }

  function saveResult() {
    if (!used) return;
    const v = el('camVideo');
    window.CpStore.set('camera', { w: v.videoWidth || 0, h: v.videoHeight || 0 });
    renderPills();
  }

  async function refreshCameras() {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
      const list = await navigator.mediaDevices.enumerateDevices();
      cameras = list.filter(d => d.kind === 'videoinput');
      const tr = currentTrack();
      const id = tr && tr.getSettings ? tr.getSettings().deviceId : null;
      if (id) {
        const at = cameras.findIndex(c => c.deviceId === id);
        if (at >= 0) camIndex = at;
      }
    } catch (e) {}
  }

  function syncUI() {
    const on = !!stream;
    el('camStage').classList.toggle('on', on);
    el('camStage').classList.toggle('mirror', on && facing === 'user');
    const btn = el('camStart');
    btn.disabled = starting;
    btn.textContent = t(starting ? 'camera.starting' : on ? 'camera.stop' : 'camera.start');
    btn.className = 'btn ' + (on ? 'btn-secondary' : 'btn-primary');
    el('camSwitch').classList.toggle('hidden', !(on && cameras.length > 1));
  }

  function stopCam() {
    if (stream) {
      stream.getTracks().forEach(tr => tr.stop());
      stream = null;
    }
    const v = el('camVideo');
    try { v.pause(); } catch (e) {}
    v.srcObject = null;
    el('camRes').textContent = '—';
    syncUI();
  }

  async function startCam(deviceId) {
    el('camMsg').textContent = '';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      el('camMsg').textContent = t('camera.denied');
      return;
    }
    stopCam();
    starting = true;
    syncUI();
    const video = deviceId
      ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
      : { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } };
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: video, audio: false });
      const v = el('camVideo');
      v.srcObject = stream;
      await v.play().catch(() => {});
      used = true;
      const readRes = () => {
        if (v.videoWidth) {
          el('camRes').textContent = v.videoWidth + '×' + v.videoHeight;
          saveResult();
        }
      };
      v.onloadedmetadata = readRes;
      v.onresize = readRes;
      readRes();
      const tr = currentTrack();
      const settings = tr && tr.getSettings ? tr.getSettings() : {};
      if (settings.facingMode) facing = settings.facingMode;
      if (deviceId) {
        const at = cameras.findIndex(c => c.deviceId === deviceId);
        if (at >= 0) camIndex = at;
      }
      starting = false;
      syncUI();
      refreshCameras().then(syncUI);
    } catch (e) {
      stream = null;
      starting = false;
      el('camMsg').textContent = t('camera.denied');
      syncUI();
    }
  }

  function switchCam() {
    if (!stream) return;
    if (cameras.length > 1) {
      const next = (camIndex + 1) % cameras.length;
      const cam = cameras[next];
      camIndex = next;
      const label = (cam.label || '').toLowerCase();
      if (/front|user|facetime|face/.test(label)) facing = 'user';
      else if (/back|rear|environment|world/.test(label)) facing = 'environment';
      startCam(cam.deviceId || undefined);
    } else {
      facing = facing === 'environment' ? 'user' : 'environment';
      startCam();
    }
  }

  function init() {
    renderPills();
    syncUI();
    el('camStart').addEventListener('click', () => {
      if (stream) stopCam(); else startCam();
    });
    el('camSwitch').addEventListener('click', switchCam);
    window.addEventListener('cpuzz:lang', () => { syncUI(); renderPills(); });
    window.addEventListener('cpuzz:results', renderPills);
    window.addEventListener('pagehide', () => { if (stream) stopCam(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
