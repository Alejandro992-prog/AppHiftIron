---
name: supabase-iron-domain
description: >-
  Reglas de dominio, roles, RLS, Edge Functions y privacidad RGPD Art. 9 en Supabase
  para Hift Iron Box App. Usar antes de escribir o modificar SQL, migraciones,
  políticas RLS, RPCs, servicios Supabase o Edge Functions.
---

# Supabase Iron Domain — Roles, RLS y Privacidad RGPD

Este skill recoge las reglas exactas del modelo de datos y seguridad de **Hift Iron Box App** en Supabase, complementando a los skills genéricos de Supabase y Postgres.

## 1. Modelo exacto de roles y visibilidad (`public.athletes`)

- **Roles permitidos por `CHECK` en BD:** únicamente `role IN ('admin', 'athlete')`.
  - Nunca introduzcas políticas RLS, consultas o validaciones que dependan de valores inexistentes (como `'superadmin'` o `'coach'`) si no existen en el esquema.
  - La autorización administrativa en servidor se respalda en `app_metadata.role = 'admin'` y funciones helper seguras (`public.is_admin()`).
- **Visibilidad de rutinas y alumnos (`CHECK`):** `visibility IN ('competidor', 'gimnasio', 'ambos')` (mapeado a los entornos `competitors` y `traditional`).
- **Prohibición de correos hardcodeados:** nunca hardcodear emails personales de administradores ni contraseñas en SQL, migraciones, `src/` o Edge Functions.
- **Cero secretos ni PII:** jamás incluir `service_role`, tokens JWT, claves API ni datos reales de atletas en migraciones, logs o documentación.

## 2. Seguridad en funciones `SECURITY DEFINER` y RPCs

- Toda función `SECURITY DEFINER` debe fijar `SET search_path = public, pg_temp` (o equivalente seguro).
- **Prohibido usar `current_user = 'postgres'`** como comprobación de privilegios dentro de una función `SECURITY DEFINER` (porque `current_user` adopta el owner de la función y puede permitir escalada).
  - En su lugar, cuando una función deba permitir llamadas backend/administrativas internas sin JWT de usuario, validar `session_user` junto con `(auth.uid() IS NULL OR auth.jwt() ->> 'role' = 'service_role')` o `public.is_admin()`.
- Aplicar mínimo privilegio explícito en cada nueva función o vista:
  - `REVOKE ALL ON FUNCTION ... FROM PUBLIC, anon;`
  - Conceder `EXECUTE` solo a `authenticated` o `service_role` según corresponda.

## 3. Datos de salud RGPD Art. 9 (`readiness_logs`)

- Los registros de fatiga, sueño, estrés y dolor articular en `readiness_logs` son **datos especiales de salud (RGPD Art. 9)**.
- Tanto la **lectura** como la **escritura** para alumnos deben exigir consentimiento explícito activo (`health_readiness = TRUE`), además de aislar cada registro por `athlete_id` (anti-IDOR) o acceso `admin` autorizado.

## 4. Migraciones y Edge Functions (`invite-athlete`, etc.)

- Toda modificación de esquema o RLS debe quedar reflejada en migraciones SQL limpias bajo `supabase/migrations/` (y coherente con `supabase_schema.sql`).
- En Edge Functions (como `invite-athlete`): validar JWT, comprobar rol `admin` en servidor (`app_metadata` / `is_admin`), validar entrada estrictamente y devolver códigos de error claros sin filtrar trazas internas ni secretos.
- **Doble verificación obligatoria:** cualquier cambio en RLS, roles o `readiness_logs` requiere revisión final de `cybersecurity-guardian` (`AGENTS.md` Regla 3).
