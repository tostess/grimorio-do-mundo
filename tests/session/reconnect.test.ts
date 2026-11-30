import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  nextReconnectAction, MAX_RECONNECT_ATTEMPTS, isConnectionStale, HEARTBEAT_TIMEOUT_MS,
} from '../../src/session/reconnect.ts';

test('conexão sem notícias por mais de 12s é considerada caída', () => {
  assert.equal(HEARTBEAT_TIMEOUT_MS, 12_000);
  assert.equal(isConnectionStale(1_000, 1_000 + 12_000), false);
  assert.equal(isConnectionStale(1_000, 1_000 + 12_001), true);
  assert.equal(isConnectionStale(5_000, 6_000), false);
});

test('saída intencional encerra, mesmo com a página oculta', () => {
  assert.equal(nextReconnectAction({ intentional: true, hidden: false, attempts: 0 }), 'stop');
  assert.equal(nextReconnectAction({ intentional: true, hidden: true, attempts: 0 }), 'stop');
});

test('página oculta espera voltar e nunca desiste', () => {
  assert.equal(nextReconnectAction({ intentional: false, hidden: true, attempts: 0 }), 'wait-visible');
  assert.equal(nextReconnectAction({ intentional: false, hidden: true, attempts: MAX_RECONNECT_ATTEMPTS }), 'wait-visible');
});

test('página visível tenta até o limite e então desiste', () => {
  for (let a = 0; a < MAX_RECONNECT_ATTEMPTS; a++) {
    assert.equal(nextReconnectAction({ intentional: false, hidden: false, attempts: a }), 'retry', String(a));
  }
  assert.equal(MAX_RECONNECT_ATTEMPTS, 5);
  assert.equal(nextReconnectAction({ intentional: false, hidden: false, attempts: 5 }), 'give-up');
});

test('mesa cheia recusada não vira tentativa de reconexão', () => {
  assert.equal(nextReconnectAction({ intentional: false, hidden: false, attempts: 0, refused: true }), 'refused');
  assert.equal(nextReconnectAction({ intentional: false, hidden: true, attempts: 0, refused: true }), 'refused');
});
