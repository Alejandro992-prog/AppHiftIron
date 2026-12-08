export const INITIAL_PLANS = [
  {
    id: '11111111-1111-4111-a111-111111111111',
    name: 'Bono Mensual 12 Sesiones',
    description: 'Acceso a 12 clases al mes con reserva en WODs de Crossfit y Musculación',
    billing_type: 'sessions',
    price_cents: 6500,
    currency: 'EUR',
    duration_days: 30,
    session_limit: 12,
    access_zones: ['competitors', 'traditional'],
    is_active: true
  },
  {
    id: '22222222-2222-4222-a222-222222222222',
    name: 'Membresía Ilimitada Competitor',
    description: 'Acceso libre e ilimitado 30 días a Competitors Hub, Gimnasio y Open Box',
    billing_type: 'time_based',
    price_cents: 8500,
    currency: 'EUR',
    duration_days: 30,
    session_limit: null,
    access_zones: ['competitors', 'traditional', 'open_box'],
    is_active: true
  },
  {
    id: '33333333-3333-4333-a333-333333333333',
    name: 'Gym Fitness Tradicional',
    description: 'Acceso libre a zona de musculación y rutinas guiadas por grupos musculares',
    billing_type: 'time_based',
    price_cents: 4500,
    currency: 'EUR',
    duration_days: 30,
    session_limit: null,
    access_zones: ['traditional'],
    is_active: true
  },
  {
    id: '44444444-4444-4444-a444-444444444444',
    name: 'Bono 8 Sesiones',
    description: 'Ideal para atletas que combinan con otros deportes (2 días / semana)',
    billing_type: 'sessions',
    price_cents: 5000,
    currency: 'EUR',
    duration_days: 30,
    session_limit: 8,
    access_zones: ['competitors', 'traditional'],
    is_active: true
  }
];
