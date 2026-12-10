import React, { useState, useEffect } from 'react';
import { Download, Smartphone, Share, X, PlusSquare } from 'lucide-react';
import { isNativeMobileApp } from '../../utils/portalMode';

export const DEFAULT_APK_DOWNLOAD_URL =
  'https://github.com/Alejandro992-prog/AppHiftIron/releases/download/apk-latest/hift-iron-box.apk';

/**
 * Valida la URL de descarga de la APK aplicando lista blanca estricta por esquema, host y ruta.
 * Impide inyecciones javascript: o redirecciones a repositorios/orígenes de terceros.
 */
export function resolveSafeApkDownloadUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return DEFAULT_APK_DOWNLOAD_URL;
  }

  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
      return DEFAULT_APK_DOWNLOAD_URL;
    }

    const host = parsed.hostname.toLowerCase();
    if (host === 'github.com' && parsed.pathname.startsWith('/Alejandro992-prog/AppHiftIron/')) {
      return parsed.toString();
    }

    if (
      host === 'play.google.com' &&
      parsed.pathname === '/store/apps/details' &&
      parsed.searchParams.get('id') === 'com.hiftiron.app'
    ) {
      return parsed.toString();
    }

    if (host === 'ironprogram-brown.vercel.app' && parsed.pathname.toLowerCase().endsWith('.apk')) {
      return parsed.toString();
    }
  } catch {
    return DEFAULT_APK_DOWNLOAD_URL;
  }

  return DEFAULT_APK_DOWNLOAD_URL;
}

function isRunningStandalone(win = typeof window !== 'undefined' ? window : undefined) {
  if (!win) return false;
  try {
    if (win.matchMedia && win.matchMedia('(display-mode: standalone)').matches) {
      return true;
    }
    if (win.navigator && win.navigator.standalone === true) {
      return true;
    }
  } catch {
    // Entornos sin matchMedia
  }
  return false;
}

function detectIosBrowser(win = typeof window !== 'undefined' ? window : undefined) {
  if (!win?.navigator?.userAgent) return false;
  const ua = win.navigator.userAgent;
  return /iPad|iPhone|iPod/i.test(ua) || (ua.includes('Mac') && 'ontouchend' in win.document);
}

/**
 * Tarjeta blanca/lila para descargar la App Android (APK) o instalar la PWA en iPhone.
 * Se oculta automáticamente dentro de la APK nativa o PWA instalada.
 */
export default function InstallAppCard({ context = 'login' }) {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  if (dismissed || isNativeMobileApp() || isRunningStandalone()) {
    return null;
  }

  const isIos = detectIosBrowser();
  const isBanner = context === 'banner';
  const isOnboarding = context === 'onboarding';
  const apkUrl = resolveSafeApkDownloadUrl(import.meta.env?.VITE_APK_DOWNLOAD_URL);

  const handleInstallPwa = async () => {
    if (!deferredPrompt) return;
    try {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
    } catch {
      // Usuario canceló o navegador no disponible
    } finally {
      setDeferredPrompt(null);
    }
  };

  return (
    <div
      style={{
        background: isBanner ? '#F3EEFF' : '#FFFFFF',
        border: '1.5px solid #DDD6FE',
        borderRadius: isBanner ? '14px' : '18px',
        padding: isBanner ? '11px 13px' : '14px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        boxShadow: isBanner ? 'none' : '0 6px 20px rgba(112, 40, 216, 0.08)'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              background: '#7028D8',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <Smartphone size={18} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <span style={{ fontSize: '13px', fontWeight: '800', color: '#09090B', lineHeight: 1.2 }}>
              {isIos ? 'Instala HIFT Iron Box en tu iPhone' : 'Descarga la App en tu móvil'}
            </span>
            <span style={{ fontSize: '11.5px', color: '#52525B', lineHeight: 1.35 }}>
              {isOnboarding
                ? 'Guarda primero tu contraseña arriba y después entra en la App con tu email y contraseña.'
                : 'Accede directo a tus WODs y cronómetro desde el icono en tu pantalla.'}
            </span>
          </div>
        </div>

        {isBanner && (
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Cerrar aviso de instalación"
            style={{
              color: '#52525B',
              background: '#FFFFFF',
              border: '1px solid #E2E8F0',
              borderRadius: '999px',
              width: '24px',
              height: '24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              cursor: 'pointer'
            }}
          >
            <X size={13} />
          </button>
        )}
      </div>

      {isIos ? (
        <div
          style={{
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: '10px',
            padding: '9px 11px',
            fontSize: '11.5px',
            color: '#09090B',
            lineHeight: 1.45,
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <Share size={16} color="#7028D8" style={{ flexShrink: 0 }} />
          <span>
            En Safari pulsa <strong>Compartir</strong> y elige{' '}
            <strong style={{ color: '#7028D8' }}>"Añadir a pantalla de inicio"</strong>.
          </span>
        </div>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <a
            href={apkUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              flex: '1 1 180px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '7px',
              padding: '10px 14px',
              borderRadius: '11px',
              background: '#7028D8',
              color: '#FFFFFF',
              fontSize: '12.5px',
              fontWeight: '800',
              textDecoration: 'none',
              boxShadow: '0 4px 12px rgba(112, 40, 216, 0.25)'
            }}
          >
            <Download size={15} />
            <span>Descargar App Android (APK)</span>
          </a>

          {deferredPrompt && (
            <button
              type="button"
              onClick={handleInstallPwa}
              style={{
                flex: '1 1 140px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '10px 12px',
                borderRadius: '11px',
                background: '#FFFFFF',
                border: '1.5px solid #7028D8',
                color: '#7028D8',
                fontSize: '12px',
                fontWeight: '800',
                cursor: 'pointer'
              }}
            >
              <PlusSquare size={15} />
              <span>Instalar Web App</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
