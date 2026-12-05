// Empty string = same server that served this page.
// If you open index.html separately, set this to "http://127.0.0.1:8000".
const API_URL = "";

const textEl = document.getElementById("text");
const providerEl = document.getElementById("provider");
const outEl = document.getElementById("out");
const metaEl = document.getElementById("meta");
const btn = document.getElementById("btn");
const speakBtn = document.getElementById("speakbtn");
const player = document.getElementById("player");

// The last successful translation and which provider made it, so the voice
// output always matches the model that translated (even if the dropdown changes).
let lastTranslation = "";
let lastProvider = "";

btn.addEventListener("click", () => translate(false));
speakBtn.addEventListener("click", speak);

// fromVoice: true when the text came from the mic; then the translation is
// also read aloud, completing the speak -> translate -> hear loop.
async function translate(fromVoice) {
  outEl.textContent = "...";
  metaEl.textContent = "";
  speakBtn.disabled = true;
  try {
    const res = await fetch(API_URL + "/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: textEl.value, provider: providerEl.value }),
    });
    const data = await res.json();
    if (!res.ok) {
      outEl.textContent = "Error: " + (data.detail || res.status);
      return;
    }
    outEl.textContent = data.translation;
    metaEl.textContent = data.provider + " - " + data.seconds + "s";
    lastTranslation = data.translation;
    lastProvider = data.provider;
    speakBtn.disabled = false;
    if (fromVoice) speak();
  } catch (err) {
    outEl.textContent = "Could not reach the server: " + err;
  }
}

// ---------------------------------------------------------------------------
// Voice output: POST /speak returns audio (MP3 from OpenAI, WAV from Gemini).
// ---------------------------------------------------------------------------
async function speak() {
  if (!lastTranslation) return;
  const label = speakBtn.textContent;
  speakBtn.disabled = true;
  speakBtn.textContent = "...";
  try {
    const res = await fetch(API_URL + "/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: lastTranslation, provider: lastProvider }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      metaEl.textContent += " | voice error: " + (data.detail || res.status);
      return;
    }
    const blob = await res.blob();
    if (player.src) URL.revokeObjectURL(player.src);
    player.src = URL.createObjectURL(blob);
    await player.play();
    metaEl.textContent += " | voice " + (res.headers.get("X-Seconds") || "?") + "s";
  } catch (err) {
    // Browsers block autoplay without a recent click; the button still works.
    metaEl.textContent += err.name === "NotAllowedError"
      ? " | click Speak to hear it"
      : " | could not play: " + err;
  } finally {
    speakBtn.textContent = label;
    speakBtn.disabled = false;
  }
}

// ---------------------------------------------------------------------------
// Voice input: browser Web Speech API (Chrome and Edge; not Firefox/Safari).
// Flow: click mic -> speak -> text appears in the box -> translate() runs.
// ---------------------------------------------------------------------------
const micBtn = document.getElementById("micbtn");
const micLangEl = document.getElementById("miclang");
const micStatusEl = document.getElementById("micstatus");

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null; // non-null while listening

if (!SpeechRecognition) {
  micBtn.disabled = true;
  micStatusEl.textContent = "Voice input is not supported in this browser. Use Chrome or Edge.";
} else {
  micBtn.addEventListener("click", () => {
    if (recognition) {
      recognition.stop(); // second click = stop early
    } else {
      startListening();
    }
  });
}

function startListening() {
  recognition = new SpeechRecognition();
  recognition.lang = micLangEl.value; // the recogniser cannot auto-detect
  recognition.interimResults = true;  // show words while they are recognised
  recognition.continuous = false;     // stop by itself after a pause
  let finalText = "";
  let hadError = false;

  recognition.onstart = () => {
    micBtn.classList.add("listening");
    micStatusEl.textContent = "Listening... speak now. Click the mic again to stop.";
    textEl.value = "";
    outEl.textContent = "";
    metaEl.textContent = "";
  };

  recognition.onresult = (event) => {
    let interim = "";
    for (const result of event.results) {
      if (result.isFinal) finalText += result[0].transcript;
      else interim += result[0].transcript;
    }
    textEl.value = finalText || interim;
  };

  recognition.onerror = (event) => {
    hadError = true;
    const messages = {
      "not-allowed": "Microphone access is blocked. Allow the mic for this page and try again.",
      "no-speech": "No speech detected. Try again and speak a little louder.",
      "audio-capture": "No microphone found.",
      "network": "The speech service could not be reached (it needs internet).",
    };
    micStatusEl.textContent = messages[event.error] || "Voice error: " + event.error;
  };

  recognition.onend = () => {
    recognition = null;
    micBtn.classList.remove("listening");
    const heard = (finalText || textEl.value).trim();
    if (heard) {
      textEl.value = heard;
      micStatusEl.textContent = "";
      translate(true);
    } else if (!hadError) {
      micStatusEl.textContent = "Didn't catch anything. Try again.";
    }
  };

  recognition.start();
}
