import {
  SAVE_KEY,
  createInitialState,
  serializeState,
  hydrateState,
  encodeSaveString,
  decodeSaveString,
} from '../core/state.mjs';
import { ACHIEVEMENTS, CONDUIT_TREE, ASTRAL_TREE, TRIALS, TRIAL_MAP, COLLAPSE_FLUX_GOAL, ASCENSION_FLUX_GOAL } from '../core/data.mjs';
import {
  tick,
  getFluxPerSecond,
  canCollapse,
  getPendingSparks,
  performCollapse,
  getCollapseGoal,
  canAscend,
  getPendingAether,
  performAscension,
  isAscensionUnlocked,
  isAstralUnlocked,
  canBuyConduitNode,
  canBuyAstralNode,
  getGlyphCost,
  hasConduit,
  buyHarmonic,
  buyFrequency,
  buyMaxAll,
  performOctaveShift,
  performResonanceCore,
  triggerPulseOrOverdrive,
  simulateOfflineProgress,
} from '../core/engine.mjs';
import { format, formatDuration } from '../core/format.mjs';
import { synth } from '../audio/synth.mjs';
import { UpgradeTreeView } from './treeView.mjs';
import {
  HarmonicsPanel,
  TrialsPanel,
  AetherPanel,
  AutomationPanel,
  TrophiesPanel,
} from './components.mjs';

const ACH_MAP = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));
const NOTATION_ORDER = ['scientific', 'engineering', 'standard', 'logarithm'];

export class GameApp {
  constructor(rootEl) {
    this.rootEl = rootEl;
    this.state = createInitialState();
    this.activeTab = 'harmonics';
    this.lastFrameTime = performance.now();
    this.lastSaveTime = performance.now();
    this.offlineSummary = null;

    this._loadFromStorage();
    synth.setEnabled(this.state.settings.soundEnabled);

    this._buildLayout();
    this._initPanels();
    this._bindGlobalEvents();

    if (this.offlineSummary) {
      this._showOfflineModal(this.offlineSummary);
    }

    this._updateUI(0.016);
    requestAnimationFrame((t) => this._frame(t));
  }

  _loadFromStorage() {
    try {
      const saved = localStorage.getItem(SAVE_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      this.state = hydrateState(parsed);

      const elapsedSec = (Date.now() - (this.state.lastSavedAt || Date.now())) / 1000;
      if (elapsedSec >= 15) {
        const report = simulateOfflineProgress(this.state, elapsedSec);
        if (report && (report.fluxGained.gt(0) || report.sparksGained.gt(0) || report.collapsesGained > 0)) {
          this.offlineSummary = report;
        }
      }
    } catch (err) {
      console.warn('Failed to load save, starting fresh:', err);
    }
  }

  saveToStorage(silent = true) {
    try {
      localStorage.setItem(SAVE_KEY, serializeState(this.state));
      if (!silent) this.notify('Progress saved locally.', 'info');
    } catch (err) {
      console.warn('Save failed:', err);
    }
  }

  _buildLayout() {
    this.rootEl.innerHTML = `
      <!-- Persistent Top HUD -->
      <header class="top-hud">
        <div class="hud-brand-currency">
          <div class="brand-lockup">
            <span class="brand-orb" aria-hidden="true"></span>
            <span class="brand-title">RESONANCE</span>
          </div>

          <div class="flux-display">
            <div class="flux-main-line">
              <span class="flux-value" data-hud-flux>10.00</span>
              <span class="flux-unit">Flux</span>
            </div>
            <div class="flux-rate-line">
              <span data-hud-rate>+0.00 /sec</span>
              <span class="hud-trial-pill" data-hud-trial hidden></span>
            </div>
          </div>
        </div>

        <!-- Goal Progress / Prestige Triggers -->
        <div class="hud-prestige-zone">
          <div class="singularity-progress" data-hud-prog-wrap title="Logarithmic progress toward Singularity (1.00e100 Flux)">
            <div class="sp-bar"><div class="sp-fill" data-hud-prog-fill></div></div>
            <span class="sp-txt" data-hud-prog-txt>Singularity: 1.0%</span>
          </div>

          <button type="button" class="prestige-btn collapse-btn" data-btn-collapse hidden>
            <span class="p-icon">✦</span>
            <span class="p-copy">
              <strong data-collapse-title>Collapse</strong>
              <small data-collapse-gain>+1 ✦ Spark</small>
            </span>
          </button>

          <button type="button" class="prestige-btn ascend-btn" data-btn-ascend hidden>
            <span class="p-icon">◈</span>
            <span class="p-copy">
              <strong>Ascend</strong>
              <small data-ascend-gain>+1 ◈ Aether</small>
            </span>
          </button>
        </div>

        <!-- Secondary Currencies & Quick Controls -->
        <div class="hud-right">
          <div class="mini-currencies">
            <span class="mini-cur spark-text" data-hud-sparks hidden>✦ 0</span>
            <span class="mini-cur aether-text" data-hud-aether hidden>◈ 0</span>
          </div>
          <button type="button" class="icon-btn" data-quick-notation title="Cycle Number Notation">Sci</button>
          <button type="button" class="icon-btn" data-quick-sound title="Toggle Synth Audio">🔊</button>
        </div>
      </header>

      <!-- Transcendence Monument Banner (shown once Omega Chord unlocked) -->
      <div class="transcendence-banner" data-transcendence-banner hidden>
        <span>✨ <strong>THE OMEGA CHORD RESONATES!</strong> You have achieved Harmonic Transcendence — endless scaling unlocked!</span>
      </div>

      <!-- Desktop Navigation Bar (also mirrored as thumb-friendly bottom nav on mobile) -->
      <nav class="main-nav" aria-label="Primary Sections">
        <button type="button" class="nav-tab active" data-nav="harmonics">
          <span class="nav-ico">〰</span>
          <span class="nav-lbl">Harmonics</span>
        </button>
        <button type="button" class="nav-tab" data-nav="trees">
          <span class="nav-ico">✦</span>
          <span class="nav-lbl">Trees</span>
          <span class="nav-dot" data-dot="trees" hidden></span>
        </button>
        <button type="button" class="nav-tab" data-nav="trials">
          <span class="nav-ico">⚔</span>
          <span class="nav-lbl">Trials</span>
          <span class="nav-dot" data-dot="trials" hidden></span>
        </button>
        <button type="button" class="nav-tab" data-nav="aether">
          <span class="nav-ico">◈</span>
          <span class="nav-lbl">Aether</span>
          <span class="nav-dot" data-dot="aether" hidden></span>
        </button>
        <button type="button" class="nav-tab" data-nav="auto">
          <span class="nav-ico">⚙</span>
          <span class="nav-lbl">Auto</span>
        </button>
        <button type="button" class="nav-tab" data-nav="trophies">
          <span class="nav-ico">🏆</span>
          <span class="nav-lbl">Lab</span>
        </button>
      </nav>

      <!-- Main Tab Containers -->
      <main class="main-stage">
        <div class="tab-pane" data-pane="harmonics"></div>
        <div class="tab-pane pane-trees" data-pane="trees" hidden></div>
        <div class="tab-pane" data-pane="trials" hidden></div>
        <div class="tab-pane" data-pane="aether" hidden></div>
        <div class="tab-pane" data-pane="auto" hidden></div>
        <div class="tab-pane" data-pane="trophies" hidden></div>
      </main>

      <!-- Toast Notifications Stack -->
      <div class="toast-stack" data-toast-stack aria-live="polite"></div>

      <!-- Offline Progress Modal -->
      <div class="modal-backdrop" data-offline-modal hidden>
        <div class="modal-card card-surface">
          <span class="section-eyebrow">WELCOME BACK</span>
          <h2 class="panel-heading">Offline Resonance Complete</h2>
          <p class="dim-text" data-offline-desc></p>
          <div class="offline-gains" data-offline-gains></div>
          <button type="button" class="btn-primary full-w" data-offline-close>Continue Synthesizing</button>
        </div>
      </div>
    `;

    this.els = {
      hudFlux: this.rootEl.querySelector('[data-hud-flux]'),
      hudRate: this.rootEl.querySelector('[data-hud-rate]'),
      hudTrial: this.rootEl.querySelector('[data-hud-trial]'),
      progWrap: this.rootEl.querySelector('[data-hud-prog-wrap]'),
      progFill: this.rootEl.querySelector('[data-hud-prog-fill]'),
      progTxt: this.rootEl.querySelector('[data-hud-prog-txt]'),
      btnCollapse: this.rootEl.querySelector('[data-btn-collapse]'),
      collapseTitle: this.rootEl.querySelector('[data-collapse-title]'),
      collapseGain: this.rootEl.querySelector('[data-collapse-gain]'),
      btnAscend: this.rootEl.querySelector('[data-btn-ascend]'),
      ascendGain: this.rootEl.querySelector('[data-ascend-gain]'),
      hudSparks: this.rootEl.querySelector('[data-hud-sparks]'),
      hudAether: this.rootEl.querySelector('[data-hud-aether]'),
      quickNotation: this.rootEl.querySelector('[data-quick-notation]'),
      quickSound: this.rootEl.querySelector('[data-quick-sound]'),
      transcendBanner: this.rootEl.querySelector('[data-transcendence-banner]'),
      navBtns: [...this.rootEl.querySelectorAll('[data-nav]')],
      dotTrees: this.rootEl.querySelector('[data-dot="trees"]'),
      dotTrials: this.rootEl.querySelector('[data-dot="trials"]'),
      dotAether: this.rootEl.querySelector('[data-dot="aether"]'),
      panes: Object.fromEntries(
        [...this.rootEl.querySelectorAll('[data-pane]')].map((el) => [el.dataset.pane, el])
      ),
      toastStack: this.rootEl.querySelector('[data-toast-stack]'),
      offlineModal: this.rootEl.querySelector('[data-offline-modal]'),
      offlineDesc: this.rootEl.querySelector('[data-offline-desc]'),
      offlineGains: this.rootEl.querySelector('[data-offline-gains]'),
      offlineClose: this.rootEl.querySelector('[data-offline-close]'),
    };
  }

  _initPanels() {
    const common = {
      getState: () => this.state,
      onNotify: (msg, kind) => this.notify(msg, kind),
      onStateChange: () => this._updateUI(0),
    };

    this.harmonicsPanel = new HarmonicsPanel({
      ...common,
      container: this.els.panes.harmonics,
    });

    this.treeView = new UpgradeTreeView({
      ...common,
      container: this.els.panes.trees,
    });

    this.trialsPanel = new TrialsPanel({
      ...common,
      container: this.els.panes.trials,
    });

    this.aetherPanel = new AetherPanel({
      ...common,
      container: this.els.panes.aether,
    });

    this.autoPanel = new AutomationPanel({
      ...common,
      container: this.els.panes.auto,
    });

    this.trophiesPanel = new TrophiesPanel({
      ...common,
      container: this.els.panes.trophies,
      onSaveNow: () => this.saveToStorage(false),
      onExportSave: () => {
        const code = encodeSaveString(this.state);
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code).then(
            () => this.notify('Save code copied to clipboard!', 'glyph'),
            () => this.notify('Save code generated below — copy it manually.', 'info')
          );
        }
        return code;
      },
      onImportSave: (code) => {
        try {
          const next = decodeSaveString(code);
          this.state = next;
          synth.setEnabled(this.state.settings.soundEnabled);
          this.saveToStorage(true);
          this.notify('Save imported successfully!', 'glyph');
          this._updateUI(0);
        } catch {
          this.notify('Invalid save string — please check and try again.', 'warn');
        }
      },
      onHardReset: () => {
        if (window.confirm('Erase ALL Resonance progress permanently and start from 10 Flux?')) {
          this.state = createInitialState();
          localStorage.removeItem(SAVE_KEY);
          this.switchTab('harmonics');
          this.notify('Universe reset to 10 Flux.', 'warn');
          this._updateUI(0);
        }
      },
    });
  }

  switchTab(tabId) {
    if (!this.els.panes[tabId]) return;
    this.activeTab = tabId;
    for (const [id, pane] of Object.entries(this.els.panes)) {
      pane.hidden = id !== tabId;
    }
    for (const btn of this.els.navBtns) {
      btn.classList.toggle('active', btn.dataset.nav === tabId);
    }
    if (tabId === 'trees') {
      requestAnimationFrame(() => {
        if (!this.treeView._cam().initialized) {
          this.treeView.fitCamera();
        }
        this.treeView.update();
      });
    }
    this._updateUI(0);
  }

  _bindGlobalEvents() {
    for (const btn of this.els.navBtns) {
      btn.addEventListener('click', () => this.switchTab(btn.dataset.nav));
    }

    this.els.btnCollapse.addEventListener('click', () => {
      const wasFirst = this.state.collapses === 0;
      const res = performCollapse(this.state);
      if (res) {
        synth.playCollapse();
        if (res.completedTrialId) {
          const t = TRIAL_MAP[res.completedTrialId];
          this.notify(`Trial ${t.number} Completed! +${format(res.gainedSparks, 0)} ✦ Sparks!`, 'spark');
        } else {
          this.notify(`Singularity Collapsed! Gained +${format(res.gainedSparks, 0, this.state.settings.notation)} ✦ Sparks!`, 'spark');
        }
        if (wasFirst) {
          this.switchTab('trees');
        }
        this.saveToStorage(true);
        this._updateUI(0);
      }
    });

    this.els.btnAscend.addEventListener('click', () => {
      const wasFirst = this.state.ascensions === 0;
      const res = performAscension(this.state);
      if (res) {
        synth.playAscend();
        this.notify(`CELESTIAL ASCENSION! Gained +${format(res.gainedAether, 0, this.state.settings.notation)} ◈ Aether!`, 'aether');
        if (wasFirst) {
          this.switchTab('aether');
        }
        this.saveToStorage(true);
        this._updateUI(0);
      }
    });

    this.els.quickNotation.addEventListener('click', () => {
      const idx = NOTATION_ORDER.indexOf(this.state.settings.notation);
      this.state.settings.notation = NOTATION_ORDER[(idx + 1) % NOTATION_ORDER.length];
      this._updateUI(0);
    });

    this.els.quickSound.addEventListener('click', () => {
      this.state.settings.soundEnabled = !this.state.settings.soundEnabled;
      synth.setEnabled(this.state.settings.soundEnabled);
      if (this.state.settings.soundEnabled) synth.playTone(523.25, 0.12, 'sine', 0.035);
      this._updateUI(0);
    });

    this.els.offlineClose.addEventListener('click', () => {
      this.els.offlineModal.hidden = true;
    });

    // Global Desktop Hotkeys
    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const k = e.key.toLowerCase();
      if (k === 'm') {
        if (buyMaxAll(this.state) > 0) synth.playHarmonicBuy(523.25, true, this.state.waveform);
        this._updateUI(0);
      } else if (k === 'f') {
        if (buyFrequency(this.state, true) > 0) synth.playTone(659.25, 0.12, 'triangle', 0.03);
        this._updateUI(0);
      } else if (k >= '1' && k <= '8') {
        const tier = Number(k);
        if (buyHarmonic(this.state, tier, this.state.settings.buyMode) > 0) {
          synth.playHarmonicBuy(261.63 * (1 + (tier - 1) * 0.25), false, this.state.waveform);
          this._updateUI(0);
        }
      } else if (k === 'o') {
        if (performOctaveShift(this.state, true) > 0) {
          synth.playShift();
          this._updateUI(0);
        }
      } else if (k === 'r') {
        if (performResonanceCore(this.state, true) > 0) {
          synth.playCore();
          this._updateUI(0);
        }
      } else if (k === 'c') {
        if (canCollapse(this.state)) this.els.btnCollapse.click();
      } else if (e.key === ' ' && document.activeElement?.tagName !== 'BUTTON') {
        e.preventDefault();
        const res = triggerPulseOrOverdrive(this.state);
        if (res.type === 'overdrive') synth.playOverdrive();
        this._updateUI(0);
      }
    });

    // Persist on tab hide / close
    window.addEventListener('pagehide', () => this.saveToStorage(true));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.saveToStorage(true);
    });
  }

  _showOfflineModal(report) {
    const notation = this.state.settings.notation;
    this.els.offlineDesc.textContent = `Your Quantum Oscillators resonated for ${formatDuration(report.seconds)} while you were away.`;
    const lines = [];
    if (report.fluxGained.gt(0)) {
      lines.push(`<div class="off-row"><span>Flux Synthesized</span><strong>+${format(report.fluxGained, 2, notation)}</strong></div>`);
    }
    if (report.sparksGained.gt(0)) {
      lines.push(`<div class="off-row spark-text"><span>Sparks Harvested</span><strong>+${format(report.sparksGained, 2, notation)} ✦</strong></div>`);
    }
    if (report.collapsesGained > 0) {
      lines.push(`<div class="off-row"><span>Auto-Collapses</span><strong>+${report.collapsesGained}</strong></div>`);
    }
    if (report.shardsGained.gt(0)) {
      lines.push(`<div class="off-row aether-text"><span>Resonance Shards</span><strong>+${format(report.shardsGained, 2, notation)}</strong></div>`);
    }
    this.els.offlineGains.innerHTML = lines.join('');
    this.els.offlineModal.hidden = false;
  }

  notify(message, kind = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${kind}`;
    toast.textContent = message;
    this.els.toastStack.appendChild(toast);
    // Keep max 4 visible toasts
    while (this.els.toastStack.children.length > 4) {
      this.els.toastStack.firstElementChild.remove();
    }
    setTimeout(() => {
      toast.classList.add('toast-out');
      setTimeout(() => toast.remove(), 260);
    }, 3400);
  }

  _frame(now) {
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(0.25, Math.max(0.001, rawDt));

    const newAchievements = tick(this.state, dt, { runAuto: true });
    for (const achId of newAchievements) {
      const def = ACH_MAP[achId];
      if (def) {
        this.notify(`🏆 Achievement: ${def.name}`, 'gold');
      }
    }

    if (now - this.lastSaveTime >= 10000) {
      this.lastSaveTime = now;
      this.saveToStorage(true);
    }

    this._updateUI(dt);
    requestAnimationFrame((t) => this._frame(t));
  }

  _updateUI(dt) {
    const s = this.state;
    const notation = s.settings.notation;

    // Top HUD
    this.els.hudFlux.textContent = format(s.flux, 2, notation);
    this.els.hudRate.textContent = `+${format(getFluxPerSecond(s), 2, notation)} /sec`;

    if (s.activeTrial && TRIAL_MAP[s.activeTrial]) {
      this.els.hudTrial.hidden = false;
      this.els.hudTrial.textContent = `Trial ${TRIAL_MAP[s.activeTrial].number}`;
    } else {
      this.els.hudTrial.hidden = true;
    }

    // Singularity / Trial Goal Progress vs Prestige Buttons
    const collapseReady = canCollapse(s);
    const goal = getCollapseGoal(s);
    const logCur = Math.max(0, s.bestFluxThisCollapse.log10());
    const logGoal = goal.log10();

    if (!collapseReady) {
      this.els.progWrap.hidden = false;
      const pct = Math.max(0, Math.min(100, (logCur / logGoal) * 100));
      this.els.progFill.style.width = `${pct.toFixed(1)}%`;
      this.els.progTxt.textContent = s.activeTrial
        ? `Trial Goal: ${pct.toFixed(1)}%`
        : `Singularity: ${pct.toFixed(1)}%`;
      this.els.btnCollapse.hidden = true;
    } else {
      this.els.progWrap.hidden = true;
      this.els.btnCollapse.hidden = false;
      const pending = getPendingSparks(s);
      this.els.collapseTitle.textContent = s.activeTrial ? 'Complete Trial' : 'Collapse';
      this.els.collapseGain.textContent = `+${format(pending, 0, notation)} ✦`;
    }

    const ascendReady = canAscend(s);
    if (ascendReady) {
      this.els.btnAscend.hidden = false;
      this.els.ascendGain.textContent = `+${format(getPendingAether(s), 0, notation)} ◈`;
    } else if (isAscensionUnlocked(s) && collapseReady) {
      // Show subtle progress toward 1e550 Ascension if not yet ready? Keep button hidden until ready or show disabled progress!
      this.els.btnAscend.hidden = true;
    } else {
      this.els.btnAscend.hidden = true;
    }

    // Secondary HUD currencies
    const showSparks = s.collapses > 0 || s.sparks.gt(0) || s.ascensions > 0;
    this.els.hudSparks.hidden = !showSparks;
    if (showSparks) {
      this.els.hudSparks.textContent = `✦ ${format(s.sparks, 0, notation)}`;
    }

    const showAether = s.ascensions > 0 || s.aether.gt(0);
    this.els.hudAether.hidden = !showAether;
    if (showAether) {
      this.els.hudAether.textContent = `◈ ${format(s.aether, 0, notation)}`;
    }

    const shortNotation = {
      scientific: 'Sci',
      engineering: 'Eng',
      standard: 'Std',
      logarithm: 'Log',
    }[notation] || 'Sci';
    this.els.quickNotation.textContent = shortNotation;
    this.els.quickSound.textContent = s.settings.soundEnabled ? '🔊' : '🔇';

    this.els.transcendBanner.hidden = !s.transcended;

    // Navigation notification dots
    const conduitAvail = CONDUIT_TREE.some((n) => canBuyConduitNode(s, n.id));
    const astralOpen = isAstralUnlocked(s);
    const astralAvail =
      astralOpen &&
      (ASTRAL_TREE.some((n) => canBuyAstralNode(s, n.id)) ||
        s.flux.gte(getGlyphCost(s, 'flux')) ||
        s.sparks.gte(getGlyphCost(s, 'sparks')) ||
        (s.ascensions > 0 && s.aether.gte(getGlyphCost(s, 'aether'))));
    this.els.dotTrees.hidden = !(conduitAvail || astralAvail);

    const trialsRemaining = hasConduit(s, 'C_S3') && TRIALS.some((t) => !s.completedTrials[t.id]);
    this.els.dotTrials.hidden = !trialsRemaining;

    const aetherCanWeave = s.ascensions >= 1 && s.aether.gte(1);
    this.els.dotAether.hidden = !aetherCanWeave;

    // Update active tab panel only (60 FPS efficiency!)
    switch (this.activeTab) {
      case 'harmonics':
        this.harmonicsPanel.update(dt);
        break;
      case 'trees':
        this.treeView.update();
        break;
      case 'trials':
        this.trialsPanel.update();
        break;
      case 'aether':
        this.aetherPanel.update();
        break;
      case 'auto':
        this.autoPanel.update();
        break;
      case 'trophies':
        this.trophiesPanel.update();
        break;
    }
  }
}
