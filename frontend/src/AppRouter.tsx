import React, { useState, useEffect } from 'react';
import { App } from './App';
import { PreviewDashboard } from './components/preview/PreviewDashboard';
import { DesktopPreview } from './components/preview/DesktopPreview';
import { AndroidPreview } from './components/preview/AndroidPreview';

export const AppRouter: React.FC = () => {
  const [currentPath, setCurrentPath] = useState(() => window.location.pathname);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = (to: string) => {
    window.history.pushState({}, '', to);
    setCurrentPath(to);
    window.scrollTo(0, 0);
  };

  const cleanPath = currentPath.replace(/\/$/, '') || '/';

  if (cleanPath === '/preview') {
    return <PreviewDashboard onNavigate={navigate} />;
  }
  if (cleanPath === '/preview/desktop') {
    return <DesktopPreview onNavigate={navigate} />;
  }
  if (cleanPath === '/preview/android') {
    return <AndroidPreview onNavigate={navigate} />;
  }

  // Root or any other path defaults to the main application
  return <App onNavigate={navigate} />;
};
