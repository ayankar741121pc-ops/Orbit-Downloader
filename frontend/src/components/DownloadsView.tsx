import React, { useEffect, useState } from 'react';
import { JobInfo } from '../types';
import {
  cancelOrDeleteJob,
  getDownloadFileUrl,
  subscribeJobEvents,
  getActiveJobs,
  startDownload,
} from '../services/api';
import {
  Download,
  XCircle,
  RotateCw,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Video,
  Music,
  Image as ImageIcon,
  ExternalLink,
} from 'lucide-react';

interface DownloadsViewProps {
  jobs: JobInfo[];
  onUpdateJob: (job: JobInfo) => void;
  onRemoveJob: (jobId: string) => void;
  onRefreshActive: () => void;
}

export const DownloadsView: React.FC<DownloadsViewProps> = ({
  jobs,
  onUpdateJob,
  onRemoveJob,
  onRefreshActive,
}) => {
  // Subscribe to SSE events for each in-progress job
  useEffect(() => {
    const unsubscribers: (() => void)[] = [];

    jobs.forEach((job) => {
      if (['queued', 'analyzing', 'downloading', 'processing'].includes(job.status)) {
        const unsub = subscribeJobEvents(job.job_id, (updatedJob) => {
          onUpdateJob(updatedJob);
        });
        unsubscribers.push(unsub);
      }
    });

    return () => {
      unsubscribers.forEach((fn) => fn());
    };
  }, [jobs.map((j) => `${j.job_id}:${j.status}`).join(',')]);

  const handleCancel = async (jobId: string) => {
    try {
      await cancelOrDeleteJob(jobId);
      onRefreshActive();
    } catch (e) {
      console.error(e);
    }
  };

  const handleDismiss = async (jobId: string) => {
    try {
      await cancelOrDeleteJob(jobId);
      onRemoveJob(jobId);
    } catch (e) {
      console.error(e);
    }
  };

  const handleRetry = async (job: JobInfo) => {
    try {
      await startDownload({
        url: job.url,
        mode: job.mode,
      });
      onRefreshActive();
    } catch (e) {
      console.error(e);
    }
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes || bytes <= 0) return '';
    const units = ['B', 'KB', 'MB', 'GB'];
    let val = bytes;
    let u = 0;
    while (val >= 1024 && u < units.length - 1) {
      val /= 1024;
      u++;
    }
    return `${val.toFixed(1)} ${units[u]}`;
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'queued':
        return <span className="job-status-badge status-queued">Queued</span>;
      case 'analyzing':
        return <span className="job-status-badge status-analyzing">Analyzing</span>;
      case 'downloading':
        return <span className="job-status-badge status-downloading">Downloading</span>;
      case 'processing':
        return <span className="job-status-badge status-processing">Processing FFmpeg</span>;
      case 'completed':
        return <span className="job-status-badge status-completed">Completed</span>;
      case 'failed':
        return <span className="job-status-badge status-failed">Failed</span>;
      case 'cancelled':
        return <span className="job-status-badge status-cancelled">Cancelled</span>;
      default:
        return <span className="job-status-badge status-queued">{status}</span>;
    }
  };

  const getModeIcon = (mode: string) => {
    switch (mode) {
      case 'video':
        return <Video size={13} />;
      case 'audio':
        return <Music size={13} />;
      case 'thumbnail':
        return <ImageIcon size={13} />;
      default:
        return <Download size={13} />;
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
        <div>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 600 }}>Download Manager</h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Real-time status of downloads processed by DUSKSTREAM v1.0.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary"
          onClick={onRefreshActive}
          style={{ fontSize: '0.78rem' }}
        >
          <RotateCw size={14} />
          <span>Refresh</span>
        </button>
      </div>

      {jobs.length === 0 ? (
        <div className="card">
          <div className="card-inner" style={{ textAlign: 'center', padding: '3.5rem 1.5rem' }}>
            <Download size={32} style={{ color: 'var(--text-tertiary)', marginBottom: '0.75rem' }} />
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>No downloads currently in progress.</p>
            <p style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem', marginTop: '0.25rem' }}>
              Media you queue from the main dashboard will appear here.
            </p>
          </div>
        </div>
      ) : (
        <div className="jobs-list">
          {jobs.map((job) => {
            const isFinished = ['completed', 'failed', 'cancelled'].includes(job.status);
            const isProcessing = ['analyzing', 'downloading', 'processing'].includes(job.status);

            return (
              <div key={job.job_id} className="job-card">
                <div className="job-header">
                  {job.thumbnail ? (
                    <img src={job.thumbnail} alt={job.title || 'media'} className="job-thumb" />
                  ) : (
                    <div
                      className="job-thumb"
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#666' }}
                    >
                      {getModeIcon(job.mode)}
                    </div>
                  )}

                  <div className="job-info-col">
                    <h3 className="job-title" title={job.title || job.url}>
                      {job.title || job.filename || job.url}
                    </h3>

                    <div className="job-meta-row" style={{ flexWrap: 'wrap', gap: '0.45rem', marginTop: '0.35rem' }}>
                      {getStatusBadge(job.status)}

                      <span className="meta-chip" style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                        {getModeIcon(job.mode)} {job.mode.toUpperCase()}
                      </span>

                      {/* Selected / Final Resolution - Video Only */}
                      {job.mode === 'video' && (job.final_resolution || job.selected_resolution) && (
                        <span className="meta-chip" title="Resolution">
                          {job.final_resolution || job.selected_resolution}
                        </span>
                      )}

                      {/* FPS - Video Only */}
                      {job.mode === 'video' && (job.final_fps || job.selected_fps) && (
                        <span className="meta-chip" title="Frames Per Second">
                          {job.final_fps || job.selected_fps} FPS
                        </span>
                      )}

                      {/* Codec */}
                      {(job.final_codec || job.selected_codec) && (
                        <span className="meta-chip" title="Codec">
                          {(job.final_codec || job.selected_codec)?.toUpperCase()}
                        </span>
                      )}

                      {/* Container format */}
                      {(job.final_container || job.output_format) && (
                        <span className="meta-chip" title="Container">
                          {(job.final_container || job.output_format)?.toUpperCase()}
                        </span>
                      )}

                      {/* Engine */}
                      {job.engine_used && (
                        <span className="meta-chip" title="Download Engine" style={{ color: '#ffffff', borderColor: '#3f3f46' }}>
                          {job.engine_used}
                        </span>
                      )}

                      {/* Size Display: Clearly distinguish estimated vs actual */}
                      {job.status === 'completed' && job.file_size ? (
                        <span className="pill-status pill-active" style={{ fontSize: '0.68rem', fontWeight: 600 }}>
                          Actual: {formatFileSize(job.file_size)}
                        </span>
                      ) : job.estimated_size_str ? (
                        <span className="pill-status pill-muted" style={{ fontSize: '0.68rem' }}>
                          Est: {job.estimated_size_str}
                        </span>
                      ) : job.file_size ? (
                        <span>{formatFileSize(job.file_size)}</span>
                      ) : null}
                    </div>
                  </div>
                </div>

                {/* Progress bar */}
                {isProcessing && (
                  <div>
                    <div className="progress-container">
                      <div
                        className="progress-fill"
                        style={{ width: `${Math.max(1, Math.min(100, job.progress))}%` }}
                      />
                    </div>

                    <div className="job-stats-row" style={{ marginTop: '0.45rem' }}>
                      <span>
                        {job.progress > 0 ? `${job.progress.toFixed(1)}%` : 'Initializing...'}
                        {job.downloaded_bytes && job.total_bytes
                          ? ` (${formatFileSize(job.downloaded_bytes)} / ${formatFileSize(job.total_bytes)})`
                          : ''}
                      </span>
                      <span>
                        {job.speed && `${job.speed}`}
                        {job.eta && ` • ETA ${job.eta}`}
                      </span>
                    </div>
                  </div>
                )}

                {/* Error message */}
                {job.status === 'failed' && job.error && (
                  <div
                    className="notice-box"
                    style={{
                      border: '1px solid #4a2222',
                      backgroundColor: '#170c0c',
                      color: '#ff9999',
                      fontSize: '0.78rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                    }}
                  >
                    <AlertCircle size={14} color="#ff6666" style={{ flexShrink: 0 }} />
                    <span>{job.error}</span>
                  </div>
                )}

                {/* Completed info */}
                {job.status === 'completed' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.78rem', color: '#a0a0aa' }}>
                    <CheckCircle2 size={14} color="#ffffff" />
                    <span>
                      Processed successfully: {job.filename}
                      {job.final_resolution ? ` • ${job.final_resolution}` : ''}
                      {job.final_codec ? ` • ${job.final_codec}` : ''}
                      {job.final_container ? ` (${job.final_container})` : ''}
                    </span>
                  </div>
                )}

                {/* Actions */}
                <div className="job-actions-row" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {/* Open Original Video Link Button */}
                  <a
                    href={job.source_url || job.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary"
                    style={{ fontSize: '0.75rem', padding: '0.35rem 0.75rem', minHeight: '32px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                    title="Open original media source in new tab"
                  >
                    <ExternalLink size={13} />
                    <span>Source</span>
                  </a>

                  {isProcessing && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => handleCancel(job.job_id)}
                      style={{ fontSize: '0.75rem', padding: '0.35rem 0.75rem', minHeight: '32px' }}
                    >
                      <XCircle size={14} />
                      <span>Cancel</span>
                    </button>
                  )}

                  {job.status === 'completed' && job.file_available && (
                    <a
                      href={getDownloadFileUrl(job.job_id)}
                      download
                      className="btn-primary"
                      style={{ fontSize: '0.75rem', padding: '0.35rem 0.95rem', minHeight: '32px', textDecoration: 'none' }}
                    >
                      <Download size={14} />
                      <span>Save File</span>
                    </a>
                  )}

                  {job.status === 'failed' && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => handleRetry(job)}
                      style={{ fontSize: '0.75rem', padding: '0.35rem 0.75rem', minHeight: '32px' }}
                    >
                      <RotateCw size={14} />
                      <span>Retry</span>
                    </button>
                  )}

                  {isFinished && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => handleDismiss(job.job_id)}
                      title="Dismiss from list"
                      style={{ fontSize: '0.75rem', padding: '0.35rem 0.65rem', minHeight: '32px' }}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
