/* SOLUCAR MÁS · Páginas con cabecera simple (pago, resultado del pago, seguimiento y cotización recibida):
   botón de modo claro u oscuro y año del pie. En el resto del sitio lo hace app.js. */
(() => {
  'use strict';
  const root = document.documentElement, button = document.getElementById('themeToggle'), year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());
  if (!button) return;
  const paint = () => { const text = root.dataset.theme === 'dark' ? 'Activar modo claro' : 'Activar modo oscuro'; button.setAttribute('aria-label', text); button.title = text; };
  button.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('solucar-theme', root.dataset.theme); } catch { /* modo privado */ }
    paint();
  });
  paint();
})();
