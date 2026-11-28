import test from 'node:test';
import assert from 'node:assert/strict';
import { Decimal, D } from '../src/core/decimal.mjs';
import { format, formatDuration } from '../src/core/format.mjs';

test('Decimal basic construction and normalization', () => {
  assert.equal(D(0).isZero(), true);
  assert.equal(D(10).e, 1);
  assert.equal(D(10).m, 1);
  assert.equal(D('1.5e450').e, 450);
  assert.ok(Math.abs(D('1.5e450').m - 1.5) < 1e-12);
  assert.equal(D('15e449').eq(D('1.5e450')), true);
});

test('Decimal arithmetic beyond IEEE-754 double limit (1e308)', () => {
  const a = D('1e305');
  const b = D('5e305');
  assert.equal(a.add(b).eq(D('6e305')), true);
  const prod = a.mul(b);
  assert.equal(prod.e, 610);
  assert.ok(Math.abs(prod.m - 5) < 1e-12);

  const huge = D('2e1500').pow(3);
  assert.equal(huge.e, 4500);
  assert.ok(Math.abs(huge.m - 8) < 1e-10);

  assert.ok(Math.abs(huge.log10() - (4500 + Math.log10(8))) < 1e-9);
});

test('Decimal comparisons, sub, div, serialization', () => {
  assert.equal(D('1.00e100').gt(D('9.99e99')), true);
  assert.equal(D('1e50').sub(D('1e50')).isZero(), true);
  assert.equal(D('1e50').sub(D('2.5e49')).eq(D('7.5e49')), true);
  assert.equal(D('9e1200').div(D('3e400')).eq(D('3e800')), true);

  const json = JSON.stringify({ flux: D('4.25e812') });
  const parsed = JSON.parse(json);
  assert.equal(D(parsed.flux).eq(D('4.25e812')), true);
});

test('Formatting across notations', () => {
  assert.equal(format(D('1.234e50'), 2, 'scientific'), '1.23e50');
  assert.equal(format(D('1.234e50'), 2, 'engineering'), '123.40e48');
  assert.equal(format(D('1.5e9'), 2, 'standard'), '1.50 B');
  assert.equal(format(D('1e100'), 2, 'logarithm'), 'e100.00');
  assert.equal(formatDuration(195), '3m 15s');
});
