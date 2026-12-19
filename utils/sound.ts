

// Web Audio API Context
let audioContext: AudioContext | null = null;

export const getAudioContext = () => {
  // Recreate the context if the browser closed it (rare, but recoverable).
  if (!audioContext || audioContext.state === 'closed') {
    // Cross-browser compatibility
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    audioContext = new AudioContextClass();
  }
  return audioContext;
};

// Helper to ensure context is running (needed for Chrome/Edge autoplay policies)
export const ensureContext = async () => {
  const ctx = getAudioContext();
  const state: string = (ctx as any).state;
  if (ctx && (state === 'suspended' || state === 'interrupted')) {
    await ctx.resume().catch(() => {});
  }
  return ctx;
};

// Shared SFX bus so every effect sits at a consistent level against the BGM.
const SFX_MASTER_VOLUME = 0.6;
const SFX_STORAGE_KEY = 'undertale_sfx_muted';
let sfxGain: GainNode | null = null;
let sfxGainContext: AudioContext | null = null;
let sfxMuted = false;

try {
  sfxMuted = typeof localStorage !== 'undefined' && localStorage.getItem(SFX_STORAGE_KEY) === 'true';
} catch {
  sfxMuted = false;
}

const getSfxGain = (ctx: AudioContext): GainNode => {
  if (!sfxGain || sfxGainContext !== ctx) {
    sfxGain = ctx.createGain();
    sfxGainContext = ctx;
    sfxGain.gain.value = sfxMuted ? 0 : SFX_MASTER_VOLUME;
    sfxGain.connect(ctx.destination);
  }
  return sfxGain;
};

export const isSfxMuted = (): boolean => sfxMuted;

export const setSfxMuted = (muted: boolean): void => {
  sfxMuted = muted;
  try {
    localStorage.setItem(SFX_STORAGE_KEY, String(muted));
  } catch {
    // ignore storage errors
  }
  if (sfxGain) {
    sfxGain.gain.value = muted ? 0 : SFX_MASTER_VOLUME;
  }
};

export const toggleSfxMuted = (): boolean => {
  setSfxMuted(!sfxMuted);
  return sfxMuted;
};

// 1. The Alert Sound (!)
export const playEncounter = () => {
  const ctx = getAudioContext();
  if (!ctx) return;
  
  const t = ctx.currentTime;

  // Two oscillators for thickness and dissonance
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const gain = ctx.createGain();

  // Sawtooth for sharp sound
  osc1.type = 'sawtooth';
  osc2.type = 'sawtooth';

  const freq = 880; 

  // Pitch envelope: Scoop up slightly
  osc1.frequency.setValueAtTime(freq - 100, t);
  osc1.frequency.linearRampToValueAtTime(freq, t + 0.05);
  
  // Detune second oscillator for dissonance
  osc2.frequency.setValueAtTime(freq - 100, t);
  osc2.frequency.linearRampToValueAtTime(freq + 15, t + 0.05);

  // LFO for vibrato/alarm feel
  const lfo = ctx.createOscillator();
  lfo.type = 'square';
  lfo.frequency.value = 30; // Fast vibrato
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 50; // Vibrato depth
  
  lfo.connect(lfoGain);
  lfoGain.connect(osc1.frequency);
  lfoGain.connect(osc2.frequency);
  lfo.start(t);

  // Volume envelope - Lowered from 0.5 to 0.15
  gain.gain.setValueAtTime(0.12, t);
  gain.gain.exponentialRampToValueAtTime(0.01, t + 0.4);

  osc1.connect(gain);
  osc2.connect(gain);
  gain.connect(getSfxGain(ctx));

  // Start both oscillators immediately for the chord effect
  osc1.start(t);
  osc2.start(t); 
  
  osc1.stop(t + 0.4);
  osc2.stop(t + 0.4);
  lfo.stop(t + 0.4);
};

// Combined Sequence
export const playEncounterSequence = async () => {
  await ensureContext();
  playEncounter();
};

// 3. Select/Decision Sound (Piko)
export const playSelect = () => {
  ensureContext().then(ctx => {
    if (!ctx) return;
    const now = ctx.currentTime;
    
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.setValueAtTime(680, now + 0.03);
    
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.linearRampToValueAtTime(0, now + 0.08);
    
    osc.connect(gain);
    gain.connect(getSfxGain(ctx));
    osc.start(now);
    osc.stop(now + 0.1);
  });
};

// 4. Confirm/Major Action (Pirorin)
export const playConfirm = () => {
  ensureContext().then(ctx => {
    if (!ctx) return;
    const now = ctx.currentTime;
    
    const notes = [523, 659, 784]; // C5, E5, G5
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      
      gain.gain.setValueAtTime(0.09, now + i * 0.08);
      gain.gain.linearRampToValueAtTime(0.02, now + i * 0.08 + 0.15);
      gain.gain.linearRampToValueAtTime(0, now + i * 0.08 + 0.2);
      
      osc.connect(gain);
      gain.connect(getSfxGain(ctx));
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.25);
    });
  });
};

// 5. Text Sound (Classic RPG Blip)
export const playText = () => {
  const ctx = getAudioContext();
  if (!ctx) return;
  // Keep the context alive without blocking the character animation.
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  const now = ctx.currentTime;
  
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  
  osc.type = 'square'; 
  osc.frequency.setValueAtTime(700, now); 
  
  gain.gain.setValueAtTime(0.035, now);
  gain.gain.linearRampToValueAtTime(0, now + 0.03);
  
  osc.connect(gain);
  gain.connect(getSfxGain(ctx));
  osc.start(now);
  osc.stop(now + 0.04);
};

// 6. Save/Special Item (Chime)
export const playSave = () => {
  ensureContext().then(ctx => {
    if (!ctx) return;
    const now = ctx.currentTime;
    
    const notes = [392, 523, 659, 784, 1047];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.12);
      
      gain.gain.setValueAtTime(0.09, now + i * 0.12);
      gain.gain.linearRampToValueAtTime(0.05, now + i * 0.12 + 0.2);
      gain.gain.linearRampToValueAtTime(0, now + i * 0.12 + 0.4);
      
      osc.connect(gain);
      gain.connect(getSfxGain(ctx));
      osc.start(now + i * 0.12);
      osc.stop(now + i * 0.12 + 0.45);
    });
  });
};

// 7. Menu Move/Hover (Pi)
export const playMenuMove = () => {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  const now = ctx.currentTime;
  
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  
  osc.type = 'square';
  osc.frequency.setValueAtTime(440, now);
  
  gain.gain.setValueAtTime(0.045, now);
  gain.gain.linearRampToValueAtTime(0, now + 0.035);
  
  osc.connect(gain);
  gain.connect(getSfxGain(ctx));
  osc.start(now);
  osc.stop(now + 0.04);
};

// 8. Cancel (Falling pitch)
export const playCancel = () => {
  ensureContext().then(ctx => {
    if (!ctx) return;
    const now = ctx.currentTime;
    
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.setValueAtTime(400, now + 0.03);
    
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.linearRampToValueAtTime(0, now + 0.1);
    
    osc.connect(gain);
    gain.connect(getSfxGain(ctx));
    osc.start(now);
    osc.stop(now + 0.1);
  });
};

// 9. Damage Sound (Zuba!)
export const playDamage = () => {
  ensureContext().then(ctx => {
    if (!ctx) return;
    const now = ctx.currentTime;
    
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    // Sawtooth with rapid pitch drop for impact
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.linearRampToValueAtTime(50, now + 0.1);
    
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.linearRampToValueAtTime(0, now + 0.15);
    
    // Add noise burst for "crunch"
    const bufferSize = ctx.sampleRate * 0.1;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.12, now);
    noiseGain.gain.linearRampToValueAtTime(0, now + 0.1);
    
    osc.connect(gain);
    gain.connect(getSfxGain(ctx));
    osc.start(now);
    osc.stop(now + 0.15);
    
    noise.connect(noiseGain);
    noiseGain.connect(getSfxGain(ctx));
    noise.start(now);
  });
};

// 10. Heal Sound (Pacifist)
export const playHeal = () => {
  ensureContext().then(ctx => {
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.linearRampToValueAtTime(880, now + 0.2);
    
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.linearRampToValueAtTime(0, now + 0.3);
    
    osc.connect(gain);
    gain.connect(getSfxGain(ctx));
    osc.start(now);
    osc.stop(now + 0.3);
  });
};

// 11. Glitch Sound (Genocide)
export const playGlitch = () => {
  ensureContext().then(ctx => {
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufferSize = ctx.sampleRate * 0.2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
      if (i % 20 === 0) data[i] *= 2; // Spikes
    }
    
    const node = ctx.createBufferSource();
    node.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
    
    node.connect(gain);
    gain.connect(getSfxGain(ctx));
    node.start(now);
  });
};
// 12. Heartbeat for the near-death state
export const playHeartbeat = () => {
  ensureContext().then(ctx => {
    if (!ctx) return;
    const now = ctx.currentTime;

    const thump = (start: number, baseFreq: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, start);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, start + 0.18);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);

      osc.connect(gain);
      gain.connect(getSfxGain(ctx));
      osc.start(start);
      osc.stop(start + 0.32);
    };

    thump(now, 72);
    thump(now + 0.34, 62);
  });
};
