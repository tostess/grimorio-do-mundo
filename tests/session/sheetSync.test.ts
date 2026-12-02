import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_SHEET_SYNC, SHEET_DISCARDED_NOTICE,
  sheetOnRemote, sheetOnEdit, sheetTakeSend, sheetOnSaved, sheetDisplayed, isSheetPending, sheetOnReconnect,
  type SheetSync,
} from '../../src/session/sheetSync.ts';
import { toPlayerSheet, type PlayerSheet } from '../../src/session/playerSheet.ts';
import { createDefaultCharacter } from '../../src/types/character.ts';

function sheet(name: string): PlayerSheet {
  return { ...toPlayerSheet({ ...createDefaultCharacter('w1'), id: 'c1' }), name };
}

function joined(version = 1): SheetSync {
  return sheetOnRemote(INITIAL_SHEET_SYNC, sheet('Base'), version).state;
}

test('primeiro MY_SHEET vira a base, sem reenvio', () => {
  const r = sheetOnRemote(INITIAL_SHEET_SYNC, sheet('Base'), 1);
  assert.equal(r.resend, false);
  assert.equal(r.state.version, 1);
  assert.equal(sheetDisplayed(r.state)?.name, 'Base');
  assert.equal(isSheetPending(r.state), false);
});

test('sem ficha nada é enviado', () => {
  assert.equal(sheetTakeSend(INITIAL_SHEET_SYNC).msg, null);
  assert.equal(sheetTakeSend(joined()).msg, null);
});

test('edição gera msg com a baseVersion atual e trava novos envios até o SAVED', () => {
  let s = sheetOnEdit(joined(4), sheet('A'));
  assert.equal(sheetDisplayed(s)?.name, 'A');
  const sent = sheetTakeSend(s);
  assert.ok(sent.msg);
  assert.equal(sent.msg.baseVersion, 4);
  assert.equal(sent.msg.sheet.name, 'A');
  s = sent.state;
  assert.equal(isSheetPending(s), true);
  assert.equal(sheetDisplayed(s)?.name, 'A');
  s = sheetOnEdit(s, sheet('AB'));
  assert.equal(sheetTakeSend(s).msg, null, 'um envio em voo por vez');
  const rev = sent.msg.rev;
  s = sheetOnSaved(s, rev, 5);
  assert.equal(s.version, 5);
  assert.equal(s.base?.name, 'A');
  const next = sheetTakeSend(s);
  assert.ok(next.msg, 'edição feita durante o voo é enviada depois do SAVED');
  assert.equal(next.msg.sheet.name, 'AB');
  assert.equal(next.msg.baseVersion, 5);
  assert.ok(next.msg.rev > rev);
});

test('SAVED sem edição nova limpa o pendente e a base vira o enviado', () => {
  let s = sheetOnEdit(joined(1), sheet('A'));
  const sent = sheetTakeSend(s);
  assert.ok(sent.msg);
  s = sheetOnSaved(sent.state, sent.msg.rev, 2);
  assert.equal(isSheetPending(s), false);
  assert.equal(s.local, null);
  assert.equal(sheetDisplayed(s)?.name, 'A');
  assert.equal(sheetTakeSend(s).msg, null);
});

test('SAVED de outro rev é ignorado', () => {
  const s = sheetOnEdit(joined(1), sheet('A'));
  const sent = sheetTakeSend(s);
  assert.ok(sent.msg);
  assert.deepEqual(sheetOnSaved(sent.state, sent.msg.rev + 7, 9), sent.state);
});

test('MY_SHEET com versão nova descarta a edição local e avisa', () => {
  let s = sheetOnEdit(joined(1), sheet('Local'));
  s = sheetTakeSend(s).state;
  const r = sheetOnRemote(s, sheet('Do mestre'), 2);
  assert.equal(r.resend, false);
  assert.equal(r.state.local, null);
  assert.equal(r.state.inFlight, null);
  assert.equal(r.state.version, 2);
  assert.equal(r.state.notice, SHEET_DISCARDED_NOTICE);
  assert.equal(sheetDisplayed(r.state)?.name, 'Do mestre');
  assert.equal(SHEET_DISCARDED_NOTICE, 'O mestre atualizou sua ficha; sua última alteração não foi salva.');
});

test('MY_SHEET com a mesma versão (reconexão) mantém a edição local e pede reenvio', () => {
  let s = sheetOnEdit(joined(3), sheet('Local'));
  s = sheetTakeSend(s).state;
  // o envio em voo se perdeu com a conexão
  s = sheetOnReconnect(s);
  assert.equal(s.inFlight, null);
  assert.equal(s.local?.name, 'Local');
  const r = sheetOnRemote(s, sheet('Base'), 3);
  assert.equal(r.resend, true);
  assert.equal(r.state.notice, null);
  assert.equal(sheetDisplayed(r.state)?.name, 'Local');
  const again = sheetTakeSend(r.state);
  assert.ok(again.msg, 'o envio perdido na queda pode ser refeito');
  assert.equal(again.msg.sheet.name, 'Local');
  assert.equal(again.msg.baseVersion, 3);
});

test('MY_SHEET sem edição pendente só troca a base, sem aviso', () => {
  const r = sheetOnRemote(joined(1), sheet('Nova'), 2);
  assert.equal(r.resend, false);
  assert.equal(r.state.notice, null);
  assert.equal(sheetDisplayed(r.state)?.name, 'Nova');
});

test('correção do host na mesma versão com envio em voo não reenvia nem descarta', () => {
  let s = sheetOnEdit(joined(2), sheet('A'));
  const first = sheetTakeSend(s);
  assert.ok(first.msg);
  s = sheetOnSaved(first.state, first.msg.rev, 3);
  s = sheetOnEdit(s, sheet('AB'));
  const second = sheetTakeSend(s);
  assert.ok(second.msg);
  s = second.state;
  // host corrige o que gravou do primeiro envio, na versão 3
  const r = sheetOnRemote(s, sheet('A corrigida'), 3);
  assert.equal(r.resend, false);
  assert.equal(r.state.notice, null);
  assert.deepEqual(r.state.inFlight, s.inFlight);
  assert.equal(r.state.base?.name, 'A corrigida');
  assert.equal(sheetDisplayed(r.state)?.name, 'AB');
  const saved = sheetOnSaved(r.state, second.msg.rev, 4);
  assert.equal(saved.version, 4);
  assert.equal(isSheetPending(saved), false);
});

test('sheetOnReconnect sem nada pendente não muda nada', () => {
  const s = joined(1);
  assert.deepEqual(sheetOnReconnect(s), s);
});
