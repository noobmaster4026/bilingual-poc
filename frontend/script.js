// Empty string = same server that served this page.
// If you open index.html separately, set this to "http://127.0.0.1:8000".
const API_URL = "";

const textEl = document.getElementById("text");
const providerEl = document.getElementById("provider");
const outEl = document.getElementById("out");
const metaEl = document.getElementById("meta");
const btn = document.getElementById("btn");

btn.addEventListener("click", translate);

async function translate() {
  outEl.textContent = "...";
  metaEl.textContent = "";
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
  } catch (err) {
    outEl.textContent = "Could not reach the server: " + err;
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
      translate();
    } else if (!hadError) {
      micStatusEl.textContent = "Didn't catch anything. Try again.";
    }
  };

  recognition.start();
}
