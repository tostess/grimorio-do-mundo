import { useMemo, useState } from 'react';
import type { Character, Coins, InventoryItem } from '../../../types/character';
import { getItem } from '../../../rules/content';
import {
  ATTUNEMENT_MAX, ITEM_CATEGORY_FILTERS, canEquip, equipmentWarnings, formatKg, inventoryWeightKg,
  itemCategoryLabel, itemSummary, needsAttunement, newInventoryItem, setEquipped,
} from '../../../rules/inventory';
import { useContentStatus } from '../../../rules/useContent';
import { COINS_MAX, QTY_MAX } from '../../../session/sheetPolicy';
import { Picker } from './Picker';
import { itemPickerItem } from './pickerItems';
import { clamp, type TabProps } from './sheetShared';
import styles from './CharacterSheet.module.css';
import own from './TabEquipamento.module.css';

export const CONTENT_UNAVAILABLE = 'Conteúdo do mestre não carregou; edição automática indisponível.';

const COIN_FIELDS: { key: keyof Coins; label: string; title: string }[] = [
  { key: 'pc', label: 'PC', title: 'Peças de cobre' },
  { key: 'pp', label: 'PP', title: 'Peças de prata' },
  { key: 'pe', label: 'PE', title: 'Peças de electro' },
  { key: 'po', label: 'PO', title: 'Peças de ouro' },
  { key: 'pl', label: 'PL', title: 'Peças de platina' },
];

// Inventário (do catálogo ou livre), equipar, sintonizar, peso e moedas.
// Toda mudança passa pelo update da ficha, que roda a calculadora (ataques das armas e CA).
export function TabEquipamento({ char, update, content }: TabProps) {
  const status = useContentStatus(content);
  const [picking, setPicking] = useState(false);
  const catalog = useMemo(() => (content ? content.items.map(itemPickerItem) : []), [content]);
  const warnings = equipmentWarnings(char, content);
  const attuned = char.inventory.filter(i => i.attuned).length;

  function setInventory(inventory: InventoryItem[], extra: Partial<Character> = {}) {
    update({ inventory, ...extra });
  }

  function patch(id: string, p: Partial<InventoryItem>) {
    setInventory(char.inventory.map(i => (i.id === id ? { ...i, ...p } : i)));
  }

  function addFromCatalog(ids: string[]) {
    const item = content ? getItem(content, ids[0]) : undefined;
    if (item) setInventory([...char.inventory, newInventoryItem(item)]);
  }

  function remove(id: string) {
    // Os ajustes do ataque dessa arma ficariam órfãos
    const overrides = Object.fromEntries(
      Object.entries(char.overrides).filter(([key]) => !key.startsWith(`attack:${id}:`)),
    );
    setInventory(char.inventory.filter(i => i.id !== id), { overrides });
  }

  return (
    <div className={styles.tabBody}>
      {warnings.length > 0 && (
        <ul className={own.warnings} role="status">
          {warnings.map(w => <li key={w}>⚠️ {w}</li>)}
        </ul>
      )}

      <div className={styles.section}>
        <div className={`${styles.sectionHeader} ${own.header}`}>
          <h4 className={styles.sectionTitle}>Inventário</h4>
          <span className={own.actions}>
            {status === 'ready' && (
              <button type="button" className={`${styles.addBtn} ${own.actionBtn}`} onClick={() => setPicking(true)}>+ Adicionar item</button>
            )}
            <button type="button" className={`${styles.addBtn} ${own.actionBtn}`}
              onClick={() => setInventory([...char.inventory, newInventoryItem(null)])}>Item livre</button>
          </span>
        </div>
        {status === 'loading' && <p className={styles.empty}>Carregando conteúdo do livro…</p>}
        {status === 'unavailable' && <p className={own.unavailable} role="status">{CONTENT_UNAVAILABLE}</p>}

        {char.inventory.length === 0 && <p className={styles.empty}>Nenhum item. Adicione armas, armaduras e equipamento.</p>}
        <div className={own.list}>
          {char.inventory.map(entry => {
            const item = content ? getItem(content, entry.itemId) : undefined;
            // Sem conteúdo não dá para saber o que é arma/armadura: deixa equipar qualquer item do catálogo
            const equippable = item ? canEquip(item) : !content && entry.itemId !== null;
            const attunable = needsAttunement(item) || entry.attuned;
            const summary = item ? itemSummary(item) : '';
            return (
              <div key={entry.id} className={`${own.card} ${entry.equipped ? own.cardEquipped : ''}`}>
                <div className={own.top}>
                  {entry.itemId === null ? (
                    <input className={own.nameInput} value={entry.name} maxLength={200} aria-label="Nome do item"
                      onChange={e => patch(entry.id, { name: e.target.value })} />
                  ) : (
                    <span className={own.name}>
                      {entry.name}
                      {item?.kind === 'custom' && <span className={own.custom}>Próprio</span>}
                    </span>
                  )}
                  <button type="button" className={`${styles.deleteBtn} ${own.deleteBtn}`}
                    aria-label={`Excluir ${entry.name}`} onClick={() => remove(entry.id)}>✕</button>
                </div>
                <span className={own.meta}>
                  {[item ? itemCategoryLabel(item.category) : entry.itemId === null ? 'Item livre' : '', summary]
                    .filter(Boolean).join(' · ')}
                </span>
                <div className={own.controls}>
                  <label className={own.qty}>
                    <span>Qtd.</span>
                    <input type="number" min={0} max={QTY_MAX} value={entry.qty} aria-label={`Quantidade de ${entry.name}`}
                      onChange={e => patch(entry.id, { qty: clamp(e.target.value, [0, QTY_MAX], 0) })} />
                  </label>
                  {equippable && (
                    <button type="button" className={`${own.toggle} ${entry.equipped ? own.toggleOn : ''}`}
                      aria-pressed={entry.equipped}
                      onClick={() => setInventory(setEquipped(char, entry.id, !entry.equipped, content).inventory)}>
                      {entry.equipped ? '✓ Equipado' : 'Equipar'}
                    </button>
                  )}
                  {attunable && (
                    <button type="button" className={`${own.toggle} ${entry.attuned ? own.toggleOn : ''}`}
                      aria-pressed={entry.attuned}
                      onClick={() => patch(entry.id, { attuned: !entry.attuned })}>
                      🔗 {entry.attuned ? 'Sintonizado' : 'Sintonizar'}
                    </button>
                  )}
                </div>
                <input className={own.notes} value={entry.notes} maxLength={10000} placeholder="Notas"
                  aria-label={`Notas de ${entry.name}`} onChange={e => patch(entry.id, { notes: e.target.value })} />
                {item?.description && (
                  <details className={styles.descDetails}>
                    <summary>Descrição</summary>
                    <p className={own.description}>{item.description}</p>
                  </details>
                )}
              </div>
            );
          })}
        </div>
        <p className={own.totals}>
          Peso total: <strong>{formatKg(inventoryWeightKg(char.inventory, content))}</strong>
          {' · '}Sintonizados: <strong>{attuned}/{ATTUNEMENT_MAX}</strong>
        </p>
      </div>

      <div className={styles.section}>
        <h4 className={styles.sectionTitle}>Moedas</h4>
        <div className={own.coins}>
          {COIN_FIELDS.map(c => (
            <label key={c.key} className={own.coin} title={c.title}>
              <span>{c.label}</span>
              <input type="number" min={0} max={COINS_MAX} value={char.coins[c.key]} aria-label={c.title}
                onChange={e => update({ coins: { ...char.coins, [c.key]: clamp(e.target.value, [0, COINS_MAX], 0) } })} />
            </label>
          ))}
        </div>
      </div>

      {picking && content && (
        <Picker title="Adicionar item" items={catalog} selected={[]} chooseLabel="Adicionar"
          filters={ITEM_CATEGORY_FILTERS} filterLabel="Categoria"
          onConfirm={addFromCatalog} onClose={() => setPicking(false)} />
      )}
    </div>
  );
}
