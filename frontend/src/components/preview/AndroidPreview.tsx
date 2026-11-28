import React, { useState } from 'react';
import { ArrowLeft, Monitor, Smartphone, Wifi, Battery, RotateCcw } from 'lucide-react';
import { App } from '../../App';

interface AndroidPreviewProps {
  onNavigate: (to: string) => void;
}

type DeviceSize = '360' | '390' | '412';

const DEVICE_CONFIGS: Record<DeviceSize, { name: string; width: number; height: number }> = {
  '360': { name: 'Compact Android (360×800)', width: 360, height: 800 },
  '390': { name: 'Standard Android (390×844)', width: 390, height: 844 },
  '412': { name: 'Flagship Pixel / Galaxy (412×915)', width: 412, height: 915 },
};

export const AndroidPreview: React.FC<AndroidPreviewProps> = ({ onNavigate }) => {
  const [device, setDevice] = useState<DeviceSize>('390');
  const [key, setKey] = useState(0); // For resetting simulation state if needed

  const currentConfig = DEVICE_CONFIGS[device];

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: '#050507' }}>
      {/* Top Preview Control Bar */}
      <div
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 100,
          backgroundColor: '#0a0a0d',
          borderBottom: '1px solid #27272a',
          padding: '0.45rem 1rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.65rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => onNavigate('/preview')}
            style={{ fontSize: '0.76rem', padding: '0.3rem 0.65rem', minHeight: '30px' }}
          >
            <ArrowLeft size={13} />
            <span>Dashboard</span>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: '#ffffff', fontWeight: 600 }}>
            <Smartphone size={15} />
            <span>Android Preview</span>
          </div>

          {/* Device Size Switcher */}
          <div style={{ display: 'flex', gap: '0.3rem', backgroundColor: 'var(--bg-input)', padding: '2px', borderRadius: 'var(--radius-xs)', border: '1px solid var(--border-subtle)' }}>
            {(['360', '390', '412'] as DeviceSize[]).map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => setDevice(size)}
                style={{
                  background: device === size ? '#ffffff' : 'transparent',
                  color: device === size ? '#000000' : 'var(--text-secondary)',
                  border: 'none',
                  borderRadius: '2px',
                  padding: '3px 8px',
                  fontSize: '0.72rem',
                  fontFamily: 'var(--font-mono)',
                  fontWeight: device === size ? 700 : 500,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {size}px
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setKey((k) => k + 1)}
            title="Reset Preview Screen"
            style={{ minWidth: '30px', minHeight: '30px', padding: '0.3rem' }}
          >
            <RotateCcw size={13} />
          </button>

          <button
            type="button"
            className="btn-primary"
            onClick={() => onNavigate('/preview/desktop')}
            style={{ fontSize: '0.76rem', padding: '0.35rem 0.85rem', minHeight: '30px' }}
          >
            <Monitor size={13} />
            <span>Switch to Desktop Preview</span>
          </button>
        </div>
      </div>

      {/* Simulator Staging Canvas */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'flex-start',
          padding: '2rem 1rem 3rem',
          overflowY: 'auto',
        }}
      >
        <div style={{ marginBottom: '0.85rem', textAlign: 'center' }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            Emulating: <strong style={{ color: '#ffffff' }}>{currentConfig.name}</strong>
          </span>
        </div>

        {/* Android Device Mockup Frame */}
        <div
          className="android-mockup-frame"
          style={{
            width: `${currentConfig.width}px`,
            height: `${currentConfig.height}px`,
            maxWidth: '100%',
            backgroundColor: '#000000',
            borderRadius: '36px',
            border: '8px solid #1a1a22',
            boxShadow: '0 24px 64px rgba(0, 0, 0, 0.9), 0 0 0 1px #2e2e38',
            position: 'relative',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {/* Android Punch-hole Camera */}
          <div
            style={{
              position: 'absolute',
              top: '8px',
              left: '50%',
              transform: 'translateX(-50%)',
              width: '10px',
              height: '10px',
              borderRadius: '50%',
              backgroundColor: '#050505',
              border: '1px solid #1c1c24',
              zIndex: 60,
              pointerEvents: 'none',
            }}
          />

          {/* Android Status Bar Simulation */}
          <div
            style={{
              height: '24px',
              padding: '0 1rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: '#000000',
              color: '#a0a0aa',
              fontSize: '0.65rem',
              fontFamily: 'var(--font-mono)',
              zIndex: 55,
              flexShrink: 0,
              userSelect: 'none',
            }}
          >
            <span>12:00</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Wifi size={10} />
              <Battery size={11} />
            </div>
          </div>

          {/* Real Android Viewport Screen via Iframe */}
          <iframe
            key={`${device}-${key}`}
            src="/?simulator=true"
            style={{
              flex: 1,
              width: '100%',
              height: '100%',
              border: 'none',
              backgroundColor: '#000000',
              display: 'block',
            }}
            title={`Android Mobile Preview (${currentConfig.name})`}
          />

          {/* Android Home Gesture Pill */}
          <div
            style={{
              position: 'absolute',
              bottom: '4px',
              left: '50%',
              transform: 'translateX(-50%)',
              width: '72px',
              height: '3px',
              borderRadius: '2px',
              backgroundColor: 'rgba(255, 255, 255, 0.35)',
              zIndex: 60,
              pointerEvents: 'none',
            }}
          />
        </div>
      </div>
    </div>
  );
};
