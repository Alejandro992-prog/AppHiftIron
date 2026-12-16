---
name: capacitor-mobile-qa
description: >-
  Checklist de calidad y seguridad móvil (Capacitor Android, PWA, viewport,
  audio y timers en segundo plano) para Hift Iron Box App. Usar al modificar UI móvil,
  cronómetros, MainActivity.java, enlaces profundos o configuración de Android/PWA.
---

# Capacitor & Mobile QA — Android y PWA

Esta guía asegura que las mejoras web de **Hift Iron Box App** funcionen correctamente en dispositivos móviles (PWA y app Android con Capacitor) sin degradar la seguridad.

## 1. Seguridad Android nativa (`android/`)

- **Preservar `FLAG_SECURE`:** mantener activo `WindowManager.LayoutParams.FLAG_SECURE` en `MainActivity.java` para proteger la vista exclusiva de alumnos frente a capturas o grabación de pantalla no autorizadas.
- **Cero secretos en el repositorio:** nunca commitear archivos keystore (`.jks`, `.keystore`), `keystore.properties`, contraseñas de firma ni tokens privados en `android/` o `gradle.properties`.
- **Android App Links (`assetlinks.json`):** si se cambian dominios de producción o paquetes, verificar que `public/.well-known/assetlinks.json` mantiene los `sha256_cert_fingerprints` correctos sin exponer secretos.
- Si se modifica `android/`, pasar **doble verificación con `cybersecurity-guardian`** (`AGENTS.md` Regla 3).

## 2. Viewport, modales y accesibilidad táctil

- Usar `100dvh` / `90dvh` (evitar depender solo de `100vh` que falla con la barra de navegador móvil) y respetar áreas seguras (`env(safe-area-inset-*)`) en cabeceras, barras inferiores y modales (`CreateRoutineModal`, `BoxTimer`).
- Verificar que botones principales, selectores de tiempo y controles de navegación no queden ocultos bajo el teclado virtual o barras del sistema.

## 3. Cronómetros y audio en segundo plano (`BoxTimer`, `timerLogic`, `boxAudio`)

- Los cronómetros (`for_time`, `amrap`, `emom`, `tabata`, `onoff`, `rest`) deben calcular el tiempo transcurrido por timestamp real (`Date.now()`) para recuperar correctamente el estado tras suspender la pantalla o cambiar de app.
- Garantizar límites seguros en `advanceOnOffTimer` / lógica equivalente (`maxTransitions`, `elapsedSeconds` acotado) para evitar bucles o bloqueos de UI al reanudar tras largos periodos en segundo plano.
- Comprobar que `boxAudio` desbloquea el contexto de audio tras interacción del usuario sin lanzar excepciones no capturadas en navegadores móviles o WebView.

## 4. Sincronización con Android tras cambios web

- Cuando los cambios afecten a vistas móviles o PWA y el usuario vaya a compilar APK/AAB:
  1. `npm run build`
  2. `npm run cap:copy` (`cap copy android`) para copiar `dist/` actualizado al proyecto Android.
