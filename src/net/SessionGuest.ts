import Peer, { type DataConnection } from 'peerjs';
import type { SessionSnapshot, RosterEntry, JoinRejectReason } from '../types/session';
import type { SessionMessage } from './protocol';
import { HEARTBEAT_INTERVAL_MS, isConnectionStale } from '../session/reconnect';

// Tempo máximo para provar a conexão P2P com o host (até chegar o ROSTER). Cobre o caso em que
// o broker registra o peer mas o data channel nunca abre — WebRTC/ICE bloqueado por
// firewall/antivírus/VPN — sem isso o guest ficaria "conectando" para sempre.
const CONNECT_TIMEOUT_MS = 10000;

export interface GuestCallbacks {
  onPeerIdReady: (peerId: string) => void;
  onConnectTimeout: () => void;
  onRoster: (characters: RosterEntry[]) => void;
  onAccepted: (snapshot: SessionSnapshot) => void;
  onJoinRejected: (reason: JoinRejectReason, attemptsLeft?: number, retryInSec?: number) => void;
  onSync: (snapshot: SessionSnapshot) => void;
  onMessage: (msg: SessionMessage) => void;
  onDisconnect: () => void;
}

export class SessionGuest {
  private peer: Peer;
  private conn: DataConnection | null = null;
  myPeerId = '';

  readonly hostId: string;
  private readonly deviceId: string;
  private readonly cb: GuestCallbacks;
  // Entrada automática (credenciais salvas): usada só no primeiro ROSTER
  private auto: { characterId: string; pin: string } | null;
  private lastHeardAt = Date.now();
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private lost = false;

  constructor(
    hostId: string,
    deviceId: string,
    auto: { characterId: string; pin: string } | null,
    callbacks: GuestCallbacks,
  ) {
    this.hostId = hostId;
    this.deviceId = deviceId;
    this.cb = callbacks;
    this.auto = auto;

    this.peer = new Peer();
    this.peer.on('open', id => {
      this.myPeerId = id;
      this.cb.onPeerIdReady(id);

      const conn = this.peer.connect(hostId);
      this.conn = conn;
      let proven = false;

      const timeoutId = setTimeout(() => {
        if (proven) return;
        proven = true;
        this.cb.onConnectTimeout();
        this.peer.destroy();
      }, CONNECT_TIMEOUT_MS);

      conn.on('open', () => {
        conn.send({ type: 'ROSTER_REQUEST' } satisfies SessionMessage);
      });

      conn.on('data', (raw: unknown) => {
        const msg = raw as SessionMessage;
        this.lastHeardAt = Date.now();
        if (msg.type === 'PONG') return;
        if (msg.type === 'ROSTER') {
          proven = true;
          clearTimeout(timeoutId);
          const pending = this.auto;
          this.auto = null;
          if (pending) this.requestJoin(pending.characterId, pending.pin);
          else this.cb.onRoster(msg.characters);
        } else if (msg.type === 'JOIN_ACCEPTED') {
          this._startHeartbeat();
          this.cb.onAccepted(msg.snapshot);
        } else if (msg.type === 'JOIN_REJECTED') {
          this.cb.onJoinRejected(msg.reason, msg.attemptsLeft, msg.retryInSec);
          if (msg.reason === 'full') this.peer.destroy();
        } else if (msg.type === 'STATE_SYNC') {
          this.cb.onSync(msg.snapshot);
        } else {
          this.cb.onMessage(msg);
        }
      });

      conn.on('close', () => { clearTimeout(timeoutId); this._lose(); });
      conn.on('error', err => console.warn('[SessionGuest] conn error', err));
    });

    this.peer.on('error', err => console.error('[SessionGuest]', err));
  }

  requestJoin(characterId: string, pin: string) {
    this.send({ type: 'JOIN_REQUEST', peerId: this.myPeerId, characterId, pin, deviceId: this.deviceId });
  }

  // Pede a lista de novo (ex.: depois de uma rejeição com credenciais salvas que ficaram inválidas)
  requestRoster() {
    this.send({ type: 'ROSTER_REQUEST' });
  }

  // Conexão viva de fato: aberta e com notícia recente do host
  isOpen(): boolean {
    return Boolean(this.conn?.open) && !isConnectionStale(this.lastHeardAt, Date.now());
  }

  private _startHeartbeat() {
    this.lastHeardAt = Date.now();
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = setInterval(() => {
      // Com a página oculta os timers atrasam; quem decide a queda nesse caso é o retorno à página
      if (document.visibilityState === 'visible' && isConnectionStale(this.lastHeardAt, Date.now())) {
        this.conn?.close();
        this._lose();
        return;
      }
      this.send({ type: 'PING' });
    }, HEARTBEAT_INTERVAL_MS);
  }

  private _lose() {
    if (this.heartbeat) { clearInterval(this.heartbeat); this.heartbeat = null; }
    if (this.lost) return;
    this.lost = true;
    this.cb.onDisconnect();
  }

  send(msg: SessionMessage) {
    if (this.conn?.open) this.conn.send(msg);
  }

  destroy() {
    if (this.heartbeat) { clearInterval(this.heartbeat); this.heartbeat = null; }
    this.peer.destroy();
  }
}
