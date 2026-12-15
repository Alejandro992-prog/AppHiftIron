/**
 * HIFT IRON BOX - WEEK & CALENDAR MANAGER UTILITY
 * 
 * Gestiona la programación por semanas independientes (fechas reales de lunes a domingo).
 * Permite a los coaches programar semanas futuras, revisar semanas pasadas y clonar semanas.
 */

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Parsea una fecha "YYYY-MM-DD" en hora local validando formato, rango y calendario real
export function parseLocalDateString(dateStr) {
  if (typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  if (!ISO_DATE_RE.test(trimmed)) return null;

  const [year, month, day] = trimmed.split('-').map(Number);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const d = new Date(year, month - 1, day);
  if (
    Number.isNaN(d.getTime()) ||
    d.getFullYear() !== year ||
    d.getMonth() !== month - 1 ||
    d.getDate() !== day
  ) {
    return null;
  }

  d.setHours(0, 0, 0, 0);
  return d;
}

// Formatea una fecha a "YYYY-MM-DD" en HORA LOCAL del usuario (evita desincronización por UTC a medianoche)
export function formatLocalDate(date = new Date()) {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) {
    return formatLocalDate(new Date());
  }
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Obtiene el lunes de la semana para una fecha dada
export function getMonday(d = new Date()) {
  const date = new Date(d);
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const day = safeDate.getDay(); // 0 es domingo, 1 es lunes...
  const diff = safeDate.getDate() - day + (day === 0 ? -6 : 1); // ajustar si es domingo
  safeDate.setDate(diff);
  safeDate.setHours(0, 0, 0, 0);
  return safeDate;
}

// Genera la clave de semana única basada en el lunes: "YYYY-MM-DD" en hora local
export function getWeekKey(d = new Date()) {
  const monday = getMonday(d);
  return formatLocalDate(monday);
}

// Normaliza una clave de semana a un lunes válido con fallback seguro a la semana actual
export function normalizeWeekKey(weekKey) {
  const parsed = parseLocalDateString(weekKey);
  return parsed ? getWeekKey(parsed) : getWeekKey(new Date());
}

// Desplaza una clave de semana N semanas adelante o atrás
export function shiftWeekKey(weekKey, offsetWeeks = 1) {
  const safeKey = normalizeWeekKey(weekKey);
  const [year, month, day] = safeKey.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + (offsetWeeks * 7));
  return getWeekKey(date);
}

// Comprueba si una clave de semana es la semana actual
export function isCurrentWeek(weekKey) {
  return normalizeWeekKey(weekKey) === getWeekKey(new Date());
}

// Devuelve los 7 días (Lunes a Domingo) de la semana con fechas reales
export function getWeekDays(weekKey) {
  const safeKey = normalizeWeekKey(weekKey);
  const [year, month, day] = safeKey.split('-').map(Number);
  const monday = new Date(year, month - 1, day);

  const dayIds = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const labels = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const fullLabels = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const monthsShort = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return dayIds.map((id, index) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + index);

    const isToday = d.getTime() === today.getTime();

    return {
      id,
      index,
      label: labels[index],
      fullLabel: fullLabels[index],
      dayNumber: d.getDate(),
      monthNumber: d.getMonth() + 1,
      monthName: monthsShort[d.getMonth()],
      dateStr: `${d.getDate()} ${monthsShort[d.getMonth()]}`,
      fullDateStr: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      isToday
    };
  });
}

// Formatea el rango de la semana para títulos: "28 Sep - 4 Oct 2026"
export function formatWeekRange(weekKey) {
  const safeKey = normalizeWeekKey(weekKey);
  const days = getWeekDays(safeKey);
  const first = days[0];
  const last = days[6];
  return `${first.dateStr} - ${last.dateStr} ${safeKey.split('-')[0]}`;
}
