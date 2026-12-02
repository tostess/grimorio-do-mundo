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
