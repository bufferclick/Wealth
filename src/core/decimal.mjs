/**
 * Break-Infinity style Big Number class (Decimal)
 * Represents numbers as sign * m * 10^e, where 1 <= m < 10 (or 0 when value is 0)
 * and e is a safe JS integer up to +/- 9e15.
 */

const EXP_LIMIT = 9e15;
const DOUBLE_EXP_MAX = 308;
const DOUBLE_EXP_MIN = -324;
const MAX_SIGNIFICANT_DIGITS = 17;

// Precomputed powers of 10 for fast exponent difference scaling
const POW10 = new Float64Array(650);
for (let i = 0; i < POW10.length; i++) {
  POW10[i] = Math.pow(10, i - 325);
}
function pow10(exp) {
  const idx = exp + 325;
  if (idx >= 0 && idx < POW10.length) return POW10[idx];
  return Math.pow(10, exp);
}

export class Decimal {
  constructor(value) {
    this.m = 0;
    this.e = 0;

    if (value === undefined || value === null || value === 0) {
      return;
    }
    if (value instanceof Decimal) {
      this.m = value.m;
      this.e = value.e;
      return;
    }
    if (typeof value === 'number') {
      this._fromNumber(value);
      return;
    }
    if (typeof value === 'string') {
      this._fromString(value);
      return;
    }
    if (typeof value === 'object' && typeof value.m === 'number' && typeof value.e === 'number') {
      this.m = value.m;
      this.e = value.e;
      this._normalize();
    }
  }

  static from(value) {
    if (value instanceof Decimal) return value;
    return new Decimal(value);
  }

  static fromMantissaExponent(m, e) {
    const d = new Decimal();
    d.m = m;
    d.e = e;
    return d._normalize();
  }

  static fromMantissaExponentNoNormalize(m, e) {
    const d = new Decimal();
    d.m = m;
    d.e = e;
    return d;
  }

  static pow10(exp) {
    if (!Number.isFinite(exp)) return Decimal.ZERO;
    const intExp = Math.trunc(exp);
    const frac = exp - intExp;
    if (frac === 0) {
      return Decimal.fromMantissaExponent(1, intExp);
    }
    return Decimal.fromMantissaExponent(Math.pow(10, frac), intExp);
  }

  _fromNumber(num) {
    if (!Number.isFinite(num) || num === 0) {
      if (num === Infinity) {
        this.m = 1;
        this.e = EXP_LIMIT;
      } else if (num === -Infinity) {
        this.m = -1;
        this.e = EXP_LIMIT;
      } else {
        this.m = 0;
        this.e = 0;
      }
      return this;
    }
    const e = Math.floor(Math.log10(Math.abs(num)));
    const m = e === DOUBLE_EXP_MIN ? (num * 10) / 1e-323 : num / pow10(e);
    this.m = m;
    this.e = e;
    return this._normalize();
  }

  _fromString(str) {
    const clean = str.trim().replace(/,/g, '');
    if (!clean || clean === '0' || clean === '+0' || clean === '-0') {
      this.m = 0;
      this.e = 0;
      return this;
    }
    const eIdx = clean.search(/[eE]/);
    if (eIdx === -1) {
      const n = Number(clean);
      if (Number.isFinite(n)) {
        return this._fromNumber(n);
      }
      this.m = 0;
      this.e = 0;
      return this;
    }
    const mantPart = clean.slice(0, eIdx);
    const expPart = clean.slice(eIdx + 1);
    const m = mantPart === '' || mantPart === '+' ? 1 : mantPart === '-' ? -1 : Number(mantPart);
    const e = Number(expPart);
    if (!Number.isFinite(m) || !Number.isFinite(e) || m === 0) {
      this.m = 0;
      this.e = 0;
      return this;
    }
    const intE = Math.trunc(e);
    const fracE = e - intE;
    this.m = m * (fracE !== 0 ? Math.pow(10, fracE) : 1);
    this.e = intE;
    return this._normalize();
  }

  _normalize() {
    if (this.m === 0 || !Number.isFinite(this.m)) {
      if (!Number.isFinite(this.m)) {
        this.m = this.m < 0 ? -1 : 1;
        this.e = EXP_LIMIT;
        return this;
      }
      this.m = 0;
      this.e = 0;
      return this;
    }
    if (!Number.isFinite(this.e)) {
      this.m = this.e < 0 ? 0 : Math.sign(this.m);
      this.e = this.e < 0 ? 0 : EXP_LIMIT;
      return this;
    }
    const absM = Math.abs(this.m);
    if (absM >= 1 && absM < 10 && Number.isInteger(this.e)) {
      if (this.e > EXP_LIMIT) {
        this.m = Math.sign(this.m) * 9.999999999999998;
        this.e = EXP_LIMIT;
      } else if (this.e < -EXP_LIMIT) {
        this.m = 0;
        this.e = 0;
      }
      return this;
    }

    if (!Number.isInteger(this.e)) {
      const intE = Math.floor(this.e);
      this.m *= Math.pow(10, this.e - intE);
      this.e = intE;
    }

    const shift = Math.floor(Math.log10(Math.abs(this.m)));
    if (shift !== 0) {
      this.m = shift < -300 ? (this.m * 1e300) / pow10(shift + 300) : this.m / pow10(shift);
      this.e += shift;
    }

    // Guard floating point rounding around 10.0 or 1.0
    if (Math.abs(this.m) >= 10) {
      this.m /= 10;
      this.e += 1;
    } else if (Math.abs(this.m) < 1 && this.m !== 0) {
      this.m *= 10;
      this.e -= 1;
    }

    if (this.e > EXP_LIMIT) {
      this.m = Math.sign(this.m) * 9.999999999999998;
      this.e = EXP_LIMIT;
    } else if (this.e < -EXP_LIMIT) {
      this.m = 0;
      this.e = 0;
    }
    return this;
  }

  clone() {
    return Decimal.fromMantissaExponentNoNormalize(this.m, this.e);
  }

  isZero() {
    return this.m === 0;
  }

  isPositive() {
    return this.m > 0;
  }

  isNegative() {
    return this.m < 0;
  }

  sign() {
    return Math.sign(this.m);
  }

  abs() {
    return Decimal.fromMantissaExponentNoNormalize(Math.abs(this.m), this.e);
  }

  neg() {
    return Decimal.fromMantissaExponentNoNormalize(-this.m, this.e);
  }

  add(other) {
    const b = Decimal.from(other);
    if (this.m === 0) return b.clone();
    if (b.m === 0) return this.clone();

    let bigger, smaller;
    if (this.e >= b.e) {
      bigger = this;
      smaller = b;
    } else {
      bigger = b;
      smaller = this;
    }

    const diff = bigger.e - smaller.e;
    if (diff > MAX_SIGNIFICANT_DIGITS) {
      return bigger.clone();
    }

    const mant = bigger.m + smaller.m / pow10(diff);
    if (Math.abs(mant) < 1e-14 && bigger.m === -smaller.m && diff === 0) {
      return Decimal.ZERO.clone();
    }
    return Decimal.fromMantissaExponent(mant, bigger.e);
  }

  sub(other) {
    return this.add(Decimal.from(other).neg());
  }

  mul(other) {
    const b = Decimal.from(other);
    if (this.m === 0 || b.m === 0) return Decimal.ZERO.clone();
    return Decimal.fromMantissaExponent(this.m * b.m, this.e + b.e);
  }

  div(other) {
    const b = Decimal.from(other);
    if (b.m === 0) {
      return Decimal.fromMantissaExponent(Math.sign(this.m) || 1, EXP_LIMIT);
    }
    if (this.m === 0) return Decimal.ZERO.clone();
    return Decimal.fromMantissaExponent(this.m / b.m, this.e - b.e);
  }

  log10() {
    if (this.m <= 0) return -Infinity;
    return this.e + Math.log10(this.m);
  }

  ln() {
    return this.log10() * Math.LN10;
  }

  log(base) {
    return this.log10() / Math.log10(base);
  }

  pow(exp) {
    const p = exp instanceof Decimal ? exp.toNumber() : Number(exp);
    if (p === 0) return Decimal.ONE.clone();
    if (this.m === 0) return p > 0 ? Decimal.ZERO.clone() : Decimal.ONE.clone();
    if (p === 1) return this.clone();

    if (this.m < 0) {
      if (Number.isInteger(p)) {
        const res = this.abs().pow(p);
        return p % 2 === 0 ? res : res.neg();
      }
      return Decimal.ZERO.clone();
    }

    const logVal = this.log10() * p;
    return Decimal.pow10(logVal);
  }

  sqrt() {
    return this.pow(0.5);
  }

  floor() {
    if (this.m < 0) return this.abs().ceil().neg();
    if (this.e < 0) return Decimal.ZERO.clone();
    if (this.e >= MAX_SIGNIFICANT_DIGITS) return this.clone();
    return new Decimal(Math.floor(this.toNumber()));
  }

  ceil() {
    if (this.m < 0) return this.abs().floor().neg();
    if (this.m === 0) return Decimal.ZERO.clone();
    if (this.e < 0) return Decimal.ONE.clone();
    if (this.e >= MAX_SIGNIFICANT_DIGITS) return this.clone();
    return new Decimal(Math.ceil(this.toNumber()));
  }

  cmp(other) {
    const b = Decimal.from(other);
    if (this.m === 0 && b.m === 0) return 0;
    if (this.m > 0 && b.m <= 0) return 1;
    if (this.m < 0 && b.m >= 0) return -1;
    if (this.m === 0) return b.m > 0 ? -1 : 1;

    const sign = this.m > 0 ? 1 : -1;
    if (this.e > b.e) return sign;
    if (this.e < b.e) return -sign;
    if (Math.abs(this.m - b.m) < 1e-13) return 0;
    return this.m > b.m ? 1 : -1;
  }

  eq(other) { return this.cmp(other) === 0; }
  neq(other) { return this.cmp(other) !== 0; }
  gt(other) { return this.cmp(other) > 0; }
  gte(other) { return this.cmp(other) >= 0; }
  lt(other) { return this.cmp(other) < 0; }
  lte(other) { return this.cmp(other) <= 0; }

  static max(a, b) {
    const da = Decimal.from(a);
    const db = Decimal.from(b);
    return da.gte(db) ? da.clone() : db.clone();
  }

  static min(a, b) {
    const da = Decimal.from(a);
    const db = Decimal.from(b);
    return da.lte(db) ? da.clone() : db.clone();
  }

  max(other) {
    return Decimal.max(this, other);
  }

  min(other) {
    return Decimal.min(this, other);
  }

  toNumber() {
    if (this.m === 0) return 0;
    if (this.e > DOUBLE_EXP_MAX) return this.m > 0 ? Infinity : -Infinity;
    if (this.e < DOUBLE_EXP_MIN) return 0;
    return this.m * pow10(this.e);
  }

  toString() {
    if (this.m === 0) return '0';
    if (this.e >= -6 && this.e < 21) {
      return String(this.toNumber());
    }
    return `${this.m}e${this.e}`;
  }

  toJSON() {
    return this.toString();
  }
}

Decimal.ZERO = new Decimal(0);
Decimal.ONE = new Decimal(1);
Decimal.TEN = new Decimal(10);

export function D(val) {
  return Decimal.from(val);
}
