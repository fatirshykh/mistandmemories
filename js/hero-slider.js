document.addEventListener('DOMContentLoaded', () => {
  const slider = document.querySelector('.campaign-slider');
  if (!slider) return;
  const slides = [...slider.querySelectorAll('.campaign-slide')];
  const dots = [...slider.querySelectorAll('.campaign-dot')];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;
  let timer;
  let pausedByUser = false;
  const pauseButton = document.createElement('button');
  pauseButton.type = 'button';
  pauseButton.className = 'campaign-pause';
  slider.querySelector('.campaign-dots').append(pauseButton);
  function updatePauseButton() {
    pauseButton.textContent = pausedByUser ? 'Play' : 'Pause';
    pauseButton.setAttribute('aria-label', pausedByUser ? 'Play slideshow' : 'Pause slideshow');
  }

  function show(next) {
    current = (next + slides.length) % slides.length;
    slides.forEach((slide, index) => {
      const active = index === current;
      slide.classList.toggle('is-active', active);
      slide.setAttribute('aria-hidden', String(!active));
      slide.querySelector('a').tabIndex = active ? 0 : -1;
    });
    dots.forEach((dot, index) => dot.setAttribute('aria-current', String(index === current)));
  }

  function pause() { clearInterval(timer); }
  function play() {
    pause();
    if (!pausedByUser && !reducedMotion.matches && !document.hidden) {
      timer = setInterval(() => show(current + 1), 5500);
    }
  }

  slider.querySelector('.campaign-arrow.prev').addEventListener('click', () => { show(current - 1); play(); });
  slider.querySelector('.campaign-arrow.next').addEventListener('click', () => { show(current + 1); play(); });
  dots.forEach((dot, index) => dot.addEventListener('click', () => { show(index); play(); }));
  pauseButton.addEventListener('click', () => {
    pausedByUser = !pausedByUser;
    updatePauseButton();
    play();
  });
  document.addEventListener('visibilitychange', play);
  reducedMotion.addEventListener('change', play);
  let touchX = null;
  let ignoreTouchClick = false;
  slider.addEventListener('click', event => {
    if (!ignoreTouchClick) return;
    event.preventDefault();
    event.stopPropagation();
    ignoreTouchClick = false;
  }, true);
  slider.addEventListener('touchstart', event => { touchX = event.changedTouches[0].screenX; }, { passive: true });
  slider.addEventListener('touchend', event => {
    if (touchX === null) return;
    const delta = event.changedTouches[0].screenX - touchX;
    touchX = null;
    if (Math.abs(delta) > 45) {
      ignoreTouchClick = true;
      setTimeout(() => { ignoreTouchClick = false; }, 400);
      show(current + (delta < 0 ? 1 : -1)); play();
    }
  }, { passive: true });
  show(0);
  updatePauseButton();
  play();
});
