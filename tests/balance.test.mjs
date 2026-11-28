import test from 'node:test';
import assert from 'node:assert/strict';
import { D } from '../src/core/decimal.mjs';
import { createInitialState } from '../src/core/state.mjs';
import { TRIALS, CONDUIT_TREE } from '../src/core/data.mjs';
import {
  tick,
  buyMaxAll,
  buyHarmonic,
  buyFrequency,
  triggerPulseOrOverdrive,
  setWaveform,
  canOctaveShift,
  performOctaveShift,
  canResonanceCore,
  performResonanceCore,
  canCollapse,
  performCollapse,
  getPendingSparks,
  buyConduitNodeOrPath,
  startTrial,
  buyMaxAllGlyphs,
  buyAstralNodeOrPath,
  respecAstralNow,
  canAscend,
  performAscension,
  buyWeaver,
} from '../src/core/engine.mjs';

function simulateSmartStep(s, dt = 0.5, activeClicking = true) {
  if (activeClicking) {
    // Smart waveform switching: Sawtooth when pushing upper tiers, Pulse near goals, Sine early
    if (s.harmonics[7].bought > 0 && s.flux.lt(D('1e95'))) {
      setWaveform(s, 'saw');
    } else if (s.flux.gte(D('1e90'))) {
      setWaveform(s, 'pulse');
    } else {
      setWaveform(s, 'sine');
    }
    triggerPulseOrOverdrive(s);
  }
  buyMaxAll(s);
  if (canResonanceCore(s)) performResonanceCore(s, true);
  else if (canOctaveShift(s) && ((s.completedTrials.T3 && !s.activeTrial) || s.octaveShifts < 7)) {
    performOctaveShift(s, true);
  }
  tick(s, dt, { runAuto: true });
}

test('Balance Phase 1: First Run from 10 Flux to 1.00e100 Collapse is smooth and well-paced', () => {
  const s = createInitialState();
  let tShift1 = null;
  let tShift4 = null;
  let tCore1 = null;

  const maxSeconds = 900;
  while (s.stats.totalTimePlayed < maxSeconds && !canCollapse(s)) {
    simulateSmartStep(s, 0.5, true);
    if (tShift1 === null && s.octaveShifts >= 1) tShift1 = s.stats.totalTimePlayed;
    if (tShift4 === null && s.octaveShifts >= 4) tShift4 = s.stats.totalTimePlayed;
    if (tCore1 === null && s.resonanceCores >= 1) tCore1 = s.stats.totalTimePlayed;
  }

  console.log('[Balance Phase 1]', {
    tShift1: tShift1?.toFixed(1),
    tShift4: tShift4?.toFixed(1),
    tCore1: tCore1?.toFixed(1),
    tFirstCollapse: s.stats.totalTimePlayed.toFixed(1),
    coresAtCollapse: s.resonanceCores,
    shiftsAtCollapse: s.octaveShifts,
  });

  assert.equal(canCollapse(s), true, 'Should reach first Collapse within 15 minutes');
  // Pacing window: at least 60s so upgrades matter, under 420s so it never drags!
  assert.ok(s.stats.totalTimePlayed >= 60, `First collapse too fast: ${s.stats.totalTimePlayed}s`);
  assert.ok(s.stats.totalTimePlayed <= 420, `First collapse too slow: ${s.stats.totalTimePlayed}s`);
});

test('Balance Phase 2: Conduit Matrix, All 6 Trials, and Shatter the Googol progression', () => {
  const s = createInitialState();

  // Do early Collapses to unlock Trials (C0 + C_S1 + C_S2 + C_S3 = 7 Sparks + C_W1/C_E1)
  let safety = 0;
  const priorityNodes = ['C0', 'C_W1', 'C_E1', 'C_S1', 'C_S2', 'C_S3', 'C_E2', 'C_W3', 'C_S5', 'C_S4'];
  while (!s.conduit.C_S3 && safety < 4000) {
    safety++;
    simulateSmartStep(s, 0.5, true);
    if (canCollapse(s)) {
      performCollapse(s);
      for (const id of priorityNodes) buyConduitNodeOrPath(s, id);
    }
  }
  assert.equal(Boolean(s.conduit.C_S3), true, 'Unlocked Trials!');

  // Grab a couple cheap West/East boosters before tackling all 6 Trials
  for (let i = 0; i < 600 && !s.conduit.C_S5; i++) {
    simulateSmartStep(s, 0.5, true);
    if (canCollapse(s)) {
      performCollapse(s);
      for (const id of priorityNodes) buyConduitNodeOrPath(s, id);
    }
  }

  // Test all 6 Harmonic Trials!
  const trialTimes = {};
  for (const trial of TRIALS) {
    assert.equal(startTrial(s, trial.id), true, `Started ${trial.id}`);
    let t = 0;
    while (!canCollapse(s) && t < 300) {
      // In Trial IV (Entropy Decay), purchase slightly staggered so decay stays fresh
      if (trial.id === 'T4') {
        buyHarmonic(s, 1, '1');
        buyMaxAll(s);
      } else {
        simulateSmartStep(s, 0.5, true);
      }
      if (trial.id === 'T4') {
        if (canResonanceCore(s)) performResonanceCore(s, true);
        else if (canOctaveShift(s)) performOctaveShift(s, true);
        tick(s, 0.5, { runAuto: false });
      }
      t += 0.5;
    }
    trialTimes[trial.id] = t;
    assert.equal(canCollapse(s), true, `Trial ${trial.id} (${trial.name}) failed to complete in 300s (reached ${s.bestFluxThisCollapse.toString()} / ${trial.goal.toString()})`);
    performCollapse(s);
    for (const id of priorityNodes) buyConduitNodeOrPath(s, id);
  }

  console.log('[Balance Phase 2 - Trial Completion Seconds]', trialTimes);
  assert.equal(Object.keys(s.completedTrials).length, 6);
  assert.equal(Boolean(s.conduit.C_S5), true, 'Shatter the Googol unlocked!');
});

test('Balance Phase 3: Post-Shatter -> Astral Arbor -> Ascension -> Omega Chord Endgame', () => {
  const s = createInitialState();
  // Bootstrap post-Trials state
  for (const t of TRIALS) s.completedTrials[t.id] = true;
  for (const id of ['C0', 'C_W1', 'C_W2', 'C_W3', 'C_S1', 'C_S2', 'C_S3', 'C_S4', 'C_S5', 'C_E1', 'C_E2', 'C_E3']) {
    s.conduit[id] = 1;
  }
  s.collapses = 12;
  s.sparks = D(10);

  // Farm Sparks to unlock Astral Gateway (C_S9 = 500 Sparks)
  const allConduitIds = CONDUIT_TREE.map((n) => n.id);
  let simTime = 0;
  while (!s.conduit.C_S9 && simTime < 1200) {
    simulateSmartStep(s, 1.0, true);
    simTime += 1.0;
    // Collapse when pending sparks meaningfully upgrades our bank
    const pending = getPendingSparks(s);
    if (canCollapse(s) && (pending.gte(s.sparks.mul(1.8).add(5)) || s.stats.timeInCollapse > 25)) {
      performCollapse(s);
      for (const id of allConduitIds) buyConduitNodeOrPath(s, id);
    }
  }

  console.log('[Balance Phase 3A - To Astral Gateway]', {
    simTime,
    sparks: s.sparks.toString(),
    bestFlux: s.bestFluxEver.toString(),
  });
  assert.equal(Boolean(s.conduit.C_S9), true, 'Astral Gateway reached!');

  // Push through Astral Arbor (Apex + Equilibrium build -> A91 Celestial Ascension -> 1.80e308 Flux!)
  const arborPushBuild = ['A11', 'A21', 'A22', 'A31', 'A42', 'A52', 'A61', 'A72', 'A82', 'A91'];
  let arborTime = 0;
  while (!canAscend(s) && arborTime < 1500) {
    simulateSmartStep(s, 1.0, true);
    arborTime += 1.0;
    buyMaxAllGlyphs(s);
    for (const id of arborPushBuild) buyAstralNodeOrPath(s, id);
    buyConduitNodeOrPath(s, 'C_S6'); // repeatable spark doubler
    for (const id of allConduitIds) buyConduitNodeOrPath(s, id);

    const pending = getPendingSparks(s);
    if (!canAscend(s) && canCollapse(s) && pending.gte(s.sparks.mul(3).add(50)) && s.stats.timeInCollapse >= 12) {
      performCollapse(s);
    }
  }

  console.log('[Balance Phase 3B - To First Ascension (1.80e308 Flux)]', {
    arborTime,
    totalGlyphs: s.glyphsFluxBought + s.glyphsSparkBought,
    bestFlux: s.bestFluxEver.toString(),
    hasA91: Boolean(s.astral.A91),
  });
  assert.equal(canAscend(s), true, `Should reach First Ascension (1.80e308), got bestFlux=${s.bestFluxEver.toString()}, glyphs=${s.glyphsFluxBought + s.glyphsSparkBought}`);

  // Perform Ascensions, buy Aether Weavers, and unlock The Omega Chord (A121)!
  const endgameArbor = [...arborPushBuild, 'A41', 'A51', 'A73', 'A83', 'A101', 'A102', 'A111', 'A121'];
  let endTime = 0;
  while (!s.transcended && endTime < 2000) {
    if (canAscend(s) && (s.ascensions < 3 || s.stats.timeInAscension > 30)) {
      performAscension(s);
      for (let w = 4; w >= 1; w--) buyWeaver(s, w, true);
    }
    simulateSmartStep(s, 1.0, true);
    endTime += 1.0;
    buyMaxAllGlyphs(s);
    for (const id of allConduitIds) buyConduitNodeOrPath(s, id);
    for (const id of endgameArbor) buyAstralNodeOrPath(s, id);
    for (let w = 4; w >= 1; w--) buyWeaver(s, w, true);
  }

  console.log('[Balance Phase 3C - To Omega Chord Transcendence]', {
    endTime,
    ascensions: s.ascensions,
    bestFlux: s.bestFluxEver.toString(),
    transcended: s.transcended,
    achievementsUnlocked: Object.keys(s.achievements).length,
  });

  assert.equal(s.transcended, true, `Should unlock Omega Chord! glyphs=${s.glyphsFluxBought + s.glyphsSparkBought + s.glyphsAetherBought}, bestFlux=${s.bestFluxEver.toString()}`);
});
