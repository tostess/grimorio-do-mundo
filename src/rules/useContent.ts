import { useEffect, useMemo, useState } from 'react';
import { emptyContent, type Content, type ContentData } from './content';
import { contentFor } from './contentCache';
import { contentStatus, pickCustomLibrary, type ContentStatus } from './contentSource';
import { loadSrdContent } from '../data/srd';
import { useSessionStore } from '../store/sessionContext';
import { useOptionalWorldStore } from '../store/worldContext';
import { getCachedLibrary, getCustomLibrary } from '../utils/customContentStore';
import { onCustomContentChanged } from '../utils/customContentEvents';

// Conteúdo mesclado (SRD + biblioteca própria). Fica null até TUDO carregar: applyBuild descarta
// os itens automáticos quando não acha a classe ou o item, então um conteúdo parcial apagaria a ficha.
// Mestre: biblioteca do mundo ativo, lida do banco. Jogador: a que o mestre mandou na sessão
// (CONTENT_LIBRARY); até chegar, null (o host manda a biblioteca antes da ficha).

let srdLoaded: ContentData | null = null;
const NO_CUSTOM = emptyContent();
const RETRY_MS = 5000;

function useSrd(): ContentData | null {
  const [srd, setSrd] = useState<ContentData | null>(srdLoaded);
  useEffect(() => {
    if (srd) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const attempt = () => {
      loadSrdContent().then(
        data => { srdLoaded = data; if (alive) setSrd(data); },
        err => {
          console.warn('[useContent] SRD não carregou, tentando de novo:', err);
          if (alive) timer = setTimeout(attempt, RETRY_MS);
        },
      );
    };
    attempt();
    return () => { alive = false; if (timer) clearTimeout(timer); };
  }, [srd]);
  return srd;
}

// Biblioteca do mundo ativo do mestre; null enquanto lê o banco. Sem mundo: vazia.
// Também é o que a tela "📚 Biblioteca" edita (acompanha as mudanças feitas por ela).
function useMasterLibrary(worldId: string | null, enabled: boolean): ContentData | null {
  const [state, setState] = useState<{ worldId: string; data: ContentData } | null>(() => {
    const cached = worldId && enabled ? getCachedLibrary(worldId) : undefined;
    return worldId && cached ? { worldId, data: cached } : null;
  });
  useEffect(() => {
    if (!worldId || !enabled) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cached = getCachedLibrary(worldId);
    if (cached) setState({ worldId, data: cached });
    else setState(prev => (prev && prev.worldId === worldId ? prev : null));
    const attempt = () => {
      getCustomLibrary(worldId).then(
        data => { if (alive) setState({ worldId, data }); },
        err => {
          console.warn('[useContent] biblioteca não carregou, tentando de novo:', err);
          if (alive) timer = setTimeout(attempt, RETRY_MS);
        },
      );
    };
    attempt();
    const off = onCustomContentChanged((id, data) => { if (alive && id === worldId) setState({ worldId, data }); });
    return () => { alive = false; if (timer) clearTimeout(timer); off(); };
  }, [worldId, enabled]);
  if (!enabled || !worldId) return NO_CUSTOM;
  return state && state.worldId === worldId ? state.data : null;
}

export function useCustomLibrary(worldId: string | null): ContentData | null {
  return useMasterLibrary(worldId, true);
}

export function useContent(): Content | null {
  const { session } = useSessionStore();
  const world = useOptionalWorldStore();
  const isGuest = session.role === 'guest';
  const srd = useSrd();
  const master = useMasterLibrary(world?.activeWorldId ?? null, !isGuest);
  const custom = pickCustomLibrary({ isGuest, master, guest: session.customContent });
  return useMemo(() => (srd && custom ? contentFor(srd, custom) : null), [srd, custom]);
}

// Para as telas que trocam o seletor por um aviso quando o conteúdo do mestre não veio
export function useContentStatus(content: Content | null): ContentStatus {
  const { session } = useSessionStore();
  return contentStatus({
    isGuest: session.role === 'guest',
    hasContent: content !== null,
    hasSheet: session.mySheet !== null,
    guestLibrary: session.customContent,
  });
}
