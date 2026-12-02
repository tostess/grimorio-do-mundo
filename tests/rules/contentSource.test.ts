import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyContent } from '../../src/rules/content.ts';
import { contentStatus, pickCustomLibrary } from '../../src/rules/contentSource.ts';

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

test('contentStatus: pronto, carregando ou indisponível (biblioteca do mestre não chegou antes da ficha)', () => {
  // Com conteúdo montado: pronto
  assert.equal(contentStatus({ isGuest: true, hasContent: true, hasSheet: true, guestLibrary: theirs }), 'ready');
  assert.equal(contentStatus({ isGuest: false, hasContent: true, hasSheet: false, guestLibrary: null }), 'ready');
  // Mestre sem conteúdo: só carregando (SRD ou banco)
  assert.equal(contentStatus({ isGuest: false, hasContent: false, hasSheet: true, guestLibrary: null }), 'loading');
  // Jogador: a biblioteca vem antes da ficha; ficha sem biblioteca = a biblioteca veio inválida
  assert.equal(contentStatus({ isGuest: true, hasContent: false, hasSheet: true, guestLibrary: null }), 'unavailable');
  assert.equal(contentStatus({ isGuest: true, hasContent: false, hasSheet: false, guestLibrary: null }), 'loading');
  assert.equal(contentStatus({ isGuest: true, hasContent: false, hasSheet: true, guestLibrary: theirs }), 'loading');
});
