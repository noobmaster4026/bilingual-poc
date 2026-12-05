import os
import time

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(BASE_DIR, ".env"))  # GEMINI_API_KEY / OPENAI_API_KEY

app = FastAPI()

# PoC only: lets the frontend run from a different origin/port if you want
# to open frontend/index.html separately. Lock this down in a real app.
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
# gemini-2.5-flash is no longer offered to new API keys. "-lite" is fast (~2s);
# set GEMINI_MODEL=gemini-3.5-flash in .env for the larger model (~4-5s).
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

# The "bilingual" logic lives entirely in this prompt.
SYSTEM_PROMPT = (
    "You are a translation engine for a bilingual English-Bangla app. "
    "If the user's text is English, translate it into natural Bangla. "
    "If it is Bangla, translate it into natural English. "
    "Keep names, numbers and tone. Return ONLY the translation, nothing else."
)


def translate_openai(text: str) -> str:
    from openai import OpenAI

    client = OpenAI()  # reads OPENAI_API_KEY from the environment
    resp = client.chat.completions.create(
        model=OPENAI_MODEL,
        temperature=0,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": text},
        ],
    )
    return resp.choices[0].message.content.strip()


def translate_gemini(text: str) -> str:
    from google import genai
    from google.genai import types

    # Reads GEMINI_API_KEY from the environment. The SDK's default retry
    # policy can hang a request for minutes when Google is slow; cap it so the
    # user sees an error instead of a spinner (25s per attempt, 2 attempts).
    client = genai.Client(
        http_options=types.HttpOptions(
            timeout=25_000, retry_options=types.HttpRetryOptions(attempts=2)
        )
    )
    resp = client.models.generate_content(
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


# Serve the frontend folder. Must come AFTER the API routes.
app.mount(
    "/",
    StaticFiles(directory=os.path.join(BASE_DIR, "frontend"), html=True),
    name="frontend",
)
