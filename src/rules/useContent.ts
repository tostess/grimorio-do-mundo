import { useEffect, useMemo, useState } from 'react';
import { buildContent, emptyContent, type Content, type ContentData } from './content';
import { pickCustomLibrary } from './contentSource';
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

// Mesma identidade para quem usa o mesmo par SRD + biblioteca (várias telas, um só Map)
const built = new WeakMap<ContentData, { srd: ContentData; content: Content }>();

function contentFor(srd: ContentData, custom: ContentData): Content {
  const hit = built.get(custom);
  if (hit && hit.srd === srd) return hit.content;
  const content = buildContent(srd, custom);
  built.set(custom, { srd, content });
  return content;
}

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
