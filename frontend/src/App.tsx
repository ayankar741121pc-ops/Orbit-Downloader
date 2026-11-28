import React, { useState, useEffect } from 'react';
import {
  DownloadMode,
  JobInfo,
  AppSettings,
  DownloadRequest,
  CustomTemplate,
} from './types';
import { startDownload, getActiveJobs } from './services/api';
import { Starfield } from './components/Starfield';
import { Navbar } from './components/Navbar';
import { MediaExtractor } from './components/MediaExtractor';
import { DownloadsView } from './components/DownloadsView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { AdvancedSettingsModal } from './components/AdvancedSettingsModal';

const DEFAULT_SETTINGS: AppSettings = {
  defaultMode: 'video',
  defaultVideoQuality: 'normal',
  defaultVideoContainer: 'mp4',
  defaultAudioFormat: 'mp3',
  defaultAudioQuality: 'best',
  concurrentFragments: 4,
  maxConcurrentDownloads: 3,
  embedMetadata: true,
  embedArtwork: true,
  twinkleEffect: true,
};

interface AppProps {
  onNavigate?: (to: string) => void;
}

export const App: React.FC<AppProps> = ({ onNavigate }) => {
  const [currentTab, setCurrentTab] = useState<'home' | 'downloads' | 'history' | 'settings'>('home');
  const [prefillUrl, setPrefillUrl] = useState<string | null>(null);
  const [jobs, setJobs] = useState<JobInfo[]>([]);
  const [isQueueing, setIsQueueing] = useState(false);
  const [advancedModalOpen, setAdvancedModalOpen] = useState(false);

  // App settings persisted in localStorage
  const [appSettings, setAppSettings] = useState<AppSettings>(() => {
    try {
      const stored = localStorage.getItem('dusk_dl_settings') || localStorage.getItem('void_dl_settings');
      if (stored) return { ...DEFAULT_SETTINGS, ...JSON.parse(stored) };
    } catch {}
    return DEFAULT_SETTINGS;
  });

  const saveAppSettings = (newSettings: AppSettings) => {
    setAppSettings(newSettings);
    try {
      localStorage.setItem('dusk_dl_settings', JSON.stringify(newSettings));
    } catch {}
  };

  // Poll / refresh active jobs periodically
  const refreshActiveJobs = async () => {
    try {
      const active = await getActiveJobs();
      setJobs((prev) => {
        // Merge existing with active
        const map = new Map<string, JobInfo>();
        prev.forEach((j) => map.set(j.job_id, j));
        active.forEach((j) => map.set(j.job_id, j));
        return Array.from(map.values()).sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      });
    } catch (e) {
      console.error('Error fetching active jobs', e);
    }
  };

  useEffect(() => {
    refreshActiveJobs();
    const timer = setInterval(refreshActiveJobs, 8000);
    return () => clearInterval(timer);
  }, []);

  const handleQueueDownload = async (req: DownloadRequest) => {
    setIsQueueing(true);
    try {
      // Include settings defaults if not overridden
      const finalReq: DownloadRequest = {
        ...req,
        concurrent_fragments: appSettings.concurrentFragments,
      };

      const { job_id } = await startDownload(finalReq);

      const placeholderJob: JobInfo = {
        job_id,
        url: req.url,
        mode: req.mode,
        status: 'queued',
        progress: 0.0,
        file_available: false,
        created_at: new Date().toISOString(),
      };

      setJobs((prev) => [placeholderJob, ...prev]);
      setCurrentTab('downloads');
    } catch (err: any) {
      alert(`Failed to start download: ${err.message}`);
    } finally {
      setIsQueueing(false);
    }
  };

  const handleUpdateJob = (updatedJob: JobInfo) => {
    setJobs((prev) =>
      prev.map((j) => (j.job_id === updatedJob.job_id ? { ...j, ...updatedJob } : j))
    );
  };

  const handleRemoveJob = (jobId: string) => {
    setJobs((prev) => prev.filter((j) => j.job_id !== jobId));
  };

  const handleRedownloadWithSettings = (url: string) => {
    setPrefillUrl(url);
    setCurrentTab('home');
  };

  const activeCount = jobs.filter((j) =>
    ['queued', 'analyzing', 'downloading', 'processing'].includes(j.status)
  ).length;

  return (
    <div className="app-container">
      {/* Background Starfield */}
      <Starfield twinkle={appSettings.twinkleEffect} />

      {/* Sticky Navigation */}
      <Navbar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        activeDownloadsCount={activeCount}
        openAdvancedSettings={() => setAdvancedModalOpen(true)}
        onNavigate={onNavigate}
      />

      {/* Main View Port */}
      <main className="main-content">
        {currentTab === 'home' && (
          <MediaExtractor
            onQueueDownload={handleQueueDownload}
            isQueueing={isQueueing}
            initialUrl={prefillUrl}
            onClearInitialUrl={() => setPrefillUrl(null)}
          />
        )}

        {currentTab === 'downloads' && (
          <DownloadsView
            jobs={jobs}
            onUpdateJob={handleUpdateJob}
            onRemoveJob={handleRemoveJob}
            onRefreshActive={refreshActiveJobs}
          />
        )}

        {currentTab === 'history' && (
          <HistoryView onRedownloadWithSettings={handleRedownloadWithSettings} />
        )}

        {currentTab === 'settings' && (
          <SettingsView
            appSettings={appSettings}
            onSaveAppSettings={saveAppSettings}
            openAdvancedModal={() => setAdvancedModalOpen(true)}
          />
        )}
      </main>

      {/* Advanced Settings Modal */}
      <AdvancedSettingsModal
        isOpen={advancedModalOpen}
        onClose={() => setAdvancedModalOpen(false)}
        appSettings={appSettings}
        onSaveAppSettings={saveAppSettings}
      />
    </div>
  );
};
