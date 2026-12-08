---
description: Protocolo obligatorio de ciberseguridad (Security Gate) para Hift Iron Box App.
---

# Reglas del Proyecto — Hift Iron Box App

## Protocolo Obligatorio de Ciberseguridad (Security Gate)

En este proyecto la seguridad y la privacidad (RGPD Art. 9) son prioritarias. En **cada petición que implique cambios de código, consultas SQL, integraciones, configuración o despliegues**, debes ejecutar el siguiente flujo **como primer paso**:

1. **Cargar e invocar al especialista de ciberseguridad (`cybersecurity-guardian`):**
   - Si el subagente `cybersecurity-guardian` todavía no está definido en la conversación actual, lee [.agents/skills/cybersecurity-guardian/SKILL.md](./.agents/skills/cybersecurity-guardian/SKILL.md) y créalo con `define_subagent` usando su prompt de sistema (en modo solo lectura, `EnableWriteTools: false`).
   - Invoca `cybersecurity-guardian` con `invoke_subagent` pasándole la petición del usuario, el plan de acción y los archivos implicados.
2. **Respetar el veredicto del especialista:**
   - **`BLOQUEADO (RIESGO CRÍTICO)`**: Detén la implementación y aplica obligatoriamente las medidas de seguridad indicadas antes de escribir código o desplegar.
   - **`APROBADO CON OBSERVACIONES`**: Integra todas las observaciones de seguridad durante la implementación.
   - **`APROBADO`**: Continúa normalmente.
3. **Doble verificación en cambios críticos:**
   - Si la tarea toca autenticación, RLS (`supabase_schema.sql`), roles/permisos, validación (`src/utils/schemas.js`, `src/utils/validators.js`), datos de salud (`readiness_logs`), cobros/pagos, cabeceras CSP (`vercel.json`) o seguridad móvil (`android/`), vuelve a pasar los cambios finales a `cybersecurity-guardian` antes de desplegar a producción.

*(Para preguntas puramente informativas o conversacionales que no modifican nada del proyecto ni exponen datos, puedes responder directamente sin bloquear el flujo).*
