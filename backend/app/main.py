import asyncio
import os
import time
import shutil
from pathlib import Path
from contextlib import asynccontextmanager
import static_ffmpeg
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.routes import router

# Ensure FFmpeg binaries are available in PATH
try:
    static_ffmpeg.add_paths()
except Exception as e:
    print(f"static_ffmpeg initialization notice: {e}")

DOWNLOADS_DIR = Path(__file__).resolve().parent.parent / "downloads"


async def periodic_cleanup_task():
    """
    Periodically clean up temporary download folders older than 2 hours to prevent disk exhaustion.
    """
    while True:
        try:
            await asyncio.sleep(1800)  # Every 30 minutes
            now = time.time()
            if DOWNLOADS_DIR.exists():
                for item in DOWNLOADS_DIR.iterdir():
                    if item.is_dir() and item.name not in ("history.json", "templates.json"):
                        mtime = item.stat().st_mtime
                        # If directory older than 2 hours (7200 seconds)
                        if now - mtime > 7200:
                            try:
                                shutil.rmtree(item, ignore_errors=True)
                            except Exception:
                                pass
        except asyncio.CancelledError:
            break
        except Exception as e:
            print(f"Cleanup error: {e}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    cleanup_task = asyncio.create_task(periodic_cleanup_task())
    yield
    cleanup_task.cancel()
    try:
        await cleanup_task
    except asyncio.CancelledError:
        pass


app = FastAPI(
    title="DUSK // DL Media Engine",
    description="Minimalist space-themed media extraction & download API powered by DUSKSTREAM v1.0, yt-dlp, and FFmpeg.",
    version="1.0.0",
    lifespan=lifespan,
)

# Enable CORS for local Vite dev and web clients
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix="/api")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=True)
