document.addEventListener('DOMContentLoaded', () => {
  const root = document.getElementById('productRoot');
  const gallery = root && root.querySelector('.gallery');
  const product = root && productById(root.dataset.productId || new URLSearchParams(location.search).get('id'));
  if (!gallery || !product) return;

  // Start with the supplied full-bleed artwork where it exists, then show the product photos.
  const orderedImages = [...(product.galleryImages || product.images)].sort((a, b) => Number(b.includes('/slider/')) - Number(a.includes('/slider/')));
  const views = orderedImages.map((src, index) => {
    const notes = src.includes('/notes/') || src.includes('-notes.');
    return { src, label: notes ? `${product.name} fragrance notes` : `${product.name} perfume image ${index + 1}`, detail: false, notes, original: src.includes('/products/') && !notes && !/\/[0-9]+\.4\./.test(src) };
  });
  if (views.length === 1) views.push({ src: views[0].src, label: `${product.name} bottle close-up`, detail: true });
  let active = 0;
  let startX;
  let ignoreTouchClick = false;
  gallery.innerHTML = `<div class="gallery-frame">
    <div class="main-photo" role="button" tabindex="0" aria-label="Open enlarged ${product.name} image">
      <img id="mainPhoto" src="${views[0].src}" alt="${views[0].label}" width="900" height="1100">
    </div>
    <button class="gallery-arrow prev" type="button" aria-label="Previous product image">‹</button>
    <button class="gallery-arrow next" type="button" aria-label="Next product image">›</button>
    <button class="gallery-zoom" type="button" aria-label="Enlarge product image">⌕ Enlarge</button>
  </div><p class="gallery-count" aria-live="polite"></p><div class="thumbs" aria-label="Product images">
    ${views.map((view, index) => `<button class="thumb ${view.original ? 'is-original' : ''}" data-gallery-index="${index}" type="button" aria-label="Show ${view.label}"><img src="${view.src}" alt="" loading="lazy"></button>`).join('')}
  </div>`;

  const photo = gallery.querySelector('#mainPhoto');
  const frame = gallery.querySelector('.main-photo');
  const thumbs = [...gallery.querySelectorAll('.thumb')];
  const counter = gallery.querySelector('.gallery-count');
  const dialog = document.createElement('dialog');
  dialog.className = 'gallery-lightbox';
  dialog.setAttribute('aria-label', `${product.name} enlarged product images`);
  dialog.innerHTML = '<button class="close-lightbox" type="button" aria-label="Close enlarged image">×</button><button class="lightbox-prev" type="button" aria-label="Previous image">‹</button><img alt=""><button class="lightbox-next" type="button" aria-label="Next image">›</button><p></p>';
  document.body.append(dialog);

  function show(index) {
    active = (index + views.length) % views.length;
    const view = views[active];
    photo.src = view.src;
    photo.alt = view.label;
    frame.classList.toggle('is-detail', view.detail);
    frame.classList.toggle('is-original', view.original);
    frame.classList.toggle('is-notes', Boolean(view.notes));
    frame.style.setProperty('--note-image', `url("${view.src}")`);
    frame.classList.remove('is-zoomed');
    frame.style.transformOrigin = 'center';
    counter.textContent = `${active + 1} / ${views.length}${view.detail ? ' · Close-up' : ''}`;
    thumbs.forEach((button, i) => {
      button.classList.toggle('current', i === active);
      button.setAttribute('aria-pressed', String(i === active));
    });
    const large = dialog.querySelector('img');
    large.src = view.src;
    large.alt = view.label;
    dialog.querySelector('p').textContent = `${active + 1} / ${views.length}${view.detail ? ' · Close-up' : ''}`;
  }

  function move(delta) { show(active + delta); }
  thumbs.forEach((button, index) => button.addEventListener('click', () => show(index)));
  gallery.querySelector('.gallery-arrow.prev').addEventListener('click', () => move(-1));
  gallery.querySelector('.gallery-arrow.next').addEventListener('click', () => move(1));
  dialog.querySelector('.lightbox-prev').addEventListener('click', () => move(-1));
  dialog.querySelector('.lightbox-next').addEventListener('click', () => move(1));
  function enlarge() { show(active); dialog.showModal(); dialog.querySelector('.close-lightbox').focus(); }
  gallery.querySelector('.gallery-zoom').addEventListener('click', enlarge);
  frame.addEventListener('click', event => {
    if (ignoreTouchClick) { event.preventDefault(); ignoreTouchClick = false; return; }
    enlarge();
  });
  frame.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); enlarge(); } });
  dialog.querySelector('.close-lightbox').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => gallery.querySelector('.gallery-zoom').focus());
  dialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') move(-1);
    if (event.key === 'ArrowRight') move(1);
  });
  frame.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return;
    const box = frame.getBoundingClientRect();
    photo.style.transformOrigin = `${(event.clientX - box.left) / box.width * 100}% ${(event.clientY - box.top) / box.height * 100}%`;
    frame.classList.add('is-zoomed');
  });
  frame.addEventListener('pointerleave', () => frame.classList.remove('is-zoomed'));

  function swipeTarget(element) {
    element.addEventListener('touchstart', event => { startX = event.changedTouches[0].screenX; }, { passive: true });
    element.addEventListener('touchend', event => {
      if (startX === undefined) return;
      const delta = event.changedTouches[0].screenX - startX;
      startX = undefined;
      if (Math.abs(delta) > 45) {
        if (element === frame) {
          ignoreTouchClick = true;
          setTimeout(() => { ignoreTouchClick = false; }, 400);
        }
        move(delta < 0 ? 1 : -1);
      }
    }, { passive: true });
  }
  swipeTarget(frame);
  swipeTarget(dialog.querySelector('img'));
  show(0);
});
