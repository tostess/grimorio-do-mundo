import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyContent } from '../../src/rules/content.ts';
import { pickCustomLibrary } from '../../src/rules/contentSource.ts';

const mine = emptyContent();
const theirs = emptyContent();

test('jogador sem biblioteca recebida: null (nunca SRD + vazio)', () => {
  assert.equal(pickCustomLibrary({ isGuest: true, master: mine, guest: null }), null);
});

test('jogador com a biblioteca da sessão usa a dela, não a do mundo do PC', () => {
  assert.equal(pickCustomLibrary({ isGuest: true, master: mine, guest: theirs }), theirs);
});

test('mestre: a biblioteca do mundo; null enquanto o banco não respondeu', () => {
  assert.equal(pickCustomLibrary({ isGuest: false, master: mine, guest: theirs }), mine);
  assert.equal(pickCustomLibrary({ isGuest: false, master: null, guest: theirs }), null);
});
