import json
import uuid
import datetime
from pathlib import Path
from typing import List, Optional, Dict, Any
from app.models.schemas import CustomTemplate, DownloadMode

TEMPLATES_FILE = Path(__file__).resolve().parent.parent.parent / "downloads" / "templates.json"

DEFAULT_TEMPLATES = [
    {
        "id": "tpl-balanced-mp4",
        "name": "Standard MP4 (1080p)",
        "description": "Standard high compatibility 1080p MP4 with AAC audio.",
        "mode": "video",
        "options": {
            "quality_preset": "normal",
            "codec_preference": "auto",
            "container": "mp4",
            "embed_metadata": True,
            "preserve_chapters": True
        },
        "created_at": datetime.datetime.now(datetime.timezone.utc).isoformat()
    },
    {
        "id": "tpl-max-quality",
        "name": "Maximum Archival (Best)",
        "description": "Pulls the highest available resolution stream with best available audio and chapters.",
        "mode": "video",
        "options": {
            "quality_preset": "best",
            "codec_preference": "auto",
            "container": "mkv",
            "embed_metadata": True,
            "preserve_chapters": True,
            "embed_subtitles": True
        },
        "created_at": datetime.datetime.now(datetime.timezone.utc).isoformat()
    },
    {
        "id": "tpl-audio-320k",
        "name": "High Fidelity Audio (MP3 320k)",
        "description": "Extracts audio, converts to 320 kbps MP3 with embedded artwork and metadata.",
        "mode": "audio",
        "options": {
            "format": "mp3",
            "quality": "320",
            "convert_to": "mp3",
            "embed_thumbnail": True,
            "embed_metadata": True
        },
        "created_at": datetime.datetime.now(datetime.timezone.utc).isoformat()
    },
    {
        "id": "tpl-audio-opus",
        "name": "Original OPUS Audio",
        "description": "Retains original OPUS stream without re-encoding, embedding tags and cover art.",
        "mode": "audio",
        "options": {
            "format": "opus",
            "quality": "best",
            "convert_to": "no_conversion",
            "embed_thumbnail": True,
            "embed_metadata": True
        },
        "created_at": datetime.datetime.now(datetime.timezone.utc).isoformat()
    },
    {
        "id": "tpl-thumbnail-hd",
        "name": "Original HD Thumbnail",
        "description": "Extracts the maximum resolution original thumbnail as PNG.",
        "mode": "thumbnail",
        "options": {
            "quality": "best",
            "format": "png"
        },
        "created_at": datetime.datetime.now(datetime.timezone.utc).isoformat()
    }
]


class TemplateManager:
    def __init__(self):
        self.file_path = TEMPLATES_FILE
        self.file_path.parent.mkdir(parents=True, exist_ok=True)
        self.templates: Dict[str, CustomTemplate] = {}
        self._load()

    def _load(self):
        if self.file_path.exists():
            try:
                with open(self.file_path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    for item in data:
                        tpl = CustomTemplate(**item)
                        self.templates[tpl.id] = tpl
            except Exception as e:
                print(f"Error reading templates: {e}")

        # If empty, initialize defaults
        if not self.templates:
            for d in DEFAULT_TEMPLATES:
                tpl = CustomTemplate(**d)
                self.templates[tpl.id] = tpl
            self._save()

    def _save(self):
        try:
            data = [t.model_dump() for t in self.templates.values()]
            with open(self.file_path, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
        except Exception as e:
            print(f"Error saving templates: {e}")

    def get_all(self) -> List[CustomTemplate]:
        return list(self.templates.values())

    def get(self, template_id: str) -> Optional[CustomTemplate]:
        return self.templates.get(template_id)

    def create(self, name: str, description: Optional[str], mode: DownloadMode, options: Dict[str, Any]) -> CustomTemplate:
        tpl_id = f"tpl-{uuid.uuid4().hex[:8]}"
        tpl = CustomTemplate(
            id=tpl_id,
            name=name,
            description=description,
            mode=mode,
            options=options,
            created_at=datetime.datetime.now(datetime.timezone.utc).isoformat()
        )
        self.templates[tpl_id] = tpl
        self._save()
        return tpl

    def delete(self, template_id: str) -> bool:
        if template_id in self.templates:
            del self.templates[template_id]
            self._save()
            return True
        return False


template_manager = TemplateManager()
