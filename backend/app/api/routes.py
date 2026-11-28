import asyncio
import os
import shutil
from pathlib import Path
from typing import List, Optional
import static_ffmpeg
import yt_dlp
from fastapi import APIRouter, HTTPException, BackgroundTasks, Query
from fastapi.responses import FileResponse, StreamingResponse
from sse_starlette.sse import EventSourceResponse

from app.models.schemas import (
    ExtractRequest,
    MediaMetadata,
    DownloadRequest,
    JobInfo,
    CustomTemplate,
)
from app.utils.security import validate_url_security
from app.services.extractor import extract_info
from app.services.job_manager import job_manager
from app.services.template_manager import template_manager
from app.services.voiddl_client import voiddl_client

router = APIRouter()


@router.get("/health")
def health_check():
    ffmpeg_path = shutil.which("ffmpeg")
    return {
        "status": "ok",
        "service": "DUSKSTREAM v1.0",
        "version": "1.0.0",
        "ffmpeg_available": bool(ffmpeg_path),
        "ffmpeg_path": ffmpeg_path,
        "ytdlp_version": yt_dlp.version.__version__,
        "voiddl_configured": voiddl_client.is_configured(),
    }


@router.post("/extract", response_model=MediaMetadata)
async def extract_media(req: ExtractRequest):
    is_safe, error_msg = validate_url_security(req.url)
    if not is_safe:
        raise HTTPException(status_code=400, detail=error_msg)

    loop = asyncio.get_running_loop()
    try:
        metadata = await loop.run_in_executor(
            None, extract_info, req.url, req.playlist_items
        )
        return metadata
    except yt_dlp.utils.DownloadError as e:
        err = str(e)
        if "Unsupported URL" in err:
            raise HTTPException(status_code=400, detail="This website or URL format is not supported.")
        elif "Private video" in err:
            raise HTTPException(status_code=403, detail="This media is marked private by the owner.")
        elif "429" in err or "Too Many Requests" in err:
            raise HTTPException(
                status_code=429,
                detail="Platform rate-limited this server IP (HTTP 429). Wait a moment, use local mode, or configure YTDLP_COOKIES in Railway.",
            )
        elif "bot" in err.lower():
            raise HTTPException(status_code=403, detail="Platform bot challenge encountered. Please retry or pass browser cookies.")
        elif "Sign in" in err:
            raise HTTPException(status_code=403, detail="This media is age-restricted or requires account authentication.")
        elif "Video unavailable" in err or "not found" in err.lower():
            raise HTTPException(status_code=404, detail="The requested media is unavailable or was removed.")
        raise HTTPException(status_code=400, detail=f"Extraction failed: {err}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to inspect media: {str(e)}")


@router.post("/download")
async def start_download(req: DownloadRequest):
    is_safe, error_msg = validate_url_security(req.url)
    if not is_safe:
        raise HTTPException(status_code=400, detail=error_msg)

    job_id = job_manager.create_job(req)
    return {"job_id": job_id, "status": "queued"}


@router.get("/jobs/active", response_model=List[JobInfo])
def get_active_jobs():
    return job_manager.get_active_jobs()


@router.get("/jobs/{job_id}", response_model=JobInfo)
def get_job(job_id: str):
    state = job_manager.get_job(job_id)
    if not state:
        raise HTTPException(status_code=404, detail="Job not found.")
    return state.to_job_info()


@router.get("/jobs/{job_id}/events")
async def job_events(job_id: str):
    state = job_manager.get_job(job_id)
    if not state:
        raise HTTPException(status_code=404, detail="Job not found.")

    queue: asyncio.Queue = asyncio.Queue()
    state.event_queues.add(queue)

    # Initial state push
    await queue.put(state.to_job_info().model_dump_json())

    async def event_generator():
        try:
            while True:
                # Wait for next update or timeout ping every 15s to keep connection alive
                try:
                    data = await asyncio.wait_for(queue.get(), timeout=15.0)
                    yield {"event": "update", "data": data}
                except asyncio.TimeoutError:
                    yield {"event": "ping", "data": "{}"}
        except asyncio.CancelledError:
            pass
        finally:
            state.event_queues.discard(queue)

    return EventSourceResponse(event_generator())


@router.get("/jobs/{job_id}/file")
def get_job_file(job_id: str):
    state = job_manager.get_job(job_id)
    if not state:
        raise HTTPException(status_code=404, detail="Job record not found.")

    if not state.file_path or not os.path.exists(state.file_path):
        raise HTTPException(
            status_code=410,
            detail="The download file is no longer available on the server (expired or deleted)."
        )

    filename = state.filename or os.path.basename(state.file_path)
    return FileResponse(
        path=state.file_path,
        filename=filename,
        media_type="application/octet-stream",
    )


@router.delete("/jobs/{job_id}")
def cancel_or_delete_job(job_id: str):
    state = job_manager.get_job(job_id)
    if not state:
        raise HTTPException(status_code=404, detail="Job not found.")

    if state.status.value in ("queued", "analyzing", "downloading", "processing"):
        cancelled = job_manager.cancel_job(job_id)
        return {"status": "cancelled", "job_id": job_id}
    else:
        job_manager.delete_job(job_id)
        return {"status": "deleted", "job_id": job_id}


@router.get("/history", response_model=List[JobInfo])
def get_download_history():
    return job_manager.get_history()


@router.delete("/history/{job_id}")
def remove_history_item(job_id: str):
    success = job_manager.delete_job(job_id)
    if not success:
        raise HTTPException(status_code=404, detail="Record not found.")
    return {"status": "deleted", "job_id": job_id}


@router.delete("/history")
def clear_all_history():
    job_manager.clear_history()
    return {"status": "history_cleared"}


@router.get("/templates", response_model=List[CustomTemplate])
def get_templates():
    return template_manager.get_all()


@router.post("/templates", response_model=CustomTemplate)
def create_template(tpl: CustomTemplate):
    new_tpl = template_manager.create(
        name=tpl.name,
        description=tpl.description,
        mode=tpl.mode,
        options=tpl.options,
    )
    return new_tpl


@router.delete("/templates/{template_id}")
def delete_template(template_id: str):
    success = template_manager.delete(template_id)
    if not success:
        raise HTTPException(status_code=404, detail="Template not found.")
    return {"status": "deleted", "template_id": template_id}
