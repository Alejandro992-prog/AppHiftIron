import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw, Timer as TimerIcon, Volume2, VolumeX, ChevronUp } from 'lucide-react';
import BoxTimer from './BoxTimer';
import { boxAudio } from '../../utils/boxAudio';

function playBeep(freq = 880, duration = 0.15) {
  try {
    if (freq >= 1100) {
      boxAudio.playBoxBuzzer(duration);
    } else {
      boxAudio.playCountdownBeep(freq);
    }
  } catch {
    // Browser audio restriction fallback
  }
}

function formatMMSS(sec) {
  const safe = Math.max(0, Number(sec) || 0);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Cronómetro interactivo integrado dentro de cada Bloque.
 * Paleta oficial invertida: fondo blanco (#FFFFFF), textos negros (#09090B) y acentos lila (#7028D8).
 */
export default function InlineBlockTimer({
  groupTimer,
  accentColor: _accentColor = '#7028D8',
  blockTitle = '',
  exercises = [],
  coachName = 'Head Coach',
  objective = '',
  onNextBlock = null,
  nextBlockLabel = ''
}) {
  const timerType = groupTimer?.type || 'none';
  const isWodTimer = ['fortime', 'amrap', 'emom', 'tabata', 'onoff'].includes(timerType);
  const lilac = '#7028D8';

  const initialSeconds = Math.max(5, Number(groupTimer?.seconds) || 60);
  const totalRounds = timerType === 'interval' ? Math.max(1, Number(groupTimer?.rounds) || 4) : 1;

  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);
  const [currentRound, setCurrentRound] = useState(1);
  const [isRunning, setIsRunning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isWodExpanded, setIsWodExpanded] = useState(false);
  const intervalRef = useRef(null);

  useEffect(() => {
    setSecondsLeft(initialSeconds);
    setCurrentRound(1);
    setIsRunning(false);
    clearInterval(intervalRef.current);
  }, [initialSeconds, totalRounds, timerType]);

  useEffect(() => {
    if (!isRunning) {
      clearInterval(intervalRef.current);
      return;
    }

    intervalRef.current = setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          if (currentRound < totalRounds) {
            setCurrentRound(r => r + 1);
            if (soundEnabled) playBeep(1000, 0.35);
            return initialSeconds;
          } else {
            setIsRunning(false);
            if (soundEnabled) playBeep(1200, 0.65);
            return 0;
          }
        }
        if (prev <= 4 && soundEnabled) {
          playBeep(700, 0.1);
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(intervalRef.current);
  }, [isRunning, soundEnabled, currentRound, totalRounds, initialSeconds]);

  if (timerType === 'none') return null;

  const handleReset = () => {
    setIsRunning(false);
    clearInterval(intervalRef.current);
    setSecondsLeft(initialSeconds);
    setCurrentRound(1);
  };

  if (isWodTimer) {
    return (
      <div style={{
        background: '#ffffff',
        border: '1.5px solid #ddd6fe',
        borderRadius: '16px',
        padding: '12px 14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        boxShadow: '0 4px 14px rgba(112, 40, 216, 0.06)'
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          flexWrap: 'wrap'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '10px',
              background: '#f3eeff',
              color: lilac,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <TimerIcon size={16} />
            </div>
            <div>
              <span style={{ fontSize: '10px', fontWeight: '800', textTransform: 'uppercase', color: '#52525b', display: 'block', lineHeight: 1.1 }}>
                Cronómetro del Bloque
              </span>
              <span style={{ fontSize: '12.5px', fontWeight: '900', color: '#09090b' }}>
                {groupTimer?.label || `${timerType.toUpperCase()} · ${groupTimer?.minutes || 12} min`}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsWodExpanded(prev => !prev)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              borderRadius: '999px',
              background: lilac,
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: '800',
              cursor: 'pointer'
            }}
          >
            {isWodExpanded ? <ChevronUp size={15} /> : <Play size={13} fill="currentColor" />}
            <span>{isWodExpanded ? 'Ocultar Crono' : 'Abrir Crono'}</span>
          </button>
        </div>

        {isWodExpanded && (
          <div style={{ paddingTop: '4px' }}>
            <BoxTimer
              initialPreset={groupTimer}
              compact
              workoutContextData={{
                blockTitle: blockTitle || 'BLOQUE ACTIVO',
                coachName,
                objective,
                exercises
              }}
              onNextBlock={onNextBlock}
              nextBlockLabel={nextBlockLabel}
            />
          </div>
        )}
      </div>
    );
  }

  // Modo 'rest' o 'interval' en barra compacta directa (blanco / negro / lila)
  return (
    <div style={{
      background: '#ffffff',
      border: `1.5px solid ${isRunning ? lilac : '#ddd6fe'}`,
      borderRadius: '16px',
      padding: '12px 14px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '10px',
      flexWrap: 'wrap',
      boxShadow: isRunning ? '0 0 0 3px rgba(112, 40, 216, 0.16)' : '0 4px 12px rgba(15, 23, 42, 0.04)'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <div style={{
          width: '36px',
          height: '36px',
          borderRadius: '10px',
          background: '#f3eeff',
          color: lilac,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0
        }}>
          <TimerIcon size={17} />
        </div>

        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '11px', fontWeight: '800', color: '#09090b' }}>
              {groupTimer?.label || (timerType === 'interval' ? `Intervalo ${formatMMSS(initialSeconds)}` : `Descanso ${initialSeconds}s`)}
            </span>
            {totalRounds > 1 && (
              <span style={{
                fontSize: '10px',
                fontWeight: '900',
                padding: '2px 7px',
                borderRadius: '999px',
                background: '#f3eeff',
                color: lilac
              }}>
                Ronda {currentRound}/{totalRounds}
              </span>
            )}
          </div>

          <div style={{
            fontSize: '26px',
            fontWeight: '900',
            fontFamily: 'var(--font-heading), ui-monospace, monospace',
            color: secondsLeft === 0 ? '#dc2626' : '#09090b',
            lineHeight: 1.1,
            letterSpacing: '0.02em'
          }}>
            {formatMMSS(secondsLeft)}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <button
          type="button"
          onClick={() => setSoundEnabled(s => !s)}
          title={soundEnabled ? 'Silenciar pitidos' : 'Activar pitidos'}
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '50%',
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            color: soundEnabled ? lilac : '#94a3b8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer'
          }}
        >
          {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
        </button>

        <button
          type="button"
          onClick={handleReset}
          title="Reiniciar"
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '50%',
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            color: '#09090b',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer'
          }}
        >
          <RotateCcw size={14} />
        </button>

        <button
          type="button"
          onClick={() => setIsRunning(r => !r)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            padding: '8px 14px',
            borderRadius: '999px',
            background: isRunning ? '#f3eeff' : lilac,
            color: isRunning ? lilac : '#ffffff',
            border: isRunning ? `1.5px solid ${lilac}` : 'none',
            fontSize: '12px',
            fontWeight: '800',
            cursor: 'pointer'
          }}
        >
          {isRunning ? <Pause size={14} /> : <Play size={14} fill="currentColor" />}
          <span>{isRunning ? 'Pausar' : 'Iniciar'}</span>
        </button>
      </div>
    </div>
  );
}
