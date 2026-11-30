import { useState, type ReactNode } from 'react';
import { useSessionStore } from '../../../store/sessionContext';
import { CONDITION_LABELS, CONDITION_DESCRIPTIONS } from '../../../types/character';
import type { AssignedCharacter } from '../../../types/session';
import { GuestBattleView } from '../BattleMap/GuestBattleView';
import { CharacterPicker } from './CharacterPicker';
import { loadCredentials } from '../../../session/guestCredentials';
import { useWakeLock } from './useWakeLock';
import { NotebookPanel } from './NotebookPanel';
import styles from './SessionGuestShell.module.css';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(p => p[0]?.toUpperCase() ?? '')
    .join('') || '?';
}

function Portrait({ name, src, small = false }: { name: string; src?: string; small?: boolean }) {
  return (
    <span className={`${styles.portrait} ${small ? styles.portraitSmall : ''}`}>
      {src
        ? <img src={src} alt={name} className={styles.portraitImg} />
        : <span>{initials(name)}</span>}
    </span>
  );
}

function AudioUnlockBanner() {
  const { unlockAudio } = useSessionStore();
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;
  return (
    <div className={styles.audioBanner}>
      <span>🔊 Clique para habilitar áudio de ambientação</span>
      <button
        className="btn btn-sm"
        onClick={() => { unlockAudio(); setDismissed(true); }}
      >
        Habilitar Áudio
      </button>
      <button
        className="btn btn-sm"
        onClick={() => setDismissed(true)}
        title="Fechar"
      >
        ✕
      </button>
    </div>
  );
}

// Destaque grande e chamativo — o jogador não deve ter dúvida de onde marcar "pronto"
function ReadyBanner() {
  const { session, setReady } = useSessionStore();
  const myPeer = session.peers.find(p => p.peerId === session.myPeerId);
  if (session.combat.active) return null;
  return (
    <div className={styles.readyBanner}>
      <button
        className={`${styles.readyBtnBig} ${myPeer?.ready ? styles.readyBtnBigActive : ''}`}
        onClick={() => setReady(!myPeer?.ready)}
      >
        {myPeer?.ready ? '✅ Pronto para o combate' : '⏳ Marcar como pronto'}
      </button>
    </div>
  );
}

function CollapsibleSection({
  title, defaultCollapsed = false, children,
}: { title: string; defaultCollapsed?: boolean; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  return (
    <div className={styles.panelBlock}>
      <button className={styles.sectionHeader} onClick={() => setCollapsed(c => !c)}>
        <span className={styles.sectionChevron}>{collapsed ? '▶' : '▼'}</span>
        <span className={styles.sectionTitle}>{title}</span>
      </button>
      {!collapsed && children}
    </div>
  );
}

// ── Dice Roller ───────────────────────────────────────────────────────────────

function DiceRoller() {
  const { rollDice } = useSessionStore();
  const [notation, setNotation] = useState('');
  const [lastResult, setLastResult] = useState<{ total: number; breakdown: string } | null>(null);
  const [invalid, setInvalid] = useState(false);

  const QUICK = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100'];

  function handleRoll(n: string) {
    const r = rollDice(n);
    if (r) {
      setLastResult({ total: r.total, breakdown: r.breakdown });
      setInvalid(false);
    } else {
      setInvalid(true);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (notation.trim()) handleRoll(notation.trim());
  }

  return (
    <div className={styles.diceRoller}>
      <div className={styles.quickDice}>
        {QUICK.map(d => (
          <button key={d} className={`btn btn-sm ${styles.dieBadge}`} onClick={() => { setNotation(d); handleRoll(d); }}>
            {d}
          </button>
        ))}
      </div>
      <form className={styles.diceForm} onSubmit={handleSubmit}>
        <input
          className={`${styles.diceInput} ${invalid ? styles.diceInputError : ''}`}
          value={notation}
          onChange={e => { setNotation(e.target.value); setInvalid(false); }}
          placeholder="ex: 2d6+3"
          aria-label="Notação de dados"
        />
        <button className="btn btn-sm btn-primary" type="submit">🎲 Rolar</button>
      </form>
      {lastResult && (
        <div className={styles.diceResult}>
          <span className={styles.diceTotal}>{lastResult.total}</span>
          <span className={styles.diceBreakdown}>{lastResult.breakdown}</span>
        </div>
      )}
      {invalid && <p className={styles.diceError}>Notação inválida. Use: 1d20, 2d6+3, d8-1</p>}
    </div>
  );
}

// ── Character Panel (esquerda) ─────────────────────────────────────────────────

// "+5" -> "+5"; "5" -> "+5" (garante sinal para virar notação de dado válida)
function signedBonus(bonus: string): string {
  const trimmed = bonus.trim();
  return /^[+-]/.test(trimmed) ? trimmed : `+${trimmed}`;
}

function CharacterPanel() {
  const { session, rollDice, sendPlayerAction } = useSessionStore();
  const char = session.myCharacter;

  if (!char) {
    return (
      <div className={styles.characterPanel}>
        <div className={styles.emptyState}>
          <h2>Ficha</h2>
          <p>O mestre ainda nao vinculou uma ficha a voce nesta sessao.</p>
        </div>
      </div>
    );
  }

  const preparedSpells = char.spells.filter(spell => spell.prepared || spell.level === 0);
  const combatEntry = session.combat.entries.find(entry => entry.characterId === char.id);
  const hpCurrent = combatEntry?.hp ?? char.hpCurrent;
  const hpMax = combatEntry?.hpMax ?? char.hpMax;
  const activeConditions = combatEntry?.conditions ?? char.conditions;
  const hpPercent = hpMax > 0 ? Math.max(0, Math.min(100, (hpCurrent / hpMax) * 100)) : 0;

  // Anuncia + rola o bônus de acerto num só clique; bônus não-numérico (ex: "STR+prof")
  // não é notação de dado válida — cai para o anúncio simples, sem forjar um resultado
  function announceAttack(attack: AssignedCharacter['attacks'][number]) {
    const notation = `1d20${signedBonus(attack.bonus)}`;
    const result = rollDice(notation);
    sendPlayerAction(result
      ? `usou ${attack.name} — rolou ${signedBonus(attack.bonus)}: ${result.total} (${result.breakdown})`
      : `usou ${attack.name}`);
  }

  function announceUse(name: string) {
    sendPlayerAction(`usou ${name}`);
  }

  return (
    <div className={styles.characterPanel}>
      <section className={styles.charHero}>
        <div className={styles.portraitLg}>
          {char.avatarDataUrl
            ? <img src={char.avatarDataUrl} alt={char.name} className={styles.portraitImg} />
            : <span>{initials(char.name)}</span>}
        </div>
        <div className={styles.heroInfo}>
          <h2>{char.name}</h2>
          <p>
            {[char.race, char.class, char.subclass].filter(Boolean).join(' - ')}
            {char.level ? ` - Nivel ${char.level}` : ''}
          </p>
        </div>
      </section>

      <div className={styles.hpBlock}>
        <div className={styles.hpText}>{hpCurrent}/{hpMax} HP</div>
        <div className={styles.hpBar}>
          <span style={{ width: `${hpPercent}%` }} />
        </div>
      </div>

      <section className={styles.statGrid}>
        <div><span>CA</span><strong>{char.armorClass}</strong></div>
        <div><span>Iniciativa</span><strong>{char.initiative >= 0 ? `+${char.initiative}` : char.initiative}</strong></div>
        <div><span>Velocidade</span><strong>{char.speed} ft</strong></div>
        <div><span>Temp</span><strong>{char.hpTemp}</strong></div>
      </section>

      {activeConditions.length > 0 && (
        <section className={styles.panel}>
          <h3>Condicoes</h3>
          <div className={styles.badges}>
            {activeConditions.map(cond => (
              <span key={cond} title={CONDITION_DESCRIPTIONS[cond as keyof typeof CONDITION_DESCRIPTIONS] ?? ''}>
                {CONDITION_LABELS[cond as keyof typeof CONDITION_LABELS] ?? cond}
              </span>
            ))}
          </div>
        </section>
      )}

      <section className={styles.panel}>
        <h3>Ataques</h3>
        {char.attacks.length === 0 ? (
          <p className={styles.muted}>Nenhum ataque cadastrado.</p>
        ) : (
          <div className={styles.rows}>
            {char.attacks.map(attack => (
              <div key={attack.id} className={styles.row}>
                <div className={styles.rowInfo}>
                  <strong>{attack.name}</strong>
                  <span>{attack.bonus} - {attack.damage} {attack.damageType}</span>
                </div>
                <button className="btn btn-sm" title="Anunciar e rolar" onClick={() => announceAttack(attack)}>⚔️</button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={styles.panel}>
        <h3>Recursos</h3>
        {char.classResources.length === 0 ? (
          <p className={styles.muted}>Nenhum recurso cadastrado.</p>
        ) : (
          <div className={styles.rows}>
            {char.classResources.map(resource => (
              <div key={resource.id} className={styles.row}>
                <div className={styles.rowInfo}>
                  <strong>{resource.name}</strong>
                  <span>{resource.current}/{resource.max}</span>
                </div>
                <button className="btn btn-sm" title="Anunciar uso" onClick={() => announceUse(resource.name)}>🔧</button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={styles.panel}>
        <h3>Magias Preparadas</h3>
        {preparedSpells.length === 0 ? (
          <p className={styles.muted}>Nenhuma magia preparada.</p>
        ) : (
          <div className={styles.rows}>
            {preparedSpells.map(spell => (
              <div key={spell.id} className={styles.row}>
                <div className={styles.rowInfo}>
                  <strong>{spell.name}</strong>
                  <span>{spell.level === 0 ? 'Truque' : `Nivel ${spell.level}`} - {spell.school}</span>
                </div>
                <button className="btn btn-sm" title="Anunciar uso" onClick={() => announceUse(spell.name)}>✨</button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// ── Side Panel (direita) — peers, iniciativa, log de interações, chat, dados ──

function GuestSidePanel() {
  const { session, closeSession, sendChatMessage } = useSessionStore();
  const [chatInput, setChatInput] = useState('');
  const { combat } = session;
  const myCharacter = session.myCharacter;

  function avatarForEntry(peerId?: string, characterId?: string): string | undefined {
    if (peerId) return session.assignedCharacters[peerId]?.avatarDataUrl;
    if (myCharacter && characterId === myCharacter.id) return myCharacter.avatarDataUrl;
    return undefined;
  }

  function avatarForPeer(peerId: string): string | undefined {
    return session.assignedCharacters[peerId]?.avatarDataUrl;
  }

  function characterLabelForPeer(peerId: string): string | null {
    const assigned = session.assignedCharacters[peerId];
    return assigned ? `${assigned.name} - ${assigned.class} ${assigned.level}` : null;
  }

  function sendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim()) return;
    sendChatMessage(chatInput);
    setChatInput('');
  }

  // Log de interações: tudo que NÃO é chat livre (movimentos, dano/condição, dados, sistema)
  const logEntries = session.log.filter(e => e.type !== 'chat');
  const chatEntries = session.log.filter(e => e.type === 'chat');

  return (
    <div className={styles.sidePanel}>
      <CollapsibleSection title="Jogadores na Mesa">
        <ul className={styles.peerList}>
          <li className={styles.peerItem}>
            <span className={`${styles.peerDot} ${styles.peerDotHost}`} />
            <span className={styles.peerName}>Mestre</span>
          </li>
          {session.peers.map(p => (
            <li key={p.peerId} className={styles.peerItem}>
              <Portrait name={p.playerName} src={avatarForPeer(p.peerId)} small />
              <span className={styles.peerDot} />
              <span className={styles.peerName}>
                {p.playerName}
                {p.peerId === session.myPeerId && ' (você)'}
              </span>
              {!combat.active && !p.connected && <span className={styles.peerOffline}>desconectado</span>}
              {!combat.active && p.connected && (
                <span className={p.ready ? styles.peerReady : styles.peerNotReady}>
                  {p.ready ? '✅' : '⏳'}
                </span>
              )}
              {characterLabelForPeer(p.peerId) && (
                <span className={styles.peerCharacter}>{characterLabelForPeer(p.peerId)}</span>
              )}
            </li>
          ))}
        </ul>
      </CollapsibleSection>

      {combat.active && (
        <CollapsibleSection title={`⚔️ Iniciativa — Round ${combat.round}`}>
          {combat.entries[combat.currentTurnIndex] && (
            <div className={styles.currentTurnGuest}>
              Turno de <strong>{combat.entries[combat.currentTurnIndex].name}</strong>
            </div>
          )}
          <ul className={styles.initiativeList}>
            {combat.entries.map((entry, idx) => (
              <li
                key={entry.id}
                className={`${styles.initiativeItem} ${idx === combat.currentTurnIndex ? styles.initiativeActive : ''}`}
              >
                <span className={styles.iniIni}>{entry.initiative}</span>
                <Portrait name={entry.name} src={avatarForEntry(entry.peerId, entry.characterId)} small />
                <span className={styles.iniName}>{entry.name}</span>
                <span className={styles.iniHp}>{entry.hp}/{entry.hpMax}</span>
                {entry.conditions.length > 0 && (
                  <span className={styles.iniConds}>{entry.conditions.length} cond.</span>
                )}
                {idx === combat.currentTurnIndex && <span className={styles.iniTurnArrow}>←</span>}
              </li>
            ))}
          </ul>
        </CollapsibleSection>
      )}

      <CollapsibleSection title="Log de Interações">
        <div className={styles.logList}>
          {logEntries.length === 0 ? (
            <p className={styles.empty}>Nenhuma atividade ainda.</p>
          ) : (
            [...logEntries].reverse().map(entry => (
              <div key={entry.id} className={`${styles.logEntry} ${styles[`log_${entry.type}`]}`}>
                <span className={styles.logTime}>
                  {new Date(entry.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
                <span className={styles.logText}>{entry.text}</span>
              </div>
            ))
          )}
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="💬 Chat">
        <div className={styles.logList}>
          {chatEntries.length === 0 ? (
            <p className={styles.empty}>Nenhuma mensagem ainda.</p>
          ) : (
            [...chatEntries].reverse().map(entry => (
              <div key={entry.id} className={styles.logEntry}>
                <span className={styles.logTime}>
                  {new Date(entry.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
                <span className={styles.logText}>{entry.text}</span>
              </div>
            ))
          )}
        </div>
        <form className={styles.chatForm} onSubmit={sendChat}>
          <input
            className={styles.chatInput}
            value={chatInput}
            onChange={e => setChatInput(e.target.value)}
            placeholder="Sua mensagem..."
          />
          <button className="btn btn-sm" type="submit">Enviar</button>
        </form>
      </CollapsibleSection>

      <CollapsibleSection title="📝 Caderno">
        <NotebookPanel />
      </CollapsibleSection>

      <CollapsibleSection title="🎲 Dados" defaultCollapsed>
        <DiceRoller />
      </CollapsibleSection>

      <div className={styles.actions}>
        <button className="btn btn-danger btn-sm" onClick={closeSession}>
          Sair da Sessão
        </button>
      </div>
    </div>
  );
}

// ── Connecting / falha de conexão ──────────────────────────────────────────────
// A UI só deve parecer "conectado" depois do JOIN_ACCEPTED de verdade — antes disso o
// peer já tem um id do broker (role já virou 'guest'), mas o handshake P2P com o host
// pode ainda estar em andamento ou nunca completar (firewall/antivírus/VPN bloqueando
// o WebRTC, por exemplo). Ver SessionGuest.onConnectTimeout.

function ConnectionStatusScreen({ status }: { status: 'connecting' | 'failed' }) {
  const { session, joinSession, closeSession } = useSessionStore();

  function retry() {
    if (!session.hostPeerId) return;
    const saved = loadCredentials(sessionStorage);
    joinSession(session.hostPeerId, saved?.hostId === session.hostPeerId ? saved : undefined);
  }

  return (
    <div className={styles.connectScreen}>
      {status === 'connecting' ? (
        <>
          <span className={styles.connectSpinner} />
          <h2>Conectando ao mestre...</h2>
          <p>Aguardando a confirmação da sessão. Isso costuma levar poucos segundos.</p>
        </>
      ) : session.joinError?.reason === 'full' ? (
        <>
          <span className={styles.connectFailIcon}>🪑</span>
          <h2>Mesa cheia</h2>
          <p>A sessão já tem 6 jogadores conectados. Fale com o mestre.</p>
          <div className={styles.connectActions}>
            <button className="btn btn-primary" onClick={retry}>🔄 Tentar novamente</button>
            <button className="btn btn-sm" onClick={closeSession}>← Voltar</button>
          </div>
        </>
      ) : (
        <>
          <span className={styles.connectFailIcon}>⚠️</span>
          <h2>Não foi possível conectar ao mestre</h2>
          <p>
            O dispositivo do mestre não confirmou sua entrada na sessão a tempo. Isso geralmente
            acontece quando um firewall, antivírus ou VPN bloqueia a conexão direta entre os
            dispositivos (P2P/WebRTC). Verifique sua rede e tente novamente.
          </p>
          <div className={styles.connectActions}>
            <button className="btn btn-primary" onClick={retry}>🔄 Tentar novamente</button>
            <button className="btn btn-sm" onClick={closeSession}>← Voltar</button>
          </div>
        </>
      )}
    </div>
  );
}

// ── Root ──────────────────────────────────────────────────────────────────────

export function SessionGuestShell() {
  const { session } = useSessionStore();
  const headerCharacter = session.myCharacter;
  const inSession = session.connectionStatus === 'connected' || session.connectionStatus === 'reconnecting';
  const wakeLock = useWakeLock(inSession);

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <span>⚔</span>
          <span className={styles.brandName}>Mesa Digital</span>
        </div>
        <div className={styles.status}>
          {headerCharacter?.avatarDataUrl ? (
            <img src={headerCharacter.avatarDataUrl} alt={headerCharacter.name} className={styles.statusAvatar} />
          ) : headerCharacter ? (
            <span className={styles.statusAvatar}>{initials(headerCharacter.name)}</span>
          ) : null}
          <span className={session.connectionStatus === 'reconnecting' ? styles.dotWarn : styles.dot} />
          <span>{session.myPlayerName}</span>
          {wakeLock.supported && inSession && (
            <button
              className={styles.wakeBtn}
              onClick={wakeLock.toggle}
              title={wakeLock.enabled ? 'Tela sempre acesa durante a sessão (toque para desligar)' : 'Tela pode apagar (toque para manter acesa)'}
              aria-label={wakeLock.enabled ? 'Desligar tela sempre acesa' : 'Manter tela acesa'}
              aria-pressed={wakeLock.enabled}
            >
              {wakeLock.enabled ? '☀️' : '🌙'}
            </button>
          )}
        </div>
      </header>

      {session.connectionStatus === 'connecting' || session.connectionStatus === 'failed' ? (
        <ConnectionStatusScreen status={session.connectionStatus} />
      ) : session.connectionStatus === 'choosing' ? (
        <CharacterPicker />
      ) : (
        <>
          {session.connectionStatus === 'reconnecting' && (
            <div className={styles.reconnectBar} role="status">
              <span className={styles.reconnectSpinner} /> Reconectando ao mestre…
            </div>
          )}
          <ReadyBanner />
          <AudioUnlockBanner />

          <div className={styles.panels}>
            <CharacterPanel />
            <GuestBattleView />
            <GuestSidePanel />
          </div>
        </>
      )}
    </div>
  );
}
