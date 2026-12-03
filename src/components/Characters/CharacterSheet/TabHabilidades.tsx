import { useState } from 'react';
import {
  FEATURE_SOURCES, type ClassResource, type Feature, type FeatureSource,
} from '../../../types/character';
import {
  getBackground, getFeat, getFeature, getTrait, type Content, type ContentFeature,
} from '../../../rules/content';
import { OverrideField } from './OverrideField';
import { Picker } from './Picker';
import { optionItem } from './pickerItems';
import { clamp, limitAttrs, type TabProps } from './sheetShared';
import styles from './CharacterSheet.module.css';
import own from './TabHabilidades.module.css';

const RECHARGE_LABELS = { short: 'Descanso Curto', long: 'Descanso Longo', dawn: 'Amanhecer', other: 'Outro' };

// Habilidade automática vinda da biblioteca própria do mestre → selo "Próprio"
function isCustomAuto(content: Content | null, autoId: string): boolean {
  if (!content) return false;
  const [kind, ...rest] = autoId.split(':');
  const id = rest.join(':');
  const entry = kind === 'class' ? getFeature(content, id)
    : kind === 'trait' ? getTrait(content, id)
      : kind === 'background' ? getBackground(content, id)
        : kind === 'feat' ? getFeat(content, id) : undefined;
  return entry?.kind === 'custom';
}

function classFeatureOf(content: Content | null, f: Feature): ContentFeature | undefined {
  if (!content || !f.autoId?.startsWith('class:')) return undefined;
  return getFeature(content, f.autoId.slice('class:'.length));
}

export function TabHabilidades({ char, update, updateBuild, bounds, content }: TabProps) {
  const [optionsFor, setOptionsFor] = useState<ContentFeature | null>(null);
  const autoFeatures = char.features.filter(f => f.autoId !== undefined);
  const manualFeatures = char.features.filter(f => f.autoId === undefined);
  const autoResources = char.classResources.filter(r => r.autoId !== undefined);
  const manualResources = char.classResources.filter(r => r.autoId === undefined);
  const build = char.build;

  function addResource() {
    const r: ClassResource = {
      id: Date.now().toString(36),
      name: 'Novo Recurso', current: 1, max: 1, rechargeOn: 'long', description: '',
    };
    update({ classResources: [...char.classResources, r] });
  }

  function updateRes(id: string, patch: Partial<ClassResource>) {
    update({ classResources: char.classResources.map(r => r.id === id ? { ...r, ...patch } : r) });
  }

  function removeRes(id: string) {
    update({ classResources: char.classResources.filter(r => r.id !== id) });
  }

  function addFeature() {
    const f: Feature = {
      id: Date.now().toString(36), name: 'Nova característica', source: 'Classe', description: '',
    };
    update({ features: [...char.features, f] });
  }

  function updateFeature(id: string, patch: Partial<Feature>) {
    update({ features: char.features.map(f => f.id === id ? { ...f, ...patch } : f) });
  }

  function removeFeature(id: string) {
    update({ features: char.features.filter(f => f.id !== id) });
  }

  function chosenFor(featureId: string): string[] {
    const raw = build?.featureChoices[featureId];
    return Array.isArray(raw) ? raw : [];
  }

  return (
    <div className={styles.tabBody}>
      <div className={styles.sectionHeader}>
        <h4 className={styles.sectionTitle}>Características e Talentos</h4>
        <button className={styles.addBtn} onClick={addFeature}>+ Adicionar</button>
      </div>
      {char.features.length === 0 && (
        <p className={styles.empty}>
          Nenhuma característica. Exemplos: Ataque Furtivo, Sentidos Élficos, Ator Habilidoso.
        </p>
      )}
      <div className={styles.resourceList}>
        {autoFeatures.map(f => {
          const source = classFeatureOf(content, f);
          const options = build && source?.options ? source.options : null;
          const chosen = source ? chosenFor(source.id) : [];
          return (
            <div key={f.id} className={`${styles.resourceCard} ${own.autoCard}`}>
              <span className={own.name}>{f.name}</span>
              <span className={own.origin}>{f.source}</span>
              {isCustomAuto(content, f.autoId!) && <span className={own.custom}>Próprio</span>}
              {options && source && (
                <button type="button" className={own.optionBtn} onClick={() => setOptionsFor(source)}>
                  {chosen.length > 0 ? 'Trocar escolha' : 'Escolher'} ({chosen.length}/{options.choose})
                </button>
              )}
              <details className={styles.descDetails}>
                <summary>Descrição</summary>
                <p className={own.description}>{f.description || 'Sem descrição.'}</p>
              </details>
            </div>
          );
        })}
        {manualFeatures.map(f => (
          <div key={f.id} className={styles.resourceCard}>
            <input className={styles.resourceName} value={f.name} aria-label="Nome da característica"
              onChange={e => updateFeature(f.id, { name: e.target.value })} />
            <select className={styles.resourceRecharge} value={f.source} aria-label="Origem"
              onChange={e => updateFeature(f.id, { source: e.target.value as FeatureSource })}>
              {FEATURE_SOURCES.map(src => <option key={src} value={src}>{src}</option>)}
            </select>
            <button className={styles.deleteBtn} aria-label={`Excluir ${f.name}`} onClick={() => removeFeature(f.id)}>✕</button>
            <details className={styles.descDetails}>
              <summary>Descrição</summary>
              <textarea className={styles.textarea} rows={4} value={f.description}
                onChange={e => updateFeature(f.id, { description: e.target.value })} />
            </details>
          </div>
        ))}
      </div>

      <div className={styles.sectionHeader}>
        <h4 className={styles.sectionTitle}>Recursos de Classe</h4>
        <button className={styles.addBtn} onClick={addResource}>+ Adicionar</button>
      </div>
      {char.classResources.length === 0 && (
        <p className={styles.empty}>
          Nenhum recurso. Exemplos: Pontos de Ki, Inspiração Bárdica, Surto de Ação.
        </p>
      )}
      <div className={styles.resourceList}>
        {autoResources.map(r => (
          <div key={r.id} className={`${styles.resourceCard} ${own.autoCard}`}>
            <span className={own.name}>{r.name}</span>
            <div className={styles.resourceControls}>
              <button className={`${styles.hpBtn} ${own.stepBtn}`} aria-label={`Gastar ${r.name}`}
                onClick={() => updateRes(r.id, { current: Math.max(0, r.current - 1) })}>−</button>
              <span className={styles.resourceVal}>{r.current}</span>
              <span className={styles.slotSep}>/</span>
              <OverrideField k={`resource:${r.autoId}`} label={`Máximo de ${r.name}`} bounds={bounds.resource}
                className={own.maxField} />
              <button className={`${styles.hpBtn} ${own.stepBtn}`} aria-label={`Recuperar ${r.name}`}
                onClick={() => updateRes(r.id, { current: Math.min(r.max, r.current + 1) })}>+</button>
            </div>
            <span className={own.origin}>{RECHARGE_LABELS[r.rechargeOn]}</span>
            <details className={styles.descDetails}>
              <summary>Descrição</summary>
              <p className={own.description}>{r.description || 'Sem descrição.'}</p>
            </details>
          </div>
        ))}
        {manualResources.map(r => (
          <div key={r.id} className={styles.resourceCard}>
            <input className={styles.resourceName} value={r.name} aria-label="Nome do recurso"
              onChange={e => updateRes(r.id, { name: e.target.value })} />
            <div className={styles.resourceControls}>
              <button className={styles.hpBtn} onClick={() => updateRes(r.id, { current: Math.max(0, r.current - 1) })}>−</button>
              <span className={styles.resourceVal}>{r.current}</span>
              <span className={styles.slotSep}>/</span>
              <input className={styles.resourceMax} type="number" {...limitAttrs(bounds.resource)}
                value={r.max} aria-label={`Máximo de ${r.name}`}
                onChange={e => updateRes(r.id, { max: clamp(e.target.value, bounds.resource, 0) })} />
              <button className={styles.hpBtn} onClick={() => updateRes(r.id, { current: Math.min(r.max, r.current + 1) })}>+</button>
            </div>
            <select className={styles.resourceRecharge} value={r.rechargeOn} aria-label="Recarga"
              onChange={e => updateRes(r.id, { rechargeOn: e.target.value as ClassResource['rechargeOn'] })}>
              {Object.entries(RECHARGE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <button className={styles.deleteBtn} aria-label={`Excluir ${r.name}`} onClick={() => removeRes(r.id)}>✕</button>
            <details className={styles.descDetails}>
              <summary>Descrição</summary>
              <textarea className={styles.textarea} rows={3} value={r.description}
                onChange={e => updateRes(r.id, { description: e.target.value })} />
            </details>
          </div>
        ))}
      </div>

      {optionsFor?.options && build && (
        <Picker title={optionsFor.name} items={optionsFor.options.items.map(optionItem)}
          selected={chosenFor(optionsFor.id)} max={optionsFor.options.choose} noneLabel="Tirar a escolha"
          onConfirm={ids => updateBuild({ featureChoices: { ...build.featureChoices, [optionsFor.id]: ids } })}
          onClose={() => setOptionsFor(null)} />
      )}
    </div>
  );
}
