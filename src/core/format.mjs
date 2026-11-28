import { Decimal } from './decimal.mjs';

const STANDARD_SMALL = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No'];
const STANDARD_UNITS = ['', 'U', 'D', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No'];
const STANDARD_TENS = ['', 'Dc', 'Vg', 'Tg', 'Qd', 'Qq', 'Sg', 'St', 'Og', 'Ng'];
const STANDARD_HUNDREDS = ['', 'Ce'];

function getStandardSuffix(tier) {
  if (tier < STANDARD_SMALL.length) return STANDARD_SMALL[tier];
  const t = tier - 1;
  const u = t % 10;
  const d = Math.floor(t / 10) % 10;
  const h = Math.floor(t / 100);
  if (h >= STANDARD_HUNDREDS.length) return null;
  return `${STANDARD_UNITS[u]}${STANDARD_TENS[d]}${STANDARD_HUNDREDS[h]}`;
}

export function formatInt(val, notation = 'scientific') {
  const d = Decimal.from(val);
  if (d.abs().lt(1000)) {
    return Math.round(d.toNumber()).toLocaleString('en-US');
  }
  return format(d, 2, notation);
}

export function format(val, decimals = 2, notation = 'scientific') {
  const d = Decimal.from(val);
  if (d.isZero()) return decimals === 0 ? '0' : (0).toFixed(Math.min(decimals, 1));

  const sign = d.isNegative() ? '-' : '';
  const abs = d.abs();

  if (abs.lt(0.001)) {
    return `${sign}${abs.m.toFixed(decimals)}e${abs.e}`;
  }

  if (abs.lt(1000)) {
    const n = abs.toNumber();
    if (Math.abs(n - Math.round(n)) < 1e-9 && n >= 10) {
      return `${sign}${Math.round(n)}`;
    }
    if (n >= 100) return `${sign}${n.toFixed(Math.min(decimals, 1))}`;
    return `${sign}${n.toFixed(decimals)}`;
  }

  if (abs.lt(1e6) && notation !== 'logarithm') {
    const n = Math.floor(abs.toNumber());
    return `${sign}${n.toLocaleString('en-US')}`;
  }

  if (notation === 'logarithm') {
    const log = abs.log10();
    return `${sign}e${formatExpNumber(log, 2)}`;
  }

  if (notation === 'engineering') {
    const rem = ((abs.e % 3) + 3) % 3;
    const engExp = abs.e - rem;
    let engMant = abs.m * Math.pow(10, rem);
    if (engMant >= 999.995) {
      engMant = 1;
      return `${sign}${engMant.toFixed(decimals)}e${formatLargeInt(engExp + 3)}`;
    }
    return `${sign}${engMant.toFixed(decimals)}e${formatLargeInt(engExp)}`;
  }

  if (notation === 'standard') {
    const tier = Math.floor(abs.e / 3);
    const suffix = getStandardSuffix(tier);
    if (suffix) {
      const rem = abs.e - tier * 3;
      let scaled = abs.m * Math.pow(10, rem);
      if (scaled >= 999.995) {
        const nextSuffix = getStandardSuffix(tier + 1);
        if (nextSuffix) return `${sign}${(1).toFixed(decimals)} ${nextSuffix}`;
      }
      return `${sign}${scaled.toFixed(decimals)} ${suffix}`;
    }
  }

  // Default: crisp scientific notation (e.g., 1.25e42 or 1.25e1,240)
  let m = abs.m;
  let e = abs.e;
  const rounded = Number(m.toFixed(decimals));
  if (rounded >= 10) {
    m = 1;
    e += 1;
  }
  return `${sign}${m.toFixed(decimals)}e${formatLargeInt(e)}`;
}

function formatLargeInt(n) {
  if (Math.abs(n) < 10000) return String(n);
  return n.toLocaleString('en-US');
}

function formatExpNumber(n, decimals = 2) {
  if (n < 10000) return n.toFixed(decimals);
  return Math.floor(n).toLocaleString('en-US');
}

export function formatMult(val, decimals = 2, notation = 'scientific') {
  return `×${format(val, decimals, notation)}`;
}

export function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0s';
  if (seconds < 1) return `${(seconds * 1000).toFixed(0)}ms`;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const totalSec = Math.floor(seconds);
  const s = totalSec % 60;
  const m = Math.floor(totalSec / 60) % 60;
  const h = Math.floor(totalSec / 3600) % 24;
  const d = Math.floor(totalSec / 86400);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  return `${m}m ${s}s`;
}
