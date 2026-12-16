---
name: coach-athlete-ui-guard
description: >-
  Reglas de estabilidad de UI, navegación semanal, aislamiento de vistas y
  manejo seguro de errores para Hift Iron Box App. Usar al modificar vistas de
  coach o alumno, WeekNavigator, calendario o ErrorBoundary.
---

# Coach & Athlete UI Guard — Estabilidad y Aislamiento de Vistas

Este skill protege la estabilidad de la navegación y la separación visual/funcional entre **Coach** y **Alumno** (`competidor` vs `gimnasio`) en **Hift Iron Box App**.

## 1. Aislamiento entre entornos y vistas de usuario

- Mantener estrictamente aislados los flujos de **`TraditionalGymView`** (gimnasio) y **`CompetitorsView`** (competidores), evitando mezclar rutinas o estados de calendario entre entornos.
- Respetar siempre **`isImpersonatingAthlete`** e **`isPreviewMode`** cuando un coach previsualiza la vista de alumno:
  - No ejecutar mutaciones reales ni sobrescribir preferencias/datos reales del atleta durante modo preview/impersonación si el componente no debe hacerlo.
  - Mostrar claramente el estado de previsualización y permitir volver de forma limpia sin dejar estados huérfanos en `AuthContext` o `WorkoutContext`.

## 2. Calendario y navegación semanal (`weekManager.js` y `WeekNavigator.jsx`)

- Cualquier cambio en cálculo de semanas, días activos o filtros de calendario debe mantener funciones puras y cubiertas por `src/utils/__tests__/weekManager.test.js`.
- Prevenir bucles de render o estados congelados (`useEffect` sin dependencias circulares, claves `key` estables en listas/timers y manejo seguro de semanas sin rutinas asignadas).

## 3. Manejo seguro de errores y `ErrorBoundary`

- **Nunca exponer detalles técnicos al usuario final:** `ErrorBoundary` y los mensajes de fallback en UI deben mostrar textos genéricos amigables en español, **sin `error.stack` ni detalles internos de BD/consultas**.
- Registrar errores internamente usando únicamente **`safeLogger`** (que evita filtrar tokens, contraseñas o PII de salud en consola/logs).
- Cualquier acción destructiva o cambio de estado crítico en modales debe preservar un botón seguro de reintento o regreso limpio al inicio/calendario.
