import { useState, useRef, useEffect } from 'react';
import { Stage, Layer, Image as KonvaImage, Rect, Line, Text, Group } from 'react-konva';
import type { KonvaEventObject } from 'konva/lib/Node';
import type { Measurement } from '../../../types/map';
import { useSessionStore } from '../../../store/sessionContext';
import { getMapImageUrl } from '../../../utils/mapStorage';
import { useBattleStage, GridShape, FogShapes, BattleTokenNode, MarkerNode, FrozenBattlePreview, clampCell } from './BattleCanvas';
import { cellCenter, pointToCell, cellDistance } from '../../../utils/gridMath';
import { DiceToolbar } from './DiceToolbar';
import { DicePanel } from '../SessionGuestShell/DicePanel';
import { CombatStrip } from '../Combat/CombatStrip';
import styles from './BattleMap.module.css';

// O painel de dados vive aqui, fora do conteúdo: se o mestre ativar um mapa com o painel aberto,
// o conteúdo troca de ramo (sem mapa → com mapa) mas o painel continua montado e mantém a seleção
export function GuestBattleView() {
  const [diceOpen, setDiceOpen] = useState(false);
  return (
    <>
      <GuestBattleContent onOpenDice={() => setDiceOpen(true)} />
      {diceOpen && <DicePanel onClose={() => setDiceOpen(false)} />}
    </>
  );
}

function GuestBattleContent({ onOpenDice }: { onOpenDice: () => void }) {
  const { session, moveBattleToken } = useSessionStore();
  const record = session.battleMaps[0] ?? null;
  const map = record?.map ?? null;
  const myPeerId = session.myPeerId ?? '';

  const [imageEl, setImageEl] = useState<HTMLImageElement | null>(null);
  // imageVersion dispara retry quando a imagem chega depois do BATTLE_MAP_SHARE
  const [imageVersion, setImageVersion] = useState(0);
  const blobUrlRef = useRef<string | null>(null);

  const stage = useBattleStage(map?.width ?? 0, map?.height ?? 0);
  const [measureMode, setMeasureMode] = useState(false);
  const [measurement, setMeasurement] = useState<Measurement | null>(null);
  const measureStartRef = useRef<{ col: number; row: number } | null>(null);

  useEffect(() => {
    measureStartRef.current = null;
    setMeasurement(null);
  }, [map?.id, map?.gridType, map?.cellSize, map?.feetPerCell]);

  function handleMeasure(e: KonvaEventObject<MouseEvent | TouchEvent>, start = false) {
    if (!measureMode || !map) return;
    if ('touches' in e.evt && e.evt.touches.length !== 1) {
      measureStartRef.current = null;
      return;
    }
    if ('button' in e.evt && start && e.evt.button !== 0) return;
    const pointer = stage.stageRef.current?.getPointerPosition();
    if (!pointer) return;
    const pt = stage.toImageCoords(pointer);
    const end = clampCell(map, pointToCell(map.gridType, map.cellSize, pt.x, pt.y));
    if (start) measureStartRef.current = end;
    const origin = measureStartRef.current;
    if (!origin) return;
    const a = cellCenter(map.gridType, map.cellSize, origin.col, origin.row);
    const b = cellCenter(map.gridType, map.cellSize, end.col, end.row);
    setMeasurement({ x1: a.x, y1: a.y, x2: b.x, y2: b.y,
      feet: cellDistance(map.gridType, origin, end) * map.feetPerCell });
  }

  // ── Cross-fade ao navegar entre mapas (Fase 13) — mesmo padrão do BattleMapView ──
  const prevSnapshotRef = useRef<{ id: string; record: typeof record; imageEl: HTMLImageElement | null } | null>(null);
  const [outgoing, setOutgoing] = useState<{ record: NonNullable<typeof record>; imageEl: HTMLImageElement | null; fadeOut: boolean } | null>(null);
  const fadeTimersRef = useRef<{ t1?: ReturnType<typeof setTimeout>; t2?: ReturnType<typeof setTimeout> }>({});

  useEffect(() => {
    const prev = prevSnapshotRef.current;
    if (prev && prev.record && prev.id !== (map?.id ?? '')) {
      if (fadeTimersRef.current.t1) clearTimeout(fadeTimersRef.current.t1);
      if (fadeTimersRef.current.t2) clearTimeout(fadeTimersRef.current.t2);
      setOutgoing({ record: prev.record, imageEl: prev.imageEl, fadeOut: false });
      fadeTimersRef.current.t1 = setTimeout(() => setOutgoing(o => o ? { ...o, fadeOut: true } : o), 20);
      fadeTimersRef.current.t2 = setTimeout(() => setOutgoing(null), 320);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map?.id]);

  useEffect(() => {
    prevSnapshotRef.current = map ? { id: map.id, record, imageEl } : null;
  });

  useEffect(() => {
    setImageEl(null);
    if (blobUrlRef.current) { URL.revokeObjectURL(blobUrlRef.current); blobUrlRef.current = null; }
    if (!map?.imageRefId) return;
    let cancelled = false;
    getMapImageUrl(map.imageRefId).then(url => {
      if (cancelled || !url) return;
      blobUrlRef.current = url;
      const img = new window.Image();
      img.onload = () => { if (!cancelled) setImageEl(img); };
      img.src = url;
    }).catch(() => {
      // Imagem ainda não chegou via P2P — retry via imageVersion quando o log registrar a chegada
    });
    return () => { cancelled = true; };
  }, [map?.imageRefId, imageVersion]);

  // Reage ao log de MAP_IMAGE_END, sem polling
  useEffect(() => {
    if (imageEl || !map?.imageRefId) return;
    const last = session.log[0];
    if (last?.text.includes('Imagem do mapa recebida')) {
      setImageVersion(v => v + 1);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.log]);

  if (!record || !map) {
    return (
      <div className={styles.emptyState} style={{ height: '100%', minHeight: 300 }}>
        <CombatStrip />
        <span className={styles.emptyIcon}>⚔️</span>
        <span>O mestre ainda não ativou um grid de batalha.</span>
        <DiceToolbar />
        <button className="btn btn-sm" onClick={onOpenDice} title="Rolar dados" aria-label="Rolar dados">🎲 Mais</button>
      </div>
    );
  }

  const revealedSet = new Set(record.revealed.map(c => `${c.x},${c.y}`));
  // Com névoa ativa, tokens alheios só aparecem em células reveladas;
  // os próprios tokens vão numa layer acima da névoa (sempre visíveis)
  const otherTokens = record.tokens.filter(t =>
    t.peerId !== myPeerId && (!map.fogEnabled || revealedSet.has(`${t.x},${t.y}`)),
  );
  const myTokens = record.tokens.filter(t => t.peerId === myPeerId);
  const activeEntry = session.combat.active
    ? session.combat.entries[session.combat.currentTurnIndex]
    : undefined;

  const isTokenActive = (token: typeof record.tokens[number]) => Boolean(activeEntry && (
    (token.characterId && activeEntry.characterId === token.characterId) ||
    token.name === activeEntry.name
  ));

  const revealedMarkers = map.markers.filter(m => m.visibility === 'revealed');

  return (
    <div className={styles.root}>
      <div className={styles.toolbar}>
        <span className={styles.title}>🗺️ {map.name}</span>
        <div className={styles.spacer} />
        {map.imageRefId && !imageEl && <span className={styles.transferHint}>⏳ Recebendo imagem...</span>}
        {myTokens.length > 0 && myTokens.every(t => t.locked) && (
          <span className={styles.transferHint}>🔒 Aguardando o mestre liberar seu token</span>
        )}
        <DiceToolbar />
        <button className="btn btn-sm" onClick={onOpenDice} title="Painel de dados (vantagem, vários dados)" aria-label="Painel de dados">🎲 Mais</button>
        <button
          className={`btn btn-sm ${styles.measureButton} ${measureMode ? styles.btnActive : ''}`}
          onClick={() => {
            setMeasureMode(!measureMode);
            measureStartRef.current = null;
            setMeasurement(null);
          }}
          title="Régua de medição: arraste no mapa para medir"
          aria-label="Régua de medição"
          aria-pressed={measureMode}
        >📏</button>
        {myTokens[0] && (
          <button
            className="btn btn-sm"
            onClick={() => stage.centerOn(cellCenter(map.gridType, map.cellSize, myTokens[0].x, myTokens[0].y))}
            title="Centralizar no meu token"
            aria-label="Centralizar no meu token"
          >
            🎯
          </button>
        )}
        <button className="btn btn-sm" onClick={stage.fitToScreen} title="Ajustar à tela" aria-label="Ajustar à tela">🔍</button>
      </div>

      {/* Cadeia de ancestrais do mapa ativo (Fase 13) — só o mestre navega; aqui é somente leitura */}
      {session.breadcrumb.length > 1 && (
        <div className={styles.breadcrumb}>
          {session.breadcrumb.map((item, i) => (
            <span key={item.id} className={styles.breadcrumbItem}>
              {i > 0 && <span className={styles.breadcrumbSep}>›</span>}
              <span className={i === session.breadcrumb.length - 1 ? styles.breadcrumbCurrent : undefined}>{item.name}</span>
            </span>
          ))}
        </div>
      )}

      <div
        className={styles.canvasWrapper}
        role="img"
        aria-label={`Mapa de batalha ${map.name}, ${otherTokens.length + myTokens.length} token(s) visíveis`}
      >
        <CombatStrip overlay />
        {/* Canvas Konva não expõe nós DOM — lista textual equivalente para leitores de tela */}
        {(otherTokens.length > 0 || myTokens.length > 0) && (
          <ul className="sr-only">
            {myTokens.map(token => (
              <li key={token.id}>
                Seu token: {token.name}, célula {token.x + 1}, {token.y + 1}
                {token.locked ? ', travado pelo mestre' : ', destravado'}
              </li>
            ))}
            {otherTokens.map(token => (
              <li key={token.id}>
                {token.name}{token.isNPC ? ' (NPC)' : ' (jogador)'}, célula {token.x + 1}, {token.y + 1}
              </li>
            ))}
          </ul>
        )}

        {/* Preview congelado do mapa anterior, cross-fade ao mestre navegar (Fase 13) */}
        {outgoing && (
          <FrozenBattlePreview
            record={outgoing.record}
            imageEl={outgoing.imageEl}
            className={`${styles.canvasLayer} ${outgoing.fadeOut ? styles.canvasLayerHidden : ''}`}
          />
        )}

        <div ref={stage.wrapperRef} className={styles.canvasLayer} onWheel={stage.handleWheel}>
        <Stage
          ref={stage.stageRef}
          width={stage.canvasSize.w}
          height={stage.canvasSize.h}
          draggable={!measureMode}
          onDragEnd={stage.handleStageDragEnd}
          onMouseDown={e => handleMeasure(e, true)}
          onMouseMove={e => handleMeasure(e)}
          onMouseUp={() => { measureStartRef.current = null; }}
          onMouseLeave={() => { measureStartRef.current = null; }}
          onTouchStart={e => handleMeasure(e, true)}
          onTouchMove={e => { stage.handleTouchMove(e); handleMeasure(e); }}
          onTouchEnd={() => { stage.handleTouchEnd(); measureStartRef.current = null; }}
          onTouchCancel={() => { stage.handleTouchEnd(); measureStartRef.current = null; }}
        >
          <Layer>
            {imageEl
              ? <KonvaImage image={imageEl} width={map.width} height={map.height} />
              : <Rect x={0} y={0} width={map.width} height={map.height} fill="#141420" />}
            <GridShape map={map} />
          </Layer>

          <Layer listening={!measureMode}>
            {otherTokens.map(token => (
              <BattleTokenNode
                key={token.id}
                token={token}
                map={map}
                stageScale={stage.stageScale}
                draggable={false}
                isActiveTurn={isTokenActive(token)}
              />
            ))}
          </Layer>

          {map.fogEnabled && (
            <Layer listening={false}>
              <FogShapes map={map} revealed={record.revealed} opacity={0.96} />
            </Layer>
          )}

          <Layer listening={!measureMode}>
            {myTokens.map(token => (
              <BattleTokenNode
                key={token.id}
                token={token}
                map={map}
                stageScale={stage.stageScale}
                draggable={!measureMode && !token.locked}
                isActiveTurn={isTokenActive(token)}
                onMoved={(col, row) => moveBattleToken(token.id, col, row)}
              />
            ))}
          </Layer>

          <Layer listening={!measureMode}>
            {revealedMarkers.map(marker => (
              <MarkerNode key={marker.id} marker={marker} map={map} stageScale={stage.stageScale} />
            ))}
          </Layer>
          {measurement && (
            <Layer listening={false}>
              <Line points={[measurement.x1, measurement.y1, measurement.x2, measurement.y2]}
                stroke="#e8c66e" strokeWidth={2 / stage.stageScale}
                dash={[8 / stage.stageScale, 6 / stage.stageScale]} />
              <Group x={(measurement.x1 + measurement.x2) / 2} y={(measurement.y1 + measurement.y2) / 2}
                scaleX={1 / stage.stageScale} scaleY={1 / stage.stageScale}>
                <Rect x={-43} y={-13} width={86} height={26} fill="#13131a"
                  stroke="#c9a84c" strokeWidth={1} cornerRadius={4} opacity={0.9} />
                <Text x={-43} y={-13} width={86} height={26} text={`${measurement.feet} pés`}
                  fontSize={13} fill="#e8c66e" fontStyle="bold" align="center" verticalAlign="middle" />
              </Group>
            </Layer>
          )}
        </Stage>
        </div>
      </div>
    </div>
  );
}
