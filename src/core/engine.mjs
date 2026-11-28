import { Decimal, D } from './decimal.mjs';
import {
  HARMONICS,
  AETHER_WEAVERS,
  CONDUIT_TREE,
  CONDUIT_MAP,
  ASTRAL_TREE,
  ASTRAL_MAP,
  TRIALS,
  TRIAL_MAP,
  ACHIEVEMENTS,
  COLLAPSE_FLUX_GOAL,
  ASCENSION_FLUX_GOAL,
} from './data.mjs';

// ============================================================================
// Upgrade & Milestone Queries
// ============================================================================

export function conduitLevel(state, id) {
  return Number(state.conduit[id] || 0);
}

export function hasConduit(state, id) {
  return conduitLevel(state, id) > 0;
}

export function hasAstral(state, id) {
  return Boolean(state.astral[id]);
}

export function isBarrierShattered(state) {
  return hasConduit(state, 'C_S5') && !state.activeTrial;
}

export function isAstralUnlocked(state) {
  return hasConduit(state, 'C_S9') || state.ascensions > 0 || getTotalGlyphs(state) > 0;
}

export function isAscensionUnlocked(state) {
  return hasAstral(state, 'A91') || state.ascensions > 0;
}

export function getTotalGlyphs(state) {
  return (
    state.glyphsFluxBought +
    state.glyphsSparkBought +
    state.glyphsAetherBought +
    state.bonusGlyphs
  );
}

export function getSpentGlyphs(state) {
  let sum = 0;
  for (const id of Object.keys(state.astral)) {
    if (state.astral[id] && ASTRAL_MAP[id]) {
      sum += ASTRAL_MAP[id].cost;
    }
  }
  return sum;
}

export function getAvailableGlyphs(state) {
  return Math.max(0, getTotalGlyphs(state) - getSpentGlyphs(state));
}

export function getStartingFlux(state) {
  if (hasConduit(state, 'C_S4')) return D('1e5');
  if (hasConduit(state, 'C0')) return D(100);
  return D(10);
}

export function getFreeOctaveShifts(state) {
  if (state.activeTrial === 'T6' || state.activeTrial === 'T3') return 0;
  return hasConduit(state, 'C_W3') ? 2 : 0;
}

export function getEffectiveOctaveShifts(state) {
  return state.octaveShifts + getFreeOctaveShifts(state);
}

export function getFreeResonanceCores(state) {
  if (state.activeTrial === 'T6') return 0;
  let free = 0;
  if (hasAstral(state, 'A51')) {
    free += Math.min(8, Math.floor(state.harmonics[0].bought / 160));
  }
  if (hasAstral(state, 'A61')) {
    free += Math.min(10, Math.floor(getTotalGlyphs(state) / 8));
  }
  return free;
}

export function getEffectiveCoreCount(state) {
  return state.resonanceCores + getFreeResonanceCores(state);
}

export function getCoreStrength(state) {
  let str = 1.0;
  if (hasConduit(state, 'C_W6')) str *= 1.18;
  if (hasAstral(state, 'A31')) str *= 1.15;
  return str;
}

// ============================================================================
// Achievements Multiplier
// ============================================================================

export function getAchievementBonus(state) {
  let count = 0;
  const rowCounts = [0, 0, 0, 0, 0];
  for (const ach of ACHIEVEMENTS) {
    if (state.achievements[ach.id]) {
      count++;
      rowCounts[ach.row]++;
    }
  }
  let completedRows = 0;
  for (let r = 1; r <= 4; r++) {
    if (rowCounts[r] >= 8) completedRows++;
  }
  return Decimal.from(1.04).pow(count).mul(Decimal.from(1.35).pow(completedRows));
}

// ============================================================================
// Waveform & Overdrive Calculations
// ============================================================================

function computeSingleWaveformEffect(waveId, tier, hasShaper, noPenalty) {
  let hMult = 1.0;
  let freqBonus = 0;

  if (waveId === 'sine') {
    hMult = 1.45;
    freqBonus = 0.12;
  } else if (waveId === 'saw') {
    if (tier >= 5) hMult = 2.8;
    else if (tier <= 2) hMult = 0.8;
  } else if (waveId === 'pulse') {
    if (tier <= 2) hMult = 3.0;
    else if (tier >= 5) hMult = 0.7;
  }

  if (hasShaper) {
    if (hMult > 1) hMult = 1 + (hMult - 1) * 2;
    else if (hMult < 1) hMult = 1 - (1 - hMult) * 0.5;
    freqBonus *= 2;
  }

  if (noPenalty && hMult < 1) {
    hMult = 1.0;
  }

  return { hMult, freqBonus };
}

export function getWaveformTierMultiplier(state, tier) {
  const hasShaper = hasConduit(state, 'C_E3');
  const hasCoherence = hasConduit(state, 'C_E6');
  const superposed = hasAstral(state, 'A111');

  if (superposed) {
    const s = computeSingleWaveformEffect('sine', tier, true, true);
    const w = computeSingleWaveformEffect('saw', tier, true, true);
    const p = computeSingleWaveformEffect('pulse', tier, true, true);
    return s.hMult * w.hMult * p.hMult * 2.5;
  }

  const active = computeSingleWaveformEffect(state.waveform, tier, hasShaper, hasCoherence);
  let mult = active.hMult;

  if (hasCoherence) {
    for (const id of ['sine', 'saw', 'pulse']) {
      if (id === state.waveform) continue;
      const other = computeSingleWaveformEffect(id, tier, hasShaper, true);
      if (other.hMult > 1) {
        mult *= 1 + (other.hMult - 1) * 0.45;
      }
    }
  }
  return mult;
}

export function getWaveformFrequencyBonus(state) {
  const hasShaper = hasConduit(state, 'C_E3');
  const hasCoherence = hasConduit(state, 'C_E6');
  const superposed = hasAstral(state, 'A111');

  const sineBase = hasShaper ? 0.24 : 0.12;
  if (superposed) return sineBase * 2.0;
  if (state.waveform === 'sine') return sineBase;
  if (hasCoherence) return sineBase * 0.45;
  return 0;
}

export function getOverdriveMultiplier(state) {
  const baseSurge = hasConduit(state, 'C_E1') ? 8.0 : 4.0;
  let mult = 1.0;

  if (state.overdriveTimer > 0) {
    mult = baseSurge;
  } else if (hasConduit(state, 'C_E5')) {
    mult = baseSurge * 0.5;
  }

  let dec = D(mult);
  if (mult > 1 && hasAstral(state, 'A81')) {
    dec = dec.pow(2.6);
  }
  return dec;
}

// ============================================================================
// Frequency (Tickspeed) Calculations
// ============================================================================

export function getFreeFrequencyLevels(state) {
  if (state.activeTrial === 'T2') return 0;
  let free = 0;
  if (state.completedTrials.T2) {
    const s = getEffectiveOctaveShifts(state);
    free += Math.floor(s <= 10 ? s * 1.5 : 15 + Math.sqrt(s - 10) * 4);
  }
  if (state.aetherShards.gte(1)) {
    const logShards = Math.max(0, state.aetherShards.log10());
    free += Math.floor(Math.pow(logShards, 1.2) * 3.2);
  }
  return free;
}

export function getFrequencyPerLevelBase(state) {
  const rawEff = getEffectiveCoreCount(state) * getCoreStrength(state);
  const curvedEff = rawEff <= 10 ? rawEff : 10 + Math.pow(rawEff - 10, 0.68) * 2.1;
  let base = 1.14 + 0.04 * curvedEff;
  if (hasAstral(state, 'A43')) base += 0.035;
  if (hasAstral(state, 'A53')) {
    const s = Math.min(30, getEffectiveOctaveShifts(state));
    base += 0.0025 * s;
  }
  base *= 1 + getWaveformFrequencyBonus(state) * 0.15;
  return base;
}

export function getGlobalFrequencyMultiplier(state) {
  if (state.activeTrial === 'T2') return D(1);
  const totalLevels = state.frequencyBought + getFreeFrequencyLevels(state);
  if (totalLevels <= 0) return D(1);
  return D(getFrequencyPerLevelBase(state)).pow(totalLevels);
}

export function getFrequencyCostScale(state) {
  return hasConduit(state, 'C_E4') ? D(7.5) : D(10);
}

export function getFrequencyCost(state, level = state.frequencyBought) {
  const baseScale = getFrequencyCostScale(state).log10();
  const superExp = level > 85 ? Math.pow(level - 85, 1.85) * 0.045 : 0;
  return Decimal.pow10(2 + level * baseScale + superExp);
}

// ============================================================================
// Harmonic Unlocks, Costs & Multipliers
// ============================================================================

export function isHarmonicUnlocked(state, tier) {
  if (state.activeTrial === 'T3' && tier > 4) return false;
  const def = HARMONICS[tier - 1];
  if (!def) return false;
  if (getEffectiveOctaveShifts(state) < def.reqShifts) return false;
  if (tier === 1) return true;
  // Once a tier is unlocked by shifts, require buying at least 1 of the tier below (unless already collapsed)
  if (state.collapses > 0 || state.ascensions > 0) return true;
  return state.harmonics[tier - 2].bought > 0 || state.harmonics[tier - 1].bought > 0;
}

export function getHarmonicSetCostMult(state, tier) {
  const def = HARMONICS[tier - 1];
  let mult = def.costMult;
  if (state.activeTrial === 'T5') {
    mult = mult.pow(1.25);
  }
  if (state.completedTrials.T5) {
    mult = mult.pow(0.94);
  }
  return mult;
}

export function getHarmonicBaseCost(state, tier) {
  const def = HARMONICS[tier - 1];
  let base = def.baseCost;
  if (tier >= 7 && hasAstral(state, 'A42')) {
    base = Decimal.max(D(1), base.div(D('1e12')));
  }
  return base;
}

export function getHarmonicUnitCost(state, tier, bought = state.harmonics[tier - 1].bought) {
  const rank = Math.floor(bought / 10);
  const baseLog = getHarmonicBaseCost(state, tier).log10();
  const multLog = getHarmonicSetCostMult(state, tier).log10();
  const superExp = rank > 11 ? Math.pow(rank - 11, 1.72) * 0.78 : 0;
  return Decimal.pow10(baseLog + rank * multLog + superExp);
}

export function getPer10Multiplier(state, tier) {
  let per10 = 2.25;
  if (hasConduit(state, 'C_W1')) per10 += 0.35;
  if (state.completedTrials.T4) per10 += 0.25;
  if (tier === 1 && state.completedTrials.T1) per10 *= 1.6;
  return per10;
}

export function getHarmonicMultiplier(state, tier) {
  const hState = state.harmonics[tier - 1];
  const bought = hState.bought;
  const ranks = Math.floor(bought / 10);
  const rem = bought % 10;

  // 1. Purchase & Resonance Lock (per-10) multiplier
  let mult = D(getPer10Multiplier(state, tier)).pow(ranks).mul(1 + rem * 0.06);

  // 2. Octave Shifts cascade
  const effShifts = getEffectiveOctaveShifts(state);
  const shiftPower = hasConduit(state, 'C_W5') ? 3.2 : 2.4;
  const shiftsApplying = Math.max(0, effShifts - Math.max(0, tier - 4));
  if (shiftsApplying > 0) {
    mult = mult.mul(D(shiftPower).pow(shiftsApplying));
  }

  // 3. Waveform & Overdrive
  mult = mult.mul(getWaveformTierMultiplier(state, tier));
  mult = mult.mul(getOverdriveMultiplier(state));

  // 4. Conduit Matrix bonuses
  if (hasConduit(state, 'C0')) {
    mult = mult.mul(3.5);
  }
  if (hasConduit(state, 'C_W2')) {
    const c = state.collapses;
    const collapseBonus = 1 + Math.min(c, 100) * 0.85 + Math.sqrt(Math.max(0, c - 100)) * 5;
    mult = mult.mul(collapseBonus);
  }
  if (tier === 8 && hasConduit(state, 'C_W4')) {
    mult = mult.mul(D(1 + state.harmonics[0].bought).pow(0.75));
  }
  if (hasConduit(state, 'C_E2') && state.sparks.gt(0)) {
    mult = mult.mul(state.sparks.pow(0.28).add(1));
  }
  if (hasConduit(state, 'C_S7') && state.echoes.gt(0)) {
    mult = mult.mul(state.echoes.add(1).pow(0.45));
  }

  // 5. Astral Arbor bonuses
  const effCores = getEffectiveCoreCount(state);
  if (hasAstral(state, 'A11')) {
    const speedCoupling = Decimal.min(D('1e40'), getGlobalFrequencyMultiplier(state).pow(0.12));
    mult = mult.mul(speedCoupling);
  }
  if (hasAstral(state, 'A21') && effCores > 0) {
    mult = mult.mul(D(4).pow(effCores));
  }
  if (tier >= 7 && hasAstral(state, 'A42') && effCores > 0) {
    mult = mult.mul(D(25).pow(effCores));
  }
  if (tier === 8 && hasAstral(state, 'A52')) {
    mult = mult.mul(D('1e4'));
  }
  if (hasAstral(state, 'A71')) {
    mult = mult.mul(D(10).pow(state.momentum * 0.05));
  }
  if (hasAstral(state, 'A72')) {
    mult = mult.mul(D('1e4'));
  }
  if (hasAstral(state, 'A73')) {
    mult = mult.mul(D(1 + state.stats.timeInCollapse).pow(2.2));
  }
  if (tier >= 5 && hasAstral(state, 'A83')) {
    mult = mult.mul(D('1e4'));
  }

  // 6. Achievements
  mult = mult.mul(getAchievementBonus(state));

  // 7. Trial Modifiers
  if (state.activeTrial === 'T1') {
    if (tier === 1) mult = mult.div(1000);
    else mult = mult.mul(3);
  }
  if (state.activeTrial === 'T4') {
    const t = Math.min(1, state.decayTimer / 8);
    const decayFactor = 50 * Math.pow(0.00002, t); // 50 -> 0.001 over 8s
    mult = mult.mul(decayFactor);
  }

  // 8. Exponential Power Capstones (applied last!)
  if (tier <= 2 && hasAstral(state, 'A41') && mult.gt(1)) {
    mult = mult.pow(1.05);
  }
  if (hasAstral(state, 'A121') && mult.gt(1)) {
    mult = mult.pow(1.06);
  }

  return mult;
}

export function getFluxPerSecond(state) {
  const h1 = state.harmonics[0];
  if (h1.amount.lte(0)) return D(0);
  return h1.amount.mul(getHarmonicMultiplier(state, 1)).mul(getGlobalFrequencyMultiplier(state));
}

export function getTierProductionPerSecond(state, tier) {
  // Returns how much of (tier - 1) is produced per second by `tier` (or Flux for tier 1)
  if (tier === 1) return getFluxPerSecond(state);
  const h = state.harmonics[tier - 1];
  if (h.amount.lte(0)) return D(0);
  return h.amount
    .mul(getHarmonicMultiplier(state, tier))
    .mul(getGlobalFrequencyMultiplier(state))
    .mul(0.25);
}

// ============================================================================
// Fast O(1) Purchase Quotes & Execution
// ============================================================================

export function getHarmonicPurchaseQuote(state, tier, mode = state.settings.buyMode) {
  if (!isHarmonicUnlocked(state, tier)) {
    return { count: 0, cost: getHarmonicUnitCost(state, tier), nextCost: getHarmonicUnitCost(state, tier), canAfford: false };
  }

  const hState = state.harmonics[tier - 1];
  const bought = hState.bought;
  const remInRank = 10 - (bought % 10);
  const unitCost = getHarmonicUnitCost(state, tier, bought);

  if (mode === '1') {
    return {
      count: state.flux.gte(unitCost) ? 1 : 0,
      cost: unitCost,
      displayCost: unitCost,
      targetCount: 1,
      canAfford: state.flux.gte(unitCost),
    };
  }

  if (mode === 'until10' || mode === '10') {
    const wanted = mode === '10' ? 10 : remInRank;
    if (wanted <= remInRank) {
      const fullCost = unitCost.mul(wanted);
      if (state.flux.gte(fullCost)) {
        return { count: wanted, cost: fullCost, displayCost: fullCost, targetCount: wanted, canAfford: true };
      }
      // Allow partial purchase if player can afford at least 1 unit!
      const affordableUnits = Math.min(wanted, Math.floor(state.flux.div(unitCost).toNumber()));
      if (affordableUnits >= 1) {
        const partCost = unitCost.mul(affordableUnits);
        return { count: affordableUnits, cost: partCost, displayCost: fullCost, targetCount: wanted, canAfford: true };
      }
      return { count: 0, cost: fullCost, displayCost: fullCost, targetCount: wanted, canAfford: false };
    } else {
      // mode === '10' crossing rank boundary
      const nextUnitCost = getHarmonicUnitCost(state, tier, bought + remInRank);
      const total10Cost = unitCost.mul(remInRank).add(nextUnitCost.mul(10 - remInRank));
      if (state.flux.gte(total10Cost)) {
        return { count: 10, cost: total10Cost, displayCost: total10Cost, targetCount: 10, canAfford: true };
      }
      return { count: 0, cost: total10Cost, displayCost: total10Cost, targetCount: 10, canAfford: false };
    }
  }

  // mode === 'max' -> O(1) geometric series bulk purchase
  if (state.flux.lt(unitCost)) {
    return { count: 0, cost: unitCost, displayCost: unitCost, targetCount: remInRank, canAfford: false };
  }

  let budget = state.flux.clone();
  let totalCount = 0;
  let totalCost = D(0);

  // Step 1: Finish current partial rank
  const finishRankCost = unitCost.mul(remInRank);
  if (budget.lt(finishRankCost)) {
    const n = Math.max(1, Math.min(remInRank - 1, Math.floor(budget.div(unitCost).toNumber())));
    const c = unitCost.mul(n);
    return { count: n, cost: c, displayCost: c, targetCount: n, canAfford: true };
  }

  budget = budget.sub(finishRankCost);
  totalCost = totalCost.add(finishRankCost);
  totalCount += remInRank;

  // Step 2: Monotonic doubling + binary search across full sets of 10 (handles super-scaling!)
  const startRank = Math.floor((bought + remInRank) / 10);
  const setCostAt = (rankIdx) => getHarmonicUnitCost(state, tier, rankIdx * 10).mul(10);
  const S0 = setCostAt(startRank);

  if (budget.gte(S0)) {
    const sumSetsCost = (sets) => {
      if (sets <= 0) return D(0);
      // Since each set increases by >400x, summing the top 8 sets is exact to 17 significant digits
      const fromIdx = Math.max(0, sets - 8);
      let sum = D(0);
      for (let k = fromIdx; k < sets; k++) {
        sum = sum.add(setCostAt(startRank + k));
      }
      return sum;
    };

    let lo = 1;
    let hi = 1;
    while (hi < 100000 && sumSetsCost(hi).lte(budget)) {
      lo = hi;
      hi *= 2;
    }
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (sumSetsCost(mid).lte(budget)) lo = mid;
      else hi = mid - 1;
    }

    const estSets = lo;
    const sc = sumSetsCost(estSets);
    budget = Decimal.max(D(0), budget.sub(sc));
    totalCost = totalCost.add(sc);
    totalCount += estSets * 10;

    // Step 3: Remaining partial units in the next rank
    const nextRankUnit = getHarmonicUnitCost(state, tier, (startRank + estSets) * 10);
    if (budget.gte(nextRankUnit)) {
      const extra = Math.min(9, Math.floor(budget.div(nextRankUnit).toNumber()));
      if (extra > 0) {
        const ec = nextRankUnit.mul(extra);
        totalCost = totalCost.add(ec);
        totalCount += extra;
      }
    }
  }

  return {
    count: totalCount,
    cost: totalCost,
    displayCost: totalCost,
    targetCount: totalCount,
    canAfford: totalCount > 0,
  };
}

export function buyHarmonic(state, tier, mode = state.settings.buyMode) {
  const quote = getHarmonicPurchaseQuote(state, tier, mode);
  if (!quote.canAfford || quote.count <= 0) return 0;

  state.flux = Decimal.max(D(0), state.flux.sub(quote.cost));
  const hState = state.harmonics[tier - 1];
  hState.bought += quote.count;
  hState.amount = hState.amount.add(quote.count);

  // Charge Overdrive capacitor & reset Trial IV decay
  const capGain = Math.min(25, quote.count * (hasConduit(state, 'C_E1') ? 4 : 2));
  state.capacitor = Math.min(100, state.capacitor + capGain);
  state.decayTimer = 0;

  return quote.count;
}

export function buyFrequency(state, max = false) {
  if (state.activeTrial === 'T2') return 0;
  const c0 = getFrequencyCost(state);
  if (state.flux.lt(c0)) return 0;

  if (!max) {
    state.flux = Decimal.max(D(0), state.flux.sub(c0));
    state.frequencyBought += 1;
    state.decayTimer = 0;
    return 1;
  }

  const startLvl = state.frequencyBought;
  const sumCost = (k) => {
    if (k <= 0) return D(0);
    const fromIdx = Math.max(0, k - 22);
    let sum = D(0);
    for (let i = fromIdx; i < k; i++) {
      sum = sum.add(getFrequencyCost(state, startLvl + i));
    }
    return sum;
  };

  let lo = 1;
  let hi = 1;
  while (hi < 100000 && sumCost(hi).lte(state.flux)) {
    lo = hi;
    hi *= 2;
  }
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (sumCost(mid).lte(state.flux)) lo = mid;
    else hi = mid - 1;
  }

  const n = lo;
  state.flux = Decimal.max(D(0), state.flux.sub(sumCost(n)));
  state.frequencyBought += n;
  state.decayTimer = 0;
  return n;
}

export function buyMaxAll(state) {
  let boughtTotal = 0;
  boughtTotal += buyFrequency(state, true);
  // Buy from highest tier down or lowest up? Buying 8 -> 1 secures rare upper tiers first!
  for (let tier = 8; tier >= 1; tier--) {
    boughtTotal += buyHarmonic(state, tier, 'max');
  }
  boughtTotal += buyFrequency(state, true);
  return boughtTotal;
}

// ============================================================================
// Active Synthesizer Controls: Waveform & Overdrive / Phase Pulse
// ============================================================================

export function setWaveform(state, waveId) {
  if (!['sine', 'saw', 'pulse'].includes(waveId)) return false;
  if (state.waveform === waveId) return false;
  state.waveform = waveId;
  state.stats.waveformSwitches += 1;
  if (hasAstral(state, 'A71')) {
    state.momentum = Math.min(100, state.momentum + 22);
  }
  return true;
}

export function triggerPulseOrOverdrive(state) {
  if (state.capacitor >= 100 && state.overdriveTimer <= 0) {
    state.capacitor = 0;
    state.overdriveTimer = 14;
    state.stats.overdrivesTriggered += 1;
    if (hasAstral(state, 'A71')) {
      state.momentum = Math.min(100, state.momentum + 45);
    }
    return { type: 'overdrive' };
  }

  // Phase Pulse: tactile active nudge + Capacitor charge!
  const chargeBoost = hasAstral(state, 'A81') ? 28 : hasConduit(state, 'C_E1') ? 18 : 10;
  state.capacitor = Math.min(100, state.capacitor + chargeBoost);
  if (hasAstral(state, 'A71')) {
    state.momentum = Math.min(100, state.momentum + 14);
  }
  const prod = getFluxPerSecond(state);
  const gain = Decimal.max(D(2), prod.mul(0.6));
  addFlux(state, gain);

  // Auto-fire if Perpetual Surge or user hit 100%
  if (state.capacitor >= 100 && state.overdriveTimer <= 0) {
    state.capacitor = 0;
    state.overdriveTimer = 14;
    state.stats.overdrivesTriggered += 1;
    return { type: 'overdrive', gain };
  }

  return { type: 'pulse', gain };
}

// ============================================================================
// Soft Resets: Octave Shift & Resonance Core
// ============================================================================

export function getOctaveShiftRequirement(state) {
  if (state.activeTrial === 'T3') {
    return { tier: 4, count: 20 + state.octaveShifts * 15, blocked: false };
  }
  if (state.activeTrial === 'T6' && state.octaveShifts >= 4) {
    return { tier: 8, count: Infinity, blocked: true, reason: 'Max 4 Shifts in Trial VI' };
  }

  const effBefore = state.octaveShifts + getFreeOctaveShifts(state);
  if (effBefore < 4) {
    return { tier: 4 + effBefore, count: 20, blocked: false };
  }
  const discount = hasConduit(state, 'C_W5') ? 5 : 0;
  const extraShifts = effBefore - 4;
  const distant = extraShifts > 5 ? Math.floor(Math.pow(extraShifts - 5, 1.85) * 6) : 0;
  const count = Math.max(10, 20 + extraShifts * 15 + distant - discount);
  return { tier: 8, count, blocked: false };
}

export function canOctaveShift(state) {
  const req = getOctaveShiftRequirement(state);
  if (req.blocked) return false;
  const h = state.harmonics[req.tier - 1];
  return h && h.bought >= req.count;
}

export function resetHarmonicsState(state) {
  state.flux = getStartingFlux(state);
  for (const h of state.harmonics) {
    h.amount = D(0);
    h.bought = 0;
  }
  state.frequencyBought = 0;
  state.decayTimer = 0;
}

export function performOctaveShift(state, bulk = false) {
  if (!canOctaveShift(state)) return 0;

  // Trial III reward: Octave Shifts no longer reset anything outside Trials!
  const noReset = Boolean(state.completedTrials.T3) && !state.activeTrial;

  if (noReset && bulk) {
    let gained = 0;
    while (canOctaveShift(state) && gained < 500) {
      state.octaveShifts += 1;
      gained++;
    }
    return gained;
  }

  state.octaveShifts += 1;
  if (!noReset) {
    resetHarmonicsState(state);
  }
  return 1;
}

export function getResonanceCoreRequirement(state) {
  if (state.activeTrial === 'T3') {
    return { tier: 4, count: 55 + state.resonanceCores * 30, blocked: false };
  }
  if (state.activeTrial === 'T6' && state.resonanceCores >= 1) {
    return { tier: 8, count: Infinity, blocked: true, reason: 'Max 1 Core in Trial VI' };
  }

  const c = state.resonanceCores;
  const discount = hasAstral(state, 'A31') ? 4 : 0;
  const superScale = c > 4 ? Math.floor(Math.pow(c - 4, 2.05) * 9) : 0;
  const count = Math.max(10, Math.round(20 + c * 22 + superScale - discount));
  return { tier: 8, count, blocked: false };
}

export function canResonanceCore(state) {
  const req = getResonanceCoreRequirement(state);
  if (req.blocked) return false;
  const h = state.harmonics[req.tier - 1];
  return h && h.bought >= req.count;
}

export function performResonanceCore(state, bulk = false) {
  if (!canResonanceCore(state)) return 0;
  const noReset = Boolean(state.completedTrials.T6) && !state.activeTrial;

  if (noReset && bulk) {
    let gained = 0;
    while (canResonanceCore(state) && gained < 200) {
      state.resonanceCores += 1;
      gained++;
    }
    return gained;
  }

  state.resonanceCores += 1;
  if (!noReset) {
    state.octaveShifts = 0;
    resetHarmonicsState(state);
  }
  return 1;
}

// ============================================================================
// Prestige Layer 1: Collapse & Sparks (✦)
// ============================================================================

export function getCollapseGoal(state) {
  if (state.activeTrial && TRIAL_MAP[state.activeTrial]) {
    return TRIAL_MAP[state.activeTrial].goal;
  }
  return COLLAPSE_FLUX_GOAL;
}

export function canCollapse(state) {
  return state.bestFluxThisCollapse.gte(getCollapseGoal(state));
}

export function getPendingSparks(state) {
  if (!canCollapse(state)) return D(0);

  // Pre-shatter (or inside a Trial): crisp integer Spark reward + Core bonus
  if (!hasConduit(state, 'C_S5')) {
    const coreBonus = Math.max(0, state.resonanceCores - 1);
    return D(1 + coreBonus);
  }

  const peak = Decimal.max(state.bestFluxThisCollapse, COLLAPSE_FLUX_GOAL);
  const logDiff = Math.max(0, peak.log10() - 100);
  const divisor = hasAstral(state, 'A22') ? 22 : 26;

  let sparks = Decimal.pow10(logDiff / divisor);

  // Spark Amplifier repeatable node (C_S6)
  const ampLvl = conduitLevel(state, 'C_S6');
  if (ampLvl > 0) {
    sparks = sparks.mul(D(2).pow(ampLvl));
  }

  // Resonant Yield (C_S8)
  if (hasConduit(state, 'C_S8')) {
    sparks = sparks.mul(D(1 + getEffectiveCoreCount(state)).pow(1.75));
  }

  // Astral Arbor Spark multipliers
  if (hasAstral(state, 'A22')) sparks = sparks.mul(5);
  if (hasAstral(state, 'A52')) {
    sparks = sparks.mul(D(1 + state.harmonics[7].bought).pow(1.6));
  }
  if (hasAstral(state, 'A61')) sparks = sparks.mul(15);
  if (hasAstral(state, 'A71')) sparks = sparks.mul(1 + state.momentum * 0.59);
  if (hasAstral(state, 'A72')) sparks = sparks.mul(40);
  if (hasAstral(state, 'A73')) {
    sparks = sparks.mul(D(1 + state.stats.timeInCollapse).pow(0.95));
  }

  return sparks.floor().max(D(1));
}

export function performCollapse(state) {
  if (!canCollapse(state)) return null;

  let gainedSparks = getPendingSparks(state);
  let completedTrialId = null;

  if (state.activeTrial) {
    const tid = state.activeTrial;
    if (!state.completedTrials[tid]) {
      state.completedTrials[tid] = true;
      completedTrialId = tid;
      // First-time Trial completion bounty!
      gainedSparks = gainedSparks.add(4);
    }
    state.activeTrial = null;
  }

  state.sparks = state.sparks.add(gainedSparks);
  state.totalSparks = state.totalSparks.add(gainedSparks);
  state.collapses += 1;

  if (state.stats.timeInCollapse < state.stats.fastestCollapse) {
    state.stats.fastestCollapse = Math.max(0.05, state.stats.timeInCollapse);
  }

  // Optional Astral Arbor Respec on Collapse
  if (state.respecOnCollapse) {
    state.astral = {};
    state.respecOnCollapse = false;
    state.stats.respecsUsed += 1;
  }

  // Reset Collapse-scoped state
  state.octaveShifts = 0;
  state.resonanceCores = 0;
  state.echoes = D(0);
  state.overdriveTimer = 0;
  state.momentum = 0;
  state.stats.timeInCollapse = 0;
  resetHarmonicsState(state);
  state.bestFluxThisCollapse = state.flux.clone();

  checkAchievements(state);

  return { gainedSparks, completedTrialId };
}

// ============================================================================
// Trials Entry / Exit
// ============================================================================

export function startTrial(state, trialId) {
  if (!hasConduit(state, 'C_S3') || !TRIAL_MAP[trialId]) return false;
  state.activeTrial = trialId;
  state.octaveShifts = 0;
  state.resonanceCores = 0;
  state.echoes = D(0);
  state.overdriveTimer = 0;
  state.momentum = 0;
  state.stats.timeInCollapse = 0;
  resetHarmonicsState(state);
  state.bestFluxThisCollapse = state.flux.clone();
  return true;
}

export function exitTrial(state) {
  if (!state.activeTrial) return false;
  state.activeTrial = null;
  state.octaveShifts = 0;
  state.resonanceCores = 0;
  state.echoes = D(0);
  state.stats.timeInCollapse = 0;
  resetHarmonicsState(state);
  state.bestFluxThisCollapse = state.flux.clone();
  return true;
}

// ============================================================================
// Upgrade Tree I: THE CONDUIT MATRIX
// ============================================================================

export function getConduitNodeCost(state, nodeId) {
  const node = CONDUIT_MAP[nodeId];
  if (!node) return D(Infinity);
  if (!node.repeatable) return node.cost;
  const lvl = conduitLevel(state, nodeId);
  return node.cost.mul(node.costScale.pow(lvl));
}

export function areConduitReqsMet(state, nodeId, extraOwnedSet = null) {
  const node = CONDUIT_MAP[nodeId];
  if (!node) return false;
  if (node.reqs.length === 0) return true;
  const isOwned = (id) => hasConduit(state, id) || Boolean(extraOwnedSet && extraOwnedSet.has(id));
  if (node.reqMode === 'any') {
    return node.reqs.some(isOwned);
  }
  return node.reqs.every(isOwned);
}

export function canBuyConduitNode(state, nodeId) {
  const node = CONDUIT_MAP[nodeId];
  if (!node) return false;
  const lvl = conduitLevel(state, nodeId);
  if (!node.repeatable && lvl >= 1) return false;
  if (node.repeatable && lvl >= (node.maxLevel || 100)) return false;
  if (!areConduitReqsMet(state, nodeId)) return false;
  return state.sparks.gte(getConduitNodeCost(state, nodeId));
}

export function findConduitPath(state, targetId) {
  const target = CONDUIT_MAP[targetId];
  if (!target) return null;
  if (hasConduit(state, targetId) && !target.repeatable) return { nodes: [], totalCost: D(0) };

  // Compute minimal prerequisite list recursively
  const visited = new Set();
  function resolveChain(id, pickedSoFar) {
    if (hasConduit(state, id) && id !== targetId) return [];
    if (pickedSoFar.has(id)) return [];
    const n = CONDUIT_MAP[id];
    if (!n) return null;

    const nextPicked = new Set(pickedSoFar);
    if (n.reqs.length === 0) {
      return [id];
    }

    if (n.reqMode === 'any') {
      // If any req is already owned, no extra req needed!
      if (n.reqs.some((r) => hasConduit(state, r) || nextPicked.has(r))) {
        return [id];
      }
      // Pick cheapest prerequisite sub-chain
      let bestChain = null;
      let bestCost = null;
      for (const r of n.reqs) {
        if (visited.has(`${id}->${r}`)) continue;
        visited.add(`${id}->${r}`);
        const sub = resolveChain(r, nextPicked);
        if (sub) {
          const c = sub.reduce((acc, nid) => acc.add(getConduitNodeCost(state, nid)), D(0));
          if (!bestCost || c.lt(bestCost)) {
            bestCost = c;
            bestChain = sub;
          }
        }
      }
      if (!bestChain) return null;
      return [...bestChain, id];
    } else {
      const chain = [];
      for (const r of n.reqs) {
        const sub = resolveChain(r, nextPicked);
        if (!sub) return null;
        for (const item of sub) {
          if (!nextPicked.has(item)) {
            nextPicked.add(item);
            chain.push(item);
          }
        }
      }
      chain.push(id);
      return chain;
    }
  }

  const ordered = resolveChain(targetId, new Set());
  if (!ordered) return null;
  const totalCost = ordered.reduce((acc, nid) => acc.add(getConduitNodeCost(state, nid)), D(0));
  return { nodes: ordered, totalCost };
}

export function buyConduitNodeOrPath(state, nodeId) {
  const path = findConduitPath(state, nodeId);
  if (!path || path.nodes.length === 0) return false;
  if (state.sparks.lt(path.totalCost)) return false;

  for (const id of path.nodes) {
    const cost = getConduitNodeCost(state, id);
    if (state.sparks.lt(cost)) break;
    state.sparks = Decimal.max(D(0), state.sparks.sub(cost));
    state.conduit[id] = conduitLevel(state, id) + 1;
  }

  checkAchievements(state);
  return true;
}

// ============================================================================
// Upgrade Tree II: THE ASTRAL ARBOR & GLYPHS (❖)
// ============================================================================

export function getGlyphCost(state, source) {
  if (source === 'flux') {
    return D('1e220').mul(D('1e18').pow(state.glyphsFluxBought));
  }
  if (source === 'sparks') {
    return D('1e7').mul(D(22).pow(state.glyphsSparkBought));
  }
  if (source === 'aether') {
    return D(1).mul(D(2).pow(state.glyphsAetherBought));
  }
  return D(Infinity);
}

export function buyGlyph(state, source, max = false) {
  if (!isAstralUnlocked(state)) return 0;
  let bought = 0;
  const limit = max ? 500 : 1;

  while (bought < limit) {
    const cost = getGlyphCost(state, source);
    if (source === 'flux' && state.flux.gte(cost)) {
      state.flux = Decimal.max(D(0), state.flux.sub(cost));
      state.glyphsFluxBought += 1;
      bought++;
    } else if (source === 'sparks' && state.sparks.gte(cost)) {
      state.sparks = Decimal.max(D(0), state.sparks.sub(cost));
      state.glyphsSparkBought += 1;
      bought++;
    } else if (source === 'aether' && state.ascensions > 0 && state.aether.gte(cost)) {
      state.aether = Decimal.max(D(0), state.aether.sub(cost));
      state.glyphsAetherBought += 1;
      bought++;
    } else {
      break;
    }
  }

  if (bought > 0) checkAchievements(state);
  return bought;
}

export function buyMaxAllGlyphs(state) {
  return (
    buyGlyph(state, 'flux', true) +
    buyGlyph(state, 'sparks', true) +
    buyGlyph(state, 'aether', true)
  );
}

export function getMaxLanesForGroup(state, group, hypotheticalSet = null) {
  const owns = (id) => hasAstral(state, id) || Boolean(hypotheticalSet && hypotheticalSet.has(id));
  if (group === 'arch') return owns('A101') ? 2 : 1;
  if (group === 'doctrine') return owns('A102') ? 2 : 1;
  return 99;
}

export function getActiveLanesInGroup(state, group, hypotheticalSet = null) {
  const lanes = new Set();
  for (const node of ASTRAL_TREE) {
    if (node.exclusiveGroup === group) {
      const owned = hasAstral(state, node.id) || Boolean(hypotheticalSet && hypotheticalSet.has(node.id));
      if (owned) lanes.add(node.lane);
    }
  }
  return lanes;
}

export function isAstralLaneLocked(state, nodeId, hypotheticalSet = null) {
  const node = ASTRAL_MAP[nodeId];
  if (!node || !node.exclusiveGroup) return false;
  const activeLanes = getActiveLanesInGroup(state, node.exclusiveGroup, hypotheticalSet);
  if (activeLanes.has(node.lane)) return false;
  const maxLanes = getMaxLanesForGroup(state, node.exclusiveGroup, hypotheticalSet);
  return activeLanes.size >= maxLanes;
}

export function areAstralReqsMet(state, nodeId, hypotheticalSet = null) {
  const node = ASTRAL_MAP[nodeId];
  if (!node) return false;
  if (node.reqAscensions && state.ascensions < node.reqAscensions) return false;
  if (isAstralLaneLocked(state, nodeId, hypotheticalSet)) return false;
  if (node.reqs.length === 0) return true;
  const owns = (id) => hasAstral(state, id) || Boolean(hypotheticalSet && hypotheticalSet.has(id));
  if (node.reqMode === 'any') return node.reqs.some(owns);
  return node.reqs.every(owns);
}

export function canBuyAstralNode(state, nodeId) {
  const node = ASTRAL_MAP[nodeId];
  if (!node || hasAstral(state, nodeId)) return false;
  if (!areAstralReqsMet(state, nodeId)) return false;
  return getAvailableGlyphs(state) >= node.cost;
}

export function findAstralPath(state, targetId) {
  const target = ASTRAL_MAP[targetId];
  if (!target) return null;
  if (hasAstral(state, targetId)) return { nodes: [], totalCost: 0, blockedByLane: false };
  if (target.reqAscensions && state.ascensions < target.reqAscensions) {
    return { nodes: [], totalCost: 0, blockedByAscension: true };
  }

  function resolve(id, hypSet) {
    if (hasAstral(state, id)) return [];
    if (hypSet.has(id)) return [];
    const n = ASTRAL_MAP[id];
    if (!n) return null;
    if (n.reqAscensions && state.ascensions < n.reqAscensions) return null;
    if (isAstralLaneLocked(state, id, hypSet)) return null;

    if (n.reqs.length === 0) return [id];

    if (n.reqMode === 'any') {
      if (n.reqs.some((r) => hasAstral(state, r) || hypSet.has(r))) {
        return [id];
      }
      let best = null;
      let bestCost = Infinity;
      for (const r of n.reqs) {
        const nextSet = new Set(hypSet);
        const sub = resolve(r, nextSet);
        if (sub) {
          for (const s of sub) nextSet.add(s);
          if (isAstralLaneLocked(state, id, nextSet)) continue;
          const cost = sub.reduce((acc, nid) => acc + ASTRAL_MAP[nid].cost, 0);
          if (cost < bestCost) {
            bestCost = cost;
            best = sub;
          }
        }
      }
      return best ? [...best, id] : null;
    } else {
      const nextSet = new Set(hypSet);
      const chain = [];
      for (const r of n.reqs) {
        const sub = resolve(r, nextSet);
        if (!sub) return null;
        for (const s of sub) {
          if (!nextSet.has(s)) {
            nextSet.add(s);
            chain.push(s);
          }
        }
      }
      if (isAstralLaneLocked(state, id, nextSet)) return null;
      chain.push(id);
      return chain;
    }
  }

  const ordered = resolve(targetId, new Set());
  if (!ordered) {
    return {
      nodes: [],
      totalCost: 0,
      blockedByLane: isAstralLaneLocked(state, targetId),
    };
  }
  const totalCost = ordered.reduce((acc, nid) => acc + ASTRAL_MAP[nid].cost, 0);
  return { nodes: ordered, totalCost, blockedByLane: false };
}

export function buyAstralNodeOrPath(state, nodeId) {
  const path = findAstralPath(state, nodeId);
  if (!path || path.nodes.length === 0) return false;
  if (getAvailableGlyphs(state) < path.totalCost) return false;

  for (const id of path.nodes) {
    if (!canBuyAstralNode(state, id)) break;
    state.astral[id] = true;
  }

  if (hasAstral(state, 'A121')) {
    state.transcended = true;
  }
  checkAchievements(state);
  return true;
}

export function respecAstralNow(state) {
  if (Object.keys(state.astral).length === 0) return false;
  state.astral = {};
  state.respecOnCollapse = false;
  state.stats.respecsUsed += 1;
  // Reset current Collapse run cleanly to prevent free mid-run lane swapping abuse
  state.octaveShifts = 0;
  state.resonanceCores = 0;
  state.echoes = D(0);
  state.overdriveTimer = 0;
  state.momentum = 0;
  state.stats.timeInCollapse = 0;
  resetHarmonicsState(state);
  state.bestFluxThisCollapse = state.flux.clone();
  checkAchievements(state);
  return true;
}

export function saveAstralPreset(state, slotIdx, customName) {
  if (slotIdx < 0 || slotIdx > 2) return false;
  const orderedOwned = ASTRAL_TREE.filter((n) => hasAstral(state, n.id)).map((n) => n.id);
  state.astralPresets[slotIdx] = {
    name: customName ? customName.slice(0, 18) : state.astralPresets[slotIdx].name,
    nodes: orderedOwned,
  };
  return true;
}

export function loadAstralPreset(state, slotIdx, respecFirst = false) {
  if (slotIdx < 0 || slotIdx > 2) return 0;
  if (respecFirst && Object.keys(state.astral).length > 0) {
    respecAstralNow(state);
  }
  const preset = state.astralPresets[slotIdx];
  let bought = 0;
  for (const id of preset.nodes) {
    if (canBuyAstralNode(state, id)) {
      state.astral[id] = true;
      bought++;
    }
  }
  if (hasAstral(state, 'A121')) state.transcended = true;
  checkAchievements(state);
  return bought;
}

// ============================================================================
// Prestige Layer 2: Ascension & The Aether Loom (◈)
// ============================================================================

export function canAscend(state) {
  return isAscalReadyForAscend(state) && state.bestFluxThisCollapse.gte(ASCENSION_FLUX_GOAL);
}

function isAscalReadyForAscend(state) {
  return hasAstral(state, 'A91') || state.ascensions > 0;
}

export function getPendingAether(state) {
  if (!canAscend(state)) return D(0);
  const logFlux = Math.max(550, state.bestFluxThisCollapse.log10());
  const logSparks = Math.max(0, state.sparks.add(getPendingSparks(state)).log10());
  let aether = Decimal.pow10((logFlux - 550) / 150 + Math.max(0, logSparks - 18) / 90);
  if (state.ascensions >= 3) aether = aether.mul(3);
  if (hasAstral(state, 'A121')) aether = aether.mul(10);
  return aether.floor().max(D(1));
}

export function performAscension(state) {
  if (!canAscend(state)) return null;

  const gainedAether = getPendingAether(state);
  state.aether = state.aether.add(gainedAether);
  state.totalAether = state.totalAether.add(gainedAether);
  state.ascensions += 1;

  if (state.stats.timeInAscension < state.stats.fastestAscension) {
    state.stats.fastestAscension = Math.max(0.1, state.stats.timeInAscension);
  }

  // Keep Total Glyphs! Reset Spark/Flux Glyph purchase counters?
  // Wait: to avoid losing total glyphs when resetting counters, convert earned Flux/Spark glyphs into bonusGlyphs?
  // No — keeping glyphsFluxBought & glyphsSparkBought intact (just like AD Eternity keeps your TT counters and total TT!)
  // ensures zero exploits AND zero lost Glyphs, while Aether lets you buy brand-new Aether Glyphs right away!

  // Handle Conduit Matrix retention based on Ascension Milestones
  if (state.ascensions >= 3) {
    // Keep all non-repeatable Conduit upgrades! Reset repeatable Spark Amplifier to 0.
    const nextConduit = {};
    for (const [id, lvl] of Object.entries(state.conduit)) {
      if (CONDUIT_MAP[id] && !CONDUIT_MAP[id].repeatable && lvl > 0) {
        nextConduit[id] = 1;
      }
    }
    state.conduit = nextConduit;
  } else if (state.ascensions >= 2) {
    state.conduit = {
      C0: 1,
      C_S1: 1,
      C_S2: 1,
      C_S3: 1,
      C_S4: 1,
      C_S5: 1,
    };
  } else {
    // 1st Ascension: keep Servo Arrays I & II so automation stays unlocked from second 1!
    state.conduit = {
      C0: 1,
      C_S1: 1,
      C_S2: 1,
    };
  }

  // Trials stay completed across Ascensions (Milestone 1+)!
  state.activeTrial = null;
  state.sparks = D(0);
  state.collapses = Math.max(1, state.ascensions);
  state.octaveShifts = 0;
  state.resonanceCores = 0;
  state.echoes = D(0);
  state.aetherShards = D(0);
  for (const w of state.weavers) {
    w.amount = D(w.bought);
  }
  state.overdriveTimer = 0;
  state.momentum = 0;
  state.stats.timeInCollapse = 0;
  state.stats.timeInAscension = 0;

  resetHarmonicsState(state);
  state.bestFluxThisCollapse = state.flux.clone();

  checkAchievements(state);
  return { gainedAether };
}

export function getWeaverCost(state, tier) {
  const def = AETHER_WEAVERS[tier - 1];
  const w = state.weavers[tier - 1];
  return def.baseCost.mul(def.costMult.pow(w.bought));
}

export function getWeaverMultiplier(state, tier) {
  const w = state.weavers[tier - 1];
  return D(2.5).pow(w.bought).mul(1 + state.ascensions * 0.5);
}

export function buyWeaver(state, tier, max = false) {
  if (state.ascensions < 1) return 0;
  let count = 0;
  const limit = max ? 200 : 1;
  while (count < limit) {
    const cost = getWeaverCost(state, tier);
    if (state.aether.lt(cost)) break;
    state.aether = Decimal.max(D(0), state.aether.sub(cost));
    const w = state.weavers[tier - 1];
    w.bought += 1;
    w.amount = w.amount.add(1);
    count++;
  }
  if (count > 0) checkAchievements(state);
  return count;
}

// ============================================================================
// Achievements Evaluation
// ============================================================================

export function checkAchievements(state) {
  const newlyUnlocked = [];
  const unlock = (id) => {
    if (!state.achievements[id]) {
      state.achievements[id] = true;
      newlyUnlocked.push(id);
    }
  };

  // Row 1
  if (state.harmonics[0].bought >= 1) unlock('ach_11');
  if (state.harmonics.some((h) => h.bought >= 10)) unlock('ach_12');
  if (state.harmonics.slice(0, 4).every((h) => h.amount.gte(1))) unlock('ach_13');
  if (state.octaveShifts >= 1) unlock('ach_14');
  if (state.stats.overdrivesTriggered >= 1) unlock('ach_15');
  if (state.stats.waveformSwitches >= 1) unlock('ach_16');
  if (state.harmonics[7].bought >= 1) unlock('ach_17');
  if (state.resonanceCores >= 1) unlock('ach_18');

  // Row 2
  if (state.collapses >= 1) unlock('ach_21');
  if (hasConduit(state, 'C_S1')) unlock('ach_22');
  if (state.stats.fastestCollapse <= 60) unlock('ach_23');
  if (Object.keys(state.completedTrials).length >= 1) unlock('ach_24');
  if (hasConduit(state, 'C_S5')) unlock('ach_25');
  if (state.bestFluxEver.gte(D('1e140'))) unlock('ach_26');
  if (state.sparks.gte(D('1e6'))) unlock('ach_27');
  if (TRIALS.every((t) => state.completedTrials[t.id])) unlock('ach_28');

  // Row 3
  if (getTotalGlyphs(state) >= 1) unlock('ach_31');
  if (['A41', 'A42', 'A43'].some((id) => hasAstral(state, id))) unlock('ach_32');
  if (state.stats.respecsUsed >= 1) unlock('ach_33');
  if (getEffectiveCoreCount(state) >= 12) unlock('ach_34');
  if (state.bestFluxEver.gte(D('1.8e308'))) unlock('ach_35');
  if (state.stats.fastestCollapse <= 5) unlock('ach_36');
  if (['A81', 'A82', 'A83'].some((id) => hasAstral(state, id))) unlock('ach_37');
  if (state.ascensions >= 1) unlock('ach_38');

  // Row 4
  if (state.weavers[0].bought >= 1) unlock('ach_41');
  if (state.ascensions >= 3) unlock('ach_42');
  if (hasAstral(state, 'A101') || hasAstral(state, 'A102')) unlock('ach_43');
  if (state.bestFluxEver.gte(D('1e850'))) unlock('ach_44');
  if (hasAstral(state, 'A111')) unlock('ach_45');
  if (state.bestFluxEver.gte(D('1e1000'))) unlock('ach_46');
  if (getTotalGlyphs(state) >= 85) unlock('ach_47');
  if (hasAstral(state, 'A121') || state.transcended) unlock('ach_48');

  return newlyUnlocked;
}

// ============================================================================
// Core Simulation Tick & Offline Progress
// ============================================================================

function addFlux(state, delta) {
  if (delta.lte(0)) return;
  state.flux = state.flux.add(delta);
  state.totalFluxProduced = state.totalFluxProduced.add(delta);

  // Pre-Shatter or Trial ceiling clamp
  if (!isBarrierShattered(state)) {
    const cap = getCollapseGoal(state);
    if (state.flux.gt(cap)) {
      state.flux = cap.clone();
    }
  }

  if (state.flux.gt(state.bestFluxThisCollapse)) {
    state.bestFluxThisCollapse = state.flux.clone();
  }
  if (state.flux.gt(state.bestFluxEver)) {
    state.bestFluxEver = state.flux.clone();
  }
}

export function runAutobuyers(state) {
  const bulk = hasConduit(state, 'C_S2');
  const mode = bulk ? 'max' : 'until10';

  // Resonance Core & Octave Shift autobuyers first if unlocked
  if (hasConduit(state, 'C_S4') && state.autobuyers.resonanceCore) {
    performResonanceCore(state, true);
  }
  if (hasConduit(state, 'C_S3') && state.autobuyers.octaveShift) {
    const noReset = Boolean(state.completedTrials.T3) && !state.activeTrial;
    const shiftCap = state.autobuyers.maxShiftsBeforeCore ?? 7;
    if (noReset || state.octaveShifts < shiftCap) {
      performOctaveShift(state, true);
    }
  }

  // Frequency autobuyer
  if (hasConduit(state, 'C_S1') && state.autobuyers.frequency) {
    buyFrequency(state, bulk);
  }

  // Harmonic autobuyers (8 down to 1 so upper cascade tiers get priority!)
  const maxAutoTier = hasConduit(state, 'C_S2') ? 8 : hasConduit(state, 'C_S1') ? 4 : 0;
  for (let tier = maxAutoTier; tier >= 1; tier--) {
    if (state.autobuyers.harmonics[tier - 1]) {
      buyHarmonic(state, tier, mode);
    }
  }

  // Milestone 5: Auto-Glyph synthesis (uses small fraction or full excess safely since Flux/Sparks recover instantly)
  if (state.ascensions >= 5 && isAstralUnlocked(state)) {
    buyGlyph(state, 'flux', true);
    if (state.sparks.gt(getGlyphCost(state, 'sparks').mul(10))) {
      buyGlyph(state, 'sparks', true);
    }
  }

  // Auto-Collapse
  if (hasConduit(state, 'C_S4') && state.autobuyers.collapse && !state.activeTrial && canCollapse(state)) {
    if (state.autobuyers.collapseMode === 'sparks') {
      if (getPendingSparks(state).gte(state.autobuyers.collapseTargetSparks)) {
        performCollapse(state);
      }
    } else if (state.autobuyers.collapseMode === 'time') {
      if (state.stats.timeInCollapse >= state.autobuyers.collapseSeconds) {
        performCollapse(state);
      }
    }
  }
}

export function tick(state, dtSeconds, options = { runAuto: true }) {
  if (dtSeconds <= 0 || !Number.isFinite(dtSeconds)) return [];

  // Advance timers
  state.stats.totalTimePlayed += dtSeconds;
  state.stats.timeInCollapse += dtSeconds;
  state.stats.timeInAscension += dtSeconds;
  state.decayTimer += dtSeconds;

  // Overdrive timer & Capacitor passive charge
  if (state.overdriveTimer > 0) {
    state.overdriveTimer = Math.max(0, state.overdriveTimer - dtSeconds);
  } else {
    const chargeRate = hasConduit(state, 'C_E1') ? 10 : 5; // % per second
    state.capacitor = Math.min(100, state.capacitor + chargeRate * dtSeconds);
    if (state.capacitor >= 100 && hasConduit(state, 'C_E5')) {
      state.capacitor = 0;
      state.overdriveTimer = 14;
      state.stats.overdrivesTriggered += 1;
    }
  }

  // Kinetic Momentum gentle decay
  if (state.momentum > 0) {
    state.momentum = Math.max(0, state.momentum - dtSeconds * 1.8);
  }

  // Echo Chamber generation (C_S7)
  if (hasConduit(state, 'C_S7') && state.sparks.gt(0)) {
    const echoGain = state.sparks.pow(0.55).mul(dtSeconds * 2);
    state.echoes = state.echoes.add(echoGain);
  }

  // Aether Weavers cascade (4 -> 3 -> 2 -> 1 -> Aether Shards)
  if (state.ascensions >= 1) {
    for (let t = 4; t >= 2; t--) {
      const w = state.weavers[t - 1];
      if (w.amount.gt(0)) {
        const prod = w.amount.mul(getWeaverMultiplier(state, t)).mul(dtSeconds * 0.4);
        state.weavers[t - 2].amount = state.weavers[t - 2].amount.add(prod);
      }
    }
    const w1 = state.weavers[0];
    if (w1.amount.gt(0)) {
      const shardGain = w1.amount.mul(getWeaverMultiplier(state, 1)).mul(dtSeconds);
      state.aetherShards = state.aetherShards.add(shardGain);
    }
  }

  // Harmonics Cascade (8 -> 7 -> ... -> 1 -> Flux)
  const freqSpeed = getGlobalFrequencyMultiplier(state);
  const maxTier = state.activeTrial === 'T3' ? 4 : 8;

  for (let tier = maxTier; tier >= 2; tier--) {
    const h = state.harmonics[tier - 1];
    if (h.amount.gt(0) && isHarmonicUnlocked(state, tier)) {
      const produced = h.amount
        .mul(getHarmonicMultiplier(state, tier))
        .mul(freqSpeed)
        .mul(0.25 * dtSeconds);
      state.harmonics[tier - 2].amount = state.harmonics[tier - 2].amount.add(produced);
    }
  }

  const h1 = state.harmonics[0];
  if (h1.amount.gt(0)) {
    const fluxDelta = h1.amount
      .mul(getHarmonicMultiplier(state, 1))
      .mul(freqSpeed)
      .mul(dtSeconds);
    addFlux(state, fluxDelta);
  }

  // Passive Spark Osmosis (A82 or Ascension Milestone 5)
  let passiveSparkRate = 0;
  if (hasAstral(state, 'A82')) passiveSparkRate += 0.15;
  if (state.ascensions >= 5) passiveSparkRate += 0.2;
  if (passiveSparkRate > 0 && canCollapse(state) && !state.activeTrial) {
    const passiveGain = getPendingSparks(state).mul(passiveSparkRate * dtSeconds);
    state.sparks = state.sparks.add(passiveGain);
    state.totalSparks = state.totalSparks.add(passiveGain);
  }

  // Autobuyers
  if (options.runAuto) {
    runAutobuyers(state);
  }

  return checkAchievements(state);
}

export function simulateOfflineProgress(state, elapsedSeconds) {
  const cappedSeconds = Math.min(Math.max(0, elapsedSeconds), 12 * 3600); // Up to 12 hours
  if (cappedSeconds < 2) return null;

  const totalProducedBefore = state.totalFluxProduced.clone();
  const sparksBefore = state.sparks.clone();
  const collapsesBefore = state.collapses;
  const aetherShardsBefore = state.aetherShards.clone();

  const offlineMult = hasAstral(state, 'A83') ? 2.0 : 1.0;
  const effectiveTotal = cappedSeconds * offlineMult;

  const steps = Math.min(400, Math.max(20, Math.ceil(cappedSeconds / 2)));
  const stepDt = effectiveTotal / steps;

  for (let i = 0; i < steps; i++) {
    tick(state, stepDt, { runAuto: true });
  }

  return {
    seconds: cappedSeconds,
    fluxGained: Decimal.max(D(0), state.totalFluxProduced.sub(totalProducedBefore)),
    sparksGained: Decimal.max(D(0), state.sparks.sub(sparksBefore)),
    collapsesGained: state.collapses - collapsesBefore,
    shardsGained: Decimal.max(D(0), state.aetherShards.sub(aetherShardsBefore)),
  };
}
