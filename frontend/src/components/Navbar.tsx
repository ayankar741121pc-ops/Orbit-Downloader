import React from 'react';
import { Download, History, Settings, SlidersHorizontal, Home, Layers } from 'lucide-react';

interface NavbarProps {
  currentTab: 'home' | 'downloads' | 'history' | 'settings';
  setCurrentTab: (tab: 'home' | 'downloads' | 'history' | 'settings') => void;
  activeDownloadsCount: number;
  openAdvancedSettings: () => void;
  onNavigate?: (to: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  setCurrentTab,
  activeDownloadsCount,
  openAdvancedSettings,
  onNavigate,
}) => {
  const isSimulator = typeof window !== 'undefined' && window.location.search.includes('simulator=true');
  return (
    <>
      <header className="site-header">
        <div
          className="brand-wrapper"
          onClick={() => {
            setCurrentTab('home');
            if (onNavigate && !isSimulator && window.location.pathname !== '/') {
              onNavigate('/');
            }
          }}
        >
          <div className="brand-symbol">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              style={{ display: 'block' }}
            >
              {/* Outer ring with refined gap at 1 o'clock (~30deg from top) */}
              <path
                d="M 18.02 5.31 A 9 9 0 1 1 14.78 3.44"
                stroke="#ffffff"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
              {/* Circular center dot */}
              <circle cx="12" cy="12" r="2.75" fill="#ffffff" />
            </svg>
          </div>
          <span className="brand-name">DUSK // DL</span>
          <span className="brand-tag">DUSKSTREAM v1.0</span>
        </div>

        {/* Desktop Navigation Links */}
        <nav className="nav-links desktop-nav-tabs">
          <button
            className={`nav-btn ${currentTab === 'home' ? 'active' : ''}`}
            onClick={() => setCurrentTab('home')}
            aria-label="Home"
          >
            <Home size={15} />
            <span>Home</span>
          </button>

          <button
            className={`nav-btn ${currentTab === 'downloads' ? 'active' : ''}`}
            onClick={() => setCurrentTab('downloads')}
            aria-label="Downloads"
          >
            <Download size={15} />
            <span>Downloads</span>
            {activeDownloadsCount > 0 && (
              <span className="badge-count">{activeDownloadsCount}</span>
            )}
          </button>

          <button
            className={`nav-btn ${currentTab === 'history' ? 'active' : ''}`}
            onClick={() => setCurrentTab('history')}
            aria-label="History"
          >
            <History size={15} />
            <span>History</span>
          </button>

          <button
            className={`nav-btn ${currentTab === 'settings' ? 'active' : ''}`}
            onClick={() => setCurrentTab('settings')}
            aria-label="Settings"
          >
            <Settings size={15} />
            <span>Settings</span>
          </button>

          <button
            className="nav-btn"
            onClick={openAdvancedSettings}
            title="Advanced Presets & Templates"
            style={{ marginLeft: '0.2rem' }}
          >
            <SlidersHorizontal size={15} />
          </button>

          {onNavigate && !isSimulator && (
            <button
              type="button"
              className="nav-btn"
              onClick={() => onNavigate('/preview')}
              title="Previews"
              aria-label="Previews"
              style={{ marginLeft: '0.2rem', color: '#a0a0aa' }}
            >
              <Layers size={15} />
            </button>
          )}
        </nav>

        {/* Mobile Header Quick Actions */}
        <div className="mobile-header-actions">
          {onNavigate && !isSimulator && (
            <button
              type="button"
              className="icon-btn mobile-advanced-btn"
              onClick={() => onNavigate('/preview')}
              title="Open Preview Dashboard"
              aria-label="Previews"
            >
              <Layers size={16} />
            </button>
          )}

          <button
            className="icon-btn mobile-advanced-btn"
            onClick={openAdvancedSettings}
            title="Advanced Presets & Templates"
            aria-label="Advanced Presets"
          >
            <SlidersHorizontal size={17} />
          </button>
        </div>
      </header>

      {/* Android Mobile Bottom Navigation Bar */}
      <nav className="mobile-bottom-nav" aria-label="Mobile Navigation">
        <button
          className={`mobile-nav-item ${currentTab === 'home' ? 'active' : ''}`}
          onClick={() => setCurrentTab('home')}
          aria-label="Home"
        >
          <div className="mobile-nav-icon-wrap">
            <Home size={19} />
          </div>
          <span className="mobile-nav-label">Home</span>
        </button>

        <button
          className={`mobile-nav-item ${currentTab === 'downloads' ? 'active' : ''}`}
          onClick={() => setCurrentTab('downloads')}
          aria-label="Downloads"
        >
          <div className="mobile-nav-icon-wrap">
            <Download size={19} />
            {activeDownloadsCount > 0 && (
              <span className="badge-count mobile-badge-count">{activeDownloadsCount}</span>
            )}
          </div>
          <span className="mobile-nav-label">Downloads</span>
        </button>

        <button
          className={`mobile-nav-item ${currentTab === 'history' ? 'active' : ''}`}
          onClick={() => setCurrentTab('history')}
          aria-label="History"
        >
          <div className="mobile-nav-icon-wrap">
            <History size={19} />
          </div>
          <span className="mobile-nav-label">History</span>
        </button>

        <button
          className={`mobile-nav-item ${currentTab === 'settings' ? 'active' : ''}`}
          onClick={() => setCurrentTab('settings')}
          aria-label="Settings"
        >
          <div className="mobile-nav-icon-wrap">
            <Settings size={19} />
          </div>
          <span className="mobile-nav-label">Settings</span>
        </button>
      </nav>
    </>
  );
};
