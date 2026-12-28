'use strict';
(() => {
  const pane = document.querySelector('#comparison');
  const $ = selector => pane.querySelector(selector);
  const data = window.PANO_DATA;
  const methods = {gamma: 'Gamma-World', multiworld: 'MultiWorld', solaris: 'Solaris'};
  const stage = $('.wipe'), canvas = $('canvas'), ctx = canvas.getContext('2d', {alpha: false});
  const divider = $('#divider'), play = $('#compare-play'), timeline = $('#compare-time');
  const select = $('.compare-method select'), status = $('.wipe-status');
  const left = $('.baseline'), right = $('.proposed');
  let video, scene, view, frame, opening, tick, pending;

  function button(parent, text, action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.addEventListener('click', action);
    parent.append(b);
    return b;
  }

  // The file contains two whole views side by side. Copy only the visible
  // columns from each half, without stretching either image as the handle moves.
  function paint() {
    if (!video || video.readyState < 2 || video.seeking) return;
    const w = canvas.width, h = canvas.height, x = Math.round(w * divider.valueAsNumber / 100);
    if (x) ctx.drawImage(video, 0, 0, x, h, 0, 0, x, h);
    if (x < w) ctx.drawImage(video, w + x, 0, w - x, h, x, 0, w - x, h);
  }

  function move() {
    const pct = divider.valueAsNumber;
    stage.style.setProperty('--split', pct + '%');
    divider.setAttribute('aria-valuetext', pct + '% ' + left.textContent + ', ' + (100 - pct) + '% PanoExchange');
    left.style.visibility = pct * stage.clientWidth / 100 < left.offsetWidth + 12 ? 'hidden' : '';
    right.style.visibility = (100 - pct) * stage.clientWidth / 100 < right.offsetWidth + 12 ? 'hidden' : '';
    paint();
  }

  function showFrame(n) {
    frame = n;
    timeline.value = String(n);
    const label = 'Frame ' + (n + 1) + ' / ' + (Number(timeline.max) + 1);
    timeline.setAttribute('aria-valuetext', label);
    $('#compare-clock').textContent = label;
    paint();
  }

  function pause() {
    cancelAnimationFrame(tick);
    if (video) video.pause();
    play.classList.remove('playing');
    play.setAttribute('aria-label', 'Play comparison');
  }

  function update() {
    if (video.paused) return;
    const n = Math.min(Number(timeline.max), Math.floor(video.currentTime * scene.fps));
    if (!video.seeking && video.readyState >= 2) showFrame(n);
    tick = requestAnimationFrame(update);
  }

  async function load(n) {
    pause();
    if (video) {
      pending.abort();
      if (video.src.startsWith('blob:')) URL.revokeObjectURL(video.src);
      video.removeAttribute('src');
      video.load();
      video.remove();
    }
    pending = new AbortController();
    const v = document.createElement('video');
    video = v;
    v.muted = v.playsInline = v.loop = true;
    v.setAttribute('aria-hidden', 'true');
    v.disablePictureInPicture = true;
    v.preload = 'auto';
    left.textContent = methods[select.value];
    canvas.setAttribute('aria-label', scene.title + ', Agent ' + view.toUpperCase() + ', ' + left.textContent + ' on the left and PanoExchange on the right');
    Array.from($('#compare-agents').children).forEach(b => b.setAttribute('aria-pressed', String(b.textContent === view.toUpperCase())));
    play.disabled = timeline.disabled = true;
    timeline.max = String(scene.endFrame - scene.startFrame - 1);
    frame = n;
    status.textContent = 'Loading comparison…';
    v.addEventListener('loadedmetadata', () => {
      if (v === video) v.currentTime = (n + 0.25) / scene.fps;
    });
    v.addEventListener('seeked', () => {
      if (v !== video) return;
      if (timeline.disabled) {
        play.disabled = timeline.disabled = false;
        status.textContent = '';
      }
      showFrame(Math.min(Number(timeline.max), Math.floor(v.currentTime * scene.fps)));
    });
    function failed() {
      if (v !== video) return;
      pause();
      play.disabled = timeline.disabled = true;
      status.textContent = 'Could not load this comparison. Reselect the scene to retry.';
    }
    v.addEventListener('error', failed);
    stage.prepend(v);
    move();
    const path = 'static/videos/comparisons/' + scene.id + '/' + select.value + '_' + view + '.mp4';
    v.dataset.path = path;
    if (location.protocol === 'file:') {
      v.src = path;
      return;
    }
    // Each short pair is small. Buffer it once so the initial seek, replay and
    // frame-by-frame stepping work on static hosts without byte-range support.
    try {
      const response = await fetch(path, {signal: pending.signal});
      if (!response.ok) return failed();
      const bytes = await response.blob();
      if (v === video) v.src = URL.createObjectURL(bytes);
    } catch {
      failed();
    }
  }

  function choose(pair) {
    scene = data.cases.find(c => c.id === pair.id);
    view = pair.view;
    opening = true;
    Array.from($('#comparison-scenes').children).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.scene === pair.id)));
    select.replaceChildren(...pair.methods.map(m => new Option(methods[m], m)));
    $('.compare-method').hidden = pair.methods.length < 2;
    $('#compare-agents').replaceChildren();
    scene.streams.filter(v => v !== 'pano').forEach(v => {
      const b = button($('#compare-agents'), v.toUpperCase(), () => {
        if (view !== v) { view = v; load(frame); }
      });
      b.setAttribute('aria-label', 'Agent ' + v.toUpperCase());
    });
    divider.value = '50';
    load(pair.frame - scene.startFrame);
  }

  divider.addEventListener('input', move);
  window.addEventListener('resize', move);
  select.addEventListener('change', () => load(frame));
  timeline.addEventListener('input', () => {
    pause();
    opening = false;
    frame = timeline.valueAsNumber;
    video.currentTime = (frame + 0.25) / scene.fps;
  });
  play.addEventListener('click', async () => {
    if (!video.paused) { pause(); return; }
    const v = video;
    if (opening || frame === Number(timeline.max)) v.currentTime = 0;
    opening = false;
    try {
      await v.play();
      if (video !== v || v.paused) return;
      play.classList.add('playing');
      play.setAttribute('aria-label', 'Pause comparison');
      update();
    } catch {
      if (video === v) pause();
    }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  data.comparisons.forEach(pair => {
    const title = data.cases.find(c => c.id === pair.id).title;
    const b = button($('#comparison-scenes'), title, () => choose(pair));
    b.className = 'chip';
    b.dataset.scene = pair.id;
  });
  // Only load a single pair when the reader approaches the comparison.
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !video) choose(data.comparisons[0]);
    if (!entry.isIntersecting) pause();
  }, {rootMargin: '350px 0px'}).observe(pane);
})();
