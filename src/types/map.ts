export type GridType = 'square' | 'hex';

export const TOKEN_COLORS = [
  '#e63946', '#457b9d', '#2a9d8f', '#e9c46a', '#f4a261', '#a8dadc',
  '#8b5aaa', '#c9a84c', '#c04040', '#40a050',
] as const;

export type TokenColor = typeof TOKEN_COLORS[number];

// Sugestão inicial de categorias de nível hierárquico (Fase 13) — mestre pode adicionar as suas
export const DEFAULT_MAP_CATEGORIES = ['🌍 Mundo', '🏙️ Local', '🎬 Cena'] as const;

export const MARKER_ICONS = ['📍', '🏰', '🏘️', '⚔️', '💀', '🔑', '❓', '🐉', '⛩️', '🌋'] as const;
export const MARKER_COLORS = [
  '#e8c66e', '#e63946', '#457b9d', '#2a9d8f', '#8b5aaa', '#f4a261',
] as const;

// Fração 0–1 da imagem — sobrevive à troca de imagem (mesmo padrão do extinto WorldMap da Fase 4)
export interface MapMarker {
  id: string;
  x: number;
  y: number;
  label: string;
  description: string;
  color: string;
  icon: string;
  visibility: 'hidden' | 'revealed';
  // Aponta para um BattleMap filho — clique do mestre navega até ele; null = só informativo
  linkedMapId: string | null;
}

export interface BattleMap {
  id: string;
  name: string;
  imageRefId: string | null;
  imageMime: string;
  width: number;
  height: number;
  gridType: GridType;
  cellSize: number;
  feetPerCell: number;
  fogEnabled: boolean;
  // Hierarquia entre mapas (Fase 13): null = raiz da árvore
  parentMapId: string | null;
  category: string;
  markers: MapMarker[];
}

// x/y são coordenadas de célula (coluna/linha), não pixels
export interface MapToken {
  id: string;
  name: string;
  initials: string;
  color: string;
  characterId: string | null;
  peerId: string | null;
  x: number;
  y: number;
  size: number;
  isNPC: boolean;
  // Só relevante quando peerId !== null: jogador só arrasta o próprio token quando o mestre destrava
  locked: boolean;
  // Cópia do avatar do personagem no momento da criação do token (retrato no grid)
  avatarDataUrl: string | null;
}

export interface FogCell {
  x: number;
  y: number;
}

// Régua de medição — coordenadas em pixels da imagem (efêmera, nunca sincronizada)
export interface Measurement {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  feet: number;
}

// Unidade completa de um mapa de batalha: config + tokens + névoa revelada
export interface BattleMapRecord {
  map: BattleMap;
  tokens: MapToken[];
  revealed: FogCell[];
}

export function tokenInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(p => p[0]?.toUpperCase() ?? '')
    .join('') || '?';
}
