"""Offline regression tests. Run: python -m unittest discover -s tests -v"""
import asyncio
import base64
import io
import json
import unittest
import wave
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock, MagicMock, patch

import app
import voice
from pydantic import ValidationError

PCM = b"\x01\x00" * 16000
ENCODED = base64.b64encode(PCM).decode()


class InputTests(unittest.TestCase):
    def test_all_language_directions(self):
        for source in voice.LANGUAGES:
            for target in voice.LANGUAGES:
                if source != target:
                    req = voice.InterpretRequest(source=source, target=target, audio=ENCODED)
                    self.assertIn(voice.LANGUAGES[target], voice.interpreter_prompt(req))

    def test_invalid_inputs(self):
        for fields in [
            {}, {"text": " "}, {"audio": "!invalid!"}, {"audio": ""},
            {"audio": ENCODED, "text": "hello"}, {"text": "hello", "source": "en", "target": "en"},
            {"text": "hello", "provider": "unknown"}, {"text": "hello", "target": "unknown"},
            {"text": "x" * 2001}, {"audio": base64.b64encode(b"a" * 12801).decode()},
            {"audio": base64.b64encode(b"a" * 960002).decode()},
        ]:
            with self.subTest(fields=list(fields)):
                with self.assertRaises(ValidationError):
                    voice.InterpretRequest(**fields)


class ProviderTests(unittest.IsolatedAsyncioTestCase):
    async def test_gemini_sends_audio_not_transcription(self):
        session = NS(send_realtime_input=AsyncMock(), send_client_content=AsyncMock())
        async def receive():
            yield NS(server_content=NS(
                output_transcription=NS(text="হ্যালো"),
                model_turn=NS(parts=[NS(inline_data=NS(data=PCM[:1000], mime_type="audio/pcm;rate=24000")),
                                     NS(inline_data=NS(data=PCM[1000:], mime_type="audio/pcm;rate=24000"))]),
                turn_complete=True,
            ))
        session.receive = receive
        context = MagicMock()
        context.__aenter__ = AsyncMock(return_value=session)
        context.__aexit__ = AsyncMock(return_value=False)
        client = MagicMock()
        client.aio.live.connect.return_value = context
        with patch.object(voice, "gemini_audio_client", return_value=client):
            audio, subtitles = await voice.interpret_gemini(voice.InterpretRequest(audio=ENCODED, target="bn-BD"))
        sent = [call.kwargs["audio"].data for call in session.send_realtime_input.call_args_list if "audio" in call.kwargs]
        self.assertEqual(b"".join(sent), PCM)
        session.send_client_content.assert_not_called()
        self.assertEqual(subtitles, "হ্যালো")
        with wave.open(io.BytesIO(audio), "rb") as wav:
            self.assertEqual(wav.readframes(wav.getnframes()), PCM)

    async def test_openai_sends_audio_and_uses_output_subtitles(self):
        audio = NS(data=base64.b64encode(voice.as_wav(PCM, 24000)).decode(), transcript="Hello")
        create = AsyncMock(return_value=NS(choices=[NS(message=NS(audio=audio))]))
        client = NS(chat=NS(completions=NS(create=create)))
        with patch.object(voice, "openai_audio_client", return_value=client):
            _, subtitles = await voice.interpret_openai(voice.InterpretRequest(provider="openai", audio=ENCODED))
        payload = create.call_args.kwargs
        self.assertEqual(payload["messages"][1]["content"][0]["type"], "input_audio")
        self.assertEqual(payload["modalities"], ["text", "audio"])
        self.assertFalse(payload["store"])
        self.assertEqual(subtitles, "Hello")

    async def test_no_legacy_transcription_translation_or_tts(self):
        req = voice.InterpretRequest(audio=ENCODED)
        with patch.object(voice, "interpret_gemini", AsyncMock(return_value=(voice.as_wav(PCM, 24000), "Hello"))), \
             patch.object(app, "translate_gemini", side_effect=AssertionError("Legacy translation called")), \
             patch.object(app, "speak_gemini", side_effect=AssertionError("Legacy TTS called")):
            result = await voice.run_interpretation(req)
        self.assertEqual(result["mode"], "speech-to-speech")
        self.assertEqual(result["subtitles"], "Hello")

    async def test_missing_subtitles_does_not_block_audio(self):
        with patch.object(voice, "interpret_gemini", AsyncMock(return_value=(voice.as_wav(PCM, 24000), ""))):
            result = await voice.run_interpretation(voice.InterpretRequest(text="hello"))
        self.assertEqual(result["mode"], "text-to-speech")
        self.assertTrue(result["audio"])

    async def test_provider_errors_are_sanitized(self):
        for error, status in [(ValueError("secret-value"), 502), (asyncio.TimeoutError(), 504)]:
            with patch.object(voice, "interpret_gemini", AsyncMock(side_effect=error)):
                with self.assertRaises(voice.HTTPException) as caught:
                    await voice.run_interpretation(voice.InterpretRequest(audio=ENCODED))
            self.assertEqual(caught.exception.status_code, status)
            self.assertNotIn("secret-value", caught.exception.detail)

    async def test_disconnect_cancels_provider(self):
        cancelled = asyncio.Event()
        async def pending(req):
            try:
                await asyncio.sleep(10)
            finally:
                cancelled.set()
        request = NS(is_disconnected=AsyncMock(side_effect=[False, True]))
        with patch.object(voice, "run_interpretation", pending):
            with self.assertRaises(voice.HTTPException) as caught:
                await voice.interpret(voice.InterpretRequest(audio=ENCODED), request)
        self.assertEqual(caught.exception.status_code, 499)
        self.assertTrue(cancelled.is_set())

    async def test_http_route_validation_and_response(self):
        async def post(body):
            events = []
            delivered = False
            async def receive():
                nonlocal delivered
                if not delivered:
                    delivered = True
                    return {"type": "http.request", "body": json.dumps(body).encode(), "more_body": False}
                await asyncio.Event().wait()
            async def send(event):
                events.append(event)
            await app.app({"type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1",
                           "method": "POST", "scheme": "http", "path": "/interpret", "raw_path": b"/interpret",
                           "query_string": b"", "headers": [(b"content-type", b"application/json")],
                           "client": ("127.0.0.1", 1234), "server": ("test", 80), "root_path": ""}, receive, send)
            return events
        with patch.object(voice, "interpret_gemini", AsyncMock(return_value=(voice.as_wav(PCM, 24000), "Hello"))):
            events = await post({"audio": ENCODED})
        self.assertEqual(events[0]["status"], 200)
        body = json.loads(b"".join(event.get("body", b"") for event in events))
        self.assertEqual(body["mode"], "speech-to-speech")
        events = await post({"text": "hello", "source": "en", "target": "en"})
        self.assertEqual(events[0]["status"], 422)


if __name__ == "__main__":
    unittest.main()
