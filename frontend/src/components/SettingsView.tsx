import React, { useEffect, useState } from 'react';
import { AppSettings } from '../types';
import { getHealth } from '../services/api';
import { SlidersHorizontal, CheckCircle2, AlertCircle, RefreshCw, Sparkles, Terminal, Info } from 'lucide-react';

interface SettingsViewProps {
  appSettings: AppSettings;
  onSaveAppSettings: (settings: AppSettings) => void;
  openAdvancedModal: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  appSettings,
  onSaveAppSettings,
  openAdvancedModal,
}) => {
  const [healthData, setHealthData] = useState<any>(null);
  const [healthLoading, setHealthLoading] = useState(true);

  const checkHealth = async () => {
    try {
      setHealthLoading(true);
      const data = await getHealth();
      setHealthData(data);
    } catch {
      setHealthData(null);
    } finally {
      setHealthLoading(false);
    }
  };

  useEffect(() => {
    checkHealth();
  }, []);

  const toggleTwinkle = () => {
    onSaveAppSettings({
      ...appSettings,
      twinkleEffect: !appSettings.twinkleEffect,
    });
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
        <div>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 600 }}>Engine & Preferences</h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            System health, background aesthetics, and engine behavior.
          </p>
        </div>

        <button
          type="button"
          className="btn-secondary"
          onClick={openAdvancedModal}
          style={{ fontSize: '0.78rem' }}
        >
          <SlidersHorizontal size={14} />
          <span>Advanced Presets</span>
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {/* Backend Engine Status Card */}
        <div className="card">
          <div className="card-inner">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Terminal size={17} />
                <h3 style={{ fontSize: '0.98rem', fontWeight: 600 }}>Backend System Health</h3>
              </div>

              <button
                type="button"
                className="icon-btn"
                onClick={checkHealth}
                title="Re-check health"
              >
                <RefreshCw size={14} className={healthLoading ? 'spinner' : ''} />
              </button>
            </div>

            {healthData ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem' }}>
                <div style={{ padding: '0.75rem', backgroundColor: 'var(--bg-input)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontFamily: 'var(--font-mono)' }}>DUSKSTREAM Engine</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.25rem' }}>
                    <CheckCircle2 size={14} color="#ffffff" />
                    <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>Online (v{healthData.version})</span>
                  </div>
                </div>

                <div style={{ padding: '0.75rem', backgroundColor: 'var(--bg-input)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontFamily: 'var(--font-mono)' }}>FFmpeg Pipeline</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.25rem' }}>
                    {healthData.ffmpeg_available ? (
                      <>
                        <CheckCircle2 size={14} color="#ffffff" />
                        <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>Active (Available)</span>
                      </>
                    ) : (
                      <>
                        <AlertCircle size={14} color="#ffaa00" />
                        <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>Unavailable</span>
                      </>
                    )}
                  </div>
                </div>

                <div style={{ padding: '0.75rem', backgroundColor: 'var(--bg-input)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontFamily: 'var(--font-mono)' }}>yt-dlp Core</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.25rem' }}>
                    <CheckCircle2 size={14} color="#ffffff" />
                    <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>v{healthData.ytdlp_version}</span>
                  </div>
                </div>

                <div style={{ padding: '0.75rem', backgroundColor: 'var(--bg-input)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontFamily: 'var(--font-mono)' }}>VOIDDL Proxy Engine</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.25rem' }}>
                    {healthData.voiddl_configured ? (
                      <>
                        <CheckCircle2 size={14} color="#ffffff" />
                        <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>Active (Key Set)</span>
                      </>
                    ) : (
                      <>
                        <Info size={14} color="#a1a1aa" />
                        <span style={{ fontSize: '0.88rem', fontWeight: 600, color: '#a1a1aa' }}>Native Fallback</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="notice-box" style={{ border: '1px solid #4a2222', backgroundColor: '#170c0c', color: '#ff9999' }}>
                Backend service could not be reached at http://127.0.0.1:8000. Ensure the Python FastAPI process is running.
              </div>
            )}
          </div>
        </div>

        {/* Visual Appearance Card */}
        <div className="card">
          <div className="card-inner">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
              <Sparkles size={17} />
              <h3 style={{ fontSize: '0.98rem', fontWeight: 600 }}>Visual Atmosphere</h3>
            </div>

            <div
              className="checkbox-row"
              onClick={toggleTwinkle}
            >
              <div className="checkbox-label">
                <span className="checkbox-title">Subtle Star Twinkle Effect</span>
                <span className="checkbox-desc">Slow, battery-friendly CSS twinkle animation across ~15% of background stars</span>
              </div>
              <div className={`custom-switch ${appSettings.twinkleEffect ? 'checked' : ''}`}>
                <div className="switch-knob" />
              </div>
            </div>

            <p style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '0.75rem', lineHeight: 1.4 }}>
              The visual starfield is rendered exclusively on the outermost page background canvas. High-contrast solid charcoal card panels ensure legibility, prevent eye strain, and protect Android battery endurance.
            </p>
          </div>
        </div>

        {/* About DUSK // DL Card */}
        <div className="card">
          <div className="card-inner">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '1rem' }}>
              <div className="brand-symbol">
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  style={{ display: 'block' }}
                >
                  <path
                    d="M 18.02 5.31 A 9 9 0 1 1 14.78 3.44"
                    stroke="#ffffff"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                  <circle cx="12" cy="12" r="2.75" fill="#ffffff" />
                </svg>
              </div>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 600, letterSpacing: '0.04em' }}>About DUSK // DL</h3>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
                  DUSKSTREAM v1.0
                </span>
              </div>
            </div>

            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: '0.85rem' }}>
              <strong style={{ color: 'var(--text-primary)' }}>DUSK // DL</strong> is a minimalist, space-themed media downloader engineered for high performance, distraction-free clarity, and precision format control.
            </p>

            <div style={{ padding: '0.85rem', backgroundColor: 'var(--bg-input)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', marginBottom: '0.85rem' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.35rem' }}>
                DUSKSTREAM Architecture
              </div>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.55, margin: 0 }}>
                <strong style={{ color: 'var(--text-primary)' }}>DUSKSTREAM</strong> serves as the application's specialized media extraction and processing layer. It orchestrates format selection, live bitrate size calculation, collision-safe file handling, and container remuxing, built on top of the established open-source engines <strong style={{ color: 'var(--text-primary)' }}>yt-dlp</strong> and <strong style={{ color: 'var(--text-primary)' }}>FFmpeg</strong>.
              </p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', fontSize: '0.7rem', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
              <span className="meta-chip">DUSK // DL v1.0</span>
              <span className="meta-chip">DUSKSTREAM v1.0</span>
              <span className="meta-chip">yt-dlp core</span>
              <span className="meta-chip">FFmpeg remux</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
