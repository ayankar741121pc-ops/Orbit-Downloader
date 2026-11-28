import React from 'react';
import { Monitor, Smartphone, ArrowRight, ExternalLink, ShieldCheck, Sparkles, Layers } from 'lucide-react';
import { Starfield } from '../Starfield';

interface PreviewDashboardProps {
  onNavigate: (to: string) => void;
}

export const PreviewDashboard: React.FC<PreviewDashboardProps> = ({ onNavigate }) => {
  return (
    <div className="app-container" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Starfield twinkle={true} />

      {/* Header */}
      <header className="site-header" style={{ justifyContent: 'space-between' }}>
        <div className="brand-wrapper" onClick={() => onNavigate('/')}>
          <div className="brand-symbol">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M 18.02 5.31 A 9 9 0 1 1 14.78 3.44" stroke="#ffffff" strokeWidth="1.75" strokeLinecap="round" />
              <circle cx="12" cy="12" r="2.75" fill="#ffffff" />
            </svg>
          </div>
          <span className="brand-name">DUSK // DL</span>
          <span className="brand-tag">PREVIEW DASHBOARD</span>
        </div>

        <button
          type="button"
          className="btn-secondary"
          onClick={() => onNavigate('/')}
          style={{ fontSize: '0.78rem', minHeight: '34px', padding: '0.35rem 0.85rem' }}
        >
          <span>Return to Live Website</span>
        </button>
      </header>

      {/* Main Content */}
      <main className="main-content" style={{ maxWidth: '980px', margin: '0 auto', flex: 1, padding: '3rem 1.25rem 4rem' }}>
        {/* Hero */}
        <div className="hero-section" style={{ marginBottom: '2.5rem' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', padding: '3px 10px', borderRadius: '12px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-card)', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.85rem', fontFamily: 'var(--font-mono)' }}>
            <Layers size={13} color="#ffffff" />
            <span>RESPONSIVE VERSION COMPARISON</span>
          </div>
          <h1 className="hero-title" style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>
            Preview Navigation
          </h1>
          <p className="hero-subtitle" style={{ maxWidth: '640px', margin: '0 auto' }}>
            Inspect both experiences side-by-side. The original desktop design is fully preserved, while the Android mobile version provides thumb-friendly ergonomics.
          </p>
        </div>

        {/* Two Preview Options */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem', marginBottom: '2.5rem' }}>
          {/* Card 1: Desktop Version */}
          <div
            className="card"
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              cursor: 'pointer',
              transition: 'border-color 0.2s ease, transform 0.15s ease',
            }}
            onClick={() => onNavigate('/preview/desktop')}
          >
            <div className="card-inner" style={{ padding: '2rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-panel)', border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Monitor size={24} color="#ffffff" />
                </div>
                <span className="pill-status pill-active" style={{ fontSize: '0.72rem', letterSpacing: '0.04em' }}>
                  1280px+ Canvas
                </span>
              </div>

              <h2 style={{ fontSize: '1.35rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                Desktop Preview
              </h2>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '1.25rem' }}>
                The original desktop website rendered exactly as it currently looks. Unchanged spacing, top navigation bar, multi-column settings grids, and full desktop layout.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  <ShieldCheck size={14} color="#ffffff" />
                  <span>100% Original styling & components</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  <ShieldCheck size={14} color="#ffffff" />
                  <span>Top sticky header navigation with tabs</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  <ShieldCheck size={14} color="#ffffff" />
                  <span>Wide-canvas options panel & media inspector</span>
                </div>
              </div>
            </div>

            <div style={{ padding: '1.25rem 2rem', borderTop: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-panel)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: '#ffffff' }}>Open Desktop Version</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                <code>/preview/desktop</code>
                <ArrowRight size={15} color="#ffffff" />
              </div>
            </div>
          </div>

          {/* Card 2: Android Version */}
          <div
            className="card"
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              cursor: 'pointer',
              transition: 'border-color 0.2s ease, transform 0.15s ease',
            }}
            onClick={() => onNavigate('/preview/android')}
          >
            <div className="card-inner" style={{ padding: '2rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-panel)', border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Smartphone size={24} color="#ffffff" />
                </div>
                <span className="pill-status pill-active" style={{ fontSize: '0.72rem', letterSpacing: '0.04em' }}>
                  360px – 412px Android
                </span>
              </div>

              <h2 style={{ fontSize: '1.35rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                Android Preview
              </h2>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '1.25rem' }}>
                The mobile-optimized version for Android smartphones. Features a native bottom navigation bar, 48px touch targets, zero horizontal scrolling, and responsive cards.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  <ShieldCheck size={14} color="#ffffff" />
                  <span>Android bottom navigation bar (Home, Queue, History, Settings)</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  <ShieldCheck size={14} color="#ffffff" />
                  <span>Thumb-friendly controls & 48px full-width download CTA</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  <ShieldCheck size={14} color="#ffffff" />
                  <span>Device switcher: 360×800, 390×844, and 412×915</span>
                </div>
              </div>
            </div>

            <div style={{ padding: '1.25rem 2rem', borderTop: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-panel)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: '#ffffff' }}>Open Android Version</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                <code>/preview/android</code>
                <ArrowRight size={15} color="#ffffff" />
              </div>
            </div>
          </div>
        </div>

        {/* Protection Guarantee Notice */}
        <div className="notice-box" style={{ display: 'flex', alignItems: 'flex-start', gap: '0.85rem', padding: '1.25rem' }}>
          <ShieldCheck size={18} color="#ffffff" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <strong style={{ display: 'block', marginBottom: '0.25rem', fontSize: '0.86rem' }}>
              Desktop Integrity Guarantee
            </strong>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              All mobile responsive enhancements are isolated to mobile device media queries. The original desktop styling, spacing, typography, component layouts, and functionality are 100% preserved.
            </span>
          </div>
        </div>
      </main>
    </div>
  );
};
