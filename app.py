import io
import os
import re
import time
import wave
from functools import lru_cache

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(BASE_DIR, ".env"))  # GEMINI_API_KEY / OPENAI_API_KEY

app = FastAPI()

# PoC only: lets the frontend run from a different origin/port if you want
# to open frontend/index.html separately. Lock this down in a real app.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Seconds"],  # /speak reports its timing in this header
)


# Development convenience: make the browser re-check every file with the
# server before using a cached copy. Without this, a changed script.js could
# be ignored by the browser for a while (it kept sending requests without the
# new "target" field). Revalidation is cheap: unchanged files answer 304.
@app.middleware("http")
async def no_cache(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-cache"
    return response

OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
# gemini-2.5-flash is no longer offered to new API keys. "-lite" is fast (~2s);
# set GEMINI_MODEL=gemini-3.5-flash in .env for the larger model (~4-5s).
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

# Voice output: each provider's own text-to-speech model and voice.
OPENAI_TTS_MODEL = os.getenv("OPENAI_TTS_MODEL", "gpt-4o-mini-tts")
OPENAI_TTS_VOICE = os.getenv("OPENAI_TTS_VOICE", "alloy")
GEMINI_TTS_MODEL = os.getenv("GEMINI_TTS_MODEL", "gemini-2.5-flash-preview-tts")
GEMINI_TTS_VOICE = os.getenv("GEMINI_TTS_VOICE", "Kore")


# API clients are created once per process and reused (saves a TLS handshake
# on every call). Each reads its key from the environment (.env).
@lru_cache(maxsize=None)
def openai_client():
    from openai import OpenAI

    return OpenAI()


@lru_cache(maxsize=None)
def gemini_client(api_version: str | None = None):
    from google import genai
    from google.genai import types

    # The SDK's default retry policy can hang a request for minutes when Google
    # is slow; cap it so the user sees an error instead of a spinner.
    return genai.Client(
        http_options=types.HttpOptions(
            api_version=api_version,
            timeout=25_000,
            retry_options=types.HttpRetryOptions(attempts=2),
        )
    )

# The translation logic lives entirely in this prompt. Two languages, so the
# direction follows from the input: English in, Qatari Arabic out, and back.
SYSTEM_PROMPT = (
    "You are a translation engine for a chat app used by English and Qatari Arabic "
    "speakers. Translate the user's text; never answer it, reply to it or add to it. "
    "If the text is English, translate it into Qatari Arabic: the Gulf (Khaleeji) "
    "dialect spoken in Qatar, in Arabic script, the way Qataris write in a chat (for "
    "example شلونك, وين, الحين, وايد); do not use Modern Standard Arabic unless the "
    "input is clearly formal. If the text is Arabic in any form (Arabic script, or "
    "Arabizi written with Latin letters and digits such as 3 and 7), translate it into "
    "natural, everyday English, not into Arabic script. Keep names, numbers and tone. "
    "Return ONLY the translation, nothing else."
)


def translate_openai(text: str) -> str:
    resp = openai_client().chat.completions.create(
        model=OPENAI_MODEL,
        temperature=0,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": text},
        ],
    )
    return resp.choices[0].message.content.strip()


def translate_gemini(text: str) -> str:
    from google.genai import types

    resp = gemini_client().models.generate_content(
        model=GEMINI_MODEL,
        contents=text,
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT, temperature=0
        ),
    )
    return resp.text.strip()


PROVIDERS = {"openai": translate_openai, "gemini": translate_gemini}


class TranslateRequest(BaseModel):
    text: str
    provider: str = "openai"


@app.post("/translate")
def translate(req: TranslateRequest):
    if req.provider not in PROVIDERS:
        raise HTTPException(400, "Unknown provider")
    if not req.text.strip():
        raise HTTPException(400, "Empty text")
    start = time.time()
    try:
        result = PROVIDERS[req.provider](req.text)
    except Exception as e:  # PoC: just surface the error
        raise HTTPException(500, f"{req.provider} failed: {e}")
    return {
        "translation": result,
        "provider": req.provider,
        "seconds": round(time.time() - start, 2),
    }


# ---------------------------------------------------------------------------
# Voice output: the translation read aloud by the same provider's TTS model.
# ---------------------------------------------------------------------------
def pcm_to_wav(pcm: bytes, rate: int, channels: int = 1, sample_width: int = 2) -> bytes:
    """Wrap raw 16-bit PCM in a WAV container so a browser can play it."""
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(channels)
        w.setsampwidth(sample_width)
        w.setframerate(rate)
        w.writeframes(pcm)
    return buf.getvalue()


def speak_openai(text: str) -> tuple[bytes, str]:
    resp = openai_client().audio.speech.create(
        model=OPENAI_TTS_MODEL, voice=OPENAI_TTS_VOICE, input=text, response_format="mp3"
    )
    return resp.content, "audio/mpeg"


def speak_gemini(text: str) -> tuple[bytes, str]:
    from google.genai import types

    # The TTS models exist only on the v1beta API; the SDK's default version
    # rejects speech_config ("Unknown name speechConfig").
    resp = gemini_client("v1beta").models.generate_content(
        model=GEMINI_TTS_MODEL,
        # Bare questions can make the TTS model try to answer with text.
        # Explicitly identify the translation as a transcript to read aloud.
        contents=(
            "Read the following transcript aloud exactly as written, in its original "
            "language. Do not answer questions, translate, or add any words. "
            "Generate only speech audio.\n\nTranscript:\n" + text
        ),
        config=types.GenerateContentConfig(
            response_modalities=["AUDIO"],
            speech_config=types.SpeechConfig(
                voice_config=types.VoiceConfig(
                    prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=GEMINI_TTS_VOICE)
                )
            ),
        ),
    )
    part = next(p for p in resp.candidates[0].content.parts if p.inline_data)
    # Gemini returns raw PCM, e.g. "audio/L16;codec=pcm;rate=24000".
    m = re.search(r"rate=(\d+)", part.inline_data.mime_type or "")
    rate = int(m.group(1)) if m else 24000
    return pcm_to_wav(part.inline_data.data, rate), "audio/wav"


SPEAKERS = {"openai": speak_openai, "gemini": speak_gemini}


class SpeakRequest(BaseModel):
    text: str
    provider: str = "openai"


@app.post("/speak")
def speak(req: SpeakRequest):
    if req.provider not in SPEAKERS:
        raise HTTPException(400, "Unknown provider")
    if not req.text.strip():
        raise HTTPException(400, "Empty text")
    start = time.time()
    try:
        audio, mime = SPEAKERS[req.provider](req.text)
    except Exception as e:  # PoC: just surface the error
        raise HTTPException(500, f"{req.provider} voice failed: {e}")
    return Response(
        content=audio,
        media_type=mime,
        headers={"X-Seconds": str(round(time.time() - start, 2))},
    )


# Direct speech interpretation is independent of the legacy text/TTS routes.
from voice import router as voice_router

app.include_router(voice_router)

# Serve the frontend folder. Must come AFTER the API routes.
app.mount(
    "/",
    StaticFiles(directory=os.path.join(BASE_DIR, "frontend"), html=True),
    name="frontend",
)
