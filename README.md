# RESONANCE — Harmonic Cascade

An original incremental game for **mobile and desktop** inspired by *Antimatter Dimensions*, built around quantum-acoustic wave synthesis, cascading Harmonic Oscillators, active Waveform tuning, and two interactive pan-and-zoom **Upgrade Trees**.

## Core Systems & Progression

1. **8 Cascading Harmonics (`H₁` – `H₈`)**:
   - `H₁` (**Fundamental**) synthesizes **Flux**. Every higher Harmonic (`H₂` **Octave** through `H₈` **Zero-Point**) continuously amplifies and produces the Harmonic directly below it.
   - **Resonance Lock**: Every individual purchase boosts output immediately, and completing each set of **10** triggers a permanent multiplicative **Resonance Lock** (`×2.25` base, upgradeable).
2. **Quantum Synthesizer & Phase Capacitor**:
   - Switch live between **Sine** (balanced coherence + Frequency efficiency), **Sawtooth** (`H₅–H₈` upper cascade drive), and **Pulse** (`H₁–H₂` amplitude spike).
   - Charge the **Phase Capacitor** via purchases or manual **Phase Pulses**, then unleash **Harmonic Overdrive** for a massive global surge.
3. **Soft Resets**:
   - **Octave Shift**: Unlocks `H₅`–`H₈` and cascades a permanent multiplier down your Harmonics.
   - **Resonance Core**: Strengthens the base exponential power of every **Frequency** upgrade.
4. **Singularity Collapse (`1.00e100` Flux) & Upgrade Tree I — The Conduit Matrix (`✦`)**:
   - Collapse at a Googol of Flux to earn **Sparks (`✦`)** and invest in **The Conduit Matrix** across three wings: *West (Cascade)*, *Central Spine (Autobuyers, Trials & Shatter the Googol)*, and *East (Synthesizer & Overdrive)*.
   - **Shatter the Googol** breaks the `1.00e100` Flux ceiling for uncapped exponential Spark scaling.
5. **6 Harmonic Trials (Challenges)**:
   - Rule-bending challenges (disabled Frequency, sealed upper tiers, exponential entropy decay, inflation shear) that grant permanent mechanical upgrades—including **non-resetting Octave Shifts and Resonance Cores**.
6. **Astral Glyphs (`❖`) & Upgrade Tree II — The Astral Arbor**:
   - Synthesize **Glyphs (`❖`)** from **Flux**, **Sparks**, and **Aether**.
   - Route through **mutually exclusive 3-lane forks** (*Harmonic Architecture* and *Playstyle Doctrine: Kinetic / Equilibrium / Stasis*), save & load **3 Build Presets**, and **Respec** freely to refund 100% of your Glyphs.
7. **Celestial Ascension (`1.00e550` Flux) & The Aether Loom (`◈`)**:
   - Crystallize into **Aether (`◈`)** to unlock **4 cascading Aether Weavers** (generating Resonance Shards for free Frequency waves), **Ascension Milestones**, **Dual-Lane Mastery**, **Quantum Superposition**, and **The Omega Chord** (`1e1,000+` Flux).

## Controls (Mobile & Desktop)

- **Mobile**: Fixed thumb-friendly bottom navigation bar, wide tap targets, 1-finger pan + 2-finger pinch-to-zoom on Upgrade Trees, and one-tap **Unlock Path** prerequisite buying.
- **Desktop Shortcuts**:
  - `M`: Max All (Harmonics + Frequency)
  - `F`: Max Frequency
  - `1`–`8`: Buy Harmonic `H₁`–`H₈`
  - `O`: Octave Shift
  - `R`: Resonance Core
  - `C`: Singularity Collapse
  - `Space`: Trigger Overdrive / Phase Pulse
  - Drag / Scroll Wheel / `+` `−` `0`: Pan, zoom, and fit Upgrade Trees

## Running Locally & Testing

Serve from the repository root with any static server:

```bash
python3 -m http.server 5173 --bind 0.0.0.0
```

Run the unit and end-to-end progression balance test suite:

```bash
node --test tests/*.test.mjs
```
