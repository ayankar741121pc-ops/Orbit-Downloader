import {
  MediaMetadata,
  DownloadRequest,
  JobInfo,
  CustomTemplate,
} from '../types';

const API_BASE = '/api';

export async function getHealth(): Promise<any> {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) throw new Error('Backend offline');
  return res.json();
}

export async function extractMedia(url: string, playlist_items?: string): Promise<MediaMetadata> {
  const res = await fetch(`${API_BASE}/extract`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, playlist_items }),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({ detail: 'Extraction failed' }));
    throw new Error(errorData.detail || 'Failed to extract media information.');
  }

  return res.json();
}

export async function startDownload(req: DownloadRequest): Promise<{ job_id: string; status: string }> {
  const res = await fetch(`${API_BASE}/download`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({ detail: 'Download request rejected' }));
    throw new Error(errorData.detail || 'Failed to queue download.');
  }

  return res.json();
}

export async function getActiveJobs(): Promise<JobInfo[]> {
  const res = await fetch(`${API_BASE}/jobs/active`);
  if (!res.ok) throw new Error('Failed to retrieve active jobs');
  return res.json();
}

export async function getJob(jobId: string): Promise<JobInfo> {
  const res = await fetch(`${API_BASE}/jobs/${jobId}`);
  if (!res.ok) throw new Error('Job not found');
  return res.json();
}

export function subscribeJobEvents(
  jobId: string,
  onUpdate: (job: JobInfo) => void,
  onError?: () => void
): () => void {
  const eventSource = new EventSource(`${API_BASE}/jobs/${jobId}/events`);

  eventSource.addEventListener('update', (event: MessageEvent) => {
    try {
      const data = JSON.parse(event.data);
      onUpdate(data);
    } catch (e) {
      console.error('SSE JSON error', e);
    }
  });

  eventSource.onerror = () => {
    if (onError) onError();
  };

  return () => {
    eventSource.close();
  };
}

export function getDownloadFileUrl(jobId: string): string {
  return `${API_BASE}/jobs/${jobId}/file`;
}

export async function cancelOrDeleteJob(jobId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/jobs/${jobId}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to cancel or delete job');
}

export async function getHistory(): Promise<JobInfo[]> {
  const res = await fetch(`${API_BASE}/history`);
  if (!res.ok) throw new Error('Failed to load history');
  return res.json();
}

export async function deleteHistoryItem(jobId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/history/${jobId}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to remove history record');
}

export async function clearAllHistory(): Promise<void> {
  const res = await fetch(`${API_BASE}/history`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to clear history');
}

export async function getTemplates(): Promise<CustomTemplate[]> {
  const res = await fetch(`${API_BASE}/templates`);
  if (!res.ok) throw new Error('Failed to load templates');
  return res.json();
}

export async function createTemplate(tpl: Partial<CustomTemplate>): Promise<CustomTemplate> {
  const res = await fetch(`${API_BASE}/templates`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(tpl),
  });
  if (!res.ok) throw new Error('Failed to create template');
  return res.json();
}

export async function deleteTemplate(templateId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/templates/${templateId}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete template');
}
