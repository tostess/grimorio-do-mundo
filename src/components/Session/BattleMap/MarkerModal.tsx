import { useState } from 'react';
import { useSessionStore, computeBreadcrumb } from '../../../store/sessionContext';
import type { BattleMap, MapMarker } from '../../../types/map';
import { MARKER_ICONS, MARKER_COLORS, DEFAULT_MAP_CATEGORIES } from '../../../types/map';
import { addMapImageDB, readFileAsArrayBuffer, getImageDimensions } from '../../../utils/mapStorage';
import styles from './BattleMap.module.css';

// Editor de marcador (Fase 13) — informação + navegação hierárquica (mapa-pai/filho)
export function MarkerModal({
  map, marker, onClose,
}: {
  map: BattleMap;
  marker: MapMarker;
  onClose: () => void;
}) {
  const { session, updateBattleMap, createBattleMap } = useSessionStore();
  const [label, setLabel] = useState(marker.label);
  const [description, setDescription] = useState(marker.description);
  const [icon, setIcon] = useState(marker.icon);
  const [color, setColor] = useState(marker.color);
  const [visibility, setVisibility] = useState(marker.visibility);
  const [linkedMapId, setLinkedMapId] = useState(marker.linkedMapId);

  const [childName, setChildName] = useState('');
  const [childFile, setChildFile] = useState<File | null>(null);
  const [childCategory, setChildCategory] = useState<string>(
    DEFAULT_MAP_CATEGORIES[Math.min(DEFAULT_MAP_CATEGORIES.indexOf(map.category as typeof DEFAULT_MAP_CATEGORIES[number]) + 1, DEFAULT_MAP_CATEGORIES.length - 1)] ?? DEFAULT_MAP_CATEGORIES[1],
  );
  const [creatingChild, setCreatingChild] = useState(false);

  // Ancestrais do mapa atual (+ ele mesmo) não podem virar filho dele — evita ciclo na árvore
  const ancestorIds = new Set(computeBreadcrumb(session.battleMaps, map.id).map(b => b.id));
  const linkableMaps = session.battleMaps.filter(b => !ancestorIds.has(b.map.id));
  const allCategories = [...DEFAULT_MAP_CATEGORIES, ...session.mapCategories];

  function saveMarker(patch: Partial<MapMarker> = {}) {
    const updated: MapMarker = {
      ...marker, label: label.trim() || 'Marcador', description, icon, color, visibility, linkedMapId,
      ...patch,
    };
    const nextMarkers = map.markers.some(m => m.id === marker.id)
      ? map.markers.map(m => m.id === marker.id ? updated : m)
      : [...map.markers, updated];
    updateBattleMap(map.id, { markers: nextMarkers });
    return updated;
  }

  function handleSave() {
    saveMarker();
    onClose();
  }

  function handleDelete() {
    updateBattleMap(map.id, { markers: map.markers.filter(m => m.id !== marker.id) });
    onClose();
  }

  async function handleLinkExisting(targetId: string) {
    setLinkedMapId(targetId || null);
    if (targetId) {
      // Reflete o vínculo na árvore: o mapa vinculado passa a ter este mapa como pai
      updateBattleMap(targetId, { parentMapId: map.id });
    }
  }

  async function handleCreateChild() {
    if (creatingChild) return;
    const name = childName.trim() || 'Novo mapa';
    setCreatingChild(true);
    try {
      let imageRefId: string | null = null;
      let imageMime = '';
      let width = 30 * 70;
      let height = 20 * 70;
      if (childFile) {
        const buffer = await readFileAsArrayBuffer(childFile);
        const dims = await getImageDimensions(childFile);
        imageRefId = 'bimg_' + Date.now().toString(36);
        imageMime = childFile.type;
        width = dims.width;
        height = dims.height;
        await addMapImageDB(
          { id: imageRefId, name, mime: imageMime, width, height, createdAt: new Date().toISOString() },
          buffer,
        );
      }
      const childMap: BattleMap = {
        id: 'bmap_' + Date.now().toString(36),
        name,
        imageRefId,
        imageMime,
        width,
        height,
        gridType: map.gridType,
        cellSize: map.cellSize,
        feetPerCell: map.feetPerCell,
        fogEnabled: false,
        parentMapId: map.id,
        category: childCategory,
        markers: [],
      };
      createBattleMap(childMap);
      saveMarker({ linkedMapId: childMap.id });
      onClose();
    } finally {
      setCreatingChild(false);
    }
  }

  const isNew = !map.markers.some(m => m.id === marker.id);

  return (
    <div className={styles.markerModalOverlay} onClick={onClose}>
      <div className={styles.markerModal} onClick={e => e.stopPropagation()}>
        <h4 className={styles.panelTitle}>{isNew ? '📍 Novo marcador' : '📍 Editar marcador'}</h4>
        <div className={styles.formGrid}>
          <label>
            Nome
            <input value={label} onChange={e => setLabel(e.target.value)} placeholder="Ex: Taverna do Corvo" />
          </label>
          <label>
            Ícone
            <select value={icon} onChange={e => setIcon(e.target.value)}>
              {MARKER_ICONS.map(i => <option key={i} value={i}>{i}</option>)}
            </select>
          </label>
          <label>
            Cor
            <select value={color} onChange={e => setColor(e.target.value)}>
              {MARKER_COLORS.map(c => <option key={c} value={c} style={{ background: c }}>{c}</option>)}
            </select>
          </label>
          <label className={styles.fogToggle}>
            <input type="checkbox" checked={visibility === 'revealed'}
              onChange={e => setVisibility(e.target.checked ? 'revealed' : 'hidden')} />
            👁 Visível para os jogadores
          </label>
        </div>
        <label className={styles.markerDescLabel}>
          Descrição
          <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3}
            placeholder="Anotações do mestre sobre este ponto..." />
        </label>

        <div className={styles.markerLinkSection}>
          <span className={styles.sectionLabel}>Navegação</span>
          {linkedMapId ? (
            <div className={styles.tokenRow}>
              <span className={styles.tokenName}>
                Vinculado a: {session.battleMaps.find(b => b.map.id === linkedMapId)?.map.name ?? '(mapa removido)'}
              </span>
              <button className="btn btn-sm" onClick={() => setLinkedMapId(null)}>Desvincular</button>
            </div>
          ) : (
            <>
              <div className={styles.npcForm}>
                <select onChange={e => { if (e.target.value) void handleLinkExisting(e.target.value); }} defaultValue="">
                  <option value="">— vincular mapa existente —</option>
                  {linkableMaps.map(b => <option key={b.map.id} value={b.map.id}>{b.map.name}</option>)}
                </select>
              </div>
              <div className={styles.markerChildForm}>
                <input value={childName} onChange={e => setChildName(e.target.value)} placeholder="Nome do mapa filho" />
                <select value={childCategory} onChange={e => setChildCategory(e.target.value)}>
                  {allCategories.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => setChildFile(e.target.files?.[0] ?? null)} />
                <button className="btn btn-sm btn-primary" onClick={() => { void handleCreateChild(); }} disabled={creatingChild}>
                  {creatingChild ? 'Criando...' : '🗺️ Criar mapa filho'}
                </button>
              </div>
            </>
          )}
        </div>

        <div className={styles.panelFooter}>
          {!isNew && <button className="btn btn-sm btn-danger" onClick={handleDelete}>🗑️ Excluir marcador</button>}
          <button className="btn btn-sm" onClick={onClose}>Cancelar</button>
          <button className="btn btn-sm btn-primary" onClick={handleSave}>Salvar</button>
        </div>
      </div>
    </div>
  );
}
