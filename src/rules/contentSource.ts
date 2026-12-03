import type { ContentData } from './content.ts';

// Qual biblioteca própria entra no conteúdo mesclado. null = ainda não dá para montar.
// Jogador: só depois que o mestre mandou a biblioteca (CONTENT_LIBRARY) — antes disso o conteúdo
// teria só o SRD e um applyBuild descartaria os itens e habilidades próprios da ficha.
// Mestre: a biblioteca do mundo ativo, depois de lida do banco.
export function pickCustomLibrary(input: {
  isGuest: boolean;
  master: ContentData | null;
  guest: ContentData | null;
}): ContentData | null {
  return input.isGuest ? input.guest : input.master;
}

export type ContentStatus = 'ready' | 'loading' | 'unavailable';

// Pronto, carregando, ou indisponível. O host manda a biblioteca antes da ficha (canal ordenado): se a
// ficha do jogador já chegou e a biblioteca não, ela veio inválida e foi descartada — não vai chegar.
export function contentStatus(input: {
  isGuest: boolean;
  hasContent: boolean;
  hasSheet: boolean;
  guestLibrary: ContentData | null;
}): ContentStatus {
  if (input.hasContent) return 'ready';
  if (input.isGuest && input.hasSheet && input.guestLibrary === null) return 'unavailable';
  return 'loading';
}
