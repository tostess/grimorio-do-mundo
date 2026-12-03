import type { Content } from './content';
import { contentFor } from './contentCache';
import { loadSrdContent } from '../data/srd';
import { getCustomLibrary } from '../utils/customContentStore';

// Conteúdo do mundo da sessão no PC do mestre, fora do React (o handler da sessão não tem hook).
// Mesmas fontes do useContent do mestre: SRD (cacheado) + biblioteca do mundo (cache do armazém).
// null se algo não carregou — quem chama pula o recálculo em vez de rodar com conteúdo parcial.
export async function loadMasterContent(worldId: string): Promise<Content | null> {
  try {
    const [srd, custom] = await Promise.all([loadSrdContent(), getCustomLibrary(worldId)]);
    return contentFor(srd, custom);
  } catch (err) {
    console.warn('[Ficha] conteúdo do livro indisponível; recálculo pulado:', err);
    return null;
  }
}
