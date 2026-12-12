/** Кнопка «Наверх» справа внизу, рядом с контейнером */
(function () {
  if (document.getElementById('scrollTopBtn')) return;

  var btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'scrollTopBtn';
  btn.className = 'scroll-top-btn';
  btn.title = 'Наверх';
  btn.setAttribute('aria-label', 'Наверх');
  btn.textContent = '↑';
  document.body.appendChild(btn);

  var threshold = 280;
  function update() {
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    if (y > threshold) btn.classList.add('is-visible');
    else btn.classList.remove('is-visible');
  }

  btn.addEventListener('click', function () {
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      window.scrollTo(0, 0);
    }
  });

  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update, { passive: true });
  update();
})();
