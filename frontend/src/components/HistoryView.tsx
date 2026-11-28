import React, { useEffect, useState } from 'react';
import { JobInfo } from '../types';
import {
  getHistory,
  deleteHistoryItem,
  clearAllHistory,
  getDownloadFileUrl,
} from '../services/api';
import {
  History,
  Trash2,
  Download,
  Video,
  Music,
  Image as ImageIcon,
  ExternalLink,
  Sliders,
} from 'lucide-react';

interface HistoryViewProps {
  onRedownloadWithSettings?: (url: string) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({ onRedownloadWithSettings }) => {
  const [historyItems, setHistoryItems] = useState<JobInfo[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchHistory = async () => {
    try {
      setLoading(true);
      const data = await getHistory();
      setHistoryItems(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const handleDelete = async (jobId: string) => {
    try {
      await deleteHistoryItem(jobId);
      setHistoryItems((prev) => prev.filter((item) => item.job_id !== jobId));
    } catch (e) {
      console.error(e);
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm('Are you sure you want to clear all download history records?')) return;
    try {
      await clearAllHistory();
      setHistoryItems([]);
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

  const formatDate = (isoString?: string) => {
    if (!isoString) return '';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 600 }}>Download History</h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Record of completed and past media extractions.
          </p>
        </div>

        {historyItems.length > 0 && (
          <button
            type="button"
            className="btn-secondary"
            onClick={handleClearAll}
            style={{ fontSize: '0.78rem' }}
          >
            <Trash2 size={14} />
            <span>Clear History</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="card">
          <div className="card-inner" style={{ textAlign: 'center', padding: '3rem' }}>
            <div className="spinner" style={{ margin: '0 auto 0.75rem' }} />
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Loading history records...</p>
          </div>
        </div>
      ) : historyItems.length === 0 ? (
        <div className="card">
          <div className="card-inner" style={{ textAlign: 'center', padding: '3.5rem 1.5rem' }}>
            <History size={32} style={{ color: 'var(--text-tertiary)', marginBottom: '0.75rem' }} />
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>History is clear.</p>
            <p style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem', marginTop: '0.25rem' }}>
              Past downloads will be preserved here across sessions.
            </p>
          </div>
        </div>
      ) : (
        <div className="jobs-list">
          {historyItems.map((item) => (
            <div key={item.job_id} className="job-card">
              <div className="job-header">
                {item.thumbnail ? (
                  <img src={item.thumbnail} alt={item.title || 'media'} className="job-thumb" />
                ) : (
                  <div
                    className="job-thumb"
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#666' }}
                  >
                    {item.mode === 'video' ? <Video size={14} /> : item.mode === 'audio' ? <Music size={14} /> : <ImageIcon size={14} />}
                  </div>
                )}

                <div className="job-info-col">
                  <h3 className="job-title" title={item.title || item.url}>
                    {item.title || item.filename || item.url}
                  </h3>

                  <div className="job-meta-row" style={{ flexWrap: 'wrap', gap: '0.45rem', marginTop: '0.35rem' }}>
                    <span className="meta-chip">
                      {item.mode.toUpperCase()}
                    </span>

                    {/* Resolution Tag - Video Only */}
                    {item.mode === 'video' && (item.final_resolution || item.selected_resolution) && (
                      <span className="meta-chip" title="Resolution">
                        {item.final_resolution || item.selected_resolution}
                      </span>
                    )}

                    {/* FPS Tag - Video Only (Never on Audio) */}
                    {item.mode === 'video' && (item.final_fps || item.selected_fps) && (
                      <span className="meta-chip" title="Frames Per Second">
                        {item.final_fps || item.selected_fps} FPS
                      </span>
                    )}

                    {/* Codec Tag */}
                    {(item.final_codec || item.selected_codec) && (
                      <span className="meta-chip" title="Codec">
                        {(item.final_codec || item.selected_codec)?.toUpperCase()}
                      </span>
                    )}

                    {/* Container Tag */}
                    {(item.final_container || item.output_format) && (
                      <span className="meta-chip" title="Container">
                        {(item.final_container || item.output_format)?.toUpperCase()}
                      </span>
                    )}

                    {/* Engine Used */}
                    {item.engine_used && (
                      <span className="meta-chip" title="Download Engine" style={{ color: '#ffffff', borderColor: '#3f3f46' }}>
                        {item.engine_used}
                      </span>
                    )}

                    {/* Size: Clearly distinguish Actual vs Estimated */}
                    {item.file_size ? (
                      <span className="pill-status pill-active" style={{ fontSize: '0.68rem', fontWeight: 600 }}>
                        Actual: {formatFileSize(item.file_size)}
                      </span>
                    ) : item.estimated_size_str ? (
                      <span className="pill-status pill-muted" style={{ fontSize: '0.68rem' }}>
                        Est: {item.estimated_size_str}
                      </span>
                    ) : null}

                    <span>{formatDate(item.created_at)}</span>

                    {/* File Availability Status */}
                    {item.status === 'completed' && (
                      item.file_available ? (
                        <span className="pill-status pill-active" style={{ fontSize: '0.65rem' }}>
                          Available on Server
                        </span>
                      ) : (
                        <span className="pill-status pill-muted" style={{ fontSize: '0.65rem' }}>
                          Expired / Cleaned
                        </span>
                      )
                    )}

                    {item.status === 'failed' && (
                      <span className="job-status-badge status-failed" style={{ fontSize: '0.65rem' }}>
                        Failed
                      </span>
                    )}

                    {item.status === 'cancelled' && (
                      <span className="job-status-badge status-cancelled" style={{ fontSize: '0.65rem' }}>
                        Cancelled
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="job-actions-row" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                {/* Open Original Video Link Button */}
                <a
                  href={item.source_url || item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary"
                  style={{ fontSize: '0.75rem', padding: '0.35rem 0.75rem', minHeight: '32px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                  title="Open original media source in new tab"
                >
                  <ExternalLink size={13} />
                  <span>Source</span>
                </a>

                {/* Re-download with other settings Button */}
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => onRedownloadWithSettings?.(item.source_url || item.url)}
                  style={{
                    fontSize: '0.75rem',
                    padding: '0.35rem 0.75rem',
                    minHeight: '32px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                  }}
                  title="Open on Home page and re-download with different settings"
                >
                  <Sliders size={13} />
                  <span>
                    Redownload<span className="desktop-text-addon"> with other settings</span>
                  </span>
                </button>

                {item.status === 'completed' && item.file_available && (
                  <a
                    href={getDownloadFileUrl(item.job_id)}
                    download
                    className="btn-primary"
                    style={{ fontSize: '0.75rem', padding: '0.35rem 0.95rem', minHeight: '32px', textDecoration: 'none' }}
                  >
                    <Download size={14} />
                    <span>Download File</span>
                  </a>
                )}

                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => handleDelete(item.job_id)}
                  title="Delete record"
                  style={{ fontSize: '0.75rem', padding: '0.35rem 0.65rem', minHeight: '32px' }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
