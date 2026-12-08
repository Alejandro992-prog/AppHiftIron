-- ============================================================================
-- MIGRACIÓN: GESTIÓN DE COBROS, DOBLE VISTA DE RUTINAS Y GRUPOS DE ALUMNOS
-- ============================================================================
-- 100% Idempotente: puede ejecutarse múltiples veces en Supabase SQL Editor.

-- 1. TABLA DE GRUPOS DE ALUMNOS
CREATE TABLE IF NOT EXISTS public.groups (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    description TEXT,
    color TEXT DEFAULT '#ff2d78',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Habilitar RLS en public.groups
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;

-- Políticas RLS para public.groups
DROP POLICY IF EXISTS "groups_read_all_authenticated" ON public.groups;
CREATE POLICY "groups_read_all_authenticated" ON public.groups
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "groups_admin_insert" ON public.groups;
CREATE POLICY "groups_admin_insert" ON public.groups
    FOR INSERT TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "groups_admin_update" ON public.groups;
CREATE POLICY "groups_admin_update" ON public.groups
    FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "groups_admin_delete" ON public.groups;
CREATE POLICY "groups_admin_delete" ON public.groups
    FOR DELETE TO authenticated USING (public.is_admin());


-- 2. AMPLIAR TABLA public.athletes (FECHA DE RENOVACIÓN / COBRO Y GRUPO)
ALTER TABLE public.athletes 
ADD COLUMN IF NOT EXISTS subscription_renewal_date DATE,
ADD COLUMN IF NOT EXISTS group_id UUID REFERENCES public.groups(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_athletes_group_id ON public.athletes(group_id);
CREATE INDEX IF NOT EXISTS idx_athletes_renewal_date ON public.athletes(subscription_renewal_date);


-- 3. AMPLIAR TABLA public.workouts (DOBLE VISTA: CLÁSICA VS ESTRUCTURADA + TIMER)
ALTER TABLE public.workouts 
ADD COLUMN IF NOT EXISTS view_mode TEXT DEFAULT 'structured',
ADD COLUMN IF NOT EXISTS classic_content TEXT,
ADD COLUMN IF NOT EXISTS timer_settings JSONB DEFAULT '{}'::jsonb;

-- Validar constraint de tipo de vista
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_workouts_view_mode'
  ) THEN
    ALTER TABLE public.workouts 
    ADD CONSTRAINT chk_workouts_view_mode 
    CHECK (view_mode IN ('structured', 'classic'));
  END IF;
END $$;


-- 4. ACTUALIZAR TRIGGER DE PROTECCIÓN DE ROLES EN public.athletes
CREATE OR REPLACE FUNCTION public.protect_athlete_role()
RETURNS TRIGGER AS $$
BEGIN
  -- Si la llamada proviene de postgres, service_role o admin, permitir todas las modificaciones
  IF current_user = 'postgres' OR auth.role() = 'service_role' OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  -- Si es un usuario ordinario (atleta autenticado modificando su propio perfil):
  -- No puede modificar campos administrativos protegidos:
  IF TG_OP = 'UPDATE' THEN
    NEW.id                        := OLD.id;
    NEW.email                     := OLD.email;
    NEW.role                      := OLD.role;
    NEW.membership                := OLD.membership;
    NEW.access_zones              := OLD.access_zones;
    NEW.subscription_renewal_date := OLD.subscription_renewal_date;
    NEW.group_id                  := OLD.group_id;
    NEW.created_at                := OLD.created_at;
  ELSIF TG_OP = 'INSERT' THEN
    NEW.role                      := 'athlete';
    NEW.access_zones              := '["traditional"]'::jsonb;
    NEW.membership                := 'Fitness & Musculación General';
    NEW.subscription_renewal_date := NULL;
    NEW.group_id                  := NULL;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp;
