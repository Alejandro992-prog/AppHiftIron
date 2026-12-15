import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  validateGroupPayload,
  formatSafeErrorMessage,
  safeLogger,
  generateSecureId
} from '../utils/validators';
import { updateAthleteGroupInSupabase } from './supabaseService';

const STORAGE_KEY_GROUPS = 'hift_groups_v1';

const INITIAL_GROUPS = [
  {
    id: 'a1111111-1111-4111-a111-111111111111',
    name: 'Competitors — Turno Mañana',
    description: 'Atletas enfocados en halterofilia pesada, gimnásticos avanzados y WODs Open/Quarterfinals.',
    color: '#ff2d78',
    created_at: new Date().toISOString()
  },
  {
    id: 'a2222222-2222-4222-a222-222222222222',
    name: 'CrossFit WOD — Turno Tarde',
    description: 'Grupo general de acondicionamiento metabólico y fuerza.',
    color: '#a855f7',
    created_at: new Date().toISOString()
  },
  {
    id: 'a3333333-3333-4333-a333-333333333333',
    name: 'Iniciación & Técnica',
    description: 'Nuevas incorporaciones trabajando bases de movilidad y levantamientos olímpicos.',
    color: '#3b82f6',
    created_at: new Date().toISOString()
  }
];

function getLocalGroups() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GROUPS);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY_GROUPS, JSON.stringify(INITIAL_GROUPS));
      return [...INITIAL_GROUPS];
    }
    return JSON.parse(raw);
  } catch (e) {
    safeLogger.warn('Error leyendo grupos locales:', e);
    return [...INITIAL_GROUPS];
  }
}

function saveLocalGroups(groups) {
  try {
    localStorage.setItem(STORAGE_KEY_GROUPS, JSON.stringify(groups));
  } catch (e) {
    safeLogger.warn('Error guardando grupos locales:', e);
  }
}

export const groupService = {
  /**
   * 1. Obtener todos los grupos
   */
  async getGroups() {
    if (!isSupabaseConfigured || !supabase) {
      return getLocalGroups();
    }

    try {
      const { data, error } = await supabase
        .from('groups')
        .select('*')
        .order('name', { ascending: true });

      if (error) throw error;
      if (!data || data.length === 0) {
        // Si la tabla está vacía en Supabase, inicializar con los grupos base si es admin
        return getLocalGroups();
      }

      saveLocalGroups(data);
      return data;
    } catch (err) {
      safeLogger.error('[groupService.getGroups]:', err);
      return getLocalGroups();
    }
  },

  /**
   * 2. Crear un nuevo grupo
   */
  async createGroup(inputDto) {
    const validated = validateGroupPayload(inputDto);
    const groupId = validated.id || generateSecureId();
    const payload = { ...validated, id: groupId };

    if (!isSupabaseConfigured || !supabase) {
      const current = getLocalGroups();
      const updated = [payload, ...current];
      saveLocalGroups(updated);
      return payload;
    }

    try {
      const { data, error } = await supabase
        .from('groups')
        .insert(payload)
        .select()
        .single();

      if (error) throw error;

      const current = getLocalGroups();
      saveLocalGroups([data, ...current.filter(g => g.id !== data.id)]);
      return data;
    } catch (err) {
      safeLogger.error('[groupService.createGroup]:', err);
      throw new Error(formatSafeErrorMessage(err, 'No se pudo crear el grupo en la base de datos.'));
    }
  },

  /**
   * 3. Actualizar un grupo existente
   */
  async updateGroup(id, inputDto) {
    const validated = validateGroupPayload({ ...inputDto, id });

    if (!isSupabaseConfigured || !supabase) {
      const current = getLocalGroups();
      const updated = current.map(g => (g.id === id ? { ...g, ...validated } : g));
      saveLocalGroups(updated);
      return validated;
    }

    try {
      const { data, error } = await supabase
        .from('groups')
        .update(validated)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      const current = getLocalGroups();
      saveLocalGroups(current.map(g => (g.id === id ? data : g)));
      return data;
    } catch (err) {
      safeLogger.error('[groupService.updateGroup]:', err);
      throw new Error(formatSafeErrorMessage(err, 'No se pudo actualizar el grupo en la base de datos.'));
    }
  },

  /**
   * 4. Eliminar un grupo
   */
  async deleteGroup(id) {
    if (!isSupabaseConfigured || !supabase) {
      const current = getLocalGroups();
      const updated = current.filter(g => g.id !== id);
      saveLocalGroups(updated);
      return true;
    }

    try {
      const { error } = await supabase
        .from('groups')
        .delete()
        .eq('id', id);

      if (error) throw error;

      const current = getLocalGroups();
      saveLocalGroups(current.filter(g => g.id !== id));
      return true;
    } catch (err) {
      safeLogger.error('[groupService.deleteGroup]:', err);
      throw new Error(formatSafeErrorMessage(err, 'No se pudo eliminar el grupo de la base de datos.'));
    }
  },

  /**
   * 5. Asignar o remover atleta de un grupo
   */
  async assignAthleteToGroup(athleteId, groupId) {
    if (!athleteId) throw new Error('ID de atleta requerido');
    return await updateAthleteGroupInSupabase(athleteId, groupId);
  },

  async removeAthleteFromGroup(athleteId) {
    if (!athleteId) throw new Error('ID de atleta requerido');
    return await updateAthleteGroupInSupabase(athleteId, null);
  }
};
