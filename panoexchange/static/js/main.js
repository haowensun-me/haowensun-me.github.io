'use strict';
(() => {
  const $ = (selector) => document.querySelector(selector);
  const data = window.PANO_DATA;
  // Touch browsers do not always focus a tapped button.
  document.querySelectorAll('.resource.pending').forEach(button => {
    button.addEventListener('click', () => button.focus({preventScroll: true}));
  });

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
