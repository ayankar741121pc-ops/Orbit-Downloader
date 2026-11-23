import asyncio
import datetime
import json
import os
import shutil
import uuid
import random
from pathlib import Path
from typing import Dict, Any, Optional, List, Set
from app.models.schemas import JobInfo, JobStatus, DownloadMode, DownloadRequest
from app.services.downloader import execute_download, DownloadCancelledException
from app.utils.security import sanitize_filename

BASE_DOWNLOAD_DIR = Path(__file__).resolve().parent.parent.parent / "downloads"
HISTORY_FILE = BASE_DOWNLOAD_DIR / "history.json"


class JobState:
    def __init__(self, job_id: str, req: DownloadRequest):
        self.job_id = job_id
        self.req = req
        self.source_url = req.source_url or req.url
        self.status = JobStatus.QUEUED
        self.progress = 0.0
        self.speed = None
        self.speed_raw = None
        self.eta = None
        self.eta_raw = None
        self.total_bytes = None
        self.downloaded_bytes = None
        self.title = None
        self.thumbnail = None
        self.filename = None
        self.file_path = None
        self.file_size = None
        self.error = None
        self.selected_resolution = None if req.mode == DownloadMode.AUDIO else req.selected_resolution
        self.selected_fps = None if req.mode == DownloadMode.AUDIO else (req.selected_fps or (req.video_options.target_fps if req.video_options else None))
        self.selected_codec = req.selected_codec
        self.output_format = req.output_format
        self.estimated_size = req.estimated_size
        self.estimated_size_str = req.estimated_size_str
        self.final_resolution = None
        self.final_fps = None
        self.final_codec = None
        self.final_container = None
        self.engine_used = None
        self.created_at = datetime.datetime.now(datetime.timezone.utc).isoformat()
        self.completed_at = None
        self.cancelled = False
        self.event_queues: Set[asyncio.Queue] = set()

    def to_job_info(self) -> JobInfo:
        file_avail = False
        if self.file_path and os.path.exists(self.file_path):
            file_avail = True

        def to_clean_int(val):
            if val is None:
                return None
            try:
                return int(round(float(val)))
            except Exception:
                return None

        return JobInfo(
            job_id=self.job_id,
            url=self.req.url,
            source_url=self.source_url,
            mode=self.req.mode,
            status=self.status,
            progress=self.progress,
            speed=self.speed,
            speed_raw=self.speed_raw,
            eta=self.eta,
            eta_raw=to_clean_int(self.eta_raw),
            total_bytes=to_clean_int(self.total_bytes),
            downloaded_bytes=to_clean_int(self.downloaded_bytes),
            title=self.title,
            thumbnail=self.thumbnail,
            filename=self.filename,
            file_size=to_clean_int(self.file_size),
            file_available=file_avail,
            error=self.error,
            selected_resolution=self.selected_resolution,
            selected_fps=self.selected_fps,
            selected_codec=self.selected_codec,
            output_format=self.output_format,
            estimated_size=to_clean_int(self.estimated_size),
            estimated_size_str=self.estimated_size_str,
            final_resolution=self.final_resolution,
            final_fps=self.final_fps,
            final_codec=self.final_codec,
            final_container=self.final_container,
            engine_used=self.engine_used,
            created_at=self.created_at,
            completed_at=self.completed_at,
        )


class JobManager:
    def __init__(self, max_concurrent: int = 3):
        self.jobs: Dict[str, JobState] = {}
        self.semaphore = asyncio.Semaphore(max_concurrent)
        self.work_base = BASE_DOWNLOAD_DIR
        self.work_base.mkdir(parents=True, exist_ok=True)
        self._reserved_filenames: Set[str] = set()
        self._load_history()

    def get_unique_filename(self, base_title: str, ext: str) -> str:
        safe_title = sanitize_filename(base_title)
        clean_ext = ext.lstrip(".")
        primary_name = f"{safe_title}.{clean_ext}"

        # Check if primary_name is already in use by any job or reserved
        is_taken = False
        if primary_name.lower() in (f.lower() for f in self._reserved_filenames):
            is_taken = True
        else:
            for state in self.jobs.values():
                if state.filename and state.filename.lower() == primary_name.lower():
                    is_taken = True
                    break

        if not is_taken:
            self._reserved_filenames.add(primary_name)
            return primary_name

        # If collision occurs, generate random 4-6 digit suffix
        while True:
            rand_suffix = random.randint(100000, 999999)
            candidate = f"{safe_title}_{rand_suffix}.{clean_ext}"
            cand_taken = candidate.lower() in (f.lower() for f in self._reserved_filenames)
            if not cand_taken:
                for state in self.jobs.values():
                    if state.filename and state.filename.lower() == candidate.lower():
                        cand_taken = True
                        break
            if not cand_taken:
                self._reserved_filenames.add(candidate)
                return candidate

    def _load_history(self):
        if HISTORY_FILE.exists():
            try:
                with open(HISTORY_FILE, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    for item in data:
                        job_id = item["job_id"]
                        mode = DownloadMode(item.get("mode", "video"))
                        req = DownloadRequest(
                            url=item.get("url", ""),
                            source_url=item.get("source_url") or item.get("url", ""),
                            mode=mode,
                            selected_resolution=item.get("selected_resolution"),
                            selected_fps=item.get("selected_fps"),
                            selected_codec=item.get("selected_codec"),
                            output_format=item.get("output_format"),
                            estimated_size=item.get("estimated_size"),
                            estimated_size_str=item.get("estimated_size_str"),
                        )
                        state = JobState(job_id, req)
                        state.source_url = item.get("source_url") or item.get("url", "")
                        state.status = JobStatus(item.get("status", "completed"))
                        state.progress = item.get("progress", 100.0)
                        state.title = item.get("title")
                        state.thumbnail = item.get("thumbnail")
                        state.filename = item.get("filename")
                        if state.filename:
                            self._reserved_filenames.add(state.filename)
                        state.file_size = item.get("file_size")
                        state.file_path = item.get("file_path")
                        state.error = item.get("error")
                        state.selected_resolution = None if mode == DownloadMode.AUDIO else item.get("selected_resolution")
                        state.selected_fps = None if mode == DownloadMode.AUDIO else item.get("selected_fps")
                        state.selected_codec = item.get("selected_codec")
                        state.output_format = item.get("output_format")
                        state.estimated_size = item.get("estimated_size")
                        state.estimated_size_str = item.get("estimated_size_str")
                        state.final_resolution = None if mode == DownloadMode.AUDIO else item.get("final_resolution")
                        state.final_fps = None if mode == DownloadMode.AUDIO else item.get("final_fps")
                        state.final_codec = item.get("final_codec")
                        state.final_container = item.get("final_container")
                        state.engine_used = item.get("engine_used")
                        state.created_at = item.get("created_at", "")
                        state.completed_at = item.get("completed_at")
                        self.jobs[job_id] = state
            except Exception as e:
                print(f"Error loading history: {e}")

    def _save_history(self):
        try:
            records = []
            for state in self.jobs.values():
                if state.status in (JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.CANCELLED):
                    records.append({
                        "job_id": state.job_id,
                        "url": state.req.url,
                        "source_url": state.source_url,
                        "mode": state.req.mode.value,
                        "status": state.status.value,
                        "progress": state.progress,
                        "title": state.title,
                        "thumbnail": state.thumbnail,
                        "filename": state.filename,
                        "file_size": state.file_size,
                        "file_path": state.file_path,
                        "error": state.error,
                        "selected_resolution": state.selected_resolution,
                        "selected_fps": state.selected_fps,
                        "selected_codec": state.selected_codec,
                        "output_format": state.output_format,
                        "estimated_size": state.estimated_size,
                        "estimated_size_str": state.estimated_size_str,
                        "final_resolution": state.final_resolution,
                        "final_fps": state.final_fps,
                        "final_codec": state.final_codec,
                        "final_container": state.final_container,
                        "engine_used": state.engine_used,
                        "created_at": state.created_at,
                        "completed_at": state.completed_at,
                    })
            records = records[-100:]
            with open(HISTORY_FILE, "w", encoding="utf-8") as f:
                json.dump(records, f, indent=2)
        except Exception as e:
            print(f"Error saving history: {e}")

    def create_job(self, req: DownloadRequest) -> str:
        job_id = str(uuid.uuid4())
        state = JobState(job_id, req)
        self.jobs[job_id] = state
        asyncio.create_task(self._process_job(job_id))
        return job_id

    def get_job(self, job_id: str) -> Optional[JobState]:
        return self.jobs.get(job_id)

    def cancel_job(self, job_id: str) -> bool:
        state = self.jobs.get(job_id)
        if not state:
            return False
        if state.status in (JobStatus.QUEUED, JobStatus.ANALYZING, JobStatus.DOWNLOADING, JobStatus.PROCESSING):
            state.cancelled = True
            state.status = JobStatus.CANCELLED
            self._broadcast(state)
            self._save_history()
            return True
        return False

    def delete_job(self, job_id: str) -> bool:
        state = self.jobs.pop(job_id, None)
        if state:
            if state.filename:
                self._reserved_filenames.discard(state.filename)
            job_dir = self.work_base / job_id
            if job_dir.exists():
                try:
                    shutil.rmtree(job_dir, ignore_errors=True)
                except Exception:
                    pass
            self._save_history()
            return True
        return False

    def clear_history(self):
        to_del = [jid for jid, s in self.jobs.items() if s.status in (JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.CANCELLED)]
        for jid in to_del:
            self.delete_job(jid)
        self._save_history()

    def get_history(self) -> List[JobInfo]:
        history = [
            s.to_job_info()
            for s in self.jobs.values()
            if s.status in (JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.CANCELLED)
        ]
        history.sort(key=lambda x: x.created_at, reverse=True)
        return history

    def get_active_jobs(self) -> List[JobInfo]:
        active = [
            s.to_job_info()
            for s in self.jobs.values()
            if s.status in (JobStatus.QUEUED, JobStatus.ANALYZING, JobStatus.DOWNLOADING, JobStatus.PROCESSING)
        ]
        active.sort(key=lambda x: x.created_at, reverse=True)
        return active

    def _broadcast(self, state: JobState):
        info_json = state.to_job_info().model_dump_json()
        dead_queues = []
        for q in state.event_queues:
            try:
                q.put_nowait(info_json)
            except Exception:
                dead_queues.append(q)
        for dq in dead_queues:
            state.event_queues.discard(dq)

    async def _process_job(self, job_id: str):
        state = self.jobs.get(job_id)
        if not state:
            return

        async with self.semaphore:
            if state.cancelled:
                return

            work_dir = self.work_base / job_id
            loop = asyncio.get_running_loop()

            def progress_callback(update: Dict[str, Any]):
                if state.cancelled:
                    return
                st = update.get("status")
                if st == "analyzing":
                    state.status = JobStatus.ANALYZING
                elif st == "downloading":
                    state.status = JobStatus.DOWNLOADING
                elif st == "processing":
                    state.status = JobStatus.PROCESSING

                if "progress" in update:
                    state.progress = update["progress"]
                if "speed" in update:
                    state.speed = update["speed"]
                if "speed_raw" in update:
                    state.speed_raw = update["speed_raw"]
                if "eta" in update:
                    state.eta = update["eta"]
                if "eta_raw" in update:
                    state.eta_raw = update["eta_raw"]
                if "total_bytes" in update:
                    state.total_bytes = update["total_bytes"]
                if "downloaded_bytes" in update:
                    state.downloaded_bytes = update["downloaded_bytes"]
                if "filename" in update:
                    state.filename = update["filename"]

                self._broadcast(state)

            def cancel_check() -> bool:
                return state.cancelled

            try:
                state.status = JobStatus.ANALYZING
                self._broadcast(state)

                result = await loop.run_in_executor(
                    None,
                    execute_download,
                    job_id,
                    state.req,
                    work_dir,
                    progress_callback,
                    cancel_check,
                    self.get_unique_filename,
                )

                state.status = JobStatus.COMPLETED
                state.progress = 100.0
                state.title = result.get("title")
                state.filename = result.get("filename")
                state.file_path = result.get("file_path")
                state.file_size = result.get("file_size")
                state.thumbnail = result.get("thumbnail")
                state.final_resolution = result.get("final_resolution")
                state.final_fps = result.get("final_fps")
                state.final_codec = result.get("final_codec")
                state.final_container = result.get("final_container")
                state.engine_used = result.get("engine_used")
                state.completed_at = datetime.datetime.now(datetime.timezone.utc).isoformat()
                self._broadcast(state)
                self._save_history()

            except DownloadCancelledException:
                state.status = JobStatus.CANCELLED
                self._broadcast(state)
                self._save_history()
            except Exception as e:
                state.status = JobStatus.FAILED
                state.error = str(e)
                state.completed_at = datetime.datetime.now(datetime.timezone.utc).isoformat()
                self._broadcast(state)
                self._save_history()


job_manager = JobManager(max_concurrent=3)
