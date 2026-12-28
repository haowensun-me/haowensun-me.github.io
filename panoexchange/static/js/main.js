'use strict';
(() => {
  const $ = (selector) => document.querySelector(selector);
  const data = window.PANO_DATA;
  // Touch browsers do not always focus a tapped button.
  document.querySelectorAll('.resource.pending').forEach(button => {
    button.addEventListener('click', () => button.focus({preventScroll: true}));
  });
  const play = $('#play'), restart = $('#restart'), timeline = $('#timeline');
  const status = $('#viewer-status');
  let videos = [], playing = false, token = 0, raf = 0, switching = false;
  function pause() {
    playing = false;
    cancelAnimationFrame(raf);
    videos.forEach(v => v.pause());
    play.textContent = 'Play all';
    play.setAttribute('aria-label', 'Play all synchronized streams');
  }
  let clipDuration = 0;
  function duration() { return Math.min(...videos.map(v => Number.isFinite(v.duration) ? v.duration : clipDuration)); }
  function update() {
    if (!videos.length) return;
    const t = videos[0].currentTime, d = duration();
    timeline.value = String(Math.round(t / d * 1000));
    $('#time').textContent = `${t.toFixed(1)} / ${d.toFixed(1)} s`;
    if (!playing) return;
    // A single master clock keeps every stream on the same generated frame.
    if (videos[0].ended || t >= d) {
      pause();
      timeline.value = '1000';
      videos.slice(1).forEach(v => { if (v.currentTime < d - 0.04) v.currentTime = d - 0.01; });
      return;
    }
    for (const v of videos.slice(1)) {
      const drift = v.currentTime - t;
      if (Math.abs(drift) > 0.12) v.currentTime = t;
      v.playbackRate = Math.abs(drift) < 0.025 ? 1 : drift > 0 ? 0.97 : 1.03;
    }
    raf = requestAnimationFrame(update);
  }
  async function start() {
    const session = token;
    if (videos[0].currentTime >= duration() - 0.1) videos.forEach(v => { v.currentTime = 0; });
    play.disabled = true;
    status.textContent = '';
    try {
      await Promise.all(videos.map(v => v.play()));
      if (session !== token) return;
      playing = true;
      play.textContent = 'Pause all';
      play.setAttribute('aria-label', 'Pause all synchronized streams');
      update();
    } catch (e) {
      if (session !== token) return;
      pause();
      status.textContent = 'Playback could not start. Press Play all to retry.';
    } finally { if (session === token) play.disabled = false; }
  }
  function loadCase(index) {
    pause();
    const session = ++token;
    switching = true;
    videos.forEach(v => { v.removeAttribute('src'); v.load(); });
    const c = data.cases[index];
    clipDuration = (c.endFrame - c.startFrame) / c.fps;
    document.querySelectorAll('[data-case]').forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
    $('#streams').replaceChildren();
    videos = ['pano', ...c.streams.filter(v => v !== 'pano')].map(view => {
      const fig = document.createElement('figure');
      fig.className = `stream${view === 'pano' ? ' pano' : ''}`;
      fig.dataset.view = view;
      const label = document.createElement('figcaption');
      const panorama = c.initialization === 'ground_truth' ? 'Panorama · GT initial frame' : 'Shared panorama';
      label.textContent = view === 'pano' ? panorama : `Agent ${view.toUpperCase()}`;
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'auto';
      v.setAttribute('aria-label', label.textContent);
      const path = `static/videos/clips/${c.id}/${view}`;
      v.poster = `${path}.webp`;
      v.src = `${path}.mp4`;
      fig.append(label, v); $('#streams').append(fig);
      v.addEventListener('error', () => {
        if (session !== token) return;
        pause();
        status.textContent = 'Unable to load this clip. Check the connection or try another scene.';
        play.disabled = true;
      });
      return v;
    });
    play.disabled = restart.disabled = timeline.disabled = true;
    timeline.value = '0'; $('#time').textContent = `0.0 / ${clipDuration.toFixed(1)} s`;
    status.textContent = '';
    Promise.all(videos.map(v => new Promise((resolve, reject) => {
      if (v.readyState >= 2) return resolve();
      v.addEventListener('loadeddata', resolve, { once: true });
      v.addEventListener('error', reject, { once: true });
    }))).then(() => {
      if (session !== token) return;
      switching = false;
      play.disabled = restart.disabled = timeline.disabled = false;
      update();
    }).catch(() => {});
  }
  data.cases.forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.dataset.case = String(i);
    b.textContent = c.title;
    b.setAttribute('aria-label', `${c.title}, ${c.agents} agents`);
    b.setAttribute('aria-pressed', String(i === 0));
    b.addEventListener('click', () => loadCase(i)); $('#case-select').append(b);
  });
  play.addEventListener('click', () => playing ? pause() : start());
  restart.addEventListener('click', () => { pause(); videos.forEach(v => { v.currentTime = 0; }); update(); });
  timeline.addEventListener('input', () => {
    pause();
    const t = Number(timeline.value) / 1000 * duration();
    videos.forEach(v => { v.currentTime = Math.min(t, duration() - 0.01); });
    $('#time').textContent = `${t.toFixed(1)} / ${duration().toFixed(1)} s`;
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !switching) pause(); });
  loadCase(0);

  document.querySelectorAll('[data-level]').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('[data-level]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    $('#level-summary').textContent = data.summaries[b.dataset.level];
    const rows = $('#main-results tbody').rows;
    data.results[b.dataset.level].forEach((values, i) => {
      values.forEach((value, j) => { rows[i].cells[j].textContent = value; });
    });
  }));
  const dialog = $('#lightbox');
  document.querySelectorAll('.zoom').forEach(b => b.addEventListener('click', () => {
    const img = b.querySelector('img');
    dialog.querySelector('img').src = img.src; dialog.querySelector('img').alt = img.alt;
    dialog.showModal();
  }));
  dialog.querySelector('.close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) { const r = dialog.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close(); } });
})();
