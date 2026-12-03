import type { Character, InventoryItem } from '../types/character.ts';
import { getItem, type Content, type ContentItem, type ItemCategory } from './content.ts';

export const ATTUNEMENT_MAX = 3;

export const ITEM_CATEGORY_FILTERS: { id: ItemCategory; label: string }[] = [
  { id: 'weapon', label: 'Armas' },
  { id: 'armor', label: 'Armaduras' },
  { id: 'gear', label: 'Equipamento' },
  { id: 'tool', label: 'Ferramentas' },
  { id: 'mount', label: 'Montarias' },
  { id: 'magic', label: 'Itens mágicos' },
];

const CATEGORY_SINGULAR: Record<ItemCategory, string> = {
  weapon: 'Arma', armor: 'Armadura', gear: 'Equipamento', tool: 'Ferramenta', mount: 'Montaria', magic: 'Item mágico',
};

export function itemCategoryLabel(category: ItemCategory): string {
  return CATEGORY_SINGULAR[category] ?? '';
}

function newInvId(): string {
  const rand = typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function'
    ? Array.from(crypto.getRandomValues(new Uint32Array(2)), n => n.toString(36)).join('')
    : Math.random().toString(36).slice(2);
  return `inv_${Date.now().toString(36)}${rand}`;
}

export function newInventoryItem(item: ContentItem | null): InventoryItem {
  return {
    id: newInvId(), itemId: item?.id ?? null, name: item?.name ?? 'Item',
    qty: 1, equipped: false, attuned: false, notes: '',
  };
}

// Só arma, armadura e escudo têm efeito ao equipar (ataque automático e CA)
export function canEquip(item: ContentItem | undefined): boolean {
  return Boolean(item && (item.weapon || item.armor));
}

export function needsAttunement(item: ContentItem | undefined): boolean {
  return item?.magic?.attunement === true;
}

// Linha curta da lista: dano da arma ou CA da armadura
export function itemSummary(item: ContentItem): string {
  if (item.weapon) {
    const w = item.weapon;
    const base = [w.damage, w.damageType].filter(Boolean).join(' ');
    return w.versatileDamage ? `${base} · versátil ${w.versatileDamage}` : base;
  }
  if (item.armor) {
    const a = item.armor;
    if (a.group === 'shield') return `CA +${a.baseAc}`;
    if (!a.dexBonus) return `CA ${a.baseAc}`;
    return a.maxDex === null ? `CA ${a.baseAc} + Des` : `CA ${a.baseAc} + Des (máx. ${a.maxDex})`;
  }
  if (item.magic) {
    return [item.magic.rarity, item.magic.attunement ? 'requer sintonização' : ''].filter(Boolean).join(' · ');
  }
  return '';
}

function patchItem(char: Character, invId: string, fn: (i: InventoryItem) => InventoryItem): Character {
  return { ...char, inventory: char.inventory.map(i => (i.id === invId ? fn(i) : i)) };
}

// Equipar uma armadura tira a outra (e um escudo, o outro escudo): a calculadora só usa uma de cada.
// Sem conteúdo não dá para saber o que é armadura: só troca o item pedido.
export function setEquipped(char: Character, invId: string, equipped: boolean, content: Content | null): Character {
  const target = char.inventory.find(i => i.id === invId);
  if (!target) return char;
  const armor = equipped && content ? getItem(content, target.itemId)?.armor : undefined;
  const isShield = armor?.group === 'shield';
  return {
    ...char,
    inventory: char.inventory.map(i => {
      if (i.id === invId) return { ...i, equipped };
      if (!armor || !i.equipped || !content) return i;
      const other = getItem(content, i.itemId)?.armor;
      if (other && (other.group === 'shield') === isShield) return { ...i, equipped: false };
      return i;
    }),
  };
}

export function decreaseQty(char: Character, invId: string): Character {
  return patchItem(char, invId, i => ({ ...i, qty: Math.max(0, i.qty - 1) }));
}

export function setAttuned(char: Character, invId: string, attuned: boolean): Character {
  return patchItem(char, invId, i => ({ ...i, attuned }));
}

// Item livre (fora do catálogo) não tem peso conhecido
export function inventoryWeightKg(inventory: InventoryItem[], content: Content | null): number {
  if (!content) return 0;
  let kg = 0;
  for (const entry of inventory) {
    const item = getItem(content, entry.itemId);
    if (item) kg += item.weightKg * Math.max(0, entry.qty);
  }
  return Math.round(kg * 100) / 100;
}

export function formatKg(kg: number): string {
  return `${kg.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} kg`;
}

export function equipmentWarnings(char: Character, content: Content | null): string[] {
  if (!content) return [];
  const out: string[] = [];
  for (const entry of char.inventory) {
    if (!entry.equipped || entry.qty <= 0) continue;
    const item = getItem(content, entry.itemId);
    const armor = item?.armor;
    if (!item || !armor) continue;
    if (armor.strMin > 0 && char.abilities.str < armor.strMin) {
      out.push(`${item.name} exige Força ${armor.strMin} (você tem ${char.abilities.str}): deslocamento −10 pés.`);
    }
    if (armor.stealthDisadvantage) out.push(`${item.name}: desvantagem em Furtividade.`);
  }
  const attuned = char.inventory.filter(i => i.attuned).length;
  if (attuned > ATTUNEMENT_MAX) out.push(`Sintonizado com ${attuned} itens; o máximo é ${ATTUNEMENT_MAX}.`);
  return out;
}
