import { validBackgroundCreation } from '../../../rules/backgroundCreation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  ABILITIES, ABILITY_LABELS, SKILL_LIST, createBlankSpell,
  type Ability5e, type Skill5e, type Spell,
} from '../../../types/character';
import type {
  Content, ContentBackground, ContentData, ContentFeat, ContentItem, ItemCategory,
} from '../../../rules/content';
import {
  newCustomId, raceToDraft, saveRace, saveSimple, saveSubclass, saveSubrace, subclassToDraft, subraceToDraft,
  type AbilityDraft, type RaceDraft, type SubclassDraft, type SubraceDraft, type TraitDraft,
} from '../../../rules/libraryOps';
import { MAX_NAME_LEN, MAX_TEXT_LEN } from '../../../session/contentLibrary';
import { SpellEditor } from '../SpellCard/SpellCard';
import styles from './ContentLibrary.module.css';

export type LibraryChange = (lib: ContentData) => ContentData;

interface FormProps {
  lib: ContentData;
  content: Content | null;
  id: string | null;
  onSave: (change: LibraryChange) => void;
  onCancel: () => void;
}

// ── Campos ────────────────────────────────────────────────────────────────────

function Field({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`${styles.field} ${wide ? styles.wide : ''}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}

function TextField({ label, value, onChange, wide, placeholder }: {
  label: string; value: string; onChange: (v: string) => void; wide?: boolean; placeholder?: string;
}) {
  return (
    <Field label={label} wide={wide}>
      <input value={value} placeholder={placeholder} maxLength={MAX_NAME_LEN} onChange={e => onChange(e.target.value)} />
    </Field>
  );
}

function AreaField({ label, value, onChange, rows = 4 }: {
  label: string; value: string; onChange: (v: string) => void; rows?: number;
}) {
  return (
    <Field label={label} wide>
      <textarea rows={rows} value={value} maxLength={MAX_TEXT_LEN} onChange={e => onChange(e.target.value)} />
    </Field>
  );
}

// Guarda o texto digitado ("1." ou "-") e só repassa quando é um número, para não brigar com a digitação
function NumInput({ value, onChange, min }: { value: number; onChange: (n: number) => void; min?: number }) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    if (Number(text.replace(',', '.')) !== value) setText(String(value));
    // text fica de fora de propósito: só reage a mudança externa do valor
  }, [value]);
  return (
    <input
      type="text"
      inputMode="decimal"
      value={text}
      onChange={e => {
        setText(e.target.value);
        const n = Number(e.target.value.replace(',', '.'));
        if (e.target.value.trim() !== '' && Number.isFinite(n) && (min === undefined || n >= min)) onChange(n);
      }}
    />
  );
}

function NumField({ label, value, onChange, min }: { label: string; value: number; onChange: (n: number) => void; min?: number }) {
  return (
    <Field label={label}>
      <NumInput value={value} onChange={onChange} min={min} />
    </Field>
  );
}

function ListText({ label, value, onChange }: { label: string; value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join(', '));
  return (
    <Field label={label} wide>
      <input
        value={text}
        placeholder="separe por vírgula"
        onChange={e => {
          setText(e.target.value);
          onChange(e.target.value.split(',').map(s => s.trim()).filter(Boolean));
        }}
      />
    </Field>
  );
}

function SkillChecks({ value, onChange }: { value: Skill5e[]; onChange: (v: Skill5e[]) => void }) {
  return (
    <div className={styles.checks}>
      {SKILL_LIST.map(s => (
        <label key={s.id}>
          <input
            type="checkbox"
            checked={value.includes(s.id)}
            onChange={e => onChange(e.target.checked ? [...value, s.id] : value.filter(x => x !== s.id))}
          />
          {s.label}
        </label>
      ))}
    </div>
  );
}

function AbilityBonuses({ value, onChange }: {
  value: Partial<Record<Ability5e, number>>; onChange: (v: Partial<Record<Ability5e, number>>) => void;
}) {
  return (
    <div className={styles.grid}>
      {ABILITIES.map(a => (
        <NumField
          key={a}
          label={ABILITY_LABELS[a]}
          value={value[a] ?? 0}
          onChange={n => {
            const next = { ...value };
            if (n === 0) delete next[a]; else next[a] = n;
            onChange(next);
          }}
        />
      ))}
    </div>
  );
}

function FormActions({ canSave, onSave, onCancel, onDelete }: {
  canSave: boolean; onSave: () => void; onCancel: () => void; onDelete?: () => void;
}) {
  return (
    <div className={styles.formActions}>
      <button type="button" className={styles.primary} disabled={!canSave} onClick={onSave}>Salvar</button>
      <button type="button" className={styles.ghost} onClick={onCancel}>Cancelar</button>
      {onDelete && <button type="button" className={styles.danger} onClick={onDelete}>Excluir</button>}
    </div>
  );
}

// Habilidades de subclasse (com nível) e traços de raça (sem nível)
function EntryList<T extends { id: string; name: string; description: string }>({ items, onChange, withLevel, makeNew, addLabel }: {
  items: T[]; onChange: (items: T[]) => void; withLevel?: boolean; makeNew: () => T; addLabel: string;
}) {
  const patch = (i: number, p: Partial<T>) => onChange(items.map((it, k) => k === i ? { ...it, ...p } : it));
  return (
    <div className={styles.itemList}>
      {items.map((it, i) => (
        <div key={it.id} className={`${styles.itemBox} ${withLevel ? '' : styles.itemBoxNoLevel}`}>
          {withLevel && (
            <Field label="Nível">
              <NumInput value={(it as unknown as AbilityDraft).level} min={1}
                onChange={n => patch(i, { level: Math.min(20, Math.max(1, Math.round(n))) } as unknown as Partial<T>)} />
            </Field>
          )}
          <Field label="Nome">
            <input value={it.name} maxLength={MAX_NAME_LEN} onChange={e => patch(i, { name: e.target.value } as Partial<T>)} />
          </Field>
          <button type="button" className={styles.danger} onClick={() => onChange(items.filter((_, k) => k !== i))}
            aria-label={`Remover ${it.name || 'item'}`}>✕</button>
          <textarea
            rows={3}
            placeholder="Descrição"
            maxLength={MAX_TEXT_LEN}
            value={it.description}
            onChange={e => patch(i, { description: e.target.value } as Partial<T>)}
          />
        </div>
      ))}
      <div><button type="button" className={styles.ghost} onClick={() => onChange([...items, makeNew()])}>{addLabel}</button></div>
    </div>
  );
}

// ── Subclasses ────────────────────────────────────────────────────────────────

export function SubclassForm({ lib, content, id, onSave, onCancel }: FormProps) {
  const existing = lib.subclasses.find(s => s.id === id);
  const [draft, setDraft] = useState<SubclassDraft>(() => existing
    ? subclassToDraft(lib, existing)
    : { id: newCustomId(), classId: '', name: '', description: '', abilities: [] });
  const set = (p: Partial<SubclassDraft>) => setDraft(d => ({ ...d, ...p }));
  return (
    <div className={styles.form}>
      <h3 className={styles.formTitle}>{existing ? 'Editar subclasse' : 'Nova subclasse'}</h3>
      <fieldset className={styles.group}>
        <legend>Subclasse</legend>
        <div className={styles.grid}>
          <Field label="Classe-mãe">
            <select value={draft.classId} onChange={e => set({ classId: e.target.value })}>
              <option value="">Escolha…</option>
              {(content?.classes ?? []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <TextField label="Nome" value={draft.name} onChange={name => set({ name })} />
          <AreaField label="Descrição" value={draft.description} onChange={description => set({ description })} />
        </div>
      </fieldset>
      <fieldset className={styles.group}>
        <legend>Habilidades por nível</legend>
        <EntryList<AbilityDraft>
          items={draft.abilities}
          withLevel
          addLabel="+ Habilidade"
          makeNew={() => ({ id: newCustomId(), level: 3, name: '', description: '' })}
          onChange={abilities => set({ abilities })}
        />
      </fieldset>
      <FormActions
        canSave={draft.name.trim() !== '' && draft.classId !== ''}
        onSave={() => onSave(l => saveSubclass(l, draft))}
        onCancel={onCancel}
      />
    </div>
  );
}

// ── Raças e sub-raças ─────────────────────────────────────────────────────────

const SIZES = ['Miúdo', 'Pequeno', 'Médio', 'Grande', 'Enorme'];

const newTrait = (): TraitDraft => ({ id: newCustomId(), name: '', description: '' });

export function RaceForm({ lib, id, onSave, onCancel }: FormProps) {
  const existing = lib.races.find(r => r.id === id);
  const [draft, setDraft] = useState<RaceDraft>(() => existing
    ? raceToDraft(lib, existing)
    : {
      id: newCustomId(), name: '', description: '', size: 'Médio', speed: 30,
      abilityBonuses: {}, languages: ['Comum'], skillProfs: [], weaponProf: [], traits: [],
    });
  const set = (p: Partial<RaceDraft>) => setDraft(d => ({ ...d, ...p }));
  return (
    <div className={styles.form}>
      <h3 className={styles.formTitle}>{existing ? 'Editar raça' : 'Nova raça'}</h3>
      <fieldset className={styles.group}>
        <legend>Raça</legend>
        <div className={styles.grid}>
          <TextField label="Nome" value={draft.name} onChange={name => set({ name })} />
          <Field label="Tamanho">
            <select value={draft.size} onChange={e => set({ size: e.target.value })}>
              {!SIZES.includes(draft.size) && <option value={draft.size}>{draft.size}</option>}
              {SIZES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <NumField label="Deslocamento (pés)" value={draft.speed} min={0} onChange={speed => set({ speed })} />
          <ListText label="Idiomas" value={draft.languages} onChange={languages => set({ languages })} />
          <AreaField label="Descrição" value={draft.description} onChange={description => set({ description })} />
        </div>
      </fieldset>
      <fieldset className={styles.group}>
        <legend>Bônus de atributo</legend>
        <AbilityBonuses value={draft.abilityBonuses} onChange={abilityBonuses => set({ abilityBonuses })} />
      </fieldset>
      <fieldset className={styles.group}>
        <legend>Perícias da raça</legend>
        <SkillChecks value={draft.skillProfs} onChange={skillProfs => set({ skillProfs })} />
      </fieldset>
      <fieldset className={styles.group}>
        <legend>Traços</legend>
        <EntryList<TraitDraft> items={draft.traits} addLabel="+ Traço" makeNew={newTrait} onChange={traits => set({ traits })} />
      </fieldset>
      <FormActions canSave={draft.name.trim() !== ''} onSave={() => onSave(l => saveRace(l, draft))} onCancel={onCancel} />
    </div>
  );
}

export function SubraceForm({ lib, content, id, onSave, onCancel }: FormProps) {
  const existing = lib.subraces.find(s => s.id === id);
  const [draft, setDraft] = useState<SubraceDraft>(() => existing
    ? subraceToDraft(lib, existing)
    : { id: newCustomId(), raceId: '', name: '', description: '', abilityBonuses: {}, traits: [] });
  const set = (p: Partial<SubraceDraft>) => setDraft(d => ({ ...d, ...p }));
  return (
    <div className={styles.form}>
      <h3 className={styles.formTitle}>{existing ? 'Editar sub-raça' : 'Nova sub-raça'}</h3>
      <fieldset className={styles.group}>
        <legend>Sub-raça</legend>
        <div className={styles.grid}>
          <Field label="Raça-mãe">
            <select value={draft.raceId} onChange={e => set({ raceId: e.target.value })}>
              <option value="">Escolha…</option>
              {(content?.races ?? []).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </Field>
          <TextField label="Nome" value={draft.name} onChange={name => set({ name })} />
          <AreaField label="Descrição" value={draft.description} onChange={description => set({ description })} />
        </div>
      </fieldset>
      <fieldset className={styles.group}>
        <legend>Bônus de atributo</legend>
        <AbilityBonuses value={draft.abilityBonuses} onChange={abilityBonuses => set({ abilityBonuses })} />
      </fieldset>
      <fieldset className={styles.group}>
        <legend>Traços</legend>
        <EntryList<TraitDraft> items={draft.traits} addLabel="+ Traço" makeNew={newTrait} onChange={traits => set({ traits })} />
      </fieldset>
      <FormActions
        canSave={draft.name.trim() !== '' && draft.raceId !== ''}
        onSave={() => onSave(l => saveSubrace(l, draft))}
        onCancel={onCancel}
      />
    </div>
  );
}

// ── Antecedentes ──────────────────────────────────────────────────────────────

export function BackgroundForm({ lib, id, onSave, onCancel }: FormProps) {
  const existing = lib.backgrounds.find(b => b.id === id);
  const [draft, setDraft] = useState<ContentBackground>(() => existing ?? {
    kind: 'custom', id: newCustomId(), name: '', description: '', skillProfs: [], toolProfs: [],
    languages: 0, featureName: '', featureDescription: '',
  });
  const [creationJson, setCreationJson] = useState(() => draft.creation ? JSON.stringify(draft.creation, null, 2) : '');
  const parsedCreation: unknown = (() => { try { return creationJson.trim() ? JSON.parse(creationJson) : undefined; } catch { return null; } })();
  const creationOk = parsedCreation === undefined || validBackgroundCreation(parsedCreation);
  const set = (p: Partial<ContentBackground>) => setDraft(d => ({ ...d, ...p }));
  return (
    <div className={styles.form}>
      <h3 className={styles.formTitle}>{existing ? 'Editar antecedente' : 'Novo antecedente'}</h3>
      <fieldset className={styles.group}>
        <legend>Antecedente</legend>
        <div className={styles.grid}>
          <TextField label="Nome" value={draft.name} onChange={name => set({ name })} />
          <NumField label="Idiomas à escolha" value={draft.languages} min={0} onChange={languages => set({ languages: Math.round(languages) })} />
          <ListText label="Ferramentas" value={draft.toolProfs} onChange={toolProfs => set({ toolProfs })} />
          <AreaField label="Descrição" value={draft.description} onChange={description => set({ description })} />
        </div>
      </fieldset>
      <fieldset className={styles.group}>
        <legend>Perícias</legend>
        <SkillChecks value={draft.skillProfs} onChange={skillProfs => set({ skillProfs })} />
      </fieldset>
      <fieldset className={styles.group}>
        <legend>Característica</legend>
        <div className={styles.grid}>
          <TextField label="Nome da característica" value={draft.featureName} onChange={featureName => set({ featureName })} wide />
          <AreaField label="Descrição da característica" value={draft.featureDescription} onChange={featureDescription => set({ featureDescription })} />
        </div>
      </fieldset>
      <fieldset className={styles.group}>
        <legend>Criação pelo guia (opcional)</legend>
        <p>Sem estes dados, o antecedente fica só como referência no guia. Informe edição, equipamento inicial e ouro; escolhas de perícias e ferramentas são opcionais. O guia valida as regras de 2014.</p>
        <AreaField label="Dados de criação (JSON)" value={creationJson} onChange={setCreationJson} />
        {!creationOk && <p className={styles.error} role="alert">JSON de criação inválido. Confira edição, equipamento e escolhas.</p>}
      </fieldset>
      <FormActions
        canSave={draft.name.trim() !== '' && creationOk}
        onSave={() => onSave(l => saveSimple(l, 'backgrounds', { ...draft, name: draft.name.trim(), creation: parsedCreation as ContentBackground['creation'] }))}
        onCancel={onCancel}
      />
    </div>
  );
}

// ── Talentos ──────────────────────────────────────────────────────────────────

export function FeatForm({ lib, id, onSave, onCancel }: FormProps) {
  const existing = lib.feats.find(f => f.id === id);
  const [draft, setDraft] = useState<ContentFeat>(() => existing ?? {
    kind: 'custom', id: newCustomId(), name: '', prerequisite: '', description: '',
  });
  const set = (p: Partial<ContentFeat>) => setDraft(d => ({ ...d, ...p }));
  return (
    <div className={styles.form}>
      <h3 className={styles.formTitle}>{existing ? 'Editar talento' : 'Novo talento'}</h3>
      <fieldset className={styles.group}>
        <legend>Talento</legend>
        <div className={styles.grid}>
          <TextField label="Nome" value={draft.name} onChange={name => set({ name })} />
          <TextField label="Pré-requisito" value={draft.prerequisite} onChange={prerequisite => set({ prerequisite })} placeholder="ex. Força 13" />
          <AreaField label="Descrição" value={draft.description} onChange={description => set({ description })} rows={6} />
        </div>
      </fieldset>
      <FormActions
        canSave={draft.name.trim() !== ''}
        onSave={() => onSave(l => saveSimple(l, 'feats', { ...draft, name: draft.name.trim() }))}
        onCancel={onCancel}
      />
    </div>
  );
}

// ── Itens ─────────────────────────────────────────────────────────────────────

export const ITEM_CATEGORY_LABELS: Record<ItemCategory, string> = {
  weapon: 'Arma', armor: 'Armadura', gear: 'Equipamento', tool: 'Ferramenta', mount: 'Montaria e veículo', magic: 'Item mágico',
};

const WEAPON_PROPERTIES: { id: string; label: string }[] = [
  { id: 'finesse', label: 'Acuidade' }, { id: 'versatile', label: 'Versátil' }, { id: 'thrown', label: 'Arremesso' },
  { id: 'two-handed', label: 'Duas mãos' }, { id: 'light', label: 'Leve' }, { id: 'heavy', label: 'Pesada' },
  { id: 'reach', label: 'Alcance' }, { id: 'loading', label: 'Recarga' }, { id: 'ammunition', label: 'Munição' },
  { id: 'special', label: 'Especial' }, { id: 'monk', label: 'Arma de monge' },
];

type WeaponData = NonNullable<ContentItem['weapon']>;
type ArmorData = NonNullable<ContentItem['armor']>;
type MagicData = NonNullable<ContentItem['magic']>;

const blankWeapon = (): WeaponData => ({
  group: 'simple', range: 'melee', damage: '1d6', damageType: 'cortante', versatileDamage: null,
  rangeNormal: null, rangeLong: null, properties: [],
});
const blankArmor = (): ArmorData => ({
  group: 'light', baseAc: 11, dexBonus: true, maxDex: null, strMin: 0, stealthDisadvantage: false,
});
const blankMagic = (): MagicData => ({ rarity: 'incomum', attunement: false, type: '' });

export function ItemForm({ lib, id, onSave, onCancel }: FormProps) {
  const existing = lib.items.find(i => i.id === id);
  const [base, setBase] = useState<ContentItem>(() => existing ?? {
    kind: 'custom', id: newCustomId(), name: '', category: 'gear', subcategory: '', weightKg: 0, cost: null, description: '',
  });
  const [weapon, setWeapon] = useState<WeaponData>(existing?.weapon ?? blankWeapon());
  const [armor, setArmor] = useState<ArmorData>(existing?.armor ?? blankArmor());
  const [magic, setMagic] = useState<MagicData>(existing?.magic ?? blankMagic());
  const [isMagic, setIsMagic] = useState(Boolean(existing?.magic) || existing?.category === 'magic');
  const [cost, setCost] = useState<{ qty: number; unit: 'pc' | 'pp' | 'pe' | 'po' | 'pl' }>(existing?.cost ?? { qty: 0, unit: 'po' });
  const set = (p: Partial<ContentItem>) => setBase(d => ({ ...d, ...p }));
  const magicOn = isMagic || base.category === 'magic';

  function build(): ContentItem {
    const item: ContentItem = {
      kind: 'custom', id: base.id, name: base.name.trim(), category: base.category, subcategory: base.subcategory,
      weightKg: base.weightKg, cost: cost.qty > 0 ? cost : null, description: base.description,
    };
    if (base.category === 'weapon') {
      item.weapon = { ...weapon, versatileDamage: weapon.versatileDamage?.trim() ? weapon.versatileDamage : null };
    }
    if (base.category === 'armor') item.armor = armor;
    if (magicOn) item.magic = magic;
    return item;
  }

  return (
    <div className={styles.form}>
      <h3 className={styles.formTitle}>{existing ? 'Editar item' : 'Novo item'}</h3>
      <fieldset className={styles.group}>
        <legend>Item</legend>
        <div className={styles.grid}>
          <TextField label="Nome" value={base.name} onChange={name => set({ name })} />
          <Field label="Categoria">
            <select value={base.category} onChange={e => set({ category: e.target.value as ItemCategory })}>
              {(Object.keys(ITEM_CATEGORY_LABELS) as ItemCategory[]).map(c => <option key={c} value={c}>{ITEM_CATEGORY_LABELS[c]}</option>)}
            </select>
          </Field>
          <TextField label="Subcategoria" value={base.subcategory} onChange={subcategory => set({ subcategory })} placeholder="ex. Espada, Poção" />
          <NumField label="Peso (kg)" value={base.weightKg} min={0} onChange={weightKg => set({ weightKg })} />
          <NumField label="Preço" value={cost.qty} min={0} onChange={qty => setCost(c => ({ ...c, qty }))} />
          <Field label="Moeda">
            <select value={cost.unit} onChange={e => setCost(c => ({ ...c, unit: e.target.value as typeof c.unit }))}>
              <option value="pc">Cobre (pc)</option><option value="pp">Prata (pp)</option><option value="pe">Electro (pe)</option>
              <option value="po">Ouro (po)</option><option value="pl">Platina (pl)</option>
            </select>
          </Field>
          <AreaField label="Descrição" value={base.description} onChange={description => set({ description })} />
        </div>
      </fieldset>

      {base.category === 'weapon' && (
        <fieldset className={styles.group}>
          <legend>Arma</legend>
          <div className={styles.grid}>
            <Field label="Grupo">
              <select value={weapon.group} onChange={e => setWeapon(w => ({ ...w, group: e.target.value as WeaponData['group'] }))}>
                <option value="simple">Simples</option><option value="martial">Marcial</option>
              </select>
            </Field>
            <Field label="Tipo">
              <select value={weapon.range} onChange={e => setWeapon(w => ({ ...w, range: e.target.value as WeaponData['range'] }))}>
                <option value="melee">Corpo a corpo</option><option value="ranged">À distância</option>
              </select>
            </Field>
            <TextField label="Dano" value={weapon.damage} onChange={damage => setWeapon(w => ({ ...w, damage }))} placeholder="1d8" />
            <TextField label="Tipo de dano" value={weapon.damageType} onChange={damageType => setWeapon(w => ({ ...w, damageType }))} />
            <TextField label="Dano versátil" value={weapon.versatileDamage ?? ''} onChange={versatileDamage => setWeapon(w => ({ ...w, versatileDamage }))} placeholder="1d10" />
            <NumField label="Alcance normal (pés)" value={weapon.rangeNormal ?? 0} min={0}
              onChange={n => setWeapon(w => ({ ...w, rangeNormal: n > 0 ? n : null }))} />
            <NumField label="Alcance longo (pés)" value={weapon.rangeLong ?? 0} min={0}
              onChange={n => setWeapon(w => ({ ...w, rangeLong: n > 0 ? n : null }))} />
          </div>
          <div className={styles.checks} style={{ marginTop: '0.65rem' }}>
            {WEAPON_PROPERTIES.map(p => (
              <label key={p.id}>
                <input
                  type="checkbox"
                  checked={weapon.properties.includes(p.id)}
                  onChange={e => setWeapon(w => ({
                    ...w,
                    properties: e.target.checked ? [...w.properties, p.id] : w.properties.filter(x => x !== p.id),
                  }))}
                />
                {p.label}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {base.category === 'armor' && (
        <fieldset className={styles.group}>
          <legend>Armadura</legend>
          <div className={styles.grid}>
            <Field label="Tipo">
              <select value={armor.group} onChange={e => setArmor(a => ({ ...a, group: e.target.value as ArmorData['group'] }))}>
                <option value="light">Leve</option><option value="medium">Média</option>
                <option value="heavy">Pesada</option><option value="shield">Escudo</option>
              </select>
            </Field>
            <NumField label="CA base (bônus, no escudo)" value={armor.baseAc} min={0} onChange={baseAc => setArmor(a => ({ ...a, baseAc }))} />
            <NumField label="Máx. de Destreza (0 = sem limite)" value={armor.maxDex ?? 0} min={0}
              onChange={n => setArmor(a => ({ ...a, maxDex: n > 0 ? n : null }))} />
            <NumField label="Força mínima" value={armor.strMin} min={0} onChange={strMin => setArmor(a => ({ ...a, strMin }))} />
          </div>
          <div className={styles.checks} style={{ marginTop: '0.65rem' }}>
            <label><input type="checkbox" checked={armor.dexBonus} onChange={e => setArmor(a => ({ ...a, dexBonus: e.target.checked }))} /> Soma Destreza</label>
            <label><input type="checkbox" checked={armor.stealthDisadvantage} onChange={e => setArmor(a => ({ ...a, stealthDisadvantage: e.target.checked }))} /> Desvantagem em Furtividade</label>
          </div>
        </fieldset>
      )}

      <fieldset className={styles.group}>
        <legend>Item mágico</legend>
        <div className={styles.checks}>
          <label>
            <input type="checkbox" checked={magicOn} disabled={base.category === 'magic'} onChange={e => setIsMagic(e.target.checked)} />
            É um item mágico
          </label>
        </div>
        {magicOn && (
          <div className={styles.grid} style={{ marginTop: '0.65rem' }}>
            <TextField label="Raridade" value={magic.rarity} onChange={rarity => setMagic(m => ({ ...m, rarity }))} placeholder="incomum, raro…" />
            <TextField label="Tipo" value={magic.type} onChange={type => setMagic(m => ({ ...m, type }))} placeholder="arma, anel, poção…" />
            <div className={styles.checks}>
              <label><input type="checkbox" checked={magic.attunement} onChange={e => setMagic(m => ({ ...m, attunement: e.target.checked }))} /> Requer sintonização</label>
            </div>
          </div>
        )}
      </fieldset>

      <FormActions canSave={base.name.trim() !== ''} onSave={() => onSave(l => saveSimple(l, 'items', build()))} onCancel={onCancel} />
    </div>
  );
}

// ── Magias ────────────────────────────────────────────────────────────────────

export function SpellForm({ lib, id, onSave, onCancel, onDelete }: FormProps & { onDelete: (id: string) => void }) {
  const existing = lib.spells.find(s => s.id === id);
  const [spell, setSpell] = useState<Spell>(() => existing ?? { ...createBlankSpell(), id: newCustomId(), name: '' });
  return (
    <div className={styles.form}>
      <h3 className={styles.formTitle}>{existing ? 'Editar magia' : 'Nova magia'}</h3>
      <SpellEditor
        spell={spell}
        onChange={patch => setSpell(s => ({ ...s, ...patch }))}
        onDelete={() => (existing ? onDelete(existing.id) : onCancel())}
      />
      <FormActions
        canSave={spell.name.trim() !== ''}
        onSave={() => onSave(l => saveSimple(l, 'spells', { ...spell, name: spell.name.trim(), kind: 'custom' } as Spell))}
        onCancel={onCancel}
      />
    </div>
  );
}
