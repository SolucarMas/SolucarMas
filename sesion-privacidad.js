/* SOLUCAR MÁS · Privacidad entre sesiones (V3.0 fase 1, 07-12-2026)
   Problema: en un computador compartido, al cerrar sesión (o al entrar otra persona) quedaban en el
   navegador el carrito, el vehículo, los favoritos, el borrador del checkout (nombre, dirección,
   teléfono) y el último pedido pendiente de la persona anterior.
   Solución: se recuerda localmente qué cuenta «es dueña» de esos datos. Si la sesión se cierra o
   cambia a otra cuenta, se borran antes de que el resto de los scripts los lea.
   - Un visitante sin cuenta no pierde nada (no hay dueño registrado).
   - Si un visitante inicia sesión, sus datos pasan a esa cuenta (no se borran).
   - Debe cargarse justo después de supabase-config.js y ANTES de los demás scripts de la página.
   No usa la red ni la librería de Supabase: solo lee la sesión que la librería guarda en este navegador. */
(() => {
  'use strict';
  const OWNER = 'solucar-sesion-duena-v1';
  const LOCAL = ['solucar-cart-v3', 'solucar-vehiculo-v1', 'solucar-busquedas-v1', 'solucar-favoritos-v1',
    'solucar-comparar-v1', 'solucar-webpay-orden-pendiente'];
  const SESSION = ['solucar-checkout-borrador-v1', 'solucar-cotizacion-ultima', 'solucar-cotizacion-recibida-v20'];
  const cfg = window.SOLUCAR_AUTH_CONFIG || {};
  const ref = (String(cfg.url || '').match(/^https:\/\/([a-z0-9-]+)\.supabase\.co/i) || [])[1];
  if (!ref) return;
  const AUTH_KEY = 'sb-' + ref + '-auth-token';

  function currentUserId() {
    try {
      const raw = localStorage.getItem(AUTH_KEY);
      if (!raw) return '';
      const s = JSON.parse(raw);
      const user = s?.user || s?.currentSession?.user;
      return typeof user?.id === 'string' ? user.id : '';
    } catch { return ''; }
  }
  function purge() {
    for (const k of LOCAL) { try { localStorage.removeItem(k); } catch { /* sin almacenamiento */ } }
    for (const k of SESSION) { try { sessionStorage.removeItem(k); } catch { /* sin almacenamiento */ } }
  }
  // Devuelve true si borró datos de otra cuenta.
  function check() {
    let owner = '';
    try { owner = localStorage.getItem(OWNER) || ''; } catch { return false; }
    const uid = currentUserId();
    if (uid && !owner) { try { localStorage.setItem(OWNER, uid); } catch {} return false; }
    if (owner && owner !== uid) {
      purge();
      try { uid ? localStorage.setItem(OWNER, uid) : localStorage.removeItem(OWNER); } catch {}
      return true;
    }
    return false;
  }
  check();
  // Otra pestaña cerró o cambió la sesión: limpiar y recargar para no mostrar datos ajenos.
  window.addEventListener('storage', (e) => {
    if (e.key !== AUTH_KEY && e.key !== null) return;
    if (check()) location.reload();
  });
  // Al volver a la pestaña (por ejemplo, después de cerrar sesión en cuenta.html).
  document.addEventListener('visibilitychange', () => { if (!document.hidden && check()) location.reload(); });
  window.SolucarPrivacidad = { check, purge };
})();
