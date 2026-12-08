import React, { useState } from 'react';
import defaultLogo from '../../assets/logo.png';
import corporateLogoImg from '../../assets/corporate_logo.png';

export default function BrandLogo({ 
  size = 'md', 
  layout = 'horizontal', 
  showTagline = true, 
  customLogoUrl = null,
  variant = 'badge',
  _variant = 'badge' // 'badge' (image) | 'vector' | 'corporate'
}) {
  const [imageError, setImageError] = useState(false);
  const activeVariant = variant !== 'badge' ? variant : _variant;

  // Dimension definitions
  const dimensions = {
    sm: { icon: 34, title: '17px', subtitle: '8.5px' },
    md: { icon: 44, title: '20px', subtitle: '9.5px' },
    lg: { icon: 70, title: '28px', subtitle: '11px' },
  };

  const currentDim = dimensions[size] || dimensions.md;
  const logoSrc = customLogoUrl || defaultLogo;

  if (activeVariant === 'corporate') {
    return (
      <div style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '6px 12px',
        borderRadius: '12px',
        background: '#ffffff',
        boxShadow: '0 4px 20px -2px rgba(109, 40, 217, 0.25)',
        userSelect: 'none'
      }}>
        <img 
          src={corporateLogoImg} 
          alt="Iron Program - Programación de Competidores" 
          style={{ 
            height: size === 'lg' ? '64px' : size === 'sm' ? '32px' : '44px',
            width: 'auto',
            objectFit: 'contain'
          }} 
        />
      </div>
    );
  }

  return (
    <div style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: layout === 'vertical' ? '10px' : '12px',
      flexDirection: layout === 'vertical' ? 'column' : 'row',
      userSelect: 'none'
    }}>
      {/* Official Company Logo Badge */}
      <div style={{
        width: currentDim.icon,
        height: currentDim.icon,
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: size === 'lg' ? '14px' : '10px',
        background: '#ffffff',
        padding: '3px',
        border: '1.5px solid rgba(88, 50, 230, 0.45)',
        boxShadow: '0 4px 14px -2px rgba(88, 50, 230, 0.25)',
        flexShrink: 0,
        overflow: 'hidden'
      }}>
        {!imageError ? (
          <img 
            src={logoSrc} 
            alt="Iron Program - Programación de Competidores" 
            onError={() => setImageError(true)}
            style={{ 
              width: '100%', 
              height: '100%', 
              objectFit: 'contain'
            }} 
          />
        ) : (
          /* SVG Hexagon & Bars Fallback Matching Official Logo */
          <svg viewBox="0 0 100 100" style={{ width: '100%', height: '100%' }}>
            <polygon points="35,16 45,21 45,31 35,36 25,31 25,21" fill="#5832E6" />
            <rect x="23" y="42" width="12" height="42" rx="6" fill="#5832E6" transform="rotate(-30 29 63)" />
            <rect x="42" y="24" width="12" height="60" rx="6" fill="#5832E6" transform="rotate(-30 48 54)" />
            <rect x="61" y="24" width="12" height="38" rx="6" fill="#5832E6" transform="rotate(-30 67 43)" />
          </svg>
        )}
      </div>

      {/* Typography */}
      {layout !== 'icon-only' && (
        <div style={{ 
          display: 'flex', 
          flexDirection: 'column', 
          alignItems: layout === 'vertical' ? 'center' : 'flex-start' 
        }}>
          <div style={{
            fontFamily: 'var(--font-heading)',
            fontSize: currentDim.title,
            fontWeight: '900',
            lineHeight: 1.1,
            letterSpacing: '0.02em',
            textTransform: 'uppercase',
            color: 'var(--text-primary)',
            display: 'flex',
            alignItems: 'baseline',
            gap: '5px'
          }}>
            <span>IRON</span>
            <span style={{
              background: 'linear-gradient(135deg, #5832e6, #7c3aed)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              fontWeight: '900'
            }}>PROGRAM</span>
          </div>
          {showTagline && (
            <div style={{
              fontSize: currentDim.subtitle,
              fontWeight: '800',
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: 'var(--brand-purple)',
              marginTop: '2px',
              opacity: 0.95
            }}>
              Programación de Competidores
            </div>
          )}
        </div>
      )}
    </div>
  );
}
