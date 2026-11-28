import { CONDUIT_TREE, CONDUIT_MAP, ASTRAL_TREE, ASTRAL_MAP } from '../core/data.mjs';
import {
  conduitLevel,
  hasConduit,
  hasAstral,
  isAstralUnlocked,
  getConduitNodeCost,
  areConduitReqsMet,
  canBuyConduitNode,
  findConduitPath,
  buyConduitNodeOrPath,
  getTotalGlyphs,
  getAvailableGlyphs,
  getGlyphCost,
  buyGlyph,
  buyMaxAllGlyphs,
  isAstralLaneLocked,
  areAstralReqsMet,
  canBuyAstralNode,
  findAstralPath,
  buyAstralNodeOrPath,
  respecAstralNow,
  saveAstralPreset,
  loadAstralPreset,
  getEffectiveCoreCount,
  getGlobalFrequencyMultiplier,
} from '../core/engine.mjs';
import { format, formatInt } from '../core/format.mjs';
import { synth } from '../audio/synth.mjs';

const NODE_W = 148;
const NODE_H = 74;

export class UpgradeTreeView {
  constructor({ container, getState, onNotify, onStateChange }) {
    this.container = container;
    this.getState = getState;
    this.onNotify = onNotify;
    this.onStateChange = onStateChange;

    this.activeTree = 'conduit'; // 'conduit' | 'astral'
    this.selectedNodeId = 'C0';

    // Camera state per tree
    this.cameras = {
      conduit: { x: 0, y: 0, scale: 1, initialized: false },
      astral: { x: 0, y: 0, scale: 1, initialized: false },
    };

    this.pointers = new Map();
    this.dragState = null;
    this.pinchDist = null;

    this.nodeEls = new Map();
    this.edgeEls = [];

    this._buildShell();
    this._rebuildGraph();
  }

  _buildShell() {
    this.container.innerHTML = `
      <div class="tree-workspace">
        <!-- Top Switcher & Currency Subbar -->
        <div class="tree-topbar">
          <div class="tree-switcher" role="tablist" aria-label="Upgrade Trees">
            <button type="button" class="tree-tab-btn active" data-tree-tab="conduit">
              <span class="tree-tab-icon spark-text">✦</span>
              <span>Conduit Matrix</span>
              <span class="tree-badge" data-badge="conduit" hidden></span>
            </button>
            <button type="button" class="tree-tab-btn" data-tree-tab="astral">
              <span class="tree-tab-icon glyph-text">❖</span>
              <span>Astral Arbor</span>
              <span class="tree-lock-pill" data-astral-lock>1M ✦</span>
              <span class="tree-badge" data-badge="astral" hidden></span>
            </button>
          </div>

          <div class="tree-currency-readout" data-tree-currency></div>

          <div class="tree-cam-controls" aria-label="Tree Camera Controls">
            <button type="button" class="cam-btn" data-cam="out" title="Zoom Out (-)">−</button>
            <button type="button" class="cam-btn" data-cam="fit" title="Center & Fit (0)">Fit</button>
            <button type="button" class="cam-btn" data-cam="in" title="Zoom In (+)">+</button>
          </div>
        </div>

        <!-- Astral Arbor Synthesis & Build Bar (shown when Astral tab active) -->
        <div class="astral-synth-bar" data-astral-bar hidden>
          <div class="glyph-synth-group">
            <button type="button" class="synth-btn" data-buy-glyph="flux">
              <span class="synth-label">+1 ❖ from Flux</span>
              <span class="synth-cost" data-glyph-cost="flux">1e220 Flux</span>
            </button>
            <button type="button" class="synth-btn" data-buy-glyph="sparks">
              <span class="synth-label">+1 ❖ from Sparks</span>
              <span class="synth-cost" data-glyph-cost="sparks">1e7 ✦</span>
            </button>
            <button type="button" class="synth-btn" data-buy-glyph="aether">
              <span class="synth-label">+1 ❖ from Aether</span>
              <span class="synth-cost" data-glyph-cost="aether">1 ◈</span>
            </button>
            <button type="button" class="synth-btn synth-max" data-buy-glyph="max">Max ❖</button>
          </div>

          <div class="arbor-tools-group">
            <button type="button" class="arbor-tool-btn" data-respec-toggle title="Refund all Glyphs on next Collapse">
              Respec Next: OFF
            </button>
            <button type="button" class="arbor-tool-btn warn" data-respec-now title="Reset current Collapse & refund 100% Glyphs immediately">
              Respec Now
            </button>
            <div class="preset-pills">
              <button type="button" class="preset-btn" data-preset-load="0">Build A</button>
              <button type="button" class="preset-save-btn" data-preset-save="0" title="Save current Arbor to Build A">💾</button>
              <button type="button" class="preset-btn" data-preset-load="1">Build B</button>
              <button type="button" class="preset-save-btn" data-preset-save="1" title="Save current Arbor to Build B">💾</button>
              <button type="button" class="preset-btn" data-preset-load="2">Build C</button>
              <button type="button" class="preset-save-btn" data-preset-save="2" title="Save current Arbor to Build C">💾</button>
            </div>
          </div>
        </div>

        <!-- Main Interactive Split: Viewport + Inspector -->
        <div class="tree-body">
          <div class="tree-viewport" data-tree-viewport tabindex="0" aria-label="Interactive Upgrade Tree Canvas">
            <div class="tree-grid-bg"></div>
            <div class="tree-stage" data-tree-stage>
              <svg class="tree-edges-svg" data-tree-svg width="2400" height="2400" viewBox="-1200 -200 2400 2400"></svg>
              <div class="tree-banners" data-tree-banners></div>
              <div class="tree-nodes-layer" data-tree-nodes></div>
            </div>
            <div class="tree-hint-pill">Drag to pan · Pinch / Scroll to zoom · Tap node to inspect or buy path</div>
          </div>

          <!-- Node Inspector Panel -->
          <aside class="tree-inspector" data-tree-inspector aria-live="polite">
            <div class="inspector-header">
              <span class="inspector-code" data-ins-code>CORE</span>
              <div class="inspector-titles">
                <h3 class="inspector-name" data-ins-name>Spark Core</h3>
                <span class="inspector-tag" data-ins-tag>Conduit Root</span>
              </div>
            </div>
            <p class="inspector-desc" data-ins-desc></p>
            <div class="inspector-live" data-ins-live hidden></div>
            <div class="inspector-path-note" data-ins-path hidden></div>
            <div class="inspector-footer">
              <div class="inspector-cost" data-ins-cost>Cost: 1 ✦</div>
              <button type="button" class="inspector-buy-btn" data-ins-buy>Unlock Node</button>
            </div>
          </aside>
        </div>
      </div>
    `;

    this.els = {
      tabBtns: [...this.container.querySelectorAll('[data-tree-tab]')],
      astralLock: this.container.querySelector('[data-astral-lock]'),
      badgeConduit: this.container.querySelector('[data-badge="conduit"]'),
      badgeAstral: this.container.querySelector('[data-badge="astral"]'),
      currencyReadout: this.container.querySelector('[data-tree-currency]'),
      astralBar: this.container.querySelector('[data-astral-bar]'),
      glyphCostFlux: this.container.querySelector('[data-glyph-cost="flux"]'),
      glyphCostSparks: this.container.querySelector('[data-glyph-cost="sparks"]'),
      glyphCostAether: this.container.querySelector('[data-glyph-cost="aether"]'),
      glyphBtnFlux: this.container.querySelector('[data-buy-glyph="flux"]'),
      glyphBtnSparks: this.container.querySelector('[data-buy-glyph="sparks"]'),
      glyphBtnAether: this.container.querySelector('[data-buy-glyph="aether"]'),
      respecToggle: this.container.querySelector('[data-respec-toggle]'),
      respecNow: this.container.querySelector('[data-respec-now]'),
      viewport: this.container.querySelector('[data-tree-viewport]'),
      stage: this.container.querySelector('[data-tree-stage]'),
      svg: this.container.querySelector('[data-tree-svg]'),
      banners: this.container.querySelector('[data-tree-banners]'),
      nodesLayer: this.container.querySelector('[data-tree-nodes]'),
      insCode: this.container.querySelector('[data-ins-code]'),
      insName: this.container.querySelector('[data-ins-name]'),
      insTag: this.container.querySelector('[data-ins-tag]'),
      insDesc: this.container.querySelector('[data-ins-desc]'),
      insLive: this.container.querySelector('[data-ins-live]'),
      insPath: this.container.querySelector('[data-ins-path]'),
      insCost: this.container.querySelector('[data-ins-cost]'),
      insBuy: this.container.querySelector('[data-ins-buy]'),
    };

    this._bindEvents();
  }

  _bindEvents() {
    // Subtab switching
    for (const btn of this.els.tabBtns) {
      btn.addEventListener('click', () => {
        const target = btn.dataset.treeTab;
        if (target === this.activeTree) return;
        this.activeTree = target;
        this.selectedNodeId = target === 'conduit' ? 'C0' : 'A11';
        this._rebuildGraph();
        this.fitCamera();
        this.update();
      });
    }

    // Camera zoom/fit buttons
    this.container.querySelectorAll('[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.cam;
        if (action === 'fit') this.fitCamera();
        else if (action === 'in') this._zoomAroundCenter(1.22);
        else if (action === 'out') this._zoomAroundCenter(1 / 1.22);
      });
    });

    // Glyph synthesis buttons
    this.container.querySelectorAll('[data-buy-glyph]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = this.getState();
        const type = btn.dataset.buyGlyph;
        let count = 0;
        if (type === 'max') count = buyMaxAllGlyphs(s);
        else count = buyGlyph(s, type, false);
        if (count > 0) {
          synth.playNodeUnlock(false);
          this.onStateChange();
          this.update();
        }
      });
    });

    // Respec controls
    this.els.respecToggle.addEventListener('click', () => {
      const s = this.getState();
      s.respecOnCollapse = !s.respecOnCollapse;
      this.onStateChange();
      this.update();
    });

    this.els.respecNow.addEventListener('click', () => {
      const s = this.getState();
      if (Object.keys(s.astral).length === 0) return;
      if (respecAstralNow(s)) {
        synth.playShift();
        this.onNotify('Astral Arbor respecced! All Glyphs (❖) refunded.', 'glyph');
        this.onStateChange();
        this.update();
      }
    });

    // Presets save/load
    this.container.querySelectorAll('[data-preset-save]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.presetSave);
        const s = this.getState();
        saveAstralPreset(s, idx);
        this.onNotify(`Saved ${s.astralPresets[idx].name} (${s.astralPresets[idx].nodes.length} nodes).`, 'glyph');
        this.onStateChange();
        this.update();
      });
    });

    this.container.querySelectorAll('[data-preset-load]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.presetLoad);
        const s = this.getState();
        const preset = s.astralPresets[idx];
        if (!preset || preset.nodes.length === 0) {
          saveAstralPreset(s, idx);
          this.onNotify(`Saved current Arbor to ${s.astralPresets[idx].name}!`, 'glyph');
          this.onStateChange();
          return;
        }
        const bought = loadAstralPreset(s, idx, true);
        synth.playNodeUnlock(true);
        this.onNotify(`Loaded ${preset.name} (${bought} nodes activated).`, 'glyph');
        this.onStateChange();
        this.update();
      });
    });

    // Inspector Buy button
    this.els.insBuy.addEventListener('click', () => {
      this._attemptPurchase(this.selectedNodeId);
    });

    // Pan & Pinch-to-Zoom on Viewport
    const vp = this.els.viewport;

    vp.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.pointers.size === 1) {
        const cam = this._cam();
        this.dragState = {
          startX: e.clientX,
          startY: e.clientY,
          camStartX: cam.x,
          camStartY: cam.y,
          moved: false,
          pointerId: e.pointerId,
          targetNodeBtn: e.target.closest('[data-node-id]'),
        };
      } else if (this.pointers.size === 2) {
        const pts = [...this.pointers.values()];
        this.pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.dragState) this.dragState.moved = true;
      }
    });

    vp.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.pointers.size === 2) {
        const pts = [...this.pointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.pinchDist && this.pinchDist > 10 && dist > 10) {
          const factor = dist / this.pinchDist;
          const midX = (pts[0].x + pts[1].x) / 2;
          const midY = (pts[0].y + pts[1].y) / 2;
          this._zoomAtClientPoint(midX, midY, factor);
        }
        this.pinchDist = dist;
        return;
      }

      if (this.dragState && this.dragState.pointerId === e.pointerId) {
        const dx = e.clientX - this.dragState.startX;
        const dy = e.clientY - this.dragState.startY;
        if (!this.dragState.moved && Math.hypot(dx, dy) >= 7) {
          this.dragState.moved = true;
          try { vp.setPointerCapture(e.pointerId); } catch {}
        }
        if (this.dragState.moved) {
          const cam = this._cam();
          cam.x = this.dragState.camStartX + dx;
          cam.y = this.dragState.camStartY + dy;
          this._applyTransform();
        }
      }
    });

    const finishPointer = (e) => {
      const wasTap = this.dragState && this.dragState.pointerId === e.pointerId && !this.dragState.moved;
      const tappedNodeBtn = wasTap ? this.dragState.targetNodeBtn : null;

      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinchDist = null;
      if (this.pointers.size === 0) this.dragState = null;

      if (tappedNodeBtn) {
        const nid = tappedNodeBtn.dataset.nodeId;
        this._handleNodeTap(nid);
      }
    };

    vp.addEventListener('pointerup', finishPointer);
    vp.addEventListener('pointercancel', finishPointer);

    // Mouse wheel zoom
    vp.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.13 : 1 / 1.13;
        this._zoomAtClientPoint(e.clientX, e.clientY, factor);
      },
      { passive: false }
    );

    // Keyboard navigation when tree viewport focused
    vp.addEventListener('keydown', (e) => {
      const cam = this._cam();
      const step = 55;
      if (e.key === 'ArrowLeft') { cam.x += step; this._applyTransform(); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { cam.x -= step; this._applyTransform(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { cam.y += step; this._applyTransform(); e.preventDefault(); }
      else if (e.key === 'ArrowDown') { cam.y -= step; this._applyTransform(); e.preventDefault(); }
      else if (e.key === '+' || e.key === '=') { this._zoomAroundCenter(1.2); e.preventDefault(); }
      else if (e.key === '-') { this._zoomAroundCenter(1 / 1.2); e.preventDefault(); }
      else if (e.key === '0') { this.fitCamera(); e.preventDefault(); }
    });
  }

  _cam() {
    return this.cameras[this.activeTree];
  }

  _zoomAroundCenter(factor) {
    const rect = this.els.viewport.getBoundingClientRect();
    if (rect.width === 0) return;
    this._zoomAtClientPoint(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
  }

  _zoomAtClientPoint(clientX, clientY, factor) {
    const rect = this.els.viewport.getBoundingClientRect();
    const cam = this._cam();
    const vx = clientX - rect.left;
    const vy = clientY - rect.top;

    const oldScale = cam.scale;
    const newScale = Math.max(0.38, Math.min(1.85, oldScale * factor));
    const ratio = newScale / oldScale;

    cam.x = vx - (vx - cam.x) * ratio;
    cam.y = vy - (vy - cam.y) * ratio;
    cam.scale = newScale;
    this._applyTransform();
  }

  fitCamera() {
    const rect = this.els.viewport.getBoundingClientRect();
    if (rect.width <= 10 || rect.height <= 10) return;

    const nodes = this.activeTree === 'conduit' ? CONDUIT_TREE : ASTRAL_TREE;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const n of nodes) {
      minX = Math.min(minX, n.x - NODE_W / 2);
      maxX = Math.max(maxX, n.x + NODE_W / 2);
      minY = Math.min(minY, n.y - NODE_H / 2);
      maxY = Math.max(maxY, n.y + NODE_H / 2);
    }

    const contentW = maxX - minX + 90;
    const contentH = maxY - minY + 110;
    const scaleX = rect.width / contentW;
    const scaleY = rect.height / contentH;

    // On mobile, keep readable zoom focused near top/upper half rather than tiny overview
    const minAutoScale = rect.width < 600 ? 0.62 : 0.52;
    const scale = Math.max(minAutoScale, Math.min(1.05, Math.min(scaleX, scaleY)));

    const centerX = (minX + maxX) / 2;
    const cam = this._cam();
    cam.scale = scale;
    cam.x = rect.width / 2 - centerX * scale;
    cam.y = rect.width < 600 ? 54 - minY * scale : Math.max(46, (rect.height - (maxY - minY) * scale) / 2) - minY * scale;
    cam.initialized = true;
    this._applyTransform();
  }

  _applyTransform() {
    const cam = this._cam();
    this.els.stage.style.transform = `translate3d(${cam.x.toFixed(1)}px, ${cam.y.toFixed(1)}px, 0) scale(${cam.scale.toFixed(3)})`;
  }

  _rebuildGraph() {
    this.nodeEls.clear();
    this.edgeEls = [];
    this.els.svg.innerHTML = '';
    this.els.nodesLayer.innerHTML = '';
    this.els.banners.innerHTML = '';

    const nodes = this.activeTree === 'conduit' ? CONDUIT_TREE : ASTRAL_TREE;
    const map = this.activeTree === 'conduit' ? CONDUIT_MAP : ASTRAL_MAP;

    // Update active tab button classes
    for (const btn of this.els.tabBtns) {
      btn.classList.toggle('active', btn.dataset.treeTab === this.activeTree);
    }
    this.els.astralBar.hidden = this.activeTree !== 'astral';

    // Exclusive fork banners for Astral Arbor
    if (this.activeTree === 'astral') {
      this.els.banners.innerHTML = `
        <div class="fork-banner" style="left: 0px; top: 294px;">HARMONIC ARCHITECTURE — EXCLUSIVE FORK</div>
        <div class="fork-banner" style="left: 0px; top: 664px;">RESONANCE DOCTRINE — EXCLUSIVE FORK</div>
      `;
    }

    // Build SVG connector paths
    const svgNS = 'http://www.w3.org/2000/svg';
    for (const node of nodes) {
      for (const reqId of node.reqs) {
        const parent = map[reqId];
        if (!parent) continue;
        const pathEl = document.createElementNS(svgNS, 'path');
        const midY = (parent.y + node.y) / 2;
        const d = `M ${parent.x} ${parent.y} C ${parent.x} ${midY}, ${node.x} ${midY}, ${node.x} ${node.y}`;
        pathEl.setAttribute('d', d);
        pathEl.setAttribute('class', 'tree-edge');
        this.els.svg.appendChild(pathEl);
        this.edgeEls.push({ el: pathEl, from: reqId, to: node.id });
      }
    }

    // Build HTML node buttons
    for (const node of nodes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tree-node branch-${node.branch}`;
      btn.dataset.nodeId = node.id;
      btn.style.left = `${node.x - NODE_W / 2}px`;
      btn.style.top = `${node.y - NODE_H / 2}px`;
      btn.innerHTML = `
        <div class="node-top">
          <span class="node-code">${node.code}</span>
          <span class="node-cost" data-node-cost></span>
        </div>
        <div class="node-title">${node.name}</div>
      `;

      // Keyboard Enter/Space fallback
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this._handleNodeTap(node.id);
        }
      });

      this.els.nodesLayer.appendChild(btn);
      this.nodeEls.set(node.id, {
        btn,
        costEl: btn.querySelector('[data-node-cost]'),
        def: node,
      });
    }
  }

  _handleNodeTap(nodeId) {
    if (this.selectedNodeId === nodeId) {
      // Second tap on selected node attempts purchase directly!
      this._attemptPurchase(nodeId);
    } else {
      this.selectedNodeId = nodeId;
      this.update();
    }
  }

  _attemptPurchase(nodeId) {
    const s = this.getState();
    if (this.activeTree === 'conduit') {
      const node = CONDUIT_MAP[nodeId];
      if (!node) return;
      if (buyConduitNodeOrPath(s, nodeId)) {
        synth.playNodeUnlock(node.branch === 'keystone');
        if (nodeId === 'C_S5' || s.conduit.C_S5 === 1 && node.id === 'C_S5') {
          this.onNotify('GOOGOL BARRIER SHATTERED! Flux is now uncapped!', 'spark');
        } else if (nodeId === 'C_S9') {
          this.onNotify('ASTRAL GATEWAY OPENED! The Astral Arbor awaits!', 'glyph');
        }
        this.onStateChange();
        this.update();
      }
    } else {
      if (!isAstralUnlocked(s)) return;
      const node = ASTRAL_MAP[nodeId];
      if (!node) return;
      if (buyAstralNodeOrPath(s, nodeId)) {
        synth.playNodeUnlock(node.branch === 'keystone');
        if (nodeId === 'A121') {
          this.onNotify('THE OMEGA CHORD RESONATES! Harmonic Transcendence Achieved!', 'aether');
        }
        this.onStateChange();
        this.update();
      }
    }
  }

  _getLiveNodeEffectText(s, nodeId) {
    const notation = s.settings.notation;
    switch (nodeId) {
      case 'C_W2': {
        const c = s.collapses;
        const b = 1 + Math.min(c, 100) * 0.85 + Math.sqrt(Math.max(0, c - 100)) * 5;
        return `Current bonus: ×${format(b, 2, notation)}`;
      }
      case 'C_W4':
        return `Current H₈ boost: ×${format(Math.pow(1 + s.harmonics[0].bought, 0.75), 2, notation)}`;
      case 'C_E2':
        return `Current Spark boost: ×${format(s.sparks.pow(0.28).add(1), 2, notation)}`;
      case 'C_S6':
        return `Current multiplier: ×${format(Math.pow(2, conduitLevel(s, 'C_S6')), 0, notation)} (Lv. ${conduitLevel(s, 'C_S6')})`;
      case 'C_S7':
        return `Current Echo bonus: ×${format(s.echoes.add(1).pow(0.45), 2, notation)}`;
      case 'C_S8':
        return `Current Spark boost: ×${format(Math.pow(1 + getEffectiveCoreCount(s), 1.75), 2, notation)}`;
      case 'A11':
        return `Current coupling: ×${format(getGlobalFrequencyMultiplier(s).pow(0.12).min('1e40'), 2, notation)}`;
      case 'A21':
        return `Current Core bonus: ×${format(Math.pow(4, getEffectiveCoreCount(s)), 2, notation)}`;
      case 'A61':
        return `Free Cores granted: +${Math.min(10, Math.floor(getTotalGlyphs(s) / 8))}`;
      default:
        return '';
    }
  }

  update() {
    const s = this.getState();
    const notation = s.settings.notation;
    const cam = this._cam();
    if (!cam.initialized) {
      this.fitCamera();
    }

    // Check notification badges for both trees
    const anyConduitAffordable = CONDUIT_TREE.some((n) => canBuyConduitNode(s, n.id));
    this.els.badgeConduit.hidden = !anyConduitAffordable;

    const astralOpen = isAstralUnlocked(s);
    this.els.astralLock.hidden = astralOpen;
    const anyGlyphAffordable =
      astralOpen &&
      (s.flux.gte(getGlyphCost(s, 'flux')) ||
        s.sparks.gte(getGlyphCost(s, 'sparks')) ||
        (s.ascensions > 0 && s.aether.gte(getGlyphCost(s, 'aether'))));
    const anyAstralAffordable = astralOpen && ASTRAL_TREE.some((n) => canBuyAstralNode(s, n.id));
    this.els.badgeAstral.hidden = !(anyGlyphAffordable || anyAstralAffordable);

    // Currency readout
    if (this.activeTree === 'conduit') {
      this.els.currencyReadout.innerHTML = `
        <span class="spark-text">✦ <strong>${format(s.sparks, 2, notation)}</strong> Sparks</span>
        <span class="muted-sep">·</span>
        <span class="dim-text">${formatInt(s.collapses, notation)} Collapses</span>
      `;
    } else {
      const avail = getAvailableGlyphs(s);
      const total = getTotalGlyphs(s);
      this.els.currencyReadout.innerHTML = `
        <span class="glyph-text">❖ <strong>${avail}</strong> / ${total} Astral Glyphs</span>
      `;

      // Update Astral synth bar
      const fCost = getGlyphCost(s, 'flux');
      const spCost = getGlyphCost(s, 'sparks');
      const aeCost = getGlyphCost(s, 'aether');
      this.els.glyphCostFlux.textContent = `${format(fCost, 2, notation)} Flux`;
      this.els.glyphCostSparks.textContent = `${format(spCost, 2, notation)} ✦`;
      this.els.glyphCostAether.textContent = s.ascensions > 0 ? `${format(aeCost, 2, notation)} ◈` : 'Ascend first';

      this.els.glyphBtnFlux.disabled = !astralOpen || s.flux.lt(fCost);
      this.els.glyphBtnSparks.disabled = !astralOpen || s.sparks.lt(spCost);
      this.els.glyphBtnAether.disabled = !astralOpen || s.ascensions < 1 || s.aether.lt(aeCost);

      this.els.respecToggle.textContent = `Respec Next: ${s.respecOnCollapse ? 'ON' : 'OFF'}`;
      this.els.respecToggle.classList.toggle('active', s.respecOnCollapse);
      this.els.respecNow.disabled = Object.keys(s.astral).length === 0;
    }

    // Compute highlighted path for selected node
    let pathInfo = null;
    if (this.activeTree === 'conduit') {
      pathInfo = findConduitPath(s, this.selectedNodeId);
    } else if (astralOpen) {
      pathInfo = findAstralPath(s, this.selectedNodeId);
    }
    const pathSet = new Set(pathInfo?.nodes || []);

    // Update nodes
    if (this.activeTree === 'conduit') {
      for (const [id, entry] of this.nodeEls) {
        const lvl = conduitLevel(s, id);
        const owned = entry.def.repeatable ? lvl > 0 : lvl >= 1;
        const canBuy = canBuyConduitNode(s, id);
        const reqMet = areConduitReqsMet(s, id);
        const cost = getConduitNodeCost(s, id);

        entry.costEl.textContent = owned && !entry.def.repeatable
          ? '✓'
          : `${format(cost, 0, notation)} ✦`;

        entry.btn.classList.toggle('is-owned', owned);
        entry.btn.classList.toggle('is-affordable', canBuy);
        entry.btn.classList.toggle('is-reachable', !owned && reqMet && !canBuy);
        entry.btn.classList.toggle('is-selected', id === this.selectedNodeId);
        entry.btn.classList.toggle('is-in-path', pathSet.has(id) && id !== this.selectedNodeId);
      }

      // Update edges
      for (const edge of this.edgeEls) {
        const fromOwned = hasConduit(s, edge.from);
        const toOwned = hasConduit(s, edge.to);
        const inPath = pathSet.has(edge.to) && (fromOwned || pathSet.has(edge.from));
        edge.el.classList.toggle('edge-owned', fromOwned && toOwned);
        edge.el.classList.toggle('edge-active', fromOwned && !toOwned);
        edge.el.classList.toggle('edge-path', inPath);
      }
    } else {
      for (const [id, entry] of this.nodeEls) {
        const owned = hasAstral(s, id);
        const laneLocked = isAstralLaneLocked(s, id);
        const ascLocked = Boolean(entry.def.reqAscensions && s.ascensions < entry.def.reqAscensions);
        const canBuy = astralOpen && canBuyAstralNode(s, id);
        const reqMet = astralOpen && areAstralReqsMet(s, id);

        entry.costEl.textContent = owned ? '✓' : laneLocked ? 'LOCKED' : `${entry.def.cost} ❖`;

        entry.btn.classList.toggle('is-owned', owned);
        entry.btn.classList.toggle('is-affordable', canBuy);
        entry.btn.classList.toggle('is-reachable', !owned && reqMet && !canBuy);
        entry.btn.classList.toggle('is-lane-locked', !owned && (laneLocked || ascLocked));
        entry.btn.classList.toggle('is-selected', id === this.selectedNodeId);
        entry.btn.classList.toggle('is-in-path', pathSet.has(id) && id !== this.selectedNodeId);
      }

      for (const edge of this.edgeEls) {
        const fromOwned = hasAstral(s, edge.from);
        const toOwned = hasAstral(s, edge.to);
        const toLocked = isAstralLaneLocked(s, edge.to);
        const inPath = pathSet.has(edge.to) && (fromOwned || pathSet.has(edge.from));
        edge.el.classList.toggle('edge-owned', fromOwned && toOwned);
        edge.el.classList.toggle('edge-active', fromOwned && !toOwned && !toLocked);
        edge.el.classList.toggle('edge-locked', toLocked && !toOwned);
        edge.el.classList.toggle('edge-path', inPath);
      }
    }

    // Update Inspector Panel
    this._updateInspector(s, pathInfo, astralOpen);
  }

  _updateInspector(s, pathInfo, astralOpen) {
    const notation = s.settings.notation;
    const isConduit = this.activeTree === 'conduit';
    const node = isConduit ? CONDUIT_MAP[this.selectedNodeId] : ASTRAL_MAP[this.selectedNodeId];
    if (!node) return;

    this.els.insCode.textContent = node.code;
    this.els.insName.textContent = node.name;
    this.els.insDesc.textContent = node.desc;

    if (isConduit) {
      const branchLabel = {
        core: 'Conduit Origin',
        west: 'West Wing · Cascade',
        spine: 'Central Spine · Automation & Power',
        east: 'East Wing · Synthesizer',
        keystone: 'Keystone Milestone',
      }[node.branch] || 'Conduit Node';
      this.els.insTag.textContent = branchLabel;

      const lvl = conduitLevel(s, node.id);
      const owned = !node.repeatable && lvl >= 1;
      const cost = getConduitNodeCost(s, node.id);

      const live = this._getLiveNodeEffectText(s, node.id);
      this.els.insLive.hidden = !live;
      this.els.insLive.textContent = live;

      if (owned) {
        this.els.insPath.hidden = true;
        this.els.insCost.textContent = 'Status: Active';
        this.els.insBuy.textContent = 'Unlocked ✓';
        this.els.insBuy.disabled = true;
      } else if (pathInfo && pathInfo.nodes.length > 1) {
        this.els.insPath.hidden = false;
        this.els.insPath.textContent = `Prerequisite chain: ${pathInfo.nodes.map((id) => CONDUIT_MAP[id].code).join(' → ')}`;
        this.els.insCost.textContent = `Path Cost: ${format(pathInfo.totalCost, 0, notation)} ✦`;
        const affordable = s.sparks.gte(pathInfo.totalCost);
        this.els.insBuy.textContent = `Unlock Path (${pathInfo.nodes.length} nodes)`;
        this.els.insBuy.disabled = !affordable;
      } else {
        this.els.insPath.hidden = true;
        this.els.insCost.textContent = `Cost: ${format(cost, 0, notation)} ✦`;
        const affordable = s.sparks.gte(cost) && areConduitReqsMet(s, node.id);
        this.els.insBuy.textContent = node.repeatable ? `Amplify Lv. ${lvl + 1}` : 'Unlock Node';
        this.els.insBuy.disabled = !affordable;
      }
    } else {
      const groupInfo = node.exclusiveGroup
        ? `Exclusive Fork (${node.exclusiveGroup === 'arch' ? 'Architecture' : 'Doctrine'})`
        : node.reqAscensions
        ? 'Ascended Capstone'
        : 'Astral Trunk';
      this.els.insTag.textContent = groupInfo;

      const live = this._getLiveNodeEffectText(s, node.id);
      this.els.insLive.hidden = !live;
      this.els.insLive.textContent = live;

      if (!astralOpen) {
        this.els.insPath.hidden = false;
        this.els.insPath.textContent = 'Unlock "Astral Gateway" (C_S9) at the bottom of the Conduit Matrix first.';
        this.els.insCost.textContent = `Cost: ${node.cost} ❖`;
        this.els.insBuy.textContent = 'Gateway Sealed';
        this.els.insBuy.disabled = true;
        return;
      }

      const owned = hasAstral(s, node.id);
      const laneLocked = isAstralLaneLocked(s, node.id);
      const ascLocked = Boolean(node.reqAscensions && s.ascensions < node.reqAscensions);
      const avail = getAvailableGlyphs(s);

      if (owned) {
        this.els.insPath.hidden = true;
        this.els.insCost.textContent = 'Status: Resonating';
        this.els.insBuy.textContent = 'Unlocked ✓';
        this.els.insBuy.disabled = true;
      } else if (ascLocked) {
        this.els.insPath.hidden = false;
        this.els.insPath.textContent = 'Requires at least 1 Celestial Ascension (1.00e550 Flux).';
        this.els.insCost.textContent = `Cost: ${node.cost} ❖`;
        this.els.insBuy.textContent = 'Requires Ascension';
        this.els.insBuy.disabled = true;
      } else if (laneLocked) {
        this.els.insPath.hidden = false;
        this.els.insPath.textContent = 'Another exclusive lane is active! Respec the Arbor (or unlock Dual Mastery post-Ascension) to choose this lane.';
        this.els.insCost.textContent = `Cost: ${node.cost} ❖`;
        this.els.insBuy.textContent = 'Locked by Exclusive Fork';
        this.els.insBuy.disabled = true;
      } else if (pathInfo && pathInfo.nodes.length > 1) {
        this.els.insPath.hidden = false;
        this.els.insPath.textContent = `Path: ${pathInfo.nodes.map((id) => ASTRAL_MAP[id].code).join(' → ')}`;
        this.els.insCost.textContent = `Path Cost: ${pathInfo.totalCost} ❖ (Have ${avail} ❖)`;
        this.els.insBuy.textContent = `Unlock Path (${pathInfo.nodes.length} nodes)`;
        this.els.insBuy.disabled = avail < pathInfo.totalCost;
      } else {
        this.els.insPath.hidden = true;
        this.els.insCost.textContent = `Cost: ${node.cost} ❖ (Have ${avail} ❖)`;
        this.els.insBuy.textContent = 'Unlock Node';
        this.els.insBuy.disabled = !canBuyAstralNode(s, node.id);
      }
    }
  }
}
