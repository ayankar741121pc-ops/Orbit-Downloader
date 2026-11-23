# DUSK // DL — Minimalist Deep-Space Media Engine

> Premium, high-performance media downloader inspired by Seal (Android) and powered by DUSKSTREAM v1.0, `yt-dlp`, `FastAPI`, `FFmpeg`, `React`, and `Vite`.

DUSK // DL is built for users who value functional clarity, technical transparency, and a distraction-free outer-space aesthetic. Powered by the DUSKSTREAM v1.0 media extraction and processing layer, it brings the deep formatting capabilities of Seal to the modern web without purple neon glows, heavy particle bloat, or simulated 3D gadgets.

---

## ✦ Visual Design Language

- **Deep Space Canvas**: True `#000000` pitch-black background with subtle, scattered white and silver stars of varied diameters (0.9px – 2px) and gentle opacity layers (0.18 – 0.75).
- **Zero Decorative Noise**: Strictly eliminates purple/blue/neon gradients, glowing neon borders, cartoon planets, and unnecessary particle scripts.
- **Card Isolation**: Starfield textures reside strictly on the global page canvas. Interactive panels, thumbnails, and preview cards sit on solid dark charcoal (`#0b0b0e`) with thin borders (`#1e1e24`) for optimal contrast and battery efficiency on mobile OLED/AMOLED screens.
- **Monochrome Hierarchy**: High-contrast white typography (`#ffffff`), secondary grey subtitles (`#8e8e98`), monochrome Lucide icons, and solid white primary accent controls.

---

## ✦ Core Features & Architecture

### 1. Three Dedicated Download Modes
Rather than combining different media targets into one confusing panel, DUSK // DL provides three independent modes:

#### 🎥 Video Mode
- **Quality Presets**: Best Available, Highest, 2160p (4K UHD), 1440p (2K QHD), 1080p (Full HD), 720p (HD), 480p, 360p, Normal (Balanced 1080p MP4), and Lowest.
- **Source Inspection**: Real-time validation against source streams. If a requested resolution does not exist in the source, the user is notified with the closest genuine resolution (no fake upscaling).
- **Codec Filtering**: Choose between H.264/AVC, H.265/HEVC, VP9, and AV1. The backend inspects actual video streams and falls back cleanly without crashing or silently altering formats.
- **Container Options**: MP4, MKV, WebM, or source auto.
- **Post-Processing**: Subtitle embedding, subtitle language filtering, chapter marker preservation, metadata tagging, and SponsorBlock segment removal.

#### 🎵 Audio Mode
- **Format Options**: MP3, M4A/AAC, OPUS, WAV (PCM), or untouched native stream extraction.
- **Bitrate Presets**: 320 Kbps, 256 Kbps, 192 Kbps, 128 Kbps, 96 Kbps, 64 Kbps, or Best Available.
- **Metadata & Artwork**: Embeds video thumbnail as cover artwork and writes rich ID3/MP4 metadata tags using Mutagen and FFmpeg.
- **Acoustic Transparency**: Clear explanation that converting low-bitrate streams to high-bitrate containers maintains conversion transparency without falsely claiming audio frequency upscaling.

#### 🖼️ Thumbnail Mode
- **Independent Direct Extraction**: Retrieve the original high-resolution thumbnail artwork directly from CDN streams without having to download or process video files.
- **Format Conversion**: Download as Original, JPG/JPEG, PNG, or WebP powered by Pillow.
- **Direct Dimensions**: Displays exact pixel dimensions (e.g. 1920x1080) and direct external link to source artwork.

---

### 2. Download Manager & Queue
- **Real-Time Tracking**: Powered by Server-Sent Events (SSE) and reactive state. Streams actual downloaded bytes, total bytes, progress percentage, download speed (e.g., `11.0 MB/s`), and ETA.
- **Reliable Status Lifecycle**: `Queued` → `Analyzing` → `Downloading` → `Processing` (FFmpeg) → `Completed` / `Failed` / `Cancelled`.
- **Working Controls**: Instant cancellation of active tasks, one-click file download, retry for failed jobs, and removal from history.

### 3. Persistent History
- Tracks completed, failed, and cancelled extractions across sessions.
- Real-time disk verification: Displays whether the file is still cached on the server or has expired, avoiding broken download links.
- Single-entry removal and complete history wipe.

### 4. Advanced Settings & Seal-Inspired Templates
- Structured, validated JSON presets (e.g., "High Fidelity Audio (MP3 320k)", "Standard MP4 (1080p)", "Original OPUS Audio").
- Network fragment concurrency tuning (1 to 8 concurrent fragment connections).
- Engine task concurrency limits (via backend asyncio semaphores).
- Automatic server cleanup of temporary files older than 2 hours.

---

## ✦ Security & Protection

- **SSRF Immunity**: Custom IP resolution filter blocks loopback (`127.0.0.0/8`, `::1`), link-local (`169.254.0.0/16`), private networks (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), and cloud provider metadata IPs.
- **Path Traversal Protection**: Comprehensive sanitization on all output filenames and strict job folder isolation.
- **No Arbitrary Shell Execution**: All yt-dlp operations run through the structured Python API; no unsanitized shell concatenation.
- **Automated Storage Management**: Temporary folders are automatically cleaned after 2 hours to prevent disk exhaustion.

---

## ✦ Project Structure

```
orbit-downloader/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── routes.py             # FastAPI REST & SSE endpoints
│   │   ├── models/
│   │   │   └── schemas.py            # Pydantic data schemas
│   │   ├── services/
│   │   │   ├── extractor.py          # yt-dlp metadata extraction
│   │   │   ├── downloader.py         # yt-dlp download & FFmpeg processing
│   │   │   ├── job_manager.py        # Async job queue & history
│   │   │   └── template_manager.py   # Seal-inspired structured templates
│   │   ├── utils/
│   │   │   └── security.py           # SSRF & filename sanitization
│   │   └── main.py                   # FastAPI application & lifespan
│   ├── downloads/                    # Temporary job directories
│   ├── requirements.txt              # Python dependencies
│   ├── Dockerfile                    # Production backend container
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Starfield.tsx         # Minimalist static/twinkle star background
│   │   │   ├── Navbar.tsx            # Sticky monochrome navigation
│   │   │   ├── MediaExtractor.tsx    # URL analyzer & mode orchestrator
│   │   │   ├── VideoOptionsPanel.tsx # Video quality, codec & container options
│   │   │   ├── AudioOptionsPanel.tsx # Audio format, bitrate & tags options
│   │   │   ├── ThumbnailOptionsPanel.tsx # Independent thumbnail download
│   │   │   ├── DownloadsView.tsx     # Real-time SSE download manager
│   │   │   ├── HistoryView.tsx       # Download history & file availability
│   │   │   ├── SettingsView.tsx      # System health & preferences
│   │   │   └── AdvancedSettingsModal.tsx # Preset template manager
│   │   ├── services/
│   │   │   └── api.ts                # API client & SSE consumer
│   │   ├── types.ts                  # TypeScript models
│   │   ├── index.css                 # Zero-bloat CSS variable design system
│   │   ├── App.tsx                   # Main application layout
│   │   └── main.tsx
│   ├── package.json
│   ├── vite.config.ts
│   └── vercel.json                   # Vercel deployment rewrite rules
└── README.md
```

---

## ✦ Getting Started Locally

### Prerequisites
- Node.js 18+ & npm
- Python 3.10+
- FFmpeg (automatically bundled via `static-ffmpeg` if not present in system PATH)

### 1. Run the Backend
```bash
cd backend
python -m venv venv
# On Windows:
.\venv\Scripts\activate
# On Linux/macOS:
source venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
The backend API and Swagger docs will be accessible at: `http://127.0.0.1:8000/docs`

### 2. Run the Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## ✦ Production Deployment

### Frontend (Vercel)
1. Push the `/frontend` directory to GitHub/GitLab.
2. Import the project into Vercel.
3. In `vercel.json`, set the `destination` rewrite rule to your live backend domain:
   ```json
   {
     "source": "/api/(.*)",
     "destination": "https://api.yourdomain.com/api/$1"
   }
   ```
4. Deploy!

### Backend (Docker / VPS / Railway / Render / Fly.io)
Build and run the container:
```bash
cd backend
docker build -t void-dl-backend .
docker run -d -p 8000:8000 --name void-dl void-dl-backend
```

---

## ✦ License & Attributions
- Built with original architecture and branding.
- Functionally inspired by [Seal](https://github.com/JunkFood02/Seal) by JunkFood02.
- Powered by [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [FFmpeg](https://ffmpeg.org).
