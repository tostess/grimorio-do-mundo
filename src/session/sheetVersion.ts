// Versões da ficha (host). Cada abertura de sessão tem uma época (o horário em ms) e toda ficha
// começa dela, não de 1: um celular que guardou edição e versão de antes do host reabrir nunca
// casa com a versão nova, então descarta a edição em vez de reenviá-la por cima do mestre.
export function newSheetEpoch(now: number = Date.now()): number {
  return now;
}

export function sheetVersionOf(versions: ReadonlyMap<string, number>, characterId: string, epoch: number): number {
  return versions.get(characterId) ?? epoch;
}

// A imagem do avatar (centenas de KB) só vai no MY_SHEET da entrada ou quando o avatar mudou.
// lastSent: avatarId mandado da última vez (null = sem avatar; undefined = nunca mandado).
export function shouldSendAvatar(opts: {
  join: boolean;
  lastSent: string | null | undefined;
  avatarId: string | undefined;
}): boolean {
  if (opts.join || opts.lastSent === undefined) return true;
  return opts.lastSent !== (opts.avatarId ?? null);
}
