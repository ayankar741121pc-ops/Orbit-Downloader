import React from 'react';
import { Monitor } from 'lucide-react';
import { App } from '../../App';

interface DesktopPreviewProps {
  onNavigate: (to: string) => void;
}

export const DesktopPreview: React.FC<DesktopPreviewProps> = ({ onNavigate }) => {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: '#000000' }}>
      {/* Top Preview Indicator Bar */}
      <div
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 100,
          backgroundColor: '#0a0a0d',
          borderBottom: '1px solid #27272a',
          padding: '0.4rem 1rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.78rem', color: '#ffffff', fontWeight: 600 }}>
          <Monitor size={14} />
          <span>Desktop Preview</span>
          <span className="pill-status pill-active" style={{ fontSize: '0.65rem', padding: '1px 6px' }}>
            Original 1280px
          </span>
        </div>

        <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }} className="desktop-only-inline">
          Original layout, styling, and navigation preserved
        </span>
      </div>

      {/* Desktop Canvas Container */}
      <div style={{ flex: 1, minWidth: '1024px', overflowX: 'auto' }} className="force-desktop">
        <App onNavigate={onNavigate} />
      </div>
    </div>
  );
};
