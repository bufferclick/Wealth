import test from 'node:test';
import assert from 'node:assert/strict';
import { D } from '../src/core/decimal.mjs';
import { createInitialState, encodeSaveString, decodeSaveString } from '../src/core/state.mjs';
import {
  buyHarmonic,
  buyFrequency,
  buyMaxAll,
  performOctaveShift,
  performResonanceCore,
  performCollapse,
  buyConduitNodeOrPath,
  buyGlyph,
  buyAstralNodeOrPath,
  isAstralLaneLocked,
  respecAstralNow,
  saveAstralPreset,
  loadAstralPreset,
  startTrial,
  tick,
  simulateOfflineProgress,
} from '../src/core/engine.mjs';

test('Initial purchase and cascading production work cleanly', () => {
  const s = createInitialState();
  assert.equal(s.flux.eq(D(10)), true);

  const bought = buyHarmonic(s, 1, '1');
  assert.equal(bought, 1);
  assert.equal(s.flux.eq(D(0)), true);
  assert.equal(s.harmonics[0].bought, 1);

  tick(s, 5);
  assert.equal(s.flux.gt(D(5)), true);
});

test('O(1) Max bulk buy matches iterative buying accurately', () => {
  const s1 = createInitialState();
  s1.flux = D('5.43e55');
  buyHarmonic(s1, 1, 'max');

  const s2 = createInitialState();
  s2.flux = D('5.43e55');
  while (buyHarmonic(s2, 1, '1') > 0) {
    // iterative
  }

  assert.equal(s1.harmonics[0].bought, s2.harmonics[0].bought);
  // Remaining flux should agree closely
  assert.ok(Math.abs(s1.flux.log10() - s2.flux.log10()) < 1e-6 || (s1.flux.lt(1e45) && s2.flux.lt(1e45)));
});

test('Conduit Matrix path-buying purchases prerequisites automatically', () => {
  const s = createInitialState();
  s.sparks = D(20);
  const ok = buyConduitNodeOrPath(s, 'C_S3'); // Needs C0 (1) + C_S1 (1) + C_S2 (2) + C_S3 (3) = 7
  assert.equal(ok, true);
  assert.equal(s.sparks.eq(D(13)), true);
  assert.equal(Boolean(s.conduit.C0 && s.conduit.C_S1 && s.conduit.C_S2 && s.conduit.C_S3), true);
});

test('Astral Arbor enforces exclusive forks, Dual Mastery, Respec, and Presets', () => {
  const s = createInitialState();
  s.conduit.C_S9 = 1;
  s.bonusGlyphs = 40;

  // Buy path down to Low-Band Architecture A51 (A11[1] + A21[2] + A31[3] + A41[3] + A51[5] = 14)
  assert.equal(buyAstralNodeOrPath(s, 'A51'), true);
  assert.equal(Boolean(s.astral.A41 && s.astral.A51), true);

  // Other lanes in 'arch' group must now be locked!
  assert.equal(isAstralLaneLocked(s, 'A42'), true);
  assert.equal(isAstralLaneLocked(s, 'A43'), true);
  assert.equal(buyAstralNodeOrPath(s, 'A42'), false);

  // Save to Preset 0, Respec, verify full Glyph refund, then load Preset 0!
  saveAstralPreset(s, 0, 'Low-Band Push');
  assert.equal(respecAstralNow(s), true);
  assert.equal(Object.keys(s.astral).length, 0);
  assert.equal(isAstralLaneLocked(s, 'A42'), false);

  // Pick Apex lane instead!
  assert.equal(buyAstralNodeOrPath(s, 'A52'), true);
  assert.equal(Boolean(s.astral.A52), true);
  assert.equal(isAstralLaneLocked(s, 'A41'), true);

  // Load Preset 0 with respecFirst = true
  const count = loadAstralPreset(s, 0, true);
  assert.ok(count >= 5);
  assert.equal(Boolean(s.astral.A51), true);
  assert.equal(Boolean(s.astral.A52), false);

  // Unlock Dual Architecture (A101) post-Ascension -> now 2 lanes are allowed!
  s.ascensions = 1;
  s.bonusGlyphs = 100;
  assert.equal(buyAstralNodeOrPath(s, 'A101'), true);
  assert.equal(isAstralLaneLocked(s, 'A42'), false);
  assert.equal(buyAstralNodeOrPath(s, 'A52'), true);
  // Third lane still locked (max 2)!
  assert.equal(isAstralLaneLocked(s, 'A43'), true);
});

test('Save export/import and offline progress preserve state accurately', () => {
  const s = createInitialState();
  s.flux = D('1.23e185');
  s.sparks = D('4.56e12');
  s.conduit.C0 = 1;
  s.conduit.C_S5 = 1;
  s.harmonics[0].amount = D('1e50');
  s.harmonics[0].bought = 120;

  const code = encodeSaveString(s);
  const loaded = decodeSaveString(code);
  assert.equal(loaded.flux.eq(s.flux), true);
  assert.equal(loaded.sparks.eq(s.sparks), true);
  assert.equal(loaded.harmonics[0].bought, 120);

  const report = simulateOfflineProgress(loaded, 600);
  assert.ok(report.fluxGained.gt(0));
});
