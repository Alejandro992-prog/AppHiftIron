/**
 * Detector de modo de portal (Web Escritorio para Coach vs App Móvil).
 *
 * Reglas de activación del Portal Web del Coach:
 * 1. Si se ejecuta dentro del contenedor nativo de Capacitor (Android/iOS APK),
 *    SIEMPRE se renderiza la App Móvil (`mobile`).
 * 2. Si la ruta es `/coach`, `/admin`, `/web` o incluye `?portal=coach`,
 *    SIEMPRE se activa el Portal Web del Coach (`coach_web`).
 * 3. Si el dominio coincide con `VITE_COACH_WEB_DOMAIN` o empieza por
 *    `coach.`, `admin.`, `panel.`, `web.`, se activa `coach_web`.
 * 4. Si se accede desde un navegador web en PC (formato web desde dominio / localhost
 *    con pantalla de escritorio >= 768px) y no se fuerza `?mode=mobile` ni `/app`,
 *    se presenta directamente el Portal Web exclusivo del Coach.
 */

export function isNativeMobileApp(win = typeof window !== 'undefined' ? window : undefined) {
  if (!win) return false;
  try {
    if (win.Capacitor && typeof win.Capacitor.isNativePlatform === 'function') {
      return Boolean(win.Capacitor.isNativePlatform());
    }
    if (win.location?.protocol === 'capacitor:' || win.location?.protocol === 'ionic:') {
      return true;
    }
  } catch {
    // Ignorar errores de acceso a window en entornos restringidos
  }
  return false;
}

export function detectCoachWebPortal({
  pathname = typeof window !== 'undefined' ? window.location.pathname : '/',
  search = typeof window !== 'undefined' ? window.location.search : '',
  hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost',
  innerWidth = typeof window !== 'undefined' ? window.innerWidth : 1280,
  isNative = isNativeMobileApp(),
  configuredCoachDomain = import.meta.env?.VITE_COACH_WEB_DOMAIN || '',
  forceWebPortalEnv = import.meta.env?.VITE_PORTAL_MODE || ''
} = {}) {
  // 1. La APK nativa de Android/iOS siempre usa la interfaz móvil
  if (isNative) {
    return false;
  }

  const cleanPath = (pathname || '/').toLowerCase();
  const params = new URLSearchParams(search || '');

  // 2. Override explícito por query param, ruta móvil (/app) o entornos aislados (/competidores, /gimnasio)
  if (
    params.get('mode') === 'mobile' ||
    params.get('portal') === 'mobile' ||
    cleanPath.startsWith('/app') ||
    cleanPath.startsWith('/competidores') ||
    cleanPath.startsWith('/gimnasio')
  ) {
    return false;
  }

  // 3. Rutas explícitas del portal web del Coach (/coach, /admin, /web) o query ?portal=coach
  if (
    cleanPath === '/coach' ||
    cleanPath.startsWith('/coach/') ||
    cleanPath === '/admin' ||
    cleanPath.startsWith('/admin/') ||
    cleanPath === '/web' ||
    cleanPath.startsWith('/web/') ||
    params.get('portal') === 'coach' ||
    params.get('mode') === 'web'
  ) {
    return true;
  }

  // 4. Variable de entorno explícita para despliegue de dominio exclusivo del Coach
  if (forceWebPortalEnv === 'coach_web') {
    return true;
  }

  const cleanHost = (hostname || '').toLowerCase();
  if (configuredCoachDomain && cleanHost === configuredCoachDomain.toLowerCase().trim()) {
    return true;
  }

  // 5. Subdominios o dominios dedicados para el Coach (ej. ironprogram.vercel.app, coach.midominio.com)
  if (
    cleanHost === 'ironprogram.vercel.app' ||
    cleanHost.startsWith('ironprogram-') ||
    cleanHost.startsWith('coach.') ||
    cleanHost.startsWith('admin.') ||
    cleanHost.startsWith('panel.') ||
    cleanHost.startsWith('web.')
  ) {
    return true;
  }

  // 6. Acceso web desde navegador de escritorio (PC) en el dominio web
  if (innerWidth >= 768) {
    return true;
  }

  return false;
}

