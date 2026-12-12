import test from 'node:test';
import assert from 'node:assert/strict';
import { linearMetroState } from '../src/game/metroSierra.ts';

test('L1/L2 metro trains stop at all three shared stations', () => {
  assert.equal(linearMetroState(0).station, 0);
  assert.equal(linearMetroState(8.7).station, 1);
  assert.equal(linearMetroState(24).station, 2);
});

test('L1/L2 metro trains reverse at the terminal and return', () => {
  const returning = linearMetroState(40);
  assert.equal(returning.station, 1);
  assert.equal(returning.direction, -1);
  assert.ok(linearMetroState(50).z < -320);
});

test('L1 and L2 can use the same schedule with independent offsets', () => {
  assert.notEqual(linearMetroState(0, 0).z, linearMetroState(0, 8.8).z);
});
