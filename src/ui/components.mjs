import { D } from '../core/decimal.mjs';
import {
  HARMONICS,
  WAVEFORMS,
  TRIALS,
  TRIAL_MAP,
  AETHER_WEAVERS,
  ASCENSION_MILESTONES,
  ACHIEVEMENTS,
  COLLAPSE_FLUX_GOAL,
  ASCENSION_FLUX_GOAL,
} from '../core/data.mjs';
import {
  hasConduit,
  hasAstral,
  getEffectiveOctaveShifts,
  getFreeOctaveShifts,
  getEffectiveCoreCount,
  getFreeResonanceCores,
  getCoreStrength,
  getAchievementBonus,
  getWaveformTierMultiplier,
  getOverdriveMultiplier,
  getFreeFrequencyLevels,
  getFrequencyPerLevelBase,
  getGlobalFrequencyMultiplier,
  getFrequencyCost,
  isHarmonicUnlocked,
  getHarmonicMultiplier,
  getTierProductionPerSecond,
  getHarmonicPurchaseQuote,
  buyHarmonic,
  buyFrequency,
  buyMaxAll,
  setWaveform,
  triggerPulseOrOverdrive,
  getOctaveShiftRequirement,
  canOctaveShift,
  performOctaveShift,
  getResonanceCoreRequirement,
  canResonanceCore,
  performResonanceCore,
  canCollapse,
  performCollapse,
  startTrial,
  exitTrial,
  getWeaverCost,
  getWeaverMultiplier,
  buyWeaver,
} from '../core/engine.mjs';
import { format, formatInt, formatDuration } from '../core/format.mjs';
import { synth } from '../audio/synth.mjs';

// ============================================================================
// Live Animated Oscilloscope Canvas
// ============================================================================

export class OscilloscopeRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.phase = 0;
  }

  draw(state, dt) {
    const canvas = this.canvas;
    if (!canvas || canvas.offsetParent === null) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w <= 0 || h <= 0) return;

    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // Subtle baseline grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    const overdrive = state.overdriveTimer > 0;
    const logFreq = Math.min(18, Math.max(0, getGlobalFrequencyMultiplier(state).log10()));
    const speed = (2.4 + logFreq * 0.35) * (overdrive ? 2.1 : 1.0);
    this.phase = (this.phase + dt * speed) % (Math.PI * 200);

    const superposed = hasAstral(state, 'A111');
    const wavesToDraw = superposed
      ? [
          { type: 'sine', color: '#38bdf8', alpha: 0.85, amp: 0.34, freq: 2.5 },
          { type: 'saw', color: '#c084fc', alpha: 0.78, amp: 0.28, freq: 3.2 },
          { type: 'pulse', color: '#fbbf24', alpha: 0.78, amp: 0.25, freq: 2.0 },
        ]
      : [
          {
            type: state.waveform,
            color: overdrive ? '#fbbf24' : WAVEFORMS[state.waveform].color,
            alpha: 0.95,
            amp: overdrive ? 0.4 : 0.33,
            freq: 2.8 + Math.min(2.5, logFreq * 0.12),
          },
        ];

    for (const wSpec of wavesToDraw) {
      ctx.beginPath();
      ctx.strokeStyle = wSpec.color;
      ctx.globalAlpha = wSpec.alpha;
      ctx.lineWidth = overdrive ? 2.6 : 2.0;
      ctx.shadowColor = wSpec.color;
      ctx.shadowBlur = overdrive ? 14 : 7;

      const midY = h / 2;
      const radius = h * wSpec.amp;
      const step = Math.max(2, Math.floor(w / 140));

      for (let x = 0; x <= w; x += step) {
        const t = (x / w) * Math.PI * 2 * wSpec.freq + this.phase;
        let yVal = 0;
        if (wSpec.type === 'sine') {
          yVal = Math.sin(t) * 0.82 + Math.sin(t * 2) * 0.18;
        } else if (wSpec.type === 'saw') {
          const norm = ((t / (Math.PI * 2)) % 1 + 1) % 1;
          yVal = norm * 2 - 1;
        } else {
          yVal = Math.sin(t) >= 0 ? 0.85 : -0.85;
        }
        const y = midY - yVal * radius;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    ctx.restore();
  }
}

// ============================================================================
// 1. HARMONICS PANEL (Core Gameplay View)
// ============================================================================

export class HarmonicsPanel {
  constructor({ container, getState, onNotify, onStateChange }) {
    this.container = container;
    this.getState = getState;
    this.onNotify = onNotify;
    this.onStateChange = onStateChange;
    this.rows = [];
    this._build();
  }

  _build() {
    this.container.innerHTML = `
      <!-- Synthesizer & Overdrive Deck -->
      <section class="synth-deck card-surface">
        <div class="synth-osc-col">
          <div class="osc-header">
            <span class="section-eyebrow">QUANTUM SYNTHESIZER</span>
            <span class="synth-status-pill" data-synth-status>Sine · Coherent</span>
          </div>
          <div class="osc-canvas-wrap">
            <canvas class="osc-canvas" data-osc-canvas></canvas>
          </div>
          <div class="waveform-selector" role="group" aria-label="Waveform Mode">
            <button type="button" class="wave-btn" data-wave="sine">
              <span class="wave-name">Sine</span>
              <span class="wave-sub" data-wave-sub="sine">All ×1.45</span>
            </button>
            <button type="button" class="wave-btn" data-wave="saw">
              <span class="wave-name">Sawtooth</span>
              <span class="wave-sub" data-wave-sub="saw">H₅–H₈ ×2.80</span>
            </button>
            <button type="button" class="wave-btn" data-wave="pulse">
              <span class="wave-name">Pulse</span>
              <span class="wave-sub" data-wave-sub="pulse">H₁–H₂ ×3.00</span>
            </button>
          </div>
        </div>

        <div class="overdrive-col">
          <div class="overdrive-top">
            <span class="section-eyebrow">PHASE CAPACITOR</span>
            <span class="overdrive-mult-tag" data-od-mult>Surge ×4.00</span>
          </div>
          <div class="capacitor-meter" aria-hidden="true">
            <div class="capacitor-fill" data-od-fill></div>
            <span class="capacitor-text" data-od-label>0% Charged</span>
          </div>
          <button type="button" class="overdrive-trigger-btn" data-od-btn>
            <span class="od-btn-main" data-od-btn-title>⚡ Phase Pulse</span>
            <span class="od-btn-sub" data-od-btn-sub>Tap to synthesize Flux & charge Capacitor (Space)</span>
          </button>
          <div class="extra-buffs-strip" data-extra-buffs hidden></div>
        </div>
      </section>

      <!-- Command Bar & Frequency Accelerator -->
      <section class="command-bar card-surface">
        <div class="cmd-actions">
          <button type="button" class="max-all-btn" data-max-all>
            <span>MAX ALL</span>
            <kbd class="kbd-hint">M</kbd>
          </button>
          <div class="buy-mode-group" role="group" aria-label="Purchase Quantity">
            <button type="button" class="mode-btn" data-buy-mode="1">×1</button>
            <button type="button" class="mode-btn" data-buy-mode="until10">Until 10</button>
            <button type="button" class="mode-btn" data-buy-mode="10">×10</button>
            <button type="button" class="mode-btn" data-buy-mode="max">Max</button>
          </div>
        </div>

        <div class="frequency-bar" data-freq-bar>
          <div class="freq-info">
            <div class="freq-title-line">
              <span class="freq-label">⏱ Frequency</span>
              <span class="freq-levels" data-freq-levels>Lv. 0</span>
              <span class="freq-mult" data-freq-mult>×1.00 speed</span>
            </div>
            <div class="freq-sub" data-freq-sub>Each level accelerates all Harmonics by ×1.140</div>
          </div>
          <div class="freq-btns">
            <button type="button" class="freq-buy-btn" data-freq-buy="1">
              <span>Upgrade</span>
              <strong data-freq-cost>100 Flux</strong>
            </button>
            <button type="button" class="freq-max-btn" data-freq-buy="max" title="Max Frequency (F)">Max</button>
          </div>
        </div>
      </section>

      <!-- 8 Harmonic Rows -->
      <section class="harmonics-list" data-harmonics-list aria-label="Harmonic Oscillators"></section>

      <!-- Soft Reset Cards: Octave Shift & Resonance Core -->
      <section class="soft-resets-grid">
        <article class="reset-card octave-card card-surface">
          <div class="reset-card-head">
            <div>
              <span class="section-eyebrow">TIER EXPANSION</span>
              <h3 class="reset-title">Octave Shift <span class="reset-count" data-shift-count>(0)</span></h3>
            </div>
            <kbd class="kbd-hint">O</kbd>
          </div>
          <p class="reset-desc" data-shift-desc>Reset Harmonics to unlock Overtone (H₅) and multiply lower Harmonics by ×2.40.</p>
          <div class="reset-footer">
            <span class="reset-req" data-shift-req>Requires: 20 H₄</span>
            <button type="button" class="reset-action-btn" data-shift-btn>Octave Shift</button>
          </div>
        </article>

        <article class="reset-card core-card card-surface">
          <div class="reset-card-head">
            <div>
              <span class="section-eyebrow">FREQUENCY PRISM</span>
              <h3 class="reset-title">Resonance Core <span class="reset-count" data-core-count>(0)</span></h3>
            </div>
            <kbd class="kbd-hint">R</kbd>
          </div>
          <p class="reset-desc" data-core-desc>Reset Harmonics & Octave Shifts to forge a Core, increasing Frequency base power!</p>
          <div class="reset-footer">
            <span class="reset-req" data-core-req>Requires: 20 H₈</span>
            <button type="button" class="reset-action-btn core-btn" data-core-btn>Forge Core</button>
          </div>
        </article>
      </section>
    `;

    this.els = {
      oscCanvas: this.container.querySelector('[data-osc-canvas]'),
      synthStatus: this.container.querySelector('[data-synth-status]'),
      waveBtns: [...this.container.querySelectorAll('[data-wave]')],
      waveSubSine: this.container.querySelector('[data-wave-sub="sine"]'),
      waveSubSaw: this.container.querySelector('[data-wave-sub="saw"]'),
      waveSubPulse: this.container.querySelector('[data-wave-sub="pulse"]'),
      odMult: this.container.querySelector('[data-od-mult]'),
      odFill: this.container.querySelector('[data-od-fill]'),
      odLabel: this.container.querySelector('[data-od-label]'),
      odBtn: this.container.querySelector('[data-od-btn]'),
      odBtnTitle: this.container.querySelector('[data-od-btn-title]'),
      odBtnSub: this.container.querySelector('[data-od-btn-sub]'),
      extraBuffs: this.container.querySelector('[data-extra-buffs]'),
      maxAllBtn: this.container.querySelector('[data-max-all]'),
      modeBtns: [...this.container.querySelectorAll('[data-buy-mode]')],
      freqLevels: this.container.querySelector('[data-freq-levels]'),
      freqMult: this.container.querySelector('[data-freq-mult]'),
      freqSub: this.container.querySelector('[data-freq-sub]'),
      freqCost: this.container.querySelector('[data-freq-cost]'),
      freqBuy1: this.container.querySelector('[data-freq-buy="1"]'),
      freqBuyMax: this.container.querySelector('[data-freq-buy="max"]'),
      listEl: this.container.querySelector('[data-harmonics-list]'),
      shiftCount: this.container.querySelector('[data-shift-count]'),
      shiftDesc: this.container.querySelector('[data-shift-desc]'),
      shiftReq: this.container.querySelector('[data-shift-req]'),
      shiftBtn: this.container.querySelector('[data-shift-btn]'),
      coreCount: this.container.querySelector('[data-core-count]'),
      coreDesc: this.container.querySelector('[data-core-desc]'),
      coreReq: this.container.querySelector('[data-core-req]'),
      coreBtn: this.container.querySelector('[data-core-btn]'),
    };

    this.osc = new OscilloscopeRenderer(this.els.oscCanvas);

    // Build persistent 8 Harmonic Row DOM elements
    for (const h of HARMONICS) {
      const row = document.createElement('div');
      row.className = 'harmonic-row card-surface';
      row.dataset.tier = String(h.tier);
      row.innerHTML = `
        <div class="h-ident">
          <div class="h-symbol tier-${h.tier}">${h.symbol}</div>
          <div class="h-meta">
            <div class="h-name-line">
              <span class="h-name">${h.name}</span>
              <span class="h-mult" data-h-mult>×1.00</span>
            </div>
            <div class="h-rank-wrap" title="Resonance Lock progress (every 10 bought multiplies output)">
              <div class="h-rank-bar"><div class="h-rank-fill" data-h-rank-fill></div></div>
              <span class="h-rank-txt" data-h-rank-txt>0/10</span>
            </div>
          </div>
        </div>

        <div class="h-amount-col">
          <div class="h-amount" data-h-amount>0</div>
          <div class="h-rate" data-h-rate></div>
        </div>

        <div class="h-buy-col">
          <button type="button" class="h-buy-btn" data-h-buy>
            <span class="h-buy-qty" data-h-qty>Buy 1</span>
            <strong class="h-buy-cost" data-h-cost>10 Flux</strong>
          </button>
        </div>
      `;

      const buyBtn = row.querySelector('[data-h-buy]');
      buyBtn.addEventListener('click', () => {
        const s = this.getState();
        const prevRank = Math.floor(s.harmonics[h.tier - 1].bought / 10);
        const count = buyHarmonic(s, h.tier, s.settings.buyMode);
        if (count > 0) {
          const newRank = Math.floor(s.harmonics[h.tier - 1].bought / 10);
          synth.playHarmonicBuy(h.pitch, newRank > prevRank, s.waveform);
          this.onStateChange();
        }
      });

      this.els.listEl.appendChild(row);
      this.rows.push({
        def: h,
        el: row,
        multEl: row.querySelector('[data-h-mult]'),
        rankFill: row.querySelector('[data-h-rank-fill]'),
        rankTxt: row.querySelector('[data-h-rank-txt]'),
        amountEl: row.querySelector('[data-h-amount]'),
        rateEl: row.querySelector('[data-h-rate]'),
        buyBtn,
        qtyEl: row.querySelector('[data-h-qty]'),
        costEl: row.querySelector('[data-h-cost]'),
      });
    }

    this._bindEvents();
  }

  _bindEvents() {
    for (const btn of this.els.waveBtns) {
      btn.addEventListener('click', () => {
        const s = this.getState();
        if (setWaveform(s, btn.dataset.wave)) {
          synth.playTone(440, 0.1, btn.dataset.wave === 'saw' ? 'sawtooth' : 'sine', 0.03);
          this.onStateChange();
        }
      });
    }

    this.els.odBtn.addEventListener('click', () => {
      const s = this.getState();
      const res = triggerPulseOrOverdrive(s);
      if (res.type === 'overdrive') {
        synth.playOverdrive();
      } else {
        synth.playTone(349.23, 0.08, 'sine', 0.028);
      }
      this.onStateChange();
    });

    this.els.maxAllBtn.addEventListener('click', () => {
      const s = this.getState();
      const n = buyMaxAll(s);
      if (n > 0) {
        synth.playHarmonicBuy(523.25, true, s.waveform);
        this.onStateChange();
      }
    });

    for (const btn of this.els.modeBtns) {
      btn.addEventListener('click', () => {
        const s = this.getState();
        s.settings.buyMode = btn.dataset.buyMode;
        this.onStateChange();
      });
    }

    this.els.freqBuy1.addEventListener('click', () => {
      const s = this.getState();
      if (buyFrequency(s, false) > 0) {
        synth.playTone(587.33, 0.1, 'triangle', 0.032);
        this.onStateChange();
      }
    });

    this.els.freqBuyMax.addEventListener('click', () => {
      const s = this.getState();
      if (buyFrequency(s, true) > 0) {
        synth.playTone(659.25, 0.14, 'triangle', 0.036);
        this.onStateChange();
      }
    });

    this.els.shiftBtn.addEventListener('click', () => {
      const s = this.getState();
      if (performOctaveShift(s, true) > 0) {
        synth.playShift();
        this.onStateChange();
      }
    });

    this.els.coreBtn.addEventListener('click', () => {
      const s = this.getState();
      if (performResonanceCore(s, true) > 0) {
        synth.playCore();
        this.onStateChange();
      }
    });
  }

  update(dt = 0.016) {
    const s = this.getState();
    const notation = s.settings.notation;

    // Draw live oscilloscope
    this.osc.draw(s, dt);

    // Waveform status & buttons
    const superposed = hasAstral(s, 'A111');
    if (superposed) {
      this.els.synthStatus.textContent = 'Quantum Superposition · All 3 Active!';
    } else {
      const wDef = WAVEFORMS[s.waveform];
      this.els.synthStatus.textContent = `${wDef.name} · ${wDef.subtitle}`;
    }

    for (const btn of this.els.waveBtns) {
      const wid = btn.dataset.wave;
      btn.classList.toggle('active', superposed || s.waveform === wid);
    }

    this.els.waveSubSine.textContent = superposed
      ? `All ×${format(getWaveformTierMultiplier(s, 3), 2, notation)}`
      : `Mid ×${format(getWaveformTierMultiplier(s, 3), 2, notation)}`;
    this.els.waveSubSaw.textContent = `H₅–H₈ ×${format(
      s.waveform === 'saw' || superposed ? getWaveformTierMultiplier(s, 8) : hasConduit(s, 'C_E3') ? 4.6 : 2.8,
      2,
      notation
    )}`;
    this.els.waveSubPulse.textContent = `H₁–H₂ ×${format(
      s.waveform === 'pulse' || superposed ? getWaveformTierMultiplier(s, 1) : hasConduit(s, 'C_E3') ? 5.0 : 3.0,
      2,
      notation
    )}`;

    // Overdrive / Capacitor
    const odMult = getOverdriveMultiplier(s);
    const activeSurge = s.overdriveTimer > 0;
    this.els.odMult.textContent = activeSurge
      ? `OVERDRIVE ×${format(odMult, 2, notation)}`
      : odMult.gt(1)
      ? `Idle ×${format(odMult, 2, notation)}`
      : `Surge ×${format(hasConduit(s, 'C_E1') ? 8 : 4, 1, notation)}`;
    this.els.odMult.classList.toggle('is-surging', activeSurge);

    if (activeSurge) {
      const pct = Math.max(0, Math.min(100, (s.overdriveTimer / 14) * 100));
      this.els.odFill.style.width = `${pct.toFixed(1)}%`;
      this.els.odFill.classList.add('surging');
      this.els.odLabel.textContent = `SURGING · ${s.overdriveTimer.toFixed(1)}s`;
      this.els.odBtnTitle.textContent = '🔥 OVERDRIVE ACTIVE';
      this.els.odBtnSub.textContent = 'Tap to synthesize bonus Phase Pulse Flux!';
      this.els.odBtn.classList.remove('ready');
      this.els.odBtn.classList.add('active');
    } else {
      const pct = Math.max(0, Math.min(100, s.capacitor));
      this.els.odFill.style.width = `${pct.toFixed(1)}%`;
      this.els.odFill.classList.remove('surging');
      this.els.odLabel.textContent = `${Math.floor(pct)}% Charged`;
      this.els.odBtn.classList.remove('active');
      if (pct >= 100) {
        this.els.odBtnTitle.textContent = '⚡ UNLEASH OVERDRIVE!';
        this.els.odBtnSub.textContent = '100% Charged — Activate 14s Surge! (Space)';
        this.els.odBtn.classList.add('ready');
      } else {
        this.els.odBtnTitle.textContent = '⚡ Phase Pulse';
        this.els.odBtnSub.textContent = 'Synthesize instant Flux & charge Capacitor (Space)';
        this.els.odBtn.classList.remove('ready');
      }
    }

    // Extra active buffs (Echoes, Momentum, Trial IV Decay)
    const chips = [];
    if (hasConduit(s, 'C_S7') && s.echoes.gt(0)) {
      chips.push(`Echoes: ×${format(s.echoes.add(1).pow(0.45), 2, notation)}`);
    }
    if (hasAstral(s, 'A71')) {
      chips.push(`Momentum: ${Math.round(s.momentum)}%`);
    }
    if (s.activeTrial === 'T4') {
      const t = Math.min(1, s.decayTimer / 8);
      const df = 50 * Math.pow(0.00002, t);
      chips.push(`Entropy: ×${df >= 0.1 ? df.toFixed(2) : df.toExponential(1)}`);
    }
    this.els.extraBuffs.hidden = chips.length === 0;
    if (chips.length > 0) {
      this.els.extraBuffs.textContent = chips.join('  ·  ');
    }

    // Buy Mode buttons
    for (const btn of this.els.modeBtns) {
      btn.classList.toggle('active', btn.dataset.buyMode === s.settings.buyMode);
    }

    // Frequency Bar
    const freeFreq = getFreeFrequencyLevels(s);
    const freqSpeed = getGlobalFrequencyMultiplier(s);
    const perBase = getFrequencyPerLevelBase(s);
    const freqCost = getFrequencyCost(s);
    const freqDisabled = s.activeTrial === 'T2';

    this.els.freqLevels.textContent = freeFreq > 0 ? `Lv. ${s.frequencyBought} (+${freeFreq})` : `Lv. ${s.frequencyBought}`;
    this.els.freqMult.textContent = `×${format(freqSpeed, 2, notation)} speed`;
    this.els.freqSub.textContent = freqDisabled
      ? 'Disabled inside Trial II (Frozen Tempo)'
      : `×${perBase.toFixed(3)} global cascade speed per level`;
    this.els.freqCost.textContent = freqDisabled ? 'SEALED' : `${format(freqCost, 2, notation)} Flux`;
    this.els.freqBuy1.disabled = freqDisabled || s.flux.lt(freqCost);
    this.els.freqBuyMax.disabled = freqDisabled || s.flux.lt(freqCost);

    // 8 Harmonic Rows
    for (const r of this.rows) {
      const tier = r.def.tier;
      const unlocked = isHarmonicUnlocked(s, tier);

      // Show locked preview for the very next locked tier so players see what's coming!
      const prevUnlocked = tier === 1 || isHarmonicUnlocked(s, tier - 1);
      if (!unlocked && !prevUnlocked) {
        r.el.hidden = true;
        continue;
      }
      r.el.hidden = false;

      if (!unlocked) {
        r.el.classList.add('is-locked');
        r.multEl.textContent = 'LOCKED';
        r.rankFill.style.width = '0%';
        r.rankTxt.textContent = '0/10';
        r.amountEl.textContent = '—';
        r.rateEl.textContent = s.activeTrial === 'T3' && tier > 4
          ? 'Sealed in Trial III'
          : r.def.reqShifts > getEffectiveOctaveShifts(s)
          ? `Requires Octave Shift #${r.def.reqShifts}`
          : `Buy H${tier - 1} first`;
        r.qtyEl.textContent = 'Locked';
        r.costEl.textContent = `${format(r.def.baseCost, 0, notation)} Flux`;
        r.buyBtn.disabled = true;
        continue;
      }

      r.el.classList.remove('is-locked');
      const hState = s.harmonics[tier - 1];
      const mult = getHarmonicMultiplier(s, tier);
      const inRank = hState.bought % 10;

      r.multEl.textContent = `×${format(mult, 2, notation)}`;
      r.rankFill.style.width = `${inRank * 10}%`;
      r.rankTxt.textContent = `${inRank}/10 · R${Math.floor(hState.bought / 10)}`;
      r.amountEl.textContent = format(hState.amount, hState.amount.lt(100) ? 1 : 2, notation);

      // Growth rate from tier + 1
      if (tier < 8 && isHarmonicUnlocked(s, tier + 1) && s.harmonics[tier].amount.gt(0)) {
        const prodFromAbove = getTierProductionPerSecond(s, tier + 1);
        if (hState.amount.gt(0)) {
          const pctPerSec = prodFromAbove.div(hState.amount).mul(100);
          r.rateEl.textContent = `(+${format(pctPerSec, 1, notation)}%/s)`;
        } else {
          r.rateEl.textContent = `+${format(prodFromAbove, 2, notation)}/s`;
        }
      } else {
        r.rateEl.textContent = hState.bought > 0 ? `Bought: ${formatInt(hState.bought, notation)}` : r.def.role;
      }

      const quote = getHarmonicPurchaseQuote(s, tier, s.settings.buyMode);
      const labelQty = quote.count > 0 ? quote.count : quote.targetCount || 1;
      r.qtyEl.textContent = `Buy ${labelQty}`;
      r.costEl.textContent = `${format(quote.displayCost || quote.cost, 2, notation)} Flux`;
      r.buyBtn.disabled = !quote.canAfford;
      r.buyBtn.classList.toggle('rank-complete-next', quote.canAfford && inRank + quote.count >= 10);
    }

    // Octave Shift & Resonance Core Cards
    const freeShifts = getFreeOctaveShifts(s);
    const shiftReq = getOctaveShiftRequirement(s);
    const shiftPow = hasConduit(s, 'C_W5') ? '3.20' : '2.40';
    const shiftNoReset = Boolean(s.completedTrials.T3) && !s.activeTrial;

    this.els.shiftCount.textContent = freeShifts > 0 ? `(${s.octaveShifts} + ${freeShifts})` : `(${s.octaveShifts})`;
    const effShifts = getEffectiveOctaveShifts(s);
    this.els.shiftDesc.textContent =
      effShifts < 4
        ? `${shiftNoReset ? 'Instantly unlock' : 'Reset Harmonics to unlock'} ${HARMONICS[4 + effShifts].name} (H${5 + effShifts}) & boost Harmonics ×${shiftPow}!`
        : `${shiftNoReset ? 'Amplify' : 'Reset Harmonics to amplify'} all Harmonics by ×${shiftPow}!`;
    this.els.shiftReq.textContent = shiftReq.blocked
      ? shiftReq.reason
      : `Requires: ${shiftReq.count} H${shiftReq.tier} (Bought ${s.harmonics[shiftReq.tier - 1].bought})`;
    this.els.shiftBtn.disabled = !canOctaveShift(s);
    this.els.shiftBtn.textContent = shiftNoReset ? 'Boost Shift' : 'Octave Shift';

    const freeCores = getFreeResonanceCores(s);
    const coreReq = getResonanceCoreRequirement(s);
    const coreNoReset = Boolean(s.completedTrials.T6) && !s.activeTrial;
    this.els.coreCount.textContent = freeCores > 0 ? `(${s.resonanceCores} + ${freeCores})` : `(${s.resonanceCores})`;
    this.els.coreDesc.textContent = coreNoReset
      ? `Permanently strengthen every Frequency upgrade (Core Power ${(getCoreStrength(s) * 100).toFixed(0)}%) without resetting!`
      : `Reset Harmonics & Shifts to supercharge every Frequency upgrade!`;
    this.els.coreReq.textContent = coreReq.blocked
      ? coreReq.reason
      : `Requires: ${coreReq.count} H${coreReq.tier} (Bought ${s.harmonics[coreReq.tier - 1].bought})`;
    this.els.coreBtn.disabled = !canResonanceCore(s);
    this.els.coreBtn.textContent = coreNoReset ? 'Forge Core' : 'Forge Core';
  }
}

// ============================================================================
// 2. TRIALS PANEL (Challenges View)
// ============================================================================

export class TrialsPanel {
  constructor({ container, getState, onNotify, onStateChange }) {
    this.container = container;
    this.getState = getState;
    this.onNotify = onNotify;
    this.onStateChange = onStateChange;
    this.cards = [];
    this._build();
  }

  _build() {
    this.container.innerHTML = `
      <div class="panel-intro card-surface">
        <div>
          <span class="section-eyebrow">HARMONIC TRIALS</span>
          <h2 class="panel-heading">Bend the Laws of Resonance</h2>
          <p class="panel-sub">Enter any Trial to face a modified rule-set. Reach the Trial's Flux goal and Collapse to claim a <strong>permanent mechanical upgrade</strong> + <strong>+4 ✦ first-time Spark bounty</strong>!</p>
        </div>
        <div class="active-trial-box" data-active-trial-box hidden>
          <div class="at-label" data-at-title>Active: Trial I</div>
          <div class="at-progress-bar"><div class="at-progress-fill" data-at-fill></div></div>
          <div class="at-btns">
            <button type="button" class="btn-primary" data-at-complete hidden>Claim Victory & Collapse!</button>
            <button type="button" class="btn-ghost" data-at-exit>Exit Trial</button>
          </div>
        </div>
      </div>
      <div class="locked-notice card-surface" data-trials-locked hidden>
        Unlock <strong>"Harmonic Trials" (S3)</strong> on the Central Spine of the Conduit Matrix (Trees tab) to enter Trials!
      </div>
      <div class="trials-grid" data-trials-grid></div>
    `;

    this.els = {
      activeBox: this.container.querySelector('[data-active-trial-box]'),
      atTitle: this.container.querySelector('[data-at-title]'),
      atFill: this.container.querySelector('[data-at-fill]'),
      atComplete: this.container.querySelector('[data-at-complete]'),
      atExit: this.container.querySelector('[data-at-exit]'),
      lockedNotice: this.container.querySelector('[data-trials-locked]'),
      grid: this.container.querySelector('[data-trials-grid]'),
    };

    this.els.atExit.addEventListener('click', () => {
      const s = this.getState();
      if (exitTrial(s)) {
        this.onNotify('Exited Trial and restored standard physics.', 'info');
        this.onStateChange();
      }
    });

    this.els.atComplete.addEventListener('click', () => {
      const s = this.getState();
      const res = performCollapse(s);
      if (res) {
        synth.playCollapse();
        this.onNotify(`Trial Completed! +${format(res.gainedSparks, 0)} ✦ Sparks & permanent reward unlocked!`, 'spark');
        this.onStateChange();
      }
    });

    for (const t of TRIALS) {
      const card = document.createElement('article');
      card.className = 'trial-card card-surface';
      card.innerHTML = `
        <div class="trial-head">
          <span class="trial-roman">TRIAL ${t.number}</span>
          <span class="trial-status-badge" data-t-badge>Locked</span>
        </div>
        <h3 class="trial-name">${t.name}</h3>
        <div class="trial-rule">
          <strong>Condition:</strong> ${t.restriction}
        </div>
        <div class="trial-reward">
          <strong>Reward:</strong> ${t.reward}
        </div>
        <div class="trial-foot">
          <span class="trial-goal" data-t-goal>Goal: ${format(t.goal, 0)} Flux</span>
          <button type="button" class="trial-btn" data-t-btn>Enter Trial</button>
        </div>
      `;

      const btn = card.querySelector('[data-t-btn]');
      btn.addEventListener('click', () => {
        const s = this.getState();
        if (s.activeTrial === t.id) {
          if (canCollapse(s)) {
            const res = performCollapse(s);
            if (res) {
              synth.playCollapse();
              this.onNotify(`Trial ${t.number} Completed! Permanent reward active!`, 'spark');
            }
          } else {
            exitTrial(s);
          }
          this.onStateChange();
          return;
        }
        if (startTrial(s, t.id)) {
          synth.playShift();
          this.onNotify(`Entered Trial ${t.number}: ${t.name}!`, 'spark');
          this.onStateChange();
        }
      });

      this.els.grid.appendChild(card);
      this.cards.push({
        def: t,
        el: card,
        badge: card.querySelector('[data-t-badge]'),
        goalEl: card.querySelector('[data-t-goal]'),
        btn,
      });
    }
  }

  update() {
    const s = this.getState();
    const unlocked = hasConduit(s, 'C_S3');
    const notation = s.settings.notation;

    this.els.lockedNotice.hidden = unlocked;

    if (s.activeTrial && TRIAL_MAP[s.activeTrial]) {
      const cur = TRIAL_MAP[s.activeTrial];
      this.els.activeBox.hidden = false;
      const pct = Math.max(0, Math.min(100, (Math.max(0, s.bestFluxThisCollapse.log10()) / cur.goal.log10()) * 100));
      this.els.atTitle.textContent = `Active: Trial ${cur.number} — ${cur.name} (${pct.toFixed(1)}%)`;
      this.els.atFill.style.width = `${pct.toFixed(1)}%`;
      this.els.atComplete.hidden = !canCollapse(s);
    } else {
      this.els.activeBox.hidden = true;
    }

    for (const c of this.cards) {
      const done = Boolean(s.completedTrials[c.def.id]);
      const active = s.activeTrial === c.def.id;
      c.goalEl.textContent = `Goal: ${format(c.def.goal, 0, notation)} Flux`;

      c.el.classList.toggle('is-completed', done);
      c.el.classList.toggle('is-active', active);

      if (active) {
        c.badge.textContent = canCollapse(s) ? 'READY!' : 'IN PROGRESS';
        c.btn.textContent = canCollapse(s) ? 'Complete Trial!' : 'Exit Trial';
        c.btn.disabled = false;
      } else if (done) {
        c.badge.textContent = 'COMPLETED ✓';
        c.btn.textContent = 'Replay Trial';
        c.btn.disabled = !unlocked;
      } else {
        c.badge.textContent = unlocked ? 'AVAILABLE' : 'LOCKED';
        c.btn.textContent = 'Enter Trial';
        c.btn.disabled = !unlocked;
      }
    }
  }
}

// ============================================================================
// 3. AETHER LOOM PANEL (Prestige Layer 2: Ascension & Weavers)
// ============================================================================

export class AetherPanel {
  constructor({ container, getState, onStateChange }) {
    this.container = container;
    this.getState = getState;
    this.onStateChange = onStateChange;
    this.weaverRows = [];
    this.milestoneCards = [];
    this._build();
  }

  _build() {
    this.container.innerHTML = `
      <section class="aether-hero card-surface">
        <div class="aether-hero-main">
          <span class="section-eyebrow aether-text">CELESTIAL ASCENSION · LAYER II</span>
          <h2 class="panel-heading">The Aether Loom</h2>
          <p class="panel-sub" data-aether-intro></p>
        </div>
        <div class="aether-stats-box">
          <div class="aether-stat">
            <span class="dim-text">Unspent Aether</span>
            <strong class="aether-text" data-aether-val>0 ◈</strong>
          </div>
          <div class="aether-stat">
            <span class="dim-text">Resonance Shards</span>
            <strong data-shards-val>0</strong>
          </div>
          <div class="aether-stat">
            <span class="dim-text">Free Frequency Waves</span>
            <strong class="cyan-text" data-shards-freq>+0 Levels</strong>
          </div>
        </div>
      </section>

      <section class="weavers-list" data-weavers-list></section>

      <section class="milestones-section">
        <h3 class="sub-heading">Ascension Milestones</h3>
        <div class="milestones-grid" data-milestones-grid></div>
      </section>
    `;

    this.els = {
      intro: this.container.querySelector('[data-aether-intro]'),
      aetherVal: this.container.querySelector('[data-aether-val]'),
      shardsVal: this.container.querySelector('[data-shards-val]'),
      shardsFreq: this.container.querySelector('[data-shards-freq]'),
      weaversList: this.container.querySelector('[data-weavers-list]'),
      milestonesGrid: this.container.querySelector('[data-milestones-grid]'),
    };

    for (const w of AETHER_WEAVERS) {
      const row = document.createElement('div');
      row.className = 'harmonic-row weaver-row card-surface';
      row.innerHTML = `
        <div class="h-ident">
          <div class="h-symbol weaver-sym">${w.symbol}</div>
          <div class="h-meta">
            <div class="h-name-line">
              <span class="h-name">${w.name}</span>
              <span class="h-mult" data-w-mult>×1.00</span>
            </div>
            <div class="dim-text small-txt">${w.tier === 1 ? 'Synthesizes Resonance Shards' : `Weaves ${AETHER_WEAVERS[w.tier - 2].name}`}</div>
          </div>
        </div>
        <div class="h-amount-col">
          <div class="h-amount" data-w-amount>0</div>
          <div class="h-rate" data-w-bought>Bought: 0</div>
        </div>
        <div class="h-buy-col weaver-btns">
          <button type="button" class="h-buy-btn weaver-buy" data-w-buy="1">
            <span class="h-buy-qty">Weave 1</span>
            <strong class="h-buy-cost" data-w-cost>1 ◈</strong>
          </button>
          <button type="button" class="freq-max-btn" data-w-buy="max">Max</button>
        </div>
      `;

      row.querySelector('[data-w-buy="1"]').addEventListener('click', () => {
        const s = this.getState();
        if (buyWeaver(s, w.tier, false) > 0) {
          synth.playNodeUnlock(false);
          this.onStateChange();
        }
      });
      row.querySelector('[data-w-buy="max"]').addEventListener('click', () => {
        const s = this.getState();
        if (buyWeaver(s, w.tier, true) > 0) {
          synth.playNodeUnlock(true);
          this.onStateChange();
        }
      });

      this.els.weaversList.appendChild(row);
      this.weaverRows.push({
        def: w,
        el: row,
        multEl: row.querySelector('[data-w-mult]'),
        amountEl: row.querySelector('[data-w-amount]'),
        boughtEl: row.querySelector('[data-w-bought]'),
        costEl: row.querySelector('[data-w-cost]'),
        buy1Btn: row.querySelector('[data-w-buy="1"]'),
        buyMaxBtn: row.querySelector('[data-w-buy="max"]'),
      });
    }

    for (const m of ASCENSION_MILESTONES) {
      const card = document.createElement('div');
      card.className = 'milestone-card card-surface';
      card.innerHTML = `
        <div class="ms-head">
          <span class="ms-req">${m.count} ${m.count === 1 ? 'Ascension' : 'Ascensions'}</span>
          <span class="ms-status" data-ms-status>Locked</span>
        </div>
        <h4 class="ms-title">${m.title}</h4>
        <p class="ms-desc">${m.desc}</p>
      `;
      this.els.milestonesGrid.appendChild(card);
      this.milestoneCards.push({ def: m, el: card, statusEl: card.querySelector('[data-ms-status]') });
    }
  }

  update() {
    const s = this.getState();
    const notation = s.settings.notation;
    const ascended = s.ascensions >= 1;

    this.els.intro.textContent = ascended
      ? `Ascended ${s.ascensions} time${s.ascensions === 1 ? '' : 's'}. Aether Weavers cascade every second to spin Resonance Shards into permanent Free Frequency Waves!`
      : `Unlock "Celestial Ascension" (A91) in the Astral Arbor and reach ${format(ASCENSION_FLUX_GOAL, 0, notation)} Flux to Ascend for Aether (◈)!`;

    this.els.aetherVal.textContent = `${format(s.aether, 2, notation)} ◈`;
    this.els.shardsVal.textContent = format(s.aetherShards, 2, notation);

    const shardFreq = s.aetherShards.gte(1)
      ? Math.floor(Math.pow(Math.max(0, s.aetherShards.log10()), 1.2) * 3.2)
      : 0;
    this.els.shardsFreq.textContent = `+${formatInt(shardFreq, notation)} Free Frequency`;

    for (const wr of this.weaverRows) {
      const wState = s.weavers[wr.def.tier - 1];
      const cost = getWeaverCost(s, wr.def.tier);
      wr.el.classList.toggle('is-locked', !ascended);
      wr.multEl.textContent = `×${format(getWeaverMultiplier(s, wr.def.tier), 2, notation)}`;
      wr.amountEl.textContent = format(wState.amount, 2, notation);
      wr.boughtEl.textContent = `Bought: ${wState.bought}`;
      wr.costEl.textContent = `${format(cost, 0, notation)} ◈`;
      wr.buy1Btn.disabled = !ascended || s.aether.lt(cost);
      wr.buyMaxBtn.disabled = !ascended || s.aether.lt(cost);
    }

    for (const mc of this.milestoneCards) {
      const reached = s.ascensions >= mc.def.count;
      mc.el.classList.toggle('is-reached', reached);
      mc.statusEl.textContent = reached ? 'ACTIVE ✓' : `${s.ascensions}/${mc.def.count}`;
    }
  }
}

// ============================================================================
// 4. AUTOMATION PANEL
// ============================================================================

export class AutomationPanel {
  constructor({ container, getState, onStateChange }) {
    this.container = container;
    this.getState = getState;
    this.onStateChange = onStateChange;
    this.hToggles = [];
    this._build();
  }

  _build() {
    this.container.innerHTML = `
      <div class="panel-intro card-surface">
        <div>
          <span class="section-eyebrow">SERVO GOVERNORS</span>
          <h2 class="panel-heading">Automation Array</h2>
          <p class="panel-sub">Configure Harmonic, Frequency, Soft-Reset, and Prestige Autobuyers unlocked in the Conduit Matrix.</p>
        </div>
        <div class="auto-bulk-btns">
          <button type="button" class="btn-ghost" data-auto-all="on">Enable All</button>
          <button type="button" class="btn-ghost" data-auto-all="off">Pause All</button>
        </div>
      </div>

      <div class="auto-grid">
        <div class="auto-card card-surface">
          <h3>Harmonic Servos (H₁–H₈)</h3>
          <p class="dim-text small-txt" data-auto-h-status></p>
          <div class="h-servo-grid" data-h-servo-grid></div>
        </div>

        <div class="auto-card card-surface">
          <h3>Global & Soft-Reset Governors</h3>
          <div class="governor-rows">
            <label class="gov-row">
              <span>Frequency Autobuyer</span>
              <input type="checkbox" data-gov="freq" />
            </label>
            <label class="gov-row">
              <span>Octave Shift Autobuyer</span>
              <input type="checkbox" data-gov="shift" />
            </label>
            <div class="gov-subrow" data-shift-cap-row>
              <span class="dim-text small-txt">Max Shifts before Core:</span>
              <input type="number" min="0" max="100" step="1" class="compact-input" data-shift-cap />
            </div>
            <label class="gov-row">
              <span>Resonance Core Autobuyer</span>
              <input type="checkbox" data-gov="core" />
            </label>
          </div>
        </div>

        <div class="auto-card card-surface">
          <h3>Singularity Collapse Governor</h3>
          <p class="dim-text small-txt" data-auto-c-status></p>
          <label class="gov-row">
            <span>Auto-Collapse Enabled</span>
            <input type="checkbox" data-gov="collapse" />
          </label>
          <div class="gov-subrow">
            <span class="dim-text small-txt">Trigger Mode:</span>
            <select class="compact-select" data-collapse-mode>
              <option value="sparks">At Target Sparks (✦)</option>
              <option value="time">After Seconds in Run</option>
            </select>
          </div>
          <div class="gov-subrow" data-collapse-sparks-row>
            <span class="dim-text small-txt">Min Sparks (e.g. 100 or 1e8):</span>
            <input type="text" class="compact-input" data-collapse-sparks />
          </div>
          <div class="gov-subrow" data-collapse-time-row hidden>
            <span class="dim-text small-txt">Seconds per Collapse:</span>
            <input type="number" min="0.5" max="3600" step="0.5" class="compact-input" data-collapse-sec />
          </div>
        </div>
      </div>
    `;

    this.els = {
      hStatus: this.container.querySelector('[data-auto-h-status]'),
      hGrid: this.container.querySelector('[data-h-servo-grid]'),
      govFreq: this.container.querySelector('[data-gov="freq"]'),
      govShift: this.container.querySelector('[data-gov="shift"]'),
      shiftCapRow: this.container.querySelector('[data-shift-cap-row]'),
      shiftCap: this.container.querySelector('[data-shift-cap]'),
      govCore: this.container.querySelector('[data-gov="core"]'),
      cStatus: this.container.querySelector('[data-auto-c-status]'),
      govCollapse: this.container.querySelector('[data-gov="collapse"]'),
      collapseMode: this.container.querySelector('[data-collapse-mode]'),
      sparksRow: this.container.querySelector('[data-collapse-sparks-row]'),
      timeRow: this.container.querySelector('[data-collapse-time-row]'),
      sparksInput: this.container.querySelector('[data-collapse-sparks]'),
      secInput: this.container.querySelector('[data-collapse-sec]'),
    };

    for (const h of HARMONICS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'servo-pill';
      btn.innerHTML = `<strong>${h.symbol}</strong><span data-s-state>ON</span>`;
      btn.addEventListener('click', () => {
        const s = this.getState();
        s.autobuyers.harmonics[h.tier - 1] = !s.autobuyers.harmonics[h.tier - 1];
        this.onStateChange();
      });
      this.els.hGrid.appendChild(btn);
      this.hToggles.push({ tier: h.tier, btn, stateEl: btn.querySelector('[data-s-state]') });
    }

    this.container.querySelectorAll('[data-auto-all]').forEach((b) => {
      b.addEventListener('click', () => {
        const flag = b.dataset.autoAll === 'on';
        const s = this.getState();
        s.autobuyers.harmonics = s.autobuyers.harmonics.map(() => flag);
        s.autobuyers.frequency = flag;
        s.autobuyers.octaveShift = flag;
        s.autobuyers.resonanceCore = flag;
        this.onStateChange();
      });
    });

    this.els.govFreq.addEventListener('change', (e) => {
      this.getState().autobuyers.frequency = e.target.checked;
      this.onStateChange();
    });
    this.els.govShift.addEventListener('change', (e) => {
      this.getState().autobuyers.octaveShift = e.target.checked;
      this.onStateChange();
    });
    this.els.shiftCap.addEventListener('change', (e) => {
      const val = Math.max(0, Math.min(200, Number(e.target.value) || 0));
      this.getState().autobuyers.maxShiftsBeforeCore = val;
      this.onStateChange();
    });
    this.els.govCore.addEventListener('change', (e) => {
      this.getState().autobuyers.resonanceCore = e.target.checked;
      this.onStateChange();
    });
    this.els.govCollapse.addEventListener('change', (e) => {
      this.getState().autobuyers.collapse = e.target.checked;
      this.onStateChange();
    });
    this.els.collapseMode.addEventListener('change', (e) => {
      this.getState().autobuyers.collapseMode = e.target.value;
      this.onStateChange();
    });
    this.els.sparksInput.addEventListener('change', (e) => {
      const d = D(e.target.value);
      if (d.gt(0)) {
        this.getState().autobuyers.collapseTargetSparks = d;
        this.onStateChange();
      }
    });
    this.els.secInput.addEventListener('change', (e) => {
      const v = Math.max(0.2, Number(e.target.value) || 10);
      this.getState().autobuyers.collapseSeconds = v;
      this.onStateChange();
    });

    this._inputsSynced = false;
  }

  update() {
    const s = this.getState();
    const s1 = hasConduit(s, 'C_S1');
    const s2 = hasConduit(s, 'C_S2');
    const s3 = hasConduit(s, 'C_S3');
    const s4 = hasConduit(s, 'C_S4');

    this.els.hStatus.textContent = s2
      ? 'Servo Arrays I & II Active — Bulk Buying Max every tick!'
      : s1
      ? 'Servo Array I Active (H₁–H₄). Unlock S2 for H₅–H₈ & Bulk Max!'
      : 'Unlock Servo Array I (S1) in the Conduit Matrix to activate.';

    for (const item of this.hToggles) {
      const avail = item.tier <= 4 ? s1 : s2;
      const on = s.autobuyers.harmonics[item.tier - 1];
      item.btn.disabled = !avail;
      item.btn.classList.toggle('is-on', avail && on);
      item.stateEl.textContent = !avail ? 'LOCKED' : on ? 'ON' : 'OFF';
    }

    this.els.govFreq.disabled = !s1;
    this.els.govFreq.checked = s.autobuyers.frequency;

    this.els.govShift.disabled = !s3;
    this.els.govShift.checked = s.autobuyers.octaveShift;
    this.els.shiftCapRow.hidden = Boolean(s.completedTrials.T3);

    this.els.govCore.disabled = !s4;
    this.els.govCore.checked = s.autobuyers.resonanceCore;

    this.els.cStatus.textContent = s4
      ? 'Core Governor unlocked — automate Singularity Collapses.'
      : 'Unlock Core Governor (S4) in the Conduit Matrix.';
    this.els.govCollapse.disabled = !s4;
    this.els.govCollapse.checked = s.autobuyers.collapse;

    this.els.collapseMode.value = s.autobuyers.collapseMode;
    this.els.sparksRow.hidden = s.autobuyers.collapseMode !== 'sparks';
    this.els.timeRow.hidden = s.autobuyers.collapseMode !== 'time';

    if (document.activeElement !== this.els.shiftCap) {
      this.els.shiftCap.value = String(s.autobuyers.maxShiftsBeforeCore ?? 7);
    }
    if (document.activeElement !== this.els.sparksInput) {
      this.els.sparksInput.value = s.autobuyers.collapseTargetSparks.toString();
    }
    if (document.activeElement !== this.els.secInput) {
      this.els.secInput.value = String(s.autobuyers.collapseSeconds);
    }
  }
}

// ============================================================================
// 5. TROPHIES, TELEMETRY & SAVE LAB PANEL
// ============================================================================

export class TrophiesPanel {
  constructor({ container, getState, onSaveNow, onExportSave, onImportSave, onHardReset, onStateChange }) {
    this.container = container;
    this.getState = getState;
    this.onSaveNow = onSaveNow;
    this.onExportSave = onExportSave;
    this.onImportSave = onImportSave;
    this.onHardReset = onHardReset;
    this.onStateChange = onStateChange;
    this.achEls = [];
    this._build();
  }

  _build() {
    this.container.innerHTML = `
      <!-- Achievements Matrix -->
      <section class="card-surface ach-section">
        <div class="ach-header">
          <div>
            <span class="section-eyebrow">HALL OF RESONANCE</span>
            <h2 class="panel-heading">Achievements <span data-ach-count>(0 / 32)</span></h2>
          </div>
          <div class="ach-mult-pill" data-ach-mult>Harmonics ×1.00</div>
        </div>
        <p class="dim-text small-txt">Every unlocked achievement grants <strong>×1.04</strong> to all Harmonics, and every completed row of 8 grants an additional <strong>×1.35</strong>!</p>
        <div class="ach-selected-info" data-ach-inspector>Tap or hover any Achievement tile to inspect its requirement.</div>
        <div class="ach-grid" data-ach-grid></div>
      </section>

      <!-- Statistics & Settings Split -->
      <div class="lab-split">
        <section class="card-surface stats-card">
          <span class="section-eyebrow">OBSERVATORY TELEMETRY</span>
          <h3 class="sub-heading">Run & Lifetime Statistics</h3>
          <dl class="stats-dl" data-stats-dl></dl>
        </section>

        <section class="card-surface settings-card">
          <span class="section-eyebrow">SYSTEM CONFIGURATION</span>
          <h3 class="sub-heading">Preferences & Save Data</h3>

          <div class="setting-row">
            <span>Number Notation</span>
            <select class="compact-select" data-set-notation>
              <option value="scientific">Scientific (1.23e45)</option>
              <option value="engineering">Engineering (123.00e42)</option>
              <option value="standard">Standard (Qa, Qi, Dc…)</option>
              <option value="logarithm">Logarithmic (e45.09)</option>
            </select>
          </div>

          <div class="setting-row">
            <span>Harmonic Synth Audio</span>
            <button type="button" class="btn-ghost" data-set-sound>Sound: ON</button>
          </div>

          <div class="save-actions-row">
            <button type="button" class="btn-primary" data-save-now>Save Game</button>
            <button type="button" class="btn-ghost" data-save-export>Export Code</button>
            <button type="button" class="btn-ghost" data-save-import-toggle>Import Code</button>
          </div>

          <div class="import-drawer" data-import-drawer hidden>
            <textarea class="save-textarea" rows="3" placeholder="Paste RESONANCE_V1:... save string here" data-save-textarea></textarea>
            <button type="button" class="btn-primary" data-save-import-apply>Load Save String</button>
          </div>

          <div class="hotkeys-note dim-text small-txt">
            <strong>Desktop Shortcuts:</strong> <kbd>M</kbd> Max All · <kbd>F</kbd> Max Frequency · <kbd>1–8</kbd> Buy H₁–H₈ · <kbd>O</kbd> Octave Shift · <kbd>R</kbd> Resonance Core · <kbd>C</kbd> Collapse · <kbd>Space</kbd> Overdrive / Pulse
          </div>

          <div class="danger-zone">
            <button type="button" class="btn-danger" data-hard-reset>Hard Reset Save Data</button>
          </div>
        </section>
      </div>
    `;

    this.els = {
      achCount: this.container.querySelector('[data-ach-count]'),
      achMult: this.container.querySelector('[data-ach-mult]'),
      achInspector: this.container.querySelector('[data-ach-inspector]'),
      achGrid: this.container.querySelector('[data-ach-grid]'),
      statsDl: this.container.querySelector('[data-stats-dl]'),
      notationSelect: this.container.querySelector('[data-set-notation]'),
      soundBtn: this.container.querySelector('[data-set-sound]'),
      importDrawer: this.container.querySelector('[data-import-drawer]'),
      saveTextarea: this.container.querySelector('[data-save-textarea]'),
    };

    for (const [idx, ach] of ACHIEVEMENTS.entries()) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'ach-tile';
      tile.innerHTML = `
        <span class="ach-num">${idx + 1}</span>
        <span class="ach-short">${ach.name}</span>
      `;
      const showInfo = () => {
        const unlocked = Boolean(this.getState().achievements[ach.id]);
        this.els.achInspector.innerHTML = `<strong>${ach.name}</strong> ${unlocked ? '<span class="glyph-text">(Unlocked ✓)</span>' : '<span class="dim-text">(Locked)</span>'} — ${ach.desc}`;
      };
      tile.addEventListener('mouseenter', showInfo);
      tile.addEventListener('click', showInfo);
      this.els.achGrid.appendChild(tile);
      this.achEls.push({ def: ach, el: tile });
    }

    this.els.notationSelect.addEventListener('change', (e) => {
      this.getState().settings.notation = e.target.value;
      this.onStateChange();
    });

    this.els.soundBtn.addEventListener('click', () => {
      const s = this.getState();
      s.settings.soundEnabled = !s.settings.soundEnabled;
      synth.setEnabled(s.settings.soundEnabled);
      this.onStateChange();
    });

    this.container.querySelector('[data-save-now]').addEventListener('click', () => this.onSaveNow());
    this.container.querySelector('[data-save-export]').addEventListener('click', () => {
      const code = this.onExportSave();
      this.els.importDrawer.hidden = false;
      this.els.saveTextarea.value = code;
      this.els.saveTextarea.select();
    });
    this.container.querySelector('[data-save-import-toggle]').addEventListener('click', () => {
      this.els.importDrawer.hidden = !this.els.importDrawer.hidden;
    });
    this.container.querySelector('[data-save-import-apply]').addEventListener('click', () => {
      this.onImportSave(this.els.saveTextarea.value);
    });
    this.container.querySelector('[data-hard-reset]').addEventListener('click', () => this.onHardReset());
  }

  update() {
    const s = this.getState();
    const notation = s.settings.notation;

    let unlockedCount = 0;
    for (const item of this.achEls) {
      const u = Boolean(s.achievements[item.def.id]);
      if (u) unlockedCount++;
      item.el.classList.toggle('is-unlocked', u);
    }

    this.els.achCount.textContent = `(${unlockedCount} / ${ACHIEVEMENTS.length})`;
    this.els.achMult.textContent = `Harmonics ×${format(getAchievementBonus(s), 2, notation)}`;

    this.els.notationSelect.value = s.settings.notation;
    this.els.soundBtn.textContent = `Sound: ${s.settings.soundEnabled ? 'ON 🔊' : 'MUTED 🔇'}`;

    this.els.statsDl.innerHTML = `
      <div><dt>Total Flux Synthesized</dt><dd>${format(s.totalFluxProduced, 2, notation)}</dd></div>
      <div><dt>Peak Flux Ever</dt><dd>${format(s.bestFluxEver, 2, notation)}</dd></div>
      <div><dt>Time Played</dt><dd>${formatDuration(s.stats.totalTimePlayed)}</dd></div>
      <div><dt>Current Collapse Time</dt><dd>${formatDuration(s.stats.timeInCollapse)}</dd></div>
      <div><dt>Singularity Collapses</dt><dd>${formatInt(s.collapses, notation)}</dd></div>
      <div><dt>Fastest Collapse</dt><dd>${s.collapses > 0 ? formatDuration(s.stats.fastestCollapse) : '—'}</dd></div>
      <div><dt>Celestial Ascensions</dt><dd>${formatInt(s.ascensions, notation)}</dd></div>
      <div><dt>Effective Resonance Cores</dt><dd>${getEffectiveCoreCount(s)}</dd></div>
    `;
  }
}
