import { useState, useRef, useEffect, useCallback } from 'react';
import { Stage, Layer, Shape, Rect, Line, Circle, Text, Group, Image as KonvaImage } from 'react-konva';
import type Konva from 'konva';
import type { KonvaEventObject } from 'konva/lib/Node';
import type { BattleMap, BattleMapRecord, MapToken, FogCell, MapMarker } from '../../../types/map';
import { cellCenter, pointToCell, gridDims, hexCornerPoints } from '../../../utils/gridMath';

// ── Pan/zoom imperativo (mesmo padrão do WorldMap: Stage nunca controlado por props) ──

export function useBattleStage(mapW: number, mapH: number) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  // Ref de callback: a área do canvas pode surgir depois da montagem (ex.: jogador já na aba Mapa
  // quando o mestre cria o mapa) — o ResizeObserver precisa começar nesse momento, não na montagem
  const [wrapperEl, setWrapperEl] = useState<HTMLDivElement | null>(null);
  const setWrapper = useCallback((el: HTMLDivElement | null) => {
    wrapperRef.current = el;
    setWrapperEl(el);
  }, []);
  const fitRef = useRef<() => void>(() => {});
  const stageRef = useRef<Konva.Stage>(null);
  const posRef = useRef({ x: 0, y: 0 });
  const scaleRef = useRef(1);
  const pinchRef = useRef<{ dist: number; center: { x: number; y: number } } | null>(null);
  const [canvasSize, setCanvasSize] = useState({ w: 800, h: 520 });
  const canvasSizeRef = useRef(canvasSize);
  canvasSizeRef.current = canvasSize;
  const [stageScale, setStageScale] = useState(1);

  useEffect(() => {
    const el = wrapperEl;
    if (!el) return;
    let measuredOnce = false;
    const measure = () => {
      const size = { w: el.clientWidth, h: el.clientHeight };
      if (size.w === 0 || size.h === 0) return; // aba escondida: mantém o último tamanho
      canvasSizeRef.current = size;
      setCanvasSize(size);
      if (!measuredOnce) { measuredOnce = true; fitRef.current(); }
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [wrapperEl]);

  const applyTransform = useCallback((pos: { x: number; y: number }, scale: number) => {
    posRef.current = pos;
    scaleRef.current = scale;
    if (stageRef.current) {
      stageRef.current.scale({ x: scale, y: scale });
      stageRef.current.position(pos);
      stageRef.current.batchDraw();
    }
    setStageScale(scale);
  }, []);

  const fitToScreen = useCallback(() => {
    const cs = canvasSizeRef.current;
    if (mapW <= 0 || mapH <= 0) return;
    const s = Math.min(cs.w / mapW, cs.h / mapH, 1.5);
    applyTransform({ x: (cs.w - mapW * s) / 2, y: (cs.h - mapH * s) / 2 }, s);
  }, [mapW, mapH, applyTransform]);

  fitRef.current = fitToScreen;
  useEffect(() => {
    fitToScreen();
  }, [fitToScreen]);

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    if (!stageRef.current) return;
    const factor = e.deltaY < 0 ? 1.08 : 1 / 1.08;
    const curScale = scaleRef.current;
    const newScale = Math.min(Math.max(curScale * factor, 0.05), 8);
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const curPos = posRef.current;
    applyTransform({
      x: mx - (mx - curPos.x) * (newScale / curScale),
      y: my - (my - curPos.y) * (newScale / curScale),
    }, newScale);
  }, [applyTransform]);

  // Pinch-zoom mobile: dois toques ajustam scale/posição; drag do Stage é interrompido
  const handleTouchMove = useCallback((e: KonvaEventObject<TouchEvent>) => {
    const touches = e.evt.touches;
    if (touches.length !== 2) return;
    e.evt.preventDefault();
    const stage = stageRef.current;
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!stage || !rect) return;
    if (stage.isDragging()) stage.stopDrag();

    const p1 = { x: touches[0].clientX - rect.left, y: touches[0].clientY - rect.top };
    const p2 = { x: touches[1].clientX - rect.left, y: touches[1].clientY - rect.top };
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const center = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };

    if (!pinchRef.current) {
      pinchRef.current = { dist, center };
      return;
    }
    const curScale = scaleRef.current;
    const newScale = Math.min(Math.max(curScale * (dist / pinchRef.current.dist), 0.05), 8);
    const curPos = posRef.current;
    applyTransform({
      x: center.x - (pinchRef.current.center.x - curPos.x) * (newScale / curScale),
      y: center.y - (pinchRef.current.center.y - curPos.y) * (newScale / curScale),
    }, newScale);
    pinchRef.current = { dist, center };
  }, [applyTransform]);

  const handleTouchEnd = useCallback(() => {
    pinchRef.current = null;
  }, []);

  // Centraliza um ponto do mapa mantendo o zoom atual (ex.: "🎯 meu token" no celular)
  const centerOn = useCallback((pt: { x: number; y: number }) => {
    const cs = canvasSizeRef.current;
    const s = scaleRef.current;
    applyTransform({ x: cs.w / 2 - pt.x * s, y: cs.h / 2 - pt.y * s }, s);
  }, [applyTransform]);

  const toImageCoords = useCallback((canvasPt: { x: number; y: number }) => ({
    x: (canvasPt.x - posRef.current.x) / scaleRef.current,
    y: (canvasPt.y - posRef.current.y) / scaleRef.current,
  }), []);

  const handleStageDragEnd = useCallback((e: KonvaEventObject<DragEvent>) => {
    // Drags de tokens borbulham até o Stage — só sincroniza quando o próprio Stage foi arrastado
    if (e.target === stageRef.current) {
      posRef.current = { x: e.target.x(), y: e.target.y() };
    }
  }, []);

  return {
    wrapperRef: setWrapper, stageRef, canvasSize, stageScale,
    fitToScreen, centerOn, handleWheel, handleTouchMove, handleTouchEnd, handleStageDragEnd, toImageCoords,
  };
}

// ── Grid ──────────────────────────────────────────────────────────────────────

export function GridShape({ map }: { map: BattleMap }) {
  return (
    <Shape
      listening={false}
      strokeScaleEnabled={false}
      stroke="rgba(232, 198, 110, 0.22)"
      strokeWidth={1}
      sceneFunc={(ctx, shape) => {
        ctx.beginPath();
        if (map.gridType === 'square') {
          for (let x = 0; x <= map.width + 0.5; x += map.cellSize) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, map.height);
          }
          for (let y = 0; y <= map.height + 0.5; y += map.cellSize) {
            ctx.moveTo(0, y);
            ctx.lineTo(map.width, y);
          }
        } else {
          const { cols, rows } = gridDims('hex', map.cellSize, map.width, map.height);
          const pts = hexCornerPoints(map.cellSize);
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const { x, y } = cellCenter('hex', map.cellSize, c, r);
              ctx.moveTo(x + pts[0], y + pts[1]);
              for (let i = 1; i < 6; i++) ctx.lineTo(x + pts[i * 2], y + pts[i * 2 + 1]);
              ctx.closePath();
            }
          }
        }
        ctx.strokeShape(shape);
      }}
    />
  );
}

// ── Fog of war (Rect preto + buracos via destination-out; usar em Layer própria) ──

export function FogShapes({ map, revealed, opacity }: { map: BattleMap; revealed: FogCell[]; opacity: number }) {
  const hexPts = map.gridType === 'hex' ? hexCornerPoints(map.cellSize, 0.75) : null;
  return (
    <>
      <Rect x={0} y={0} width={map.width} height={map.height} fill="#05050a" opacity={opacity} listening={false} />
      {revealed.map(cell => {
        const key = `${cell.x},${cell.y}`;
        if (map.gridType === 'square') {
          return (
            <Rect
              key={key}
              x={cell.x * map.cellSize - 0.5}
              y={cell.y * map.cellSize - 0.5}
              width={map.cellSize + 1}
              height={map.cellSize + 1}
              fill="#000"
              globalCompositeOperation="destination-out"
              listening={false}
            />
          );
        }
        const c = cellCenter('hex', map.cellSize, cell.x, cell.y);
        return (
          <Line
            key={key}
            x={c.x}
            y={c.y}
            points={hexPts!}
            closed
            fill="#000"
            globalCompositeOperation="destination-out"
            listening={false}
          />
        );
      })}
    </>
  );
}

// ── Token ─────────────────────────────────────────────────────────────────────

export function clampCell(map: BattleMap, cell: { col: number; row: number }): { col: number; row: number } {
  const { cols, rows } = gridDims(map.gridType, map.cellSize, map.width, map.height);
  return {
    col: Math.min(Math.max(cell.col, 0), cols - 1),
    row: Math.min(Math.max(cell.row, 0), rows - 1),
  };
}

export function BattleTokenNode({
  token, map, stageScale, draggable, isActiveTurn, onMoved,
}: {
  token: MapToken;
  map: BattleMap;
  stageScale: number;
  draggable: boolean;
  isActiveTurn: boolean;
  onMoved?: (col: number, row: number) => void;
}) {
  const center = cellCenter(map.gridType, map.cellSize, token.x, token.y);
  const r = map.cellSize * 0.4 * token.size;
  const fs = Math.max(8, map.cellSize * 0.3 * token.size);
  const labelFs = Math.max(7, Math.min(12 / stageScale, map.cellSize * 0.24));
  // Área de toque de no mínimo ~32px na tela, mesmo com o mapa afastado (no "caber na tela" o token fica minúsculo)
  const hitR = Math.max(r, 16 / stageScale);

  const [avatarImg, setAvatarImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!token.avatarDataUrl) { setAvatarImg(null); return; }
    let cancelled = false;
    const img = new window.Image();
    img.onload = () => { if (!cancelled) setAvatarImg(img); };
    img.src = token.avatarDataUrl;
    return () => { cancelled = true; };
  }, [token.avatarDataUrl]);

  return (
    <Group
      x={center.x}
      y={center.y}
      draggable={draggable}
      onDragEnd={e => {
        const node = e.target as Konva.Group;
        const cell = clampCell(map, pointToCell(map.gridType, map.cellSize, node.x(), node.y()));
        const snapped = cellCenter(map.gridType, map.cellSize, cell.col, cell.row);
        node.position(snapped);
        onMoved?.(cell.col, cell.row);
      }}
    >
      <Circle radius={hitR} fill="#000" opacity={0} />
      {isActiveTurn && (
        <Circle
          radius={r * 1.35}
          stroke="#e8c66e"
          strokeWidth={3 / stageScale}
          dash={[6 / stageScale, 4 / stageScale]}
          shadowColor="#c9a84c"
          shadowBlur={14}
          shadowOpacity={0.9}
          listening={false}
        />
      )}
      {avatarImg ? (
        <Group clipFunc={ctx => { ctx.arc(0, 0, r, 0, Math.PI * 2, false); }} listening={false}>
          <KonvaImage image={avatarImg} x={-r} y={-r} width={r * 2} height={r * 2} />
        </Group>
      ) : (
        <Circle
          radius={r}
          fill={token.color}
          shadowBlur={5}
          shadowOpacity={0.5}
          listening={false}
        />
      )}
      <Circle
        radius={r}
        stroke={token.isNPC ? '#c04040' : '#fff'}
        strokeWidth={2 / stageScale}
        shadowBlur={avatarImg ? 5 : 0}
        shadowOpacity={avatarImg ? 0.5 : 0}
      />
      {!avatarImg && (
        <Text
          text={token.initials}
          fontSize={fs}
          fontStyle="bold"
          fill="#fff"
          align="center"
          verticalAlign="middle"
          width={r * 2}
          height={r * 2}
          offsetX={r}
          offsetY={r}
          listening={false}
        />
      )}
      {token.locked && token.peerId && (
        <Text
          text="🔒"
          fontSize={Math.max(9, fs * 0.7)}
          x={r * 0.5}
          y={-r * 1.05}
          offsetX={fs * 0.35}
          listening={false}
        />
      )}
      <Text
        text={token.name}
        fontSize={labelFs}
        fill="#fff"
        align="center"
        width={map.cellSize * 3}
        offsetX={map.cellSize * 1.5}
        y={r + 3 / stageScale}
        shadowColor="#000"
        shadowBlur={3}
        listening={false}
      />
    </Group>
  );
}

// ── Marcador de navegação/informação (Fase 13) ────────────────────────────────
// x/y são fração 0–1 da imagem (sobrevive à troca de imagem) — não usam a grade de células

export function MarkerNode({
  marker, map, stageScale, onActivate,
}: {
  marker: MapMarker;
  map: BattleMap;
  stageScale: number;
  onActivate?: (marker: MapMarker) => void;
}) {
  const x = marker.x * map.width;
  const y = marker.y * map.height;
  const r = Math.max(11, map.cellSize * 0.3);
  const labelFs = Math.max(8, Math.min(12 / stageScale, map.cellSize * 0.22));

  const handleActivate = onActivate
    ? (e: KonvaEventObject<MouseEvent | TouchEvent>) => {
        e.cancelBubble = true; // evita que o clique também dispare a criação de um novo marcador no Stage
        onActivate(marker);
      }
    : undefined;

  // mousedown/touchstart bubbla ANTES do onClick/onTap — sem interrompê-lo aqui, o
  // handlePointerDown do Stage (modo 'marker') criaria um marcador novo por baixo deste
  const stopBubble = (e: KonvaEventObject<MouseEvent | TouchEvent>) => { e.cancelBubble = true; };

  return (
    <Group
      x={x}
      y={y}
      onMouseDown={stopBubble}
      onTouchStart={stopBubble}
      onClick={handleActivate}
      onTap={handleActivate}
    >
      <Circle
        radius={r}
        fill={marker.color}
        stroke="#fff"
        strokeWidth={2 / stageScale}
        shadowBlur={6}
        shadowOpacity={0.6}
        opacity={marker.visibility === 'hidden' ? 0.45 : 1}
        dash={marker.visibility === 'hidden' ? [4 / stageScale, 3 / stageScale] : undefined}
      />
      <Text
        text={marker.icon}
        fontSize={r * 1.1}
        align="center"
        verticalAlign="middle"
        width={r * 2}
        height={r * 2}
        offsetX={r}
        offsetY={r}
        listening={false}
      />
      <Text
        text={marker.label}
        fontSize={labelFs}
        fill="#fff"
        align="center"
        width={map.cellSize * 4}
        offsetX={map.cellSize * 2}
        y={r + 3 / stageScale}
        shadowColor="#000"
        shadowBlur={3}
        listening={false}
      />
    </Group>
  );
}

// ── Preview congelado (Fase 13) ────────────────────────────────────────────────
// Snapshot não-interativo do mapa anterior, usado no cross-fade ao navegar entre
// mapas (hierarquia via marcador) — nenhum handler de pan/zoom/drag, só visual

export function FrozenBattlePreview({
  record, imageEl, className,
}: {
  record: BattleMapRecord;
  imageEl: HTMLImageElement | null;
  className?: string;
}) {
  const stage = useBattleStage(record.map.width, record.map.height);
  return (
    <div ref={stage.wrapperRef} className={className} style={{ position: 'absolute', inset: 0 }}>
      <Stage width={stage.canvasSize.w} height={stage.canvasSize.h} listening={false}>
        <Layer>
          {imageEl
            ? <KonvaImage image={imageEl} width={record.map.width} height={record.map.height} />
            : <Rect x={0} y={0} width={record.map.width} height={record.map.height} fill="#141420" />}
          <GridShape map={record.map} />
        </Layer>
        {record.map.fogEnabled && (
          <Layer listening={false}>
            <FogShapes map={record.map} revealed={record.revealed} opacity={0.5} />
          </Layer>
        )}
        <Layer>
          {record.tokens.map(token => (
            <BattleTokenNode
              key={token.id}
              token={token}
              map={record.map}
              stageScale={stage.stageScale}
              draggable={false}
              isActiveTurn={false}
            />
          ))}
        </Layer>
      </Stage>
    </div>
  );
}
