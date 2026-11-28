import { D } from './decimal.mjs';
import { HARMONICS, AETHER_WEAVERS } from './data.mjs';

export const SAVE_KEY = 'resonance_harmonic_cascade_save_v1';

export function createInitialState() {
  return {
    version: 1,
    lastSavedAt: Date.now(),

    // Primary Run Resources
    flux: D(10),
    bestFluxThisCollapse: D(10),
    bestFluxEver: D(10),
    totalFluxProduced: D(0),

    // Harmonics 1..8
    harmonics: HARMONICS.map((h) => ({
      tier: h.tier,
      amount: D(0),
      bought: 0,
    })),

    // Frequency (Tickspeed equivalent)
    frequencyBought: 0,

    // Soft Resets
    octaveShifts: 0,
    resonanceCores: 0,

    // Active Synthesizer & Overdrive
    waveform: 'sine', // 'sine' | 'saw' | 'pulse'
    capacitor: 0, // 0..100
    overdriveTimer: 0, // seconds remaining
    momentum: 0, // 0..100 for Kinetic Doctrine (A71)
    decayTimer: 0, // seconds since last purchase (for Trial IV)

    // Prestige Layer 1: Collapse & Sparks (✦)
    sparks: D(0),
    totalSparks: D(0),
    collapses: 0,
    echoes: D(0), // Generated during run if C_S7 unlocked
    conduit: {}, // { [nodeId]: number (1 for regular, level for repeatable) }

    // Trials (Challenges)
    activeTrial: null, // 'T1'..'T6' or null
    completedTrials: {}, // { [trialId]: true }

    // Upgrade Tree II: Astral Arbor & Glyphs (❖)
    glyphsFluxBought: 0,
    glyphsSparkBought: 0,
    glyphsAetherBought: 0,
    bonusGlyphs: 0,
    astral: {}, // { [nodeId]: true }
    respecOnCollapse: false,
    astralPresets: [
      { name: 'Build A', nodes: [] },
      { name: 'Build B', nodes: [] },
      { name: 'Build C', nodes: [] },
    ],

    // Prestige Layer 2: Ascension & Aether (◈)
    aether: D(0),
    totalAether: D(0),
    ascensions: 0,
    aetherShards: D(0),
    weavers: AETHER_WEAVERS.map((w) => ({
      tier: w.tier,
      amount: D(0),
      bought: 0,
    })),

    // Automation Settings
    autobuyers: {
      harmonics: [true, true, true, true, true, true, true, true],
      frequency: true,
      octaveShift: true,
      maxShiftsBeforeCore: 7,
      resonanceCore: true,
      collapse: false,
      collapseTargetSparks: D(100),
      collapseMode: 'sparks', // 'sparks' | 'time'
      collapseSeconds: 15,
    },

    // Achievements & Milestones
    achievements: {}, // { [achId]: true }
    transcended: false,

    // Timers & Stats
    stats: {
      totalTimePlayed: 0,
      timeInCollapse: 0,
      timeInAscension: 0,
      fastestCollapse: 1e9,
      fastestAscension: 1e9,
      overdrivesTriggered: 0,
      waveformSwitches: 0,
      respecsUsed: 0,
    },

    // UI Preferences
    settings: {
      notation: 'scientific', // 'scientific' | 'engineering' | 'standard' | 'logarithm'
      buyMode: 'until10', // '1' | 'until10' | '10' | 'max'
      soundEnabled: true,
      confirmPrestiges: false,
    },
  };
}

export function serializeState(state) {
  return JSON.stringify({
    ...state,
    lastSavedAt: Date.now(),
  });
}

export function hydrateState(raw) {
  const base = createInitialState();
  if (!raw || typeof raw !== 'object') return base;

  base.version = raw.version ?? 1;
  base.lastSavedAt = typeof raw.lastSavedAt === 'number' ? raw.lastSavedAt : Date.now();

  base.flux = D(raw.flux ?? 10);
  base.bestFluxThisCollapse = D(raw.bestFluxThisCollapse ?? base.flux);
  base.bestFluxEver = D(raw.bestFluxEver ?? base.flux);
  base.totalFluxProduced = D(raw.totalFluxProduced ?? 0);

  if (Array.isArray(raw.harmonics)) {
    base.harmonics = HARMONICS.map((h, idx) => {
      const saved = raw.harmonics[idx] || {};
      return {
        tier: h.tier,
        amount: D(saved.amount ?? 0),
        bought: Number(saved.bought ?? 0) || 0,
      };
    });
  }

  base.frequencyBought = Number(raw.frequencyBought ?? 0) || 0;
  base.octaveShifts = Number(raw.octaveShifts ?? 0) || 0;
  base.resonanceCores = Number(raw.resonanceCores ?? 0) || 0;

  base.waveform = ['sine', 'saw', 'pulse'].includes(raw.waveform) ? raw.waveform : 'sine';
  base.capacitor = Math.max(0, Math.min(100, Number(raw.capacitor ?? 0) || 0));
  base.overdriveTimer = Math.max(0, Number(raw.overdriveTimer ?? 0) || 0);
  base.momentum = Math.max(0, Math.min(100, Number(raw.momentum ?? 0) || 0));
  base.decayTimer = Math.max(0, Number(raw.decayTimer ?? 0) || 0);

  base.sparks = D(raw.sparks ?? 0);
  base.totalSparks = D(raw.totalSparks ?? 0);
  base.collapses = Number(raw.collapses ?? 0) || 0;
  base.echoes = D(raw.echoes ?? 0);
  base.conduit = raw.conduit && typeof raw.conduit === 'object' ? { ...raw.conduit } : {};

  base.activeTrial = raw.activeTrial ?? null;
  base.completedTrials = raw.completedTrials && typeof raw.completedTrials === 'object' ? { ...raw.completedTrials } : {};

  base.glyphsFluxBought = Number(raw.glyphsFluxBought ?? 0) || 0;
  base.glyphsSparkBought = Number(raw.glyphsSparkBought ?? 0) || 0;
  base.glyphsAetherBought = Number(raw.glyphsAetherBought ?? 0) || 0;
  base.bonusGlyphs = Number(raw.bonusGlyphs ?? 0) || 0;
  base.astral = raw.astral && typeof raw.astral === 'object' ? { ...raw.astral } : {};
  base.respecOnCollapse = Boolean(raw.respecOnCollapse);

  if (Array.isArray(raw.astralPresets) && raw.astralPresets.length === 3) {
    base.astralPresets = raw.astralPresets.map((p, i) => ({
      name: typeof p?.name === 'string' && p.name.trim() ? p.name.slice(0, 18) : `Build ${['A', 'B', 'C'][i]}`,
      nodes: Array.isArray(p?.nodes) ? p.nodes.filter((x) => typeof x === 'string') : [],
    }));
  }

  base.aether = D(raw.aether ?? 0);
  base.totalAether = D(raw.totalAether ?? 0);
  base.ascensions = Number(raw.ascensions ?? 0) || 0;
  base.aetherShards = D(raw.aetherShards ?? 0);

  if (Array.isArray(raw.weavers)) {
    base.weavers = AETHER_WEAVERS.map((w, idx) => {
      const saved = raw.weavers[idx] || {};
      return {
        tier: w.tier,
        amount: D(saved.amount ?? 0),
        bought: Number(saved.bought ?? 0) || 0,
      };
    });
  }

  if (raw.autobuyers && typeof raw.autobuyers === 'object') {
    base.autobuyers = {
      ...base.autobuyers,
      ...raw.autobuyers,
      harmonics: Array.isArray(raw.autobuyers.harmonics)
        ? HARMONICS.map((_, i) => Boolean(raw.autobuyers.harmonics[i] ?? true))
        : base.autobuyers.harmonics,
      collapseTargetSparks: D(raw.autobuyers.collapseTargetSparks ?? 100),
      collapseSeconds: Math.max(0.2, Number(raw.autobuyers.collapseSeconds ?? 15) || 15),
    };
  }

  base.achievements = raw.achievements && typeof raw.achievements === 'object' ? { ...raw.achievements } : {};
  base.transcended = Boolean(raw.transcended);

  if (raw.stats && typeof raw.stats === 'object') {
    base.stats = { ...base.stats, ...raw.stats };
  }
  if (raw.settings && typeof raw.settings === 'object') {
    base.settings = { ...base.settings, ...raw.settings };
  }

  return base;
}

export function encodeSaveString(state) {
  const json = serializeState(state);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  const b64 = typeof btoa === 'function' ? btoa(binary) : Buffer.from(json, 'utf8').toString('base64');
  return `RESONANCE_V1:${b64}`;
}

export function decodeSaveString(code) {
  if (typeof code !== 'string') throw new Error('Invalid save code');
  const trimmed = code.trim();
  const payload = trimmed.startsWith('RESONANCE_V1:') ? trimmed.slice('RESONANCE_V1:'.length) : trimmed;
  let json;
  if (typeof atob === 'function') {
    const bin = atob(payload);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    json = new TextDecoder().decode(bytes);
  } else {
    json = Buffer.from(payload, 'base64').toString('utf8');
  }
  const parsed = JSON.parse(json);
  return hydrateState(parsed);
}
