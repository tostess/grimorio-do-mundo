import Peer, { type DataConnection } from 'peerjs';
import type { PeerInfo, SessionSnapshot, RosterEntry, JoinRejectReason } from '../types/session';
import type { SessionMessage } from './protocol';
import { createSerialQueue, type BoundPeer } from '../session/join';
import { HEARTBEAT_INTERVAL_MS, isConnectionStale } from '../session/reconnect';
import { pickSnapshot } from '../session/snapshot';
const CHUNK_SIZE = 64 * 1024; // 64 KB por chunk

function _toBase64Chunk(buffer: ArrayBuffer, start: number, end: number): string {
  const bytes = new Uint8Array(buffer, start, end - start);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// Acima disso, avisa no console — SessionSnapshot deve ficar bem abaixo (nunca inclui o AppState do grimório)
const SNAPSHOT_SIZE_WARNING_BYTES = 50 * 1024;

export type JoinVerdict =
  | { kind: 'accept'; replacePeerId: string | null; playerName: string }
  | { kind: 'reject'; reason: JoinRejectReason; attemptsLeft?: number; retryInSec?: number };

export interface HostHooks {
  onBuilderStart(req: Extract<SessionMessage, { type: 'BUILDER_START' }>, connectedCount: number): Promise<
    { characterId: string } | { message: string }>;
  onRosterRequest(): Promise<RosterEntry[]>;
  onJoinRequest(
    req: { peerId: string; characterId: string; pin: string; deviceId: string },
    ctx: { bound: BoundPeer | null; connectedCount: number },
  ): Promise<JoinVerdict>;
  // Mesmo personagem voltando (aparelho caiu ou retomada pelo mesmo aparelho): o chamador migra
  // ficha/combate/tokens do peerId antigo para o novo antes do snapshot de JOIN_ACCEPTED
  onReturningPeer(oldPeerId: string, newPeerId: string): void;
  // Depois do JOIN_ACCEPTED: ponto para vincular a ficha e mandar mensagens privadas ao dono
  onJoined(peerId: string, characterId: string): void;
}

export class SessionHost {
  private peer: Peer;
  // Só conexões que passaram pelo JOIN_REQUEST — as demais não contam no limite nem recebem broadcast
  private connections = new Map<string, DataConnection>();
  private peerInfos = new Map<string, PeerInfo>();
  // Privado do host: nunca vai em PeerInfo (que é público para a mesa)
  private deviceIds = new Map<string, string>();
  private runJoin = createSerialQueue();
  // Última notícia de cada guest aceito — o 'close' do PeerJS não é confiável quando o aparelho some
  private lastSeen = new Map<string, number>();
  private liveness: ReturnType<typeof setInterval>;
  private _snapshot: SessionSnapshot;

  readonly code: string;
  onPeersChange: (peers: PeerInfo[]) => void;
  onGuestMessage: (from: string, msg: SessionMessage) => void;
  private hooks: HostHooks;

  constructor(
    code: string,
    initialSnapshot: SessionSnapshot,
    onPeersChange: (peers: PeerInfo[]) => void,
    onGuestMessage: (from: string, msg: SessionMessage) => void,
    hooks: HostHooks,
  ) {
    this.code = code;
    this._snapshot = initialSnapshot;
    this.onPeersChange = onPeersChange;
    this.onGuestMessage = onGuestMessage;
    this.hooks = hooks;

    this.peer = new Peer(code);
    this.peer.on('connection', conn => this._accept(conn));
    this.peer.on('error', err => console.error('[SessionHost]', err));
    this.liveness = setInterval(() => {
      const now = Date.now();
      for (const [pid, conn] of this.connections) {
        if (isConnectionStale(this.lastSeen.get(pid) ?? now, now)) this._markGone(pid, conn);
      }
    }, HEARTBEAT_INTERVAL_MS);
  }

  private _markGone(pid: string, conn: DataConnection) {
    if (this.connections.get(pid) !== conn) return;
    this.connections.delete(pid);
    this.lastSeen.delete(pid);
    const info = this.peerInfos.get(pid);
    if (info) this.peerInfos.set(pid, { ...info, connected: false, ready: false });
    conn.close();
    this.broadcast({ type: 'PEER_LEFT', peerId: pid } satisfies SessionMessage);
    this.onPeersChange([...this.peerInfos.values()]);
  }

  private _accept(conn: DataConnection) {
    conn.on('data', (raw: unknown) => {
      if (!raw || typeof raw !== 'object' || !('type' in raw)) return;
      const msg = raw as SessionMessage;
      if (msg.type === 'ROSTER_REQUEST') {
        void this.hooks.onRosterRequest()
          .then(characters => { if (conn.open) conn.send({ type: 'ROSTER', characters } satisfies SessionMessage); })
          .catch(err => console.warn('[SessionHost] roster', err));
      } else if (msg.type === 'BUILDER_START') {
        void this.runJoin(async () => {
          if (!conn.open || this.connections.has(conn.peer)) return;
          const requestId = typeof msg.requestId === 'string' ? msg.requestId.slice(0, 80) : '';
          try {
            const result = await this.hooks.onBuilderStart(msg, [...this.peerInfos.values()].filter(p => p.connected).length);
            if (!conn.open) return;
            conn.send('characterId' in result
              ? { type: 'BUILDER_STARTED', requestId, characterId: result.characterId } satisfies SessionMessage
              : { type: 'BUILDER_START_REJECTED', requestId, message: result.message } satisfies SessionMessage);
          } catch {
            if (conn.open) conn.send({ type: 'BUILDER_START_REJECTED', requestId, message: 'Não foi possível preparar sua ficha. Tente novamente; seu pedido será retomado.' } satisfies SessionMessage);
          }
        }).catch(err => console.warn('[SessionHost] builder start', err));
      } else if (msg.type === 'JOIN_REQUEST') {
        void this.runJoin(() => this._handleJoin(conn, msg)).catch(err => console.warn('[SessionHost] join', err));
      } else if (this.connections.get(conn.peer) === conn) {
        // Conexão aceita e ainda vigente — as não aceitas ou já substituídas só falam roster/join
        this.lastSeen.set(conn.peer, Date.now());
        if (msg.type === 'PING') conn.send({ type: 'PONG' } satisfies SessionMessage);
        else if (msg.type === 'PLAYER_READY') this.setPeerReady(conn.peer, msg.ready);
        else this.onGuestMessage(conn.peer, msg);
      }
    });

    // Conexão substituída por uma retomada não mexe no registro (que já pertence a outro peerId)
    conn.on('close', () => this._markGone(conn.peer, conn));

    conn.on('error', err => console.warn('[SessionHost] conn error', err));
  }

  private async _handleJoin(
    conn: DataConnection,
    msg: Extract<SessionMessage, { type: 'JOIN_REQUEST' }>,
  ) {
    // O peerId que vale é o da conexão; o da mensagem poderia ser o de outro jogador da mesa
    const pid = conn.peer;
    const boundInfo = [...this.peerInfos.values()].find(p => p.characterId === msg.characterId) ?? null;
    const bound: BoundPeer | null = boundInfo
      ? { peerId: boundInfo.peerId, connected: boundInfo.connected, deviceId: this.deviceIds.get(boundInfo.peerId) ?? null }
      : null;
    const connectedCount = [...this.peerInfos.values()].filter(p => p.connected).length;

    const verdict = await this.hooks.onJoinRequest(
      { peerId: pid, characterId: msg.characterId, pin: msg.pin, deviceId: msg.deviceId },
      { bound, connectedCount },
    );
    if (!conn.open) return;

    if (verdict.kind === 'reject') {
      conn.send({
        type: 'JOIN_REJECTED', reason: verdict.reason, attemptsLeft: verdict.attemptsLeft, retryInSec: verdict.retryInSec,
      } satisfies SessionMessage);
      if (verdict.reason === 'full') conn.close();
      return;
    }

    const oldId = verdict.replacePeerId;
    if (oldId && oldId !== pid) {
      const oldConn = this.connections.get(oldId);
      this.connections.delete(oldId);
      this.peerInfos.delete(oldId);
      this.deviceIds.delete(oldId);
      oldConn?.close();
      this.lastSeen.delete(oldId);
      this.hooks.onReturningPeer(oldId, pid);
    }

    const info: PeerInfo = {
      peerId: pid,
      playerName: verdict.playerName,
      characterId: msg.characterId,
      connected: true,
      ready: false,
    };
    this.connections.set(pid, conn);
    this.lastSeen.set(pid, Date.now());
    this.peerInfos.set(pid, info);
    this.deviceIds.set(pid, msg.deviceId);

    const accepted: SessionMessage = { type: 'JOIN_ACCEPTED', peerId: pid, snapshot: this._currentSnapshot() };
    this._checkPayloadSize(accepted);
    conn.send(accepted);
    this.broadcast({ type: 'PEER_JOINED', peer: info } satisfies SessionMessage, pid);
    this.onPeersChange([...this.peerInfos.values()]);
    this.hooks.onJoined(pid, msg.characterId);
  }

  broadcast(msg: SessionMessage, excludePeerId?: string) {
    this._checkPayloadSize(msg);
    for (const [pid, conn] of this.connections) {
      if (pid !== excludePeerId && conn.open) {
        conn.send(msg);
      }
    }
  }

  sendTo(peerId: string, msg: SessionMessage) {
    const conn = this.connections.get(peerId);
    if (conn?.open) conn.send(msg);
  }

  assignCharacter(peerId: string, characterId: string | null) {
    const info = this.peerInfos.get(peerId);
    if (!info) return;
    this.peerInfos.set(peerId, { ...info, characterId });
    this.onPeersChange([...this.peerInfos.values()]);
  }

  // Pronto vale para um combate só: o fim do combate zera todos
  resetAllReady() {
    let changed = false;
    for (const [id, info] of this.peerInfos) {
      if (info.ready) { this.peerInfos.set(id, { ...info, ready: false }); changed = true; }
    }
    if (changed) this.onPeersChange([...this.peerInfos.values()]);
  }

  setPeerReady(peerId: string, ready: boolean) {
    const info = this.peerInfos.get(peerId);
    if (!info) return;
    this.peerInfos.set(peerId, { ...info, ready });
    this.onPeersChange([...this.peerInfos.values()]);
  }

  // Remove definitivamente um peer que não vai voltar (ex: jogador saiu da mesa) —
  // ao contrário do close() normal, isso apaga o registro em vez de marcar connected:false
  getPeerInfo(peerId: string): PeerInfo | undefined {
    return this.peerInfos.get(peerId);
  }

  // Conexão atual do personagem — o peerId muda a cada reconexão
  peerForCharacter(characterId: string): string | null {
    for (const info of this.peerInfos.values()) {
      if (info.connected && info.characterId === characterId) return info.peerId;
    }
    return null;
  }

  forgetPeer(peerId: string) {
    this.connections.get(peerId)?.close();
    this.connections.delete(peerId);
    this.peerInfos.delete(peerId);
    this.deviceIds.delete(peerId);
    this.onPeersChange([...this.peerInfos.values()]);
  }

  updateSnapshot(snapshot: SessionSnapshot) {
    this._snapshot = pickSnapshot(snapshot);
  }

  private _checkPayloadSize(msg: SessionMessage) {
    if (msg.type !== 'STATE_SYNC' && msg.type !== 'JOIN_ACCEPTED') return;
    const size = new Blob([JSON.stringify(msg)]).size;
    if (size > SNAPSHOT_SIZE_WARNING_BYTES) {
      console.warn(
        `[SessionHost] Payload de ${msg.type} com ${(size / 1024).toFixed(1)} KB — acima do limite recomendado de 50 KB.`,
      );
    }
  }

  syncAll() {
    const snapshot = this._currentSnapshot();
    this.broadcast({ type: 'STATE_SYNC', snapshot } satisfies SessionMessage);
  }

  // Distribui a imagem de um mapa para os peers via chunking base64 (~64 KB / chunk).
  async pushMapImage(
    imageRefId: string,
    mime: string,
    buffer: ArrayBuffer,
    onProgress?: (peerId: string, sent: number, total: number) => void,
    peerIds?: string[],
  ): Promise<void> {
    const totalBytes = buffer.byteLength;
    const totalChunks = Math.max(1, Math.ceil(totalBytes / CHUNK_SIZE));
    const targets = peerIds ?? [...this.connections.keys()];

    for (const peerId of targets) {
      const conn = this.connections.get(peerId);
      if (!conn?.open) continue;

      conn.send({ type: 'MAP_IMAGE_BEGIN', imageRefId, mime, totalBytes, totalChunks } satisfies SessionMessage);

      for (let i = 0; i < totalChunks; i++) {
        const start = i * CHUNK_SIZE;
        const end = Math.min(start + CHUNK_SIZE, totalBytes);
        const data = _toBase64Chunk(buffer, start, end);
        conn.send({ type: 'MAP_IMAGE_CHUNK', imageRefId, index: i, data } satisfies SessionMessage);
        onProgress?.(peerId, i + 1, totalChunks);
        await new Promise(r => setTimeout(r, 4));
      }

      conn.send({ type: 'MAP_IMAGE_END', imageRefId } satisfies SessionMessage);
    }
  }

  // Distribui um asset de áudio para os peers via chunking base64 (~64 KB / chunk).
  // onProgress é chamada após cada chunk enviado para um peer (sent / total).
  async pushAudioAsset(
    assetId: string,
    meta: { label: string; kind: 'ambient' | 'sfx'; mime: string },
    buffer: ArrayBuffer,
    onProgress: (peerId: string, sent: number, total: number) => void,
    peerIds?: string[],
  ): Promise<void> {
    const totalBytes = buffer.byteLength;
    const totalChunks = Math.max(1, Math.ceil(totalBytes / CHUNK_SIZE));
    const targets = peerIds ?? [...this.connections.keys()];

    for (const peerId of targets) {
      const conn = this.connections.get(peerId);
      if (!conn?.open) continue;

      conn.send({
        type: 'AUDIO_ASSET_BEGIN',
        assetId,
        label: meta.label,
        kind: meta.kind,
        mime: meta.mime,
        totalBytes,
        totalChunks,
      } satisfies SessionMessage);

      for (let i = 0; i < totalChunks; i++) {
        const start = i * CHUNK_SIZE;
        const end = Math.min(start + CHUNK_SIZE, totalBytes);
        const data = _toBase64Chunk(buffer, start, end);
        conn.send({ type: 'AUDIO_ASSET_CHUNK', assetId, index: i, data } satisfies SessionMessage);
        onProgress(peerId, i + 1, totalChunks);
        // yield ao event loop para não saturar o data channel
        await new Promise(r => setTimeout(r, 4));
      }

      conn.send({ type: 'AUDIO_ASSET_END', assetId } satisfies SessionMessage);
    }
  }

  private _currentSnapshot(): SessionSnapshot {
    return {
      ...this._snapshot,
      peers: [...this.peerInfos.values()],
    };
  }

  destroy() {
    clearInterval(this.liveness);
    this.peer.destroy();
  }
}
