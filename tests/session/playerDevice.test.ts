import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPlayerDevice, type DeviceInfo } from '../../src/session/playerDevice.ts';

function dev(partial: Partial<DeviceInfo> = {}): DeviceInfo {
  return {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    platform: 'Win32',
    maxTouchPoints: 0,
    coarsePointer: false,
    hoverNone: false,
    ...partial,
  };
}

test('android é jogador', () => {
  assert.equal(isPlayerDevice(dev({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120 Mobile Safari/537.36' })), true);
});

test('iphone é jogador', () => {
  assert.equal(isPlayerDevice(dev({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1' })), true);
});

test('ipad é jogador', () => {
  assert.equal(isPlayerDevice(dev({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) Safari/604.1' })), true);
});

test('ipad em modo desktop é jogador', () => {
  assert.equal(isPlayerDevice(dev({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
    platform: 'MacIntel',
    maxTouchPoints: 5,
  })), true);
});

test('mac comum é mestre', () => {
  assert.equal(isPlayerDevice(dev({ platform: 'MacIntel', maxTouchPoints: 0 })), false);
});

test('computador comum é mestre', () => {
  assert.equal(isPlayerDevice(dev()), false);
});

test('notebook com toque usado com mouse é mestre', () => {
  assert.equal(isPlayerDevice(dev({ maxTouchPoints: 10, coarsePointer: false, hoverNone: false })), false);
});

test('toque sem cursor e sistema desconhecido é jogador', () => {
  assert.equal(isPlayerDevice(dev({ coarsePointer: true, hoverNone: true })), true);
});
