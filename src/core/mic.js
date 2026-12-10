// Microphone capture: the player's real voice becomes an in-game sound source.
// Loud speech travels farther and can be "heard" by the kidnappers; whispering
// stays local. Sensitivity is user-adjustable and auto-calibrated to room noise.
export function createMic() {
  let analyser = null;
  let stream = null;
  let ac = null;
  const buf = new Float32Array(2048);

  const state = {
    enabled: false,
    level: 0,          // smoothed 0..1
    db: -100,
    speaking: false,
    shouting: false,
    sensitivity: 0.55, // 0..1 from settings slider
    ambientFloor: -60, // learned noise floor (dB)
    denied: false,
  };

  let speakTimer = 0;

  async function enable() {
    if (state.enabled) return true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
      });
      const AC = window.AudioContext || window.webkitAudioContext;
      ac = new AC();
      const src = ac.createMediaStreamSource(stream);
      analyser = ac.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.55;
      src.connect(analyser);
      state.enabled = true;
      state.denied = false;
      return true;
    } catch (e) {
      state.enabled = false;
      state.denied = true;
      return false;
    }
  }

  function disable() {
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    analyser = null;
    state.enabled = false;
    state.speaking = false;
    state.shouting = false;
    state.level = 0;
  }

  function setSensitivity(v) { state.sensitivity = Math.max(0, Math.min(1, v)); }

  function update(dt) {
    if (!analyser) {
      state.level = Math.max(0, state.level - dt * 2);
      state.speaking = false;
      state.shouting = false;
      return;
    }
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / buf.length);
    const db = 20 * Math.log10(rms + 1e-9);
    state.db = Math.max(-100, db);

    // Learn the ambient noise floor: track the quietest moment,
    // creeping up fast enough to adapt to a noisy room.
    if (state.db < state.ambientFloor) {
      state.ambientFloor += (state.db - state.ambientFloor) * 0.5;
    } else {
      state.ambientFloor += 0.6 * dt;
    }
    state.ambientFloor = Math.min(state.ambientFloor, -12);

    // Threshold sits clearly above the learned floor; sensitivity moves it.
    const speakThresh = state.ambientFloor + 8 + (1 - state.sensitivity) * 20;
    const shoutThresh = speakThresh + 9;

    const target = Math.max(0, Math.min(1, (db - state.ambientFloor) / 40));
    state.level += (target - state.level) * (target > state.level ? 0.35 : 0.08);

    if (db > speakThresh) speakTimer += dt; else speakTimer = Math.max(0, speakTimer - dt * 2.5);
    state.speaking = speakTimer > 0.18;
    state.shouting = state.speaking && db > shoutThresh;
  }

  // Perceived loudness tier for the game's hearing model: 0 none, 1 whisper, 2 normal, 3 shout.
  function voiceTier() {
    if (!state.speaking) return 0;
    if (state.shouting) return 3;
    return state.level > 0.45 ? 2 : 1;
  }

  return { state, enable, disable, update, setSensitivity, voiceTier };
}
