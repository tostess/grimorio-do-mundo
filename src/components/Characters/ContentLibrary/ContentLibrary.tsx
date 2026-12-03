import { importLibrary, MAX_LIBRARY_IMPORT_BYTES } from '../../../rules/libraryImport';
import { useState } from 'react';
import { SpellName } from '../SpellCard/RitualMark';
import { useWorldStore } from '../../../store/worldContext';
import { useContent, useCustomLibrary } from '../../../rules/useContent';
import { removeEntry, type RemovableKind } from '../../../rules/libraryOps';
import { updateCustomLibrary } from '../../../utils/customContentStore';
import { InvalidLibraryError } from '../../../session/contentLibrary';
import { SKILL_LIST } from '../../../types/character';
import type { Content, ContentData } from '../../../rules/content';
import {
  BackgroundForm, FeatForm, ITEM_CATEGORY_LABELS, ItemForm, RaceForm, SpellForm, SubclassForm, SubraceForm,
  type LibraryChange,
} from './ContentForms';
import styles from './ContentLibrary.module.css';

const TABS: { kind: RemovableKind; label: string; singular: string }[] = [
  { kind: 'subclasses', label: 'Subclasses', singular: 'subclasse' },
  { kind: 'races', label: 'Raças', singular: 'raça' },
  { kind: 'subraces', label: 'Sub-raças', singular: 'sub-raça' },
  { kind: 'backgrounds', label: 'Antecedentes', singular: 'antecedente' },
  { kind: 'feats', label: 'Talentos', singular: 'talento' },
  { kind: 'items', label: 'Itens', singular: 'item' },
  { kind: 'spells', label: 'Magias', singular: 'magia' },
];

interface Row { id: string; name: string; sub: string; ritual?: boolean }

function rowsFor(kind: RemovableKind, lib: ContentData, content: Content | null): Row[] {
  const skillLabel = (id: string) => SKILL_LIST.find(s => s.id === id)?.label ?? id;
  switch (kind) {
    case 'subclasses':
      return lib.subclasses.map(s => ({
        id: s.id, name: s.name,
        sub: content?.classes.find(c => c.id === s.classId)?.name ?? 'classe desconhecida',
      }));
    case 'races':
      return lib.races.map(r => ({ id: r.id, name: r.name, sub: `${r.size} · ${r.speed} pés` }));
    case 'subraces':
      return lib.subraces.map(s => ({
        id: s.id, name: s.name,
        sub: content?.races.find(r => r.id === s.raceId)?.name ?? 'raça desconhecida',
      }));
    case 'backgrounds':
      return lib.backgrounds.map(b => ({ id: b.id, name: b.name, sub: b.skillProfs.map(skillLabel).join(', ') || 'sem perícias' }));
    case 'feats':
      return lib.feats.map(f => ({ id: f.id, name: f.name, sub: f.prerequisite || 'sem pré-requisito' }));
    case 'items':
      return lib.items.map(i => ({
        id: i.id, name: i.name,
        sub: [ITEM_CATEGORY_LABELS[i.category], i.subcategory].filter(Boolean).join(' · '),
      }));
    case 'spells':
      return lib.spells.map(s => ({
        id: s.id, name: s.name, ritual: s.ritual,
        sub: `${s.level === 0 ? 'Truque' : `${s.level}º círculo`} · ${s.school}`,
      }));
  }
}

const DELETE_NOTES: Partial<Record<RemovableKind, string>> = {
  subclasses: ' As habilidades dela também saem.',
  races: ' As sub-raças e os traços dela também saem.',
  subraces: ' Os traços dela também saem.',
};

interface Editing { kind: RemovableKind; id: string | null }

export function ContentLibrary() {
  const { activeWorldId } = useWorldStore();
  const lib = useCustomLibrary(activeWorldId);
  const content = useContent();
  const [tab, setTab] = useState<RemovableKind>('subclasses');
  const [editing, setEditing] = useState<Editing | null>(null);
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);

  if (!activeWorldId) return <p className={styles.empty}>Abra uma campanha para usar a biblioteca.</p>;
  if (!lib) return <p className={styles.empty}>Carregando biblioteca…</p>;

  async function apply(change: LibraryChange): Promise<boolean> {
    if (!activeWorldId) return false;
    try {
      await updateCustomLibrary(activeWorldId, change);
      setError('');
      return true;
    } catch (err) {
      console.error(err);
      setError(err instanceof InvalidLibraryError
        ? 'Não foi possível gravar: dados grandes demais ou inválidos.'
        : 'Não foi possível gravar a biblioteca. Tente de novo.');
      return false;
    }
  }

  async function handleImport(file: File) {
    setImporting(true);
    try {
      if (file.size > MAX_LIBRARY_IMPORT_BYTES) throw new Error('Arquivo grande demais (máximo 3 MB).');
      const raw: unknown = JSON.parse(await file.text());
      // Revalida na fila contra a versão mais recente, sem sobrescrever IDs existentes.
      if (activeWorldId) await updateCustomLibrary(activeWorldId, prev => importLibrary(prev, raw));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível importar a biblioteca.');
    } finally { setImporting(false); }
  }

  async function handleSave(change: LibraryChange) {
    if (await apply(change)) setEditing(null);
  }

  async function handleDelete(kind: RemovableKind, id: string) {
    const tabInfo = TABS.find(t => t.kind === kind);
    const name = rowsFor(kind, lib!, content).find(r => r.id === id)?.name ?? '';
    if (!window.confirm(`Excluir ${tabInfo?.singular ?? 'item'} "${name}"?${DELETE_NOTES[kind] ?? ''} Fichas que já usam esse conteúdo deixam de recebê-lo.`)) return;
    if (await apply(l => removeEntry(l, kind, id))) setEditing(null);
  }

  if (editing && lib) {
    const common = { lib, content, id: editing.id, onSave: handleSave, onCancel: () => { setError(''); setEditing(null); } };
    const form = (() => {
      switch (editing.kind) {
        case 'subclasses': return <SubclassForm {...common} />;
        case 'races': return <RaceForm {...common} />;
        case 'subraces': return <SubraceForm {...common} />;
        case 'backgrounds': return <BackgroundForm {...common} />;
        case 'feats': return <FeatForm {...common} />;
        case 'items': return <ItemForm {...common} />;
        case 'spells': return <SpellForm {...common} onDelete={id => handleDelete('spells', id)} />;
      }
    })();
    return (
      <div className={styles.root}>
        {form}
        {error && <p className={styles.error} role="alert">{error}</p>}
      </div>
    );
  }

  const rows = rowsFor(tab, lib, content);

  return (
    <div className={styles.root}>
      <p className={styles.intro}>
        Conteúdo próprio desta campanha: aparece nas escolhas da ficha ao lado do SRD e vai para os jogadores
        conectados na sessão. O que vem do SRD não pode ser alterado aqui.
      </p>
      <div className={styles.tabs} role="tablist">
        {TABS.map(t => (
          <button
            key={t.kind}
            role="tab"
            aria-selected={tab === t.kind}
            className={`${styles.tab} ${tab === t.kind ? styles.tabActive : ''}`}
            onClick={() => setTab(t.kind)}
          >
            {t.label}<span className={styles.tabCount}>{lib[t.kind].length}</span>
          </button>
        ))}
      </div>

      <div className={styles.toolbar}>
        <label className={`${styles.ghost} ${styles.importFile}`}>
          {importing ? 'Importando…' : 'Importar JSON'}
          <input type="file" accept=".json,application/json" disabled={importing} aria-label="Importar JSON da Biblioteca"
            onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void handleImport(file); }} />
        </label>
        <span className={styles.count}>{rows.length} {rows.length === 1 ? 'item próprio' : 'itens próprios'}</span>
        <button className={styles.primary} onClick={() => { setError(''); setEditing({ kind: tab, id: null }); }}>+ Novo</button>
      </div>

      {error && <p className={styles.error} role="alert">{error}</p>}

      {rows.length === 0 && <p className={styles.empty}>Nada criado ainda. Use "+ Novo".</p>}
      <div className={styles.list}>
        {rows.map(row => (
          <div key={row.id} className={styles.row}>
            <div className={styles.rowMain}>
              <div className={styles.rowName}><SpellName name={row.name} ritual={row.ritual === true} /><span className={styles.badge}>Próprio</span></div>
              {row.sub && <div className={styles.rowSub}>{row.sub}</div>}
            </div>
            <div className={styles.rowActions}>
              <button className={styles.ghost} onClick={() => { setError(''); setEditing({ kind: tab, id: row.id }); }}>Editar</button>
              <button className={styles.danger} onClick={() => handleDelete(tab, row.id)}>Excluir</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
