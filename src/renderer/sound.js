let sharedCtx = null;

const getAudioContext = () => {
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctor();
  }
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
};

export const SOUND_PRESETS = {
  marimba: {
    label: "Warm Marimba (Mellow)",
    notes: [
      { freq: 293.66, start: 0, attack: 0.035, duration: 0.34, weight: 1.0 },
      { freq: 440.0, start: 0.13, attack: 0.04, duration: 0.46, weight: 0.85 },
    ],
    cutoffHz: 1100,
  },
  drop: {
    label: "Soft Raindrop",
    notes: [
      { freq: 329.63, start: 0, attack: 0.025, duration: 0.28, weight: 0.9 },
      { freq: 493.88, start: 0.09, attack: 0.03, duration: 0.36, weight: 0.65 },
    ],
    cutoffHz: 1200,
  },
  bell: {
    label: "Deep Bell (Low & Calm)",
    notes: [
      { freq: 261.63, start: 0, attack: 0.05, duration: 0.55, weight: 1.0 },
      { freq: 392.0, start: 0.02, attack: 0.06, duration: 0.52, weight: 0.5 },
    ],
    cutoffHz: 900,
  },
};

/**
 * Plays a gentle, ear-friendly pure-sine chime with low-pass warmth.
 * volumePercent: 0..100, style: "marimba" | "drop" | "bell"
 */
export const playAlertChime = (volumePercent = 50, style = "marimba") => {
  const ctx = getAudioContext();
  if (!ctx) return;

  const baseGain =
    Math.max(0, Math.min(1, Number(volumePercent) / 100)) * 0.18;
  if (baseGain <= 0) return;

  const preset = SOUND_PRESETS[style] || SOUND_PRESETS.marimba;
  const now = ctx.currentTime;

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(preset.cutoffHz, now);
  filter.connect(ctx.destination);

  for (const note of preset.notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(note.freq, now + note.start);

    const peak = baseGain * note.weight;
    gain.gain.setValueAtTime(0.0001, now + note.start);
    gain.gain.linearRampToValueAtTime(peak, now + note.start + note.attack);
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      now + note.start + note.duration
    );

    osc.connect(gain);
    gain.connect(filter);
    osc.start(now + note.start);
    osc.stop(now + note.start + note.duration + 0.03);
  }
};
