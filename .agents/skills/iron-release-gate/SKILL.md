---
name: iron-release-gate
description: >-
  Checklist obligatorio de calidad, seguridad y despliegue para Hift Iron Box App.
  Usar antes de cerrar, hacer commit, push o desplegar a producción en Vercel cualquier cambio técnico.
---

# Iron Release Gate — Verificación y Despliegue

Este skill estandariza el cierre seguro de cada cambio técnico en **Hift Iron Box App** antes de subir código a `origin/main` o desplegar en Vercel.

## Protocolo obligatorio (en orden)

1. **Cumplir `AGENTS.md` y `cybersecurity-guardian` sin atajos:**
   - Todo cambio técnico debe haber pasado la auditoría inicial de `cybersecurity-guardian`.
   - **Doble verificación obligatoria** con `cybersecurity-guardian` antes de hacer commit/push/deploy si el cambio toca cualquiera de estas áreas críticas:
     - Autenticación o gestión de sesiones (`AuthContext`, onboarding, invitaciones).
     - RLS, migraciones o RPCs SQL (`supabase_schema.sql`, `supabase/migrations/`).
     - Roles/permisos o validación de payloads (`src/utils/schemas.js`, `src/utils/validators.js`).
     - Datos de salud RGPD Art. 9 (`readiness_logs`).
     - Tarifas/cobros, cabeceras CSP (`vercel.json`) o seguridad móvil (`android/`).

2. **Ejecutar la batería técnica local completa después de la última edición:**
   - `npm test` (`vitest run`): 0 tests fallidos y sin aserciones relajadas ni skips nuevos.
   - `npm run lint` (`oxlint`): **0 errores**.
   - `npm run build` (`vite build`): compilación limpia de producción.

3. **Revisar `git status --short` antes de hacer stage/commit:**
   - Confirmar que solo están los archivos del alcance previsto.
   - Verificar que **no** se incluyen `.env*`, tokens, claves privadas (`service_role`, `GEMINI_API_KEY`, tokens de Vercel), ni keystores/contraseñas de firma Android (`.jks`, `.keystore`, `keystore.properties`).
   - Hacer `git add` selectivo de los archivos revisados (evitar `git add -A` ciego) y commit con mensaje descriptivo (ej. `feat(...)` / `fix(...)`).

4. **Push y verificación en Vercel Producción (solo cuando el usuario pida subir/desplegar):**
   - `git push origin main`
   - Comprobar el despliegue en Vercel (`list_deployments` / `get_deployment` o `npx vercel --prod` si no dispara auto-deploy) hasta confirmar estado **`READY`** (`target: production`, `aliasError: null`) y commit SHA coincidente.
