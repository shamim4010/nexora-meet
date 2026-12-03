// Voice engine (Phase 8) — built entirely on the browser's built-in
// Web Speech API. No paid services, no API keys.
//
// - STT: SpeechRecognition (Chrome/Edge; absent in Firefox/Safari, where
//   isSttSupported() returns false and the UI must disable itself honestly).
// - TTS: speechSynthesis with a per-agent queue, so agents speak in order
//   with their own voice_config (voiceURI / rate / pitch).

export function isSttSupported() {
  return (
    typeof window !== "undefined" &&
    !!(window.SpeechRecognition || window.webkitSpeechRecognition)
  );
}

export function isTtsSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

// Voices load asynchronously in Chrome; resolve once they are available
// (or after a short wait, with whatever exists by then).
export function loadVoices() {
  if (!isTtsSupported()) return Promise.resolve([]);
  const synth = window.speechSynthesis;
  const existing = synth.getVoices();
  if (existing.length) return Promise.resolve(existing);
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve(synth.getVoices());
    };
    synth.addEventListener("voiceschanged", function handler() {
      if (synth.getVoices().length) {
        synth.removeEventListener("voiceschanged", handler);
        finish();
      }
    });
    setTimeout(finish, 1200);
  });
}

export function pickVoice(voices, voiceURI) {
  if (!voices || !voices.length) return null;
  if (voiceURI) {
    const match = voices.find((v) => v.voiceURI === voiceURI);
    if (match) return match;
  }
  return null; // null => let the browser use its default voice
}

// Agent text can carry light markdown; strip the symbols that sound wrong
// when read aloud.
export function cleanForSpeech(text) {
  return String(text || "")
    .replace(/```[\s\S]*?```/g, " code block omitted. ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

// ---------------------------------------------------------------------------
// TTS queue. One utterance at a time; listeners are told which agentId is
// speaking (or null) so the room can show a speaking indicator.
// ---------------------------------------------------------------------------

const queue = [];
const listeners = new Set();
let current = null;
let muted = false;
let generation = 0; // bumped by cancel/mute so stale async work aborts

function notify(agentId) {
  for (const cb of [...listeners]) {
    try {
      cb(agentId);
    } catch {
      // listener errors must not break speech
    }
  }
}

export function onSpeakingChange(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function isMuted() {
  return muted;
}

function playNext() {
  if (muted || !isTtsSupported()) {
    queue.length = 0;
    current = null;
    notify(null);
    return;
  }
  const item = queue.shift();
  if (!item) {
    current = null;
    notify(null);
    return;
  }
  current = item;
  const gen = generation;
  loadVoices().then((voices) => {
    if (gen !== generation || current !== item || muted) return;
    const u = new SpeechSynthesisUtterance(item.text);
    const voice = pickVoice(voices, item.voiceURI);
    if (voice) u.voice = voice;
    u.rate = Math.min(2, Math.max(0.5, item.rate || 1));
    u.pitch = Math.min(2, Math.max(0, item.pitch === undefined ? 1 : item.pitch));
    u.onstart = () => {
      if (current === item) notify(item.agentId || null);
    };
    const done = () => {
      if (current === item) {
        current = null;
        playNext();
      }
    };
    u.onend = done;
    u.onerror = done;
    window.speechSynthesis.speak(u);
  });
}

// Queue an utterance. `agentId` identifies whose voice it is for the
// speaking indicator; omit for owner/test speech.
export function speak({ text, agentId = null, voiceURI = null, rate = 1, pitch = 1 }) {
  if (!isTtsSupported() || muted) return;
  const clean = cleanForSpeech(text);
  if (!clean) return;
  queue.push({ text: clean, agentId, voiceURI, rate, pitch });
  if (!current) playNext();
}

// Cancel everything and speak just this one utterance (message replay,
// voice preview in the agent form).
export function speakNow(opts) {
  cancelAll();
  speak(opts);
}

export function cancelAll() {
  generation += 1;
  queue.length = 0;
  current = null;
  if (isTtsSupported()) window.speechSynthesis.cancel();
  notify(null);
}

// Mute = stop current speech and suppress the queue until unmuted.
export function setMuted(value) {
  muted = !!value;
  if (muted) cancelAll();
}

// ---------------------------------------------------------------------------
// STT. Wraps SpeechRecognition for dictation into the meeting composer.
// onResult receives { final, interim }: `final` is everything finalized in
// this session, `interim` is the in-progress tail.
// ---------------------------------------------------------------------------

export function createStt({ onResult, onEnd, onError } = {}) {
  if (!isSttSupported()) {
    return { supported: false, start() {}, stop() {} };
  }
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
  const rec = new Ctor();
  rec.lang = "en-US";
  rec.interimResults = true;
  rec.continuous = true;

  let finalText = "";
  let running = false;

  rec.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript;
      else interim += r[0].transcript;
    }
    if (onResult) onResult({ final: finalText, interim });
  };
  rec.onend = () => {
    running = false;
    if (onEnd) onEnd();
  };
  rec.onerror = (e) => {
    if (onError) onError(e.error || "error");
  };

  return {
    supported: true,
    start() {
      if (running) return;
      finalText = "";
      try {
        rec.start();
        running = true;
      } catch {
        // already started — Chrome throws InvalidStateError; ignore
      }
    },
    stop() {
      if (!running) return;
      try {
        rec.stop();
      } catch {
        // not running; ignore
      }
    },
  };
}
