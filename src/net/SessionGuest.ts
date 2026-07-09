import Peer from 'peerjs';
import type { SessionSnapshot } from '../types/session';
import type { SessionMessage } from './protocol';

// Tempo máximo esperando o handshake P2P (open + JOIN_ACCEPTED/REJECTED) antes de desistir.
// Cobre o caso em que peer.on('open') do broker funciona (peerId assinado) mas o data channel
// com o host nunca fecha — WebRTC/ICE bloqueado por firewall/antivírus/VPN, por exemplo — sem
// isso o guest fica "conectado" na UI para sempre sem o host nunca reconhecer o join.
const CONNECT_TIMEOUT_MS = 10000;

export class SessionGuest {
  private peer: Peer;
  myPeerId: string = '';

  readonly hostId: string;
  readonly playerName: string;

  onAccepted: (snapshot: SessionSnapshot) => void;
  onRejected: (reason: string) => void;
  onSync: (snapshot: SessionSnapshot) => void;
  onMessage: (msg: SessionMessage) => void;
  onDisconnect: () => void;
  onPeerIdReady: (peerId: string) => void;
  onConnectTimeout: () => void;

  constructor(
    hostId: string,
    playerName: string,
    characterId: string | null,
    callbacks: {
      onAccepted: (snapshot: SessionSnapshot) => void;
      onRejected: (reason: string) => void;
      onSync: (snapshot: SessionSnapshot) => void;
      onMessage: (msg: SessionMessage) => void;
      onDisconnect: () => void;
      onPeerIdReady: (peerId: string) => void;
      onConnectTimeout: () => void;
    },
  ) {
    this.hostId = hostId;
    this.playerName = playerName;
    this.onAccepted = callbacks.onAccepted;
    this.onRejected = callbacks.onRejected;
    this.onSync = callbacks.onSync;
    this.onMessage = callbacks.onMessage;
    this.onDisconnect = callbacks.onDisconnect;
    this.onPeerIdReady = callbacks.onPeerIdReady;
    this.onConnectTimeout = callbacks.onConnectTimeout;

    this.peer = new Peer();
    this.peer.on('open', id => {
      this.myPeerId = id;
      this.onPeerIdReady(id);

      const conn = this.peer.connect(hostId);
      let settled = false;

      const timeoutId = setTimeout(() => {
        if (settled) return;
        settled = true;
        this.onConnectTimeout();
        this.peer.destroy();
      }, CONNECT_TIMEOUT_MS);

      conn.on('open', () => {
        conn.send({
          type: 'JOIN_REQUEST',
          peerId: id,
          playerName,
          characterId,
        } satisfies SessionMessage);
      });

      conn.on('data', (raw: unknown) => {
        const msg = raw as SessionMessage;
        if (msg.type === 'JOIN_ACCEPTED') {
          settled = true;
          clearTimeout(timeoutId);
          this.onAccepted(msg.snapshot);
        } else if (msg.type === 'JOIN_REJECTED') {
          settled = true;
          clearTimeout(timeoutId);
          this.onRejected(msg.reason);
          this.peer.destroy();
        } else if (msg.type === 'STATE_SYNC') {
          this.onSync(msg.snapshot);
        } else {
          this.onMessage(msg);
        }
      });

      conn.on('close', () => { clearTimeout(timeoutId); this.onDisconnect(); });
      conn.on('error', err => console.warn('[SessionGuest] conn error', err));
    });

    this.peer.on('error', err => console.error('[SessionGuest]', err));
  }

  send(msg: SessionMessage) {
    const allConns = this.peer.connections as Record<string, { send: (m: unknown) => void }[]>;
    const conns = allConns[this.hostId];
    if (conns?.length) conns[0].send(msg);
  }

  destroy() {
    this.peer.destroy();
  }
}
