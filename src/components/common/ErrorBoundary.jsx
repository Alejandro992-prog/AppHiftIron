import React from 'react';
import { AlertTriangle, RotateCcw, RefreshCw } from 'lucide-react';
import { safeLogger } from '../../utils/validators';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    safeLogger.error('[ErrorBoundary]:', error?.name || 'RenderError');
  }

  handleRetry = () => {
    this.setState({ hasError: false });
  };

  handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          background: 'var(--bg-primary, #f8fafc)'
        }}>
          <div style={{
            width: '100%',
            maxWidth: '400px',
            background: '#ffffff',
            border: '1px solid var(--border-subtle, #e2e8f0)',
            borderRadius: '20px',
            padding: '24px 20px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '14px',
            boxShadow: 'var(--shadow-sm, 0 4px 16px rgba(15, 23, 42, 0.08))'
          }}>
            <div style={{
              width: '48px',
              height: '48px',
              borderRadius: '14px',
              background: 'rgba(239, 68, 68, 0.1)',
              color: '#dc2626',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <AlertTriangle size={24} />
            </div>

            <div>
              <h2 style={{
                margin: 0,
                fontSize: '17px',
                fontWeight: '900',
                color: 'var(--text-primary, #0f172a)'
              }}>
                Se ha producido un problema al cargar la vista
              </h2>
              <p style={{
                margin: '6px 0 0 0',
                fontSize: '13px',
                color: 'var(--text-secondary, #475569)',
                lineHeight: 1.45
              }}>
                Algo no se pudo mostrar correctamente. Intenta recargar esta vista.
              </p>
            </div>

            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '8px',
              width: '100%',
              marginTop: '4px'
            }}>
              <button
                type="button"
                onClick={this.handleRetry}
                className="btn-primary"
                style={{
                  padding: '10px 12px',
                  fontSize: '12.5px',
                  borderRadius: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  cursor: 'pointer'
                }}
              >
                <RotateCcw size={14} />
                <span>Reintentar</span>
              </button>

              <button
                type="button"
                onClick={this.handleReload}
                style={{
                  padding: '10px 12px',
                  fontSize: '12.5px',
                  fontWeight: '800',
                  borderRadius: '12px',
                  background: 'var(--bg-secondary, #f1f5f9)',
                  border: '1px solid var(--border-subtle, #e2e8f0)',
                  color: 'var(--text-primary, #0f172a)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  cursor: 'pointer'
                }}
              >
                <RefreshCw size={14} />
                <span>Recargar aplicación</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
