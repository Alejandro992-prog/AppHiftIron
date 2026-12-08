import React, { useState, useEffect } from 'react';
import { 
  Users, 
  Plus, 
  Edit3, 
  Trash2, 
  Check, 
  X, 
  UserPlus, 
  UserMinus, 
  ChevronDown, 
  ChevronUp, 
  Search,
  Sparkles,
  Layers,
  AlertTriangle
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { groupService } from '../../services/groupService';
import confetti from 'canvas-confetti';

const PRESET_COLORS = [
  '#ff2d78', // Pink
  '#a855f7', // Purple
  '#3b82f6', // Blue
  '#10b981', // Green
  '#f59e0b', // Amber
  '#06b6d4', // Cyan
  '#ec4899', // Fuchsia
  '#6366f1'  // Indigo
];

export default function GroupManagementModule() {
  const { athletes, updateAthleteGroup } = useAuth();

  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedGroupId, setExpandedGroupId] = useState(null);

  // Modal / Formulario de Creación
  const [isCreating, setIsCreating] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDescription, setNewGroupDescription] = useState('');
  const [newGroupColor, setNewGroupColor] = useState('#ff2d78');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal / Formulario de Edición
  const [editingGroup, setEditingGroup] = useState(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editColor, setEditColor] = useState('#ff2d78');

  // Selector de alumno para añadir a grupo
  const [selectedAthleteToAdd, setSelectedAthleteToAdd] = useState({});

  const loadGroups = async () => {
    setLoading(true);
    try {
      const data = await groupService.getGroups();
      setGroups(data || []);
      if (data && data.length > 0 && !expandedGroupId) {
        setExpandedGroupId(data[0].id);
      }
    } catch (err) {
      console.error('Error cargando grupos:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGroups();
  }, []);

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;

    setIsSubmitting(true);
    try {
      const created = await groupService.createGroup({
        name: newGroupName.trim(),
        description: newGroupDescription.trim(),
        color: newGroupColor
      });
      setGroups(prev => [created, ...prev]);
      setExpandedGroupId(created.id);
      setNewGroupName('');
      setNewGroupDescription('');
      setNewGroupColor('#ff2d78');
      setIsCreating(false);
      confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
    } catch (err) {
      alert(err.message || 'Error al crear el grupo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartEdit = (group) => {
    setEditingGroup(group);
    setEditName(group.name);
    setEditDescription(group.description || '');
    setEditColor(group.color || '#ff2d78');
  };

  const handleUpdateGroup = async (e) => {
    e.preventDefault();
    if (!editingGroup || !editName.trim()) return;

    try {
      const updated = await groupService.updateGroup(editingGroup.id, {
        name: editName.trim(),
        description: editDescription.trim(),
        color: editColor
      });
      setGroups(prev => prev.map(g => g.id === editingGroup.id ? updated : g));
      setEditingGroup(null);
    } catch (err) {
      alert(err.message || 'Error al actualizar el grupo.');
    }
  };

  const handleDeleteGroup = async (groupId, groupName) => {
    if (!window.confirm(`¿Estás seguro de que deseas eliminar el grupo "${groupName}"? Los alumnos vinculados pasarán a estar sin grupo.`)) {
      return;
    }

    try {
      await groupService.deleteGroup(groupId);
      // Desvincular alumnos en memoria
      const members = athletes.filter(a => a.groupId === groupId);
      for (const m of members) {
        await updateAthleteGroup(m.id, null);
      }
      setGroups(prev => prev.filter(g => g.id !== groupId));
      if (expandedGroupId === groupId) setExpandedGroupId(null);
    } catch (err) {
      alert(err.message || 'Error al eliminar el grupo.');
    }
  };

  const handleAddAthleteToGroup = async (groupId) => {
    const athleteId = selectedAthleteToAdd[groupId];
    if (!athleteId) return;

    try {
      await updateAthleteGroup(athleteId, groupId);
      setSelectedAthleteToAdd(prev => ({ ...prev, [groupId]: '' }));
    } catch (err) {
      alert('Error al añadir el alumno al grupo.');
    }
  };

  const handleRemoveAthleteFromGroup = async (athleteId) => {
    try {
      await updateAthleteGroup(athleteId, null);
    } catch (err) {
      alert('Error al quitar al alumno del grupo.');
    }
  };

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      
      {/* Header Banner */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(255, 45, 120, 0.12) 0%, rgba(168, 85, 247, 0.1) 100%)',
        border: '1px solid rgba(255, 45, 120, 0.25)',
        borderRadius: 'var(--radius-xl)',
        padding: '16px 18px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '12px',
            background: 'var(--brand-gradient)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#ffffff',
            boxShadow: '0 4px 14px rgba(255, 45, 120, 0.3)'
          }}>
            <Layers size={22} />
          </div>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: '900', color: 'var(--text-primary)', margin: 0 }}>
              Gestor de Grupos de Alumnos
            </h3>
            <p style={{ fontSize: '11.5px', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>
              Organiza a los alumnos por turnos horarios (Mañanas/Tardes), nivel o clases especiales.
            </p>
          </div>
        </div>

        <button
          onClick={() => setIsCreating(true)}
          className="btn-primary"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 16px',
            borderRadius: 'var(--radius-full)',
            fontSize: '12px',
            fontWeight: '800'
          }}
        >
          <Plus size={15} />
          <span>Crear Grupo Nuevo</span>
        </button>
      </div>

      {/* Formulario de Creación (Modal o Dropdown) */}
      {isCreating && (
        <div style={{
          background: '#ffffff',
          border: '2px solid var(--brand-pink)',
          borderRadius: 'var(--radius-lg)',
          padding: '18px 20px',
          boxShadow: '0 10px 30px rgba(255, 45, 120, 0.15)',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h4 style={{ fontSize: '14px', fontWeight: '800', color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Plus size={16} color="var(--brand-pink)" />
              <span>Nuevo Grupo de Alumnos</span>
            </h4>
            <button
              onClick={() => setIsCreating(false)}
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
            >
              <X size={16} />
            </button>
          </div>

          <form onSubmit={handleCreateGroup} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '5px' }}>
                NOMBRE DEL GRUPO *
              </label>
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="Ej: Competidores Mañanas, Iniciación Cross, Master 40+..."
                required
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '13px',
                  fontWeight: '600',
                  color: 'var(--text-primary)',
                  outline: 'none'
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '5px' }}>
                DESCRIPCIÓN U HORARIO (OPCIONAL)
              </label>
              <input
                type="text"
                value={newGroupDescription}
                onChange={(e) => setNewGroupDescription(e.target.value)}
                placeholder="Ej: Turno de 07:00 a 08:30 con WODs Rx y levantamientos pesados"
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '13px',
                  color: 'var(--text-primary)',
                  outline: 'none'
                }}
              />
            </div>

            {/* Selector de color de distintivo */}
            <div>
              <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                COLOR DISTINTIVO DEL GRUPO
              </label>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                {PRESET_COLORS.map(c => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewGroupColor(c)}
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '50%',
                      background: c,
                      border: newGroupColor === c ? '3px solid #0f172a' : '2px solid transparent',
                      cursor: 'pointer',
                      transform: newGroupColor === c ? 'scale(1.15)' : 'scale(1)',
                      transition: 'all 0.15s ease'
                    }}
                  />
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                style={{
                  padding: '8px 14px',
                  borderRadius: 'var(--radius-full)',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-secondary)',
                  fontSize: '11.5px',
                  fontWeight: '700',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer'
                }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-primary"
                style={{
                  padding: '8px 18px',
                  borderRadius: 'var(--radius-full)',
                  fontSize: '11.5px',
                  fontWeight: '800'
                }}
              >
                {isSubmitting ? 'Creando...' : 'Crear Grupo'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal de Edición de Grupo */}
      {editingGroup && (
        <div style={{
          background: '#ffffff',
          border: '2px solid var(--brand-purple)',
          borderRadius: 'var(--radius-lg)',
          padding: '18px 20px',
          boxShadow: '0 10px 30px rgba(168, 85, 247, 0.15)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h4 style={{ fontSize: '14px', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
              Editar Grupo: {editingGroup.name}
            </h4>
            <button
              onClick={() => setEditingGroup(null)}
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
            >
              <X size={16} />
            </button>
          </div>

          <form onSubmit={handleUpdateGroup} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                NOMBRE
              </label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '13px',
                  fontWeight: '700',
                  color: 'var(--text-primary)',
                  outline: 'none'
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                DESCRIPCIÓN
              </label>
              <input
                type="text"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '13px',
                  color: 'var(--text-primary)',
                  outline: 'none'
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                COLOR
              </label>
              <div style={{ display: 'flex', gap: '8px' }}>
                {PRESET_COLORS.map(c => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setEditColor(c)}
                    style={{
                      width: '26px',
                      height: '26px',
                      borderRadius: '50%',
                      background: c,
                      border: editColor === c ? '3px solid #0f172a' : '2px solid transparent',
                      cursor: 'pointer'
                    }}
                  />
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setEditingGroup(null)}
                style={{
                  padding: '7px 14px',
                  borderRadius: 'var(--radius-full)',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-secondary)',
                  fontSize: '11.5px',
                  fontWeight: '700',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer'
                }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="btn-primary"
                style={{
                  padding: '7px 16px',
                  borderRadius: 'var(--radius-full)',
                  fontSize: '11.5px',
                  fontWeight: '800'
                }}
              >
                Guardar Cambios
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lista de Grupos */}
      {loading ? (
        <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
          Cargando grupos del Box...
        </div>
      ) : groups.length === 0 ? (
        <div style={{
          background: 'var(--bg-secondary)',
          borderRadius: 'var(--radius-xl)',
          padding: '36px 20px',
          textAlign: 'center',
          border: '1px dashed var(--border-medium)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '12px'
        }}>
          <Users size={32} color="var(--text-muted)" />
          <span style={{ fontSize: '13.5px', fontWeight: '700', color: 'var(--text-primary)' }}>
            No hay grupos creados todavía
          </span>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', maxWidth: '400px', margin: 0 }}>
            Crea grupos para organizar tus alumnos por turnos horarios (Mañanas, Tardes) o por nivel de entrenamiento.
          </p>
          <button
            onClick={() => setIsCreating(true)}
            className="btn-primary"
            style={{ fontSize: '12px', padding: '8px 18px', marginTop: '6px' }}
          >
            <Plus size={14} />
            <span>Crear Primer Grupo</span>
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {groups.map(group => {
            const isExpanded = expandedGroupId === group.id;
            const members = athletes.filter(a => a.groupId === group.id);
            const nonMembers = athletes.filter(a => a.groupId !== group.id);

            return (
              <div
                key={group.id}
                style={{
                  background: '#ffffff',
                  border: isExpanded ? `1.5px solid ${group.color || '#ff2d78'}` : '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-xl)',
                  overflow: 'hidden',
                  boxShadow: isExpanded ? '0 8px 24px rgba(0, 0, 0, 0.06)' : 'none',
                  transition: 'all 0.2s ease'
                }}
              >
                {/* Cabecera del Grupo */}
                <div style={{
                  padding: '14px 18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderLeft: `5px solid ${group.color || '#ff2d78'}`,
                  background: isExpanded ? 'rgba(0, 0, 0, 0.015)' : '#ffffff',
                  cursor: 'pointer'
                }}
                onClick={() => setExpandedGroupId(isExpanded ? null : group.id)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '10px',
                      background: `${group.color || '#ff2d78'}15`,
                      border: `1.5px solid ${group.color || '#ff2d78'}40`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: group.color || '#ff2d78',
                      fontWeight: '900',
                      flexShrink: 0
                    }}>
                      <Users size={18} />
                    </div>

                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <h4 style={{ fontSize: '14.5px', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
                          {group.name}
                        </h4>
                        <span style={{
                          fontSize: '10.5px',
                          fontWeight: '800',
                          padding: '2px 8px',
                          borderRadius: 'var(--radius-full)',
                          background: `${group.color || '#ff2d78'}18`,
                          color: group.color || '#ff2d78'
                        }}>
                          {members.length} {members.length === 1 ? 'alumno' : 'alumnos'}
                        </span>
                      </div>
                      {group.description && (
                        <p style={{ fontSize: '11.5px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                          {group.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }} onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => handleStartEdit(group)}
                      title="Editar nombre y color"
                      style={{
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-sm)',
                        padding: '6px 10px',
                        fontSize: '11px',
                        fontWeight: '700',
                        color: 'var(--text-secondary)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <Edit3 size={13} />
                      <span>Editar</span>
                    </button>

                    <button
                      onClick={() => handleDeleteGroup(group.id, group.name)}
                      title="Eliminar grupo"
                      style={{
                        background: 'rgba(239, 68, 68, 0.08)',
                        border: '1px solid rgba(239, 68, 68, 0.25)',
                        borderRadius: 'var(--radius-sm)',
                        padding: '6px 10px',
                        fontSize: '11px',
                        fontWeight: '700',
                        color: '#ef4444',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <Trash2 size={13} />
                    </button>

                    <div style={{ padding: '4px', color: 'var(--text-muted)' }}>
                      {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </div>
                  </div>
                </div>

                {/* Contenido Expandible: Asignación y Lista de Miembros */}
                {isExpanded && (
                  <div style={{
                    padding: '16px 18px',
                    borderTop: '1px solid var(--border-subtle)',
                    background: 'var(--bg-surface)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px'
                  }}>

                    {/* Selector para Añadir Alumnos Disponibles */}
                    <div style={{
                      background: '#ffffff',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '12px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px'
                    }}>
                      <span style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        + Añadir Alumno a este Grupo:
                      </span>
                      
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <select
                          value={selectedAthleteToAdd[group.id] || ''}
                          onChange={(e) => setSelectedAthleteToAdd(prev => ({ ...prev, [group.id]: e.target.value }))}
                          style={{
                            flex: 1,
                            padding: '9px 12px',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-subtle)',
                            fontSize: '13px',
                            fontWeight: '600',
                            color: 'var(--text-primary)',
                            background: '#ffffff',
                            outline: 'none',
                            cursor: 'pointer'
                          }}
                        >
                          <option value="">-- Selecciona un alumno disponible --</option>
                          {nonMembers.map(ath => (
                            <option key={ath.id} value={ath.id}>
                              {ath.name} {ath.groupId ? `(en otro grupo)` : `(sin grupo)`}
                            </option>
                          ))}
                        </select>

                        <button
                          onClick={() => handleAddAthleteToGroup(group.id)}
                          disabled={!selectedAthleteToAdd[group.id]}
                          className="btn-primary"
                          style={{
                            padding: '8px 16px',
                            borderRadius: 'var(--radius-sm)',
                            fontSize: '11.5px',
                            fontWeight: '800',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px',
                            opacity: !selectedAthleteToAdd[group.id] ? 0.5 : 1,
                            cursor: !selectedAthleteToAdd[group.id] ? 'not-allowed' : 'pointer'
                          }}
                        >
                          <UserPlus size={14} />
                          <span>Añadir</span>
                        </button>
                      </div>
                    </div>

                    {/* Lista de Alumnos que Pertenecen al Grupo */}
                    <div>
                      <span style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: '8px' }}>
                        Alumnos en este grupo ({members.length}):
                      </span>

                      {members.length === 0 ? (
                        <div style={{
                          padding: '16px',
                          textAlign: 'center',
                          color: 'var(--text-muted)',
                          fontSize: '12px',
                          background: '#ffffff',
                          borderRadius: 'var(--radius-md)',
                          border: '1px dashed var(--border-subtle)'
                        }}>
                          Este grupo no tiene ningún alumno asignado todavía. Utiliza el selector de arriba para incorporar miembros.
                        </div>
                      ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '8px' }}>
                          {members.map(member => (
                            <div
                              key={member.id}
                              style={{
                                background: '#ffffff',
                                border: '1px solid var(--border-subtle)',
                                borderRadius: 'var(--radius-md)',
                                padding: '8px 12px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '8px'
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                                <div style={{
                                  width: '28px',
                                  height: '28px',
                                  borderRadius: '50%',
                                  background: `${group.color || '#ff2d78'}20`,
                                  color: group.color || '#ff2d78',
                                  fontSize: '10px',
                                  fontWeight: '900',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  flexShrink: 0
                                }}>
                                  {member.avatar || 'AL'}
                                </div>
                                <div style={{ minWidth: 0 }}>
                                  <span style={{ fontSize: '12px', fontWeight: '800', color: 'var(--text-primary)', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {member.name}
                                  </span>
                                  <span style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {member.membership}
                                  </span>
                                </div>
                              </div>

                              <button
                                onClick={() => handleRemoveAthleteFromGroup(member.id)}
                                title="Quitar de este grupo"
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  color: 'var(--text-muted)',
                                  cursor: 'pointer',
                                  padding: '4px',
                                  borderRadius: '50%',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  flexShrink: 0
                                }}
                                onMouseEnter={(e) => e.currentTarget.style.color = '#ef4444'}
                                onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-muted)'}
                              >
                                <X size={14} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

    </div>
  );
}
