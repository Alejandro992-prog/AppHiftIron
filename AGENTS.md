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

el agente va a tener en cuenta estos conceptos, aunque no seran los unicos que va a tener en cuenta si seria el cuerpo principal de ciberseguridad:
1. Control de acceso robusto (Broken Access Control)
La aplicación debe verificar en el servidor (nunca solo en el cliente) qué puede hacer cada usuario autenticado con cada recurso o endpoint.

Aplica mínimo privilegio por defecto y denegación por defecto.

Protege frente a IDOR (acceder o modificar recursos cambiando un ID en la URL o en la petición, como /api/orders/1045).

Verifica permisos en operaciones de lectura, escritura, actualización y borrado.

2. Autenticación y gestión de sesiones seguras
Verificar quién es el usuario y mantener su sesión protegida durante todo su ciclo de vida.

Usa Argon2id o bcrypt para hashear contraseñas (nunca MD5, SHA-1 o texto plano).

Implementa MFA (autenticación multifactor) y protección contra fuerza bruta / credential stuffing (rate limiting, bloqueos progresivos, CAPTCHAs donde aplique).

Emite tokens o cookies de sesión con entropía alta, expiración corta, rotación tras login/cambio de privilegios y atributos HttpOnly, Secure y SameSite.

3. Validación y saneamiento de entradas (Injection Prevention)
No confíes en ningún dato que venga del cliente (formularios, cabeceras, parámetros, webhooks, archivos o respuestas de terceros).

Usa consultas parametrizadas o prepared statements para prevenir inyección SQL y NoSQL.

Escapa o sanitiza las salidas según el contexto (HTML, atributos, JS) para evitar XSS (Cross-Site Scripting), y refuerza con CSP (Content Security Policy).

Evita concatenar entradas de usuario en comandos del sistema, rutas de archivos (Path Traversal) o consultas LDAP/XML.

4. Diseño seguro desde el origen (Secure Design / Threat Modeling)
La seguridad no es un parche al final; empieza en la arquitectura y la lógica de negocio.

Identifica abusos de flujo (cupones duplicados, saltos de pasos en checkout, carreras de condición o race conditions, abuso de cuotas).

Separa entornos (desarrollo, staging, producción) y aísla responsabilidades y datos entre tenants o roles.

5. Configuración segura y gestión de secretos
Una aplicación bien codificada puede fallar si está mal configurada o expone credenciales.

Elimina credenciales por defecto, endpoints de debug, trazas detalladas de error en producción y servicios innecesarios.

Guarda API keys, claves privadas y cadenas de conexión en gestores de secretos o variables de entorno protegidas—nunca en el código fuente ni en repositorios Git.

Mantén cabeceras HTTP de seguridad activas (CSP, X-Frame-Options / frame-ancestors, X-Content-Type-Options, HSTS).

6. Cifrado de datos en tránsito y en reposo
Protege la confidencialidad e integridad de la información sensible (PII, datos financieros, tokens, credenciales).

Usa TLS 1.2 o TLS 1.3 con cifrados modernos en todas las comunicaciones (incluido tráfico interno si es sensible).

Cifra en reposo datos sensibles en bases de datos, backups y almacenamiento de objetos con algoritmos robustos (como AES-256) y gestión adecuada de claves (KMS).

7. Seguridad en dependencias y cadena de suministro (Software Supply Chain)
Gran parte de una aplicación moderna es código de terceros (librerías, paquetes npm/pip, contenedores, acciones CI/CD).

Audita dependencias de forma continua (SCA) y actualiza parches críticos con rapidez.

Fija versiones o usa lockfiles y verifica la integridad/procedencia de paquetes e imágenes base.

Protege los pipelines de CI/CD para evitar inyección de código o robo de secretos durante el build y el despliegue.

8. Protección frente a fallos de integridad y deserialización
Asegura que el código, las actualizaciones y los datos serializados no hayan sido alterados.

Desconfía de deserializar datos no confiables provenientes del cliente o de redes externas.

Verifica firmas digitales o hashes en actualizaciones, plugins y artefactos de despliegue.

9. Registro, monitorización y respuesta a incidentes (Logging & Alerting)
Si ocurre un ataque, necesitas visibilidad para detectarlo, contenerlo y auditarlo.

Registra eventos críticos: inicios de sesión (exitosos y fallidos), cambios de permisos, accesos a datos sensibles y errores relevantes.

Nunca guardes contraseñas, tokens completos, claves ni datos sensibles en texto plano dentro de los logs.

Centraliza los logs, protege su integridad y configura alertas ante anomalías (picos de fallos de login, errores masivos, accesos inusuales).

10. Gestión de errores, resiliencia y prevención de SSRF / abusos
Evita que fallos controlados o peticiones manipuladas expongan la infraestructura interna o tumben el servicio.

Devuelve mensajes de error genéricos al usuario final y guarda los detalles técnicos en logs internos.

Valida URLs y destinos de red en el servidor para prevenir SSRF (Server-Side Request Forgery), bloqueando rangos internos/metadata si no son necesarios.

Aplica rate limiting, límites de tamaño en peticiones/subidas de archivos y timeouts para mitigar denegación de servicio (DoS) y abusos de API.

*(Para preguntas puramente informativas o conversacionales que no modifican nada del proyecto ni exponen datos, puedes responder directamente sin bloquear el flujo).*
