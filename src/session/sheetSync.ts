import type { PlayerSheet } from './playerSheet.ts';
import { sameJson } from './sameJson.ts';

// Ficha do jogador no celular. base = última versão confirmada pelo host; local = edição ainda
// não confirmada; inFlight = o envio em andamento (um por vez). Mesma ideia do caderno: vive no
// store, não no componente, para sobreviver a remontar o editor.
export interface SheetSync {
  base: PlayerSheet | null;
  version: number;
  local: PlayerSheet | null;
  // sheet: o que foi enviado — vira a base quando o SHEET_SAVED chega
  inFlight: { rev: number; sheet: PlayerSheet } | null;
  nextRev: number;
  notice: string | null;
}

export const SHEET_DISCARDED_NOTICE = 'O mestre atualizou sua ficha; sua última alteração não foi salva.';

export const SHEET_LOCKED_NOTICE = 'O mestre travou a ficha.';

export const SHEET_REFUSED_NOTICE = 'Sua alteração não foi aceita pelo mestre (dados inválidos); a ficha voltou à última versão salva.';

export const INITIAL_SHEET_SYNC: SheetSync = {
  base: null, version: 0, local: null, inFlight: null, nextRev: 1, notice: null,
};

export function isSheetPending(s: SheetSync): boolean {
  return s.local !== null || s.inFlight !== null;
}

// refused: o host recusou a última edição por dados inválidos (não por versão velha).
// keepAvatar: a mensagem veio sem a imagem do avatar — continua a que o celular já tem.
export function sheetOnRemote(
  s: SheetSync,
  incoming: PlayerSheet,
  version: number,
  opts: { refused?: boolean; keepAvatar?: boolean } = {},
): { state: SheetSync; resend: boolean } {
  const sheet = opts.keepAvatar ? { ...incoming, avatarDataUrl: s.base?.avatarDataUrl } : incoming;
  if (!isSheetPending(s)) return { state: { ...s, base: sheet, version }, resend: false };
  // Mesma versão: nada mudou no host. Com envio em voo é uma correção do que ele acabou de gravar
  // (a resposta do voo ainda vem); sem, é reconexão (ver sheetOnReconnect) e a edição vai de novo
  if (version === s.version) {
    return { state: { ...s, base: sheet }, resend: s.inFlight === null };
  }
  // O mestre prevalece
  const notice = opts.refused ? SHEET_REFUSED_NOTICE : SHEET_DISCARDED_NOTICE;
  return {
    state: { ...s, base: sheet, version, local: null, inFlight: null, notice },
    resend: false,
  };
}

// A conexão caiu: a resposta do envio em voo não vem mais; a edição volta a ser só local
export function sheetOnReconnect(s: SheetSync): SheetSync {
  if (!s.inFlight) return s;
  return { ...s, local: s.local ?? s.inFlight.sheet, inFlight: null };
}

export function sheetOnEdit(s: SheetSync, sheet: PlayerSheet): SheetSync {
  return { ...s, local: sheet };
}

export function sheetTakeSend(s: SheetSync): {
  state: SheetSync;
  msg: { sheet: PlayerSheet; baseVersion: number; rev: number } | null;
} {
  if (!s.local || s.inFlight || !s.base) return { state: s, msg: null };
  const rev = s.nextRev;
  return {
    state: { ...s, inFlight: { rev, sheet: s.local }, nextRev: rev + 1 },
    msg: { sheet: s.local, baseVersion: s.version, rev },
  };
}

export function sheetOnSaved(s: SheetSync, rev: number, version: number): SheetSync {
  if (!s.inFlight || s.inFlight.rev !== rev) return s;
  const sent = s.inFlight.sheet;
  // Sem edição depois do envio, o local é o próprio enviado: nada mais pendente
  const local = s.local === sent ? null : s.local;
  return { ...s, base: sent, version, local, inFlight: null };
}

export function sheetDisplayed(s: SheetSync): PlayerSheet | null {
  return s.local ?? s.base;
}

// Cópia de `sheet` com os campos de jogo (espaço gasto, recurso atual, magia preparada) tirados de `from`
function withGameFieldsOf(sheet: PlayerSheet, from: PlayerSheet): PlayerSheet {
  const spellSlots = { ...sheet.spellSlots };
  for (const key of Object.keys(spellSlots) as unknown as Array<keyof PlayerSheet['spellSlots']>) {
    const fromSlot = from.spellSlots[key];
    if (fromSlot) spellSlots[key] = { ...spellSlots[key], used: fromSlot.used };
  }
  const resources = new Map(from.classResources.map(r => [r.id, r.current]));
  const prepared = new Map(from.spells.map(sp => [sp.id, sp.prepared]));
  return {
    ...sheet,
    spellSlots,
    classResources: sheet.classResources.map(r => resources.has(r.id) ? { ...r, current: resources.get(r.id) ?? r.current } : r),
    spells: sheet.spells.map(sp => prepared.has(sp.id) ? { ...sp, prepared: prepared.get(sp.id) ?? sp.prepared } : sp),
  };
}

// O mestre travou a ficha: a edição local que mexe em mais do que jogo é descartada. O envio em
// voo fica só para casar com o SHEET_SAVED (a versão nova); se o host ignorou campos, ele manda
// a ficha gravada logo depois.
export function sheetOnLock(s: SheetSync, unlocked: boolean): SheetSync {
  if (unlocked || !s.local || !s.base) return s;
  if (sameJson(withGameFieldsOf(s.local, s.base), s.base)) return s;
  return { ...s, local: null, notice: SHEET_LOCKED_NOTICE };
}
