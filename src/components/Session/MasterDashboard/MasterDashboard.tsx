import { useState, useEffect, useRef } from 'react';
import { useSessionStore } from '../../../store/sessionContext';
import { useWorldStore } from '../../../store/worldContext';
import { loadCharactersDB, patchCharacterDB } from '../../../utils/storageDB';
import { emitCharacterSaved, onCharacterSaved } from '../../../utils/characterEvents';
import { loadAvatars, type AvatarEntry } from '../../../utils/avatarStorage';
import { buildSessionUrl, generateQRDataUrl } from '../../../net/qr';
import type { InitiativeEntry, SessionNpc } from '../../../types/session';
import type { Character, Condition5e } from '../../../types/character';
import { CONDITIONS, CONDITION_LABELS, CONDITION_DESCRIPTIONS } from '../../../types/character';
import type { MapToken } from '../../../types/map';
import { PinsSection } from './PinsSection';
import { NotebooksPanel } from './NotebooksPanel';
import { ChangesPanel } from './ChangesPanel';
import { TOKEN_COLORS, tokenInitials } from '../../../types/map';
import { gridDims } from '../../../utils/gridMath';
import { AudioMixer } from '../AudioMixer/AudioMixer';
import { BattleMapView } from '../BattleMap/BattleMapView';
import { Bestiary } from '../Bestiary/Bestiary';
import { CombatReport, type CombatReportData } from '../CombatReport/CombatReport';
import styles from './MasterDashboard.module.css';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() ?? '')
    .join('') || '?';
}

function CharacterPortrait({
  name,
  avatarDataUrl,
  size = 'md',
}: {
  name: string;
  avatarDataUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  return (
    <div className={`${styles.portrait} ${styles[`portrait_${size}`]}`}>
      {avatarDataUrl
        ? <img src={avatarDataUrl} alt={name} className={styles.portraitImg} />
        : <span>{initials(name)}</span>}
    </div>
  );
}

// ── HP Bar ────────────────────────────────────────────────────────────────────

function HpBar({ hp, hpMax }: { hp: number; hpMax: number }) {
  const pct = hpMax > 0 ? Math.max(0, Math.min(100, (hp / hpMax) * 100)) : 0;
  const color = pct > 50 ? 'var(--green-light)' : pct > 25 ? '#c9a84c' : 'var(--red-light)';
  return (
    <div className={styles.hpBar}>
      <div className={styles.hpFill} style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

// ── Dice Roller (shared) ──────────────────────────────────────────────────────

function DiceRoller() {
  const { rollDice } = useSessionStore();
  const [notation, setNotation] = useState('');
  const [lastResult, setLastResult] = useState<{ total: number; breakdown: string } | null>(null);
  const [invalid, setInvalid] = useState(false);
  const QUICK = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100'];

  function handleRoll(n: string) {
    const r = rollDice(n);
    if (r) { setLastResult({ total: r.total, breakdown: r.breakdown }); setInvalid(false); }
    else setInvalid(true);
  }

  return (
    <div className={styles.diceRoller}>
      <div className={styles.quickDice}>
        {QUICK.map(d => (
          <button key={d} className={`btn btn-sm ${styles.dieBadge}`}
            onClick={() => { setNotation(d); handleRoll(d); }}>{d}</button>
        ))}
      </div>
      <form className={styles.diceForm} onSubmit={e => { e.preventDefault(); if (notation.trim()) handleRoll(notation.trim()); }}>
        <input
          className={`${styles.diceInput} ${invalid ? styles.diceInputError : ''}`}
          value={notation}
          onChange={e => { setNotation(e.target.value); setInvalid(false); }}
          placeholder="2d6+3"
        />
        <button className="btn btn-sm btn-primary" type="submit">🎲</button>
      </form>
      {lastResult && (
        <div className={styles.diceResult}>
          <span className={styles.diceTotal}>{lastResult.total}</span>
          <span className={styles.diceBreak}>{lastResult.breakdown}</span>
        </div>
      )}
    </div>
  );
}

// ── Log Panel ─────────────────────────────────────────────────────────────────

function LogPanel() {
  const { session, sendChatMessage } = useSessionStore();
  const [chatInput, setChatInput] = useState('');

  function sendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim()) return;
    sendChatMessage(chatInput);
    setChatInput('');
  }

  return (
    <div className={styles.logPanel}>
      <h3 className={styles.panelTitle}>Log da Sessão</h3>
      <div className={styles.logList}>
        {session.log.length === 0 ? (
          <p className={styles.empty}>Nenhuma atividade ainda.</p>
        ) : (
          [...session.log].reverse().map(entry => (
            <div key={entry.id} className={`${styles.logEntry} ${styles[`log_${entry.type}`]}`}>
              <span className={styles.logTime}>
                {new Date(entry.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
              <span className={styles.logText}>{entry.text}</span>
            </div>
          ))
        )}
      </div>
      <div className={styles.diceSection}>
        <DiceRoller />
      </div>
      <form className={styles.chatForm} onSubmit={sendChat}>
        <input
          className={styles.chatInput}
          value={chatInput}
          onChange={e => setChatInput(e.target.value)}
          placeholder="Mensagem do mestre..."
        />
        <button className="btn btn-sm" type="submit">Enviar</button>
      </form>
    </div>
  );
}

// ── Peers Panel ───────────────────────────────────────────────────────────────

function PeersPanel({
  characters, avatars, onPersistCharacterUpdate,
}: {
  characters: Character[];
  avatars: AvatarEntry[];
  onPersistCharacterUpdate: (characterId: string, patch: Partial<Character>) => void;
}) {
  const { session, applyHp, applyConditions, removePeer, setSheetUnlocked } = useSessionStore();
  const [dmgTarget, setDmgTarget] = useState<string | null>(null);
  const [dmgValue, setDmgValue] = useState('');
  const [condTarget, setCondTarget] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  function getEntry(peerId: string): InitiativeEntry | undefined {
    return session.combat.entries.find(e => e.peerId === peerId);
  }

  // entryId/peerId são sempre o mesmo valor para jogadores (ver InitiativeTracker.openSetup) —
  // applyHp/applyConditions funcionam em combate (edita a entry) ou fora dele (edita a ficha atribuída)
  function handleDmgHeal(peerId: string, characterId: string | undefined, isDamage: boolean) {
    const entry = getEntry(peerId);
    const assigned = session.assignedCharacters[peerId];
    const hp = entry?.hp ?? assigned?.hpCurrent;
    const hpMax = entry?.hpMax ?? assigned?.hpMax;
    if (hp === undefined || hpMax === undefined) return;
    const delta = parseInt(dmgValue, 10);
    if (isNaN(delta) || delta <= 0) return;
    const newHp = isDamage ? Math.max(0, hp - delta) : Math.min(hpMax, hp + delta);
    applyHp(peerId, newHp);
    if (characterId) onPersistCharacterUpdate(characterId, { hpCurrent: newHp });
    setDmgTarget(null);
    setDmgValue('');
  }

  return (
    <div className={styles.sectionBlock}>
      <button className={styles.sectionHeader} onClick={() => setCollapsed(c => !c)}>
        <span className={styles.sectionChevron}>{collapsed ? '▶' : '▼'}</span>
        <span className={styles.panelTitle}>Jogadores</span>
        <span className={styles.sectionCount}>({session.peers.length}/6)</span>
      </button>

      {!collapsed && (session.peers.length === 0 ? (
        <p className={styles.empty}>Aguardando jogadores...</p>
      ) : (
        <div className={styles.peerCards}>
          {session.peers.map(peer => {
            const entry = getEntry(peer.peerId);
            const char = peer.characterId
              ? characters.find(c => c.id === peer.characterId)
              : characters.find(c => c.playerName.toLowerCase() === peer.playerName.toLowerCase());
            const assigned = session.assignedCharacters[peer.peerId];
            const avatar = char?.avatarId ? avatars.find(a => a.id === char.avatarId) : undefined;

            const curHp = entry?.hp ?? assigned?.hpCurrent;
            const curHpMax = entry?.hpMax ?? assigned?.hpMax;
            const curAc = entry?.ac ?? assigned?.armorClass;
            const curConditions = entry?.conditions ?? assigned?.conditions ?? [];
            const canEdit = Boolean(entry || assigned);

            return (
              <div key={peer.peerId} className={`${styles.peerCard} ${!peer.connected ? styles.peerDisconnected : ''}`}>
                <div className={styles.peerCardHead}>
                  <CharacterPortrait
                    name={char?.name ?? assigned?.name ?? peer.playerName}
                    avatarDataUrl={avatar?.dataUrl ?? assigned?.avatarDataUrl}
                    size="md"
                  />
                  <span className={styles.peerDot} />
                  <span className={styles.peerCardName}>{peer.playerName}</span>
                  {curAc !== undefined && <span className={styles.acBadge}>CA {curAc}</span>}
                  {peer.characterId && (() => {
                    const characterId = peer.characterId;
                    const unlocked = session.sheetUnlocked[characterId] ?? false;
                    return (
                      <button
                        type="button"
                        className={`${styles.lockBtn} ${unlocked ? styles.lockBtnOpen : ''}`}
                        title={unlocked ? 'Ficha liberada para edição — clique para travar' : 'Ficha travada — clique para liberar edição'}
                        aria-label={unlocked ? 'Ficha liberada para edição — clique para travar' : 'Ficha travada — clique para liberar edição'}
                        aria-pressed={unlocked}
                        onClick={() => setSheetUnlocked(characterId, !unlocked)}
                      >
                        {unlocked ? '🔓' : '🔒'}
                      </button>
                    );
                  })()}
                  {char && !canEdit && (
                    <span className={styles.charHint}>{char.name} - lv{char.level}</span>
                  )}
                </div>

                {!peer.connected ? (
                  <div className={styles.connStatusRow}>
                    <span className={styles.disconnectedTag}>⚠️ Desconectado — aguardando reconexão</span>
                    <button
                      className={`btn btn-sm ${styles.removeBtn}`}
                      onClick={() => { if (confirm(`Remover ${peer.playerName} da sessão? Ele precisará entrar de novo.`)) removePeer(peer.peerId); }}
                      title="Remover definitivamente (ele não vai voltar sozinho)"
                    >
                      Remover
                    </button>
                  </div>
                ) : !session.combat.active && (
                  <span className={peer.ready ? styles.readyTag : styles.notReadyTag}>
                    {peer.ready ? '✅ Pronto' : '⏳ Aguardando'}
                  </span>
                )}

                {canEdit && curHp !== undefined && curHpMax !== undefined ? (
                  <>
                    <div className={styles.hpRow}>
                      <HpBar hp={curHp} hpMax={curHpMax} />
                      <span className={styles.hpText}>{curHp}/{curHpMax}</span>
                    </div>

                    {curConditions.length > 0 && (
                      <div className={styles.condBadges}>
                        {curConditions.map(c => (
                          <span key={c} className={styles.condBadge} title={CONDITION_DESCRIPTIONS[c as keyof typeof CONDITION_DESCRIPTIONS] ?? ''}>
                            {CONDITION_LABELS[c as keyof typeof CONDITION_LABELS] ?? c}
                          </span>
                        ))}
                      </div>
                    )}

                    {dmgTarget === peer.peerId ? (
                      <div className={styles.dmgForm}>
                        <input
                          className={styles.dmgInput}
                          type="number"
                          min="1"
                          value={dmgValue}
                          onChange={e => setDmgValue(e.target.value)}
                          placeholder="valor"
                          autoFocus
                          onKeyDown={e => { if (e.key === 'Escape') { setDmgTarget(null); setDmgValue(''); } }}
                        />
                        <button className={`btn btn-sm ${styles.btnDmg}`} onClick={() => handleDmgHeal(peer.peerId, char?.id, true)}>Dano</button>
                        <button className={`btn btn-sm ${styles.btnHeal}`} onClick={() => handleDmgHeal(peer.peerId, char?.id, false)}>Cura</button>
                        <button className="btn btn-sm" onClick={() => { setDmgTarget(null); setDmgValue(''); }}>✕</button>
                      </div>
                    ) : (
                      <div className={styles.peerActions}>
                        <button className="btn btn-sm" onClick={() => { setDmgTarget(peer.peerId); setCondTarget(null); }}>
                          ⚔️ HP
                        </button>
                        <button
                          className={`btn btn-sm ${condTarget === peer.peerId ? styles.btnCondActive : ''}`}
                          onClick={() => { setCondTarget(condTarget === peer.peerId ? null : peer.peerId); setDmgTarget(null); }}
                        >
                          🔮 Cond.
                        </button>
                      </div>
                    )}

                    {condTarget === peer.peerId && (
                      <div className={styles.condGrid}>
                        {CONDITIONS.map(c => (
                          <button
                            key={c}
                            className={`${styles.condToggle} ${curConditions.includes(c) ? styles.condToggleActive : ''}`}
                            title={CONDITION_DESCRIPTIONS[c]}
                            onClick={() => {
                              const next = curConditions.includes(c)
                                ? curConditions.filter(x => x !== c)
                                : [...curConditions, c];
                              applyConditions(peer.peerId, next);
                              if (char) onPersistCharacterUpdate(char.id, { conditions: next as Condition5e[] });
                            }}
                          >
                            {CONDITION_LABELS[c]}
                          </button>
                        ))}
                        <button className="btn btn-sm" style={{ gridColumn: '1 / -1', marginTop: '0.25rem' }}
                          onClick={() => setCondTarget(null)}>
                          Fechar
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  char && (
                    <div className={styles.charSummary}>
                      <span className={styles.charClass}>{char.class} {char.level}</span>
                      <span className={styles.charHpSmall}>HP {char.hpCurrent}/{char.hpMax}</span>
                    </div>
                  )
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ── NPC Section ──────────────────────────────────────────────────────────────

function NpcSection() {
  const { session, addNpc, updateNpc, deleteNpc, startCombat, setBattleTokens } = useSessionStore();
  const [collapsed, setCollapsed] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [hp, setHp] = useState('10');
  const [ac, setAc] = useState('10');
  const [color, setColor] = useState<string>(TOKEN_COLORS[0]);
  const [condTarget, setCondTarget] = useState<string | null>(null);

  const activeRecord = session.activeBattleMapId
    ? session.battleMaps.find(b => b.map.id === session.activeBattleMapId) ?? null
    : null;

  function handleAdd() {
    if (!name.trim()) return;
    const hpNum = parseInt(hp, 10) || 10;
    addNpc({ name: name.trim(), hp: hpNum, hpMax: hpNum, ac: parseInt(ac, 10) || 10, color, conditions: [] });
    setName(''); setHp('10'); setAc('10'); setShowForm(false);
  }

  function addToInitiative(npc: SessionNpc) {
    if (!session.combat.active || session.combat.entries.some(e => e.id === npc.id)) return;
    const entries = [...session.combat.entries, {
      id: npc.id, name: npc.name, initiative: 0, hp: npc.hp, hpMax: npc.hpMax,
      ac: npc.ac, isNPC: true, conditions: npc.conditions,
    }].sort((a, b) => b.initiative - a.initiative);
    startCombat(entries);
  }

  function placeOnMap(npc: SessionNpc) {
    if (!activeRecord) return;
    const { cols, rows } = gridDims(activeRecord.map.gridType, activeRecord.map.cellSize, activeRecord.map.width, activeRecord.map.height);
    const token: MapToken = {
      id: 'tok_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: npc.name,
      initials: tokenInitials(npc.name),
      color: npc.color,
      characterId: null,
      peerId: null,
      x: Math.floor(cols / 2),
      y: Math.floor(rows / 2),
      size: 1,
      isNPC: true,
      locked: false,
      avatarDataUrl: null,
    };
    setBattleTokens(activeRecord.map.id, [...activeRecord.tokens, token]);
  }

  return (
    <div className={styles.sectionBlock}>
      <button className={styles.sectionHeader} onClick={() => setCollapsed(c => !c)}>
        <span className={styles.sectionChevron}>{collapsed ? '▶' : '▼'}</span>
        <span className={styles.panelTitle}>NPCs</span>
        <span className={styles.sectionCount}>({session.npcs.length})</span>
      </button>

      {!collapsed && (
        <>
          {session.npcs.length === 0 && !showForm && (
            <p className={styles.empty}>Nenhum NPC cadastrado.</p>
          )}

          <div className={styles.peerCards}>
            {session.npcs.map(npc => (
              <div key={npc.id} className={`${styles.peerCard} ${styles.npcCard}`}>
                <div className={styles.peerCardHead}>
                  <span className={styles.tokenDotLg} style={{ background: npc.color }} />
                  <span />
                  <span className={styles.peerCardName}>{npc.name}</span>
                  <span className={styles.acBadge}>CA {npc.ac}</span>
                </div>

                <div className={styles.hpRow}>
                  <HpBar hp={npc.hp} hpMax={npc.hpMax} />
                  <span className={styles.hpText}>{npc.hp}/{npc.hpMax}</span>
                  <button className={`btn btn-sm ${styles.btnDmg}`} onClick={() => updateNpc(npc.id, { hp: Math.max(0, npc.hp - 1) })}>-1</button>
                  <button className={`btn btn-sm ${styles.btnHeal}`} onClick={() => updateNpc(npc.id, { hp: Math.min(npc.hpMax, npc.hp + 1) })}>+1</button>
                </div>

                {npc.conditions.length > 0 && (
                  <div className={styles.condBadges}>
                    {npc.conditions.map(c => (
                      <span key={c} className={styles.condBadge} title={CONDITION_DESCRIPTIONS[c as keyof typeof CONDITION_DESCRIPTIONS] ?? ''}>
                        {CONDITION_LABELS[c as keyof typeof CONDITION_LABELS] ?? c}
                      </span>
                    ))}
                  </div>
                )}

                <div className={styles.npcCardActions}>
                  <button
                    className={`btn btn-sm ${condTarget === npc.id ? styles.btnCondActive : ''}`}
                    onClick={() => setCondTarget(condTarget === npc.id ? null : npc.id)}
                  >
                    🔮 Cond.
                  </button>
                  <button className="btn btn-sm" disabled={!session.combat.active} onClick={() => addToInitiative(npc)}
                    title={session.combat.active ? 'Adicionar à Iniciativa' : 'Nenhum combate ativo'}>
                    ⚔️ Iniciativa
                  </button>
                  <button className="btn btn-sm" disabled={!activeRecord} onClick={() => placeOnMap(npc)}
                    title={activeRecord ? 'Colocar no Mapa' : 'Nenhum mapa ativo'}>
                    🗺️ Mapa
                  </button>
                  <button className={`btn btn-sm ${styles.removeBtn}`} onClick={() => deleteNpc(npc.id)}>✕</button>
                </div>

                {condTarget === npc.id && (
                  <div className={styles.condGrid}>
                    {CONDITIONS.map(c => (
                      <button
                        key={c}
                        className={`${styles.condToggle} ${npc.conditions.includes(c) ? styles.condToggleActive : ''}`}
                        title={CONDITION_DESCRIPTIONS[c]}
                        onClick={() => {
                          const next = npc.conditions.includes(c)
                            ? npc.conditions.filter(x => x !== c)
                            : [...npc.conditions, c];
                          updateNpc(npc.id, { conditions: next });
                        }}
                      >
                        {CONDITION_LABELS[c]}
                      </button>
                    ))}
                    <button className="btn btn-sm" style={{ gridColumn: '1 / -1', marginTop: '0.25rem' }}
                      onClick={() => setCondTarget(null)}>
                      Fechar
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {showForm ? (
            <div className={styles.npcForm}>
              <input className={styles.setupName} value={name} onChange={e => setName(e.target.value)}
                placeholder="Nome do NPC" autoFocus onKeyDown={e => { if (e.key === 'Enter') handleAdd(); }} />
              <div className={styles.npcFormRow}>
                <input className={styles.setupNum} type="number" value={hp} onChange={e => setHp(e.target.value)} placeholder="HP" title="HP" />
                <input className={styles.setupNum} type="number" value={ac} onChange={e => setAc(e.target.value)} placeholder="CA" title="Classe de Armadura" />
                <select value={color} onChange={e => setColor(e.target.value)} title="Cor do token">
                  {TOKEN_COLORS.map(c => <option key={c} value={c} style={{ background: c }}>{c}</option>)}
                </select>
              </div>
              <div className={styles.npcFormRow}>
                <button className="btn btn-sm btn-primary" onClick={handleAdd}>Adicionar</button>
                <button className="btn btn-sm" onClick={() => setShowForm(false)}>✕</button>
              </div>
            </div>
          ) : (
            <button className="btn btn-sm btn-primary" onClick={() => setShowForm(true)}>+ Novo NPC</button>
          )}
        </>
      )}
    </div>
  );
}

// ── Initiative Tracker ────────────────────────────────────────────────────────

interface SetupRow {
  id: string;
  name: string;
  initiative: string;
  hp: string;
  hpMax: string;
  ac: string;
  isNPC: boolean;
  peerId?: string;
  characterId?: string;
}

function InitiativeTracker({
  characters,
  avatars,
  onEndCombat,
  onCombatStart,
}: {
  characters: Character[];
  avatars: AvatarEntry[];
  onEndCombat: () => void;
  onCombatStart: (entries: InitiativeEntry[]) => void;
}) {
  const { session, startCombat, advanceTurn, applyHp } = useSessionStore();
  const [showSetup, setShowSetup] = useState(false);
  const [rows, setRows] = useState<SetupRow[]>([]);
  const [showAddNpc, setShowAddNpc] = useState(false);
  const [npcName, setNpcName] = useState('');
  const [npcHp, setNpcHp] = useState('10');
  const [npcAc, setNpcAc] = useState('10');
  const [npcIni, setNpcIni] = useState('');
  const [inlineTarget, setInlineTarget] = useState<string | null>(null);
  const [inlineDmg, setInlineDmg] = useState('');

  const { combat, peers } = session;

  function openSetup() {
    const initial: SetupRow[] = peers.map(peer => {
      const char = peer.characterId
        ? characters.find(c => c.id === peer.characterId)
        : characters.find(c => c.playerName.toLowerCase() === peer.playerName.toLowerCase());
      return {
        id: peer.peerId,
        name: peer.playerName,
        initiative: '',
        hp: char ? String(char.hpCurrent) : '10',
        hpMax: char ? String(char.hpMax) : '10',
        ac: char ? String(char.armorClass) : '10',
        isNPC: false,
        peerId: peer.peerId,
        characterId: char?.id,
      };
    });
    setRows(initial);
    setShowSetup(true);
    setShowAddNpc(false);
  }

  function addNpc() {
    if (!npcName.trim()) return;
    const id = 'npc_' + Date.now().toString(36);
    setRows(prev => [...prev, {
      id,
      name: npcName.trim(),
      initiative: npcIni,
      hp: npcHp,
      hpMax: npcHp,
      ac: npcAc,
      isNPC: true,
    }]);
    setNpcName(''); setNpcHp('10'); setNpcAc('10'); setNpcIni('');
    setShowAddNpc(false);
  }

  function updateRow(i: number, patch: Partial<SetupRow>) {
    setRows(prev => prev.map((r, j) => j === i ? { ...r, ...patch } : r));
  }

  function handleStart() {
    const entries: InitiativeEntry[] = rows
      .filter(r => r.name.trim())
      .map(r => ({
        id: r.id,
        name: r.name.trim(),
        initiative: parseInt(r.initiative, 10) || 0,
        hp: parseInt(r.hp, 10) || 10,
        hpMax: parseInt(r.hpMax, 10) || parseInt(r.hp, 10) || 10,
        ac: parseInt(r.ac, 10) || 10,
        isNPC: r.isNPC,
        peerId: r.peerId,
        characterId: r.characterId,
        conditions: [],
      }));
    onCombatStart(entries);
    startCombat(entries);
    setShowSetup(false);
  }

  function handleInlineDmgHeal(entryId: string, isDamage: boolean) {
    const entry = combat.entries.find(e => e.id === entryId);
    if (!entry) return;
    const delta = parseInt(inlineDmg, 10);
    if (isNaN(delta) || delta <= 0) return;
    const newHp = isDamage ? Math.max(0, entry.hp - delta) : Math.min(entry.hpMax, entry.hp + delta);
    applyHp(entryId, newHp);
    setInlineTarget(null);
    setInlineDmg('');
  }

  // ── Setup Form ────────────────────────────────────────────────────────────

  if (showSetup) {
    return (
      <div className={styles.initiativePanel}>
        <div className={styles.setupHeader}>
          <h3 className={styles.panelTitle}>⚔️ Configurar Combate</h3>
        </div>

        <div className={styles.setupLabels}>
          <span className={styles.setupLabelName}>Nome</span>
          <span className={styles.setupLabelNum}>Ini</span>
          <span className={styles.setupLabelNum}>HP</span>
          <span className={styles.setupLabelNum}>Max</span>
          <span className={styles.setupLabelNum}>CA</span>
        </div>

        <div className={styles.setupRows}>
          {rows.map((row, i) => (
            <div key={row.id} className={`${styles.setupRow} ${row.isNPC ? styles.setupRowNpc : ''}`}>
              <input
                className={styles.setupName}
                value={row.name}
                onChange={e => updateRow(i, { name: e.target.value })}
                placeholder="Nome"
              />
              <input className={styles.setupNum} type="number" value={row.initiative}
                onChange={e => updateRow(i, { initiative: e.target.value })} placeholder="—" title="Iniciativa" />
              <input className={styles.setupNum} type="number" value={row.hp}
                onChange={e => updateRow(i, { hp: e.target.value })} placeholder="HP" title="HP Atual" />
              <input className={styles.setupNum} type="number" value={row.hpMax}
                onChange={e => updateRow(i, { hpMax: e.target.value })} placeholder="Max" title="HP Máximo" />
              <input className={styles.setupNum} type="number" value={row.ac}
                onChange={e => updateRow(i, { ac: e.target.value })} placeholder="CA" title="Classe de Armadura" />
              {row.isNPC && (
                <button className={`btn btn-sm ${styles.removeBtn}`}
                  onClick={() => setRows(prev => prev.filter((_, j) => j !== i))}>✕</button>
              )}
            </div>
          ))}
        </div>

        {showAddNpc ? (
          <div className={styles.addNpcForm}>
            <input className={styles.setupName} value={npcName} onChange={e => setNpcName(e.target.value)}
              placeholder="Nome do NPC" autoFocus />
            <input className={styles.setupNum} type="number" value={npcIni}
              onChange={e => setNpcIni(e.target.value)} placeholder="Ini" title="Iniciativa" />
            <input className={styles.setupNum} type="number" value={npcHp}
              onChange={e => setNpcHp(e.target.value)} placeholder="HP" />
            <input className={styles.setupNum} type="number" value={npcAc}
              onChange={e => setNpcAc(e.target.value)} placeholder="CA" />
            <button className="btn btn-sm btn-primary" onClick={addNpc}>Add</button>
            <button className="btn btn-sm" onClick={() => setShowAddNpc(false)}>✕</button>
          </div>
        ) : (
          <button className="btn btn-sm" style={{ alignSelf: 'flex-start', marginTop: '0.5rem' }}
            onClick={() => setShowAddNpc(true)}>+ NPC</button>
        )}

        <div className={styles.setupFooter}>
          <button className="btn btn-sm" onClick={() => setShowSetup(false)}>Cancelar</button>
          <button className="btn btn-primary" onClick={handleStart} disabled={rows.length === 0}>
            ⚔️ Iniciar Combate
          </button>
        </div>
      </div>
    );
  }

  // ── No Combat ────────────────────────────────────────────────────────────

  if (!combat.active) {
    return (
      <div className={styles.initiativePanel}>
        <h3 className={styles.panelTitle}>⚔️ Iniciativa</h3>
        <p className={styles.empty}>Nenhum combate ativo.</p>
        <button className="btn btn-primary" onClick={openSetup}>
          ⚔️ Iniciar Combate
        </button>
      </div>
    );
  }

  // ── Active Combat ────────────────────────────────────────────────────────

  const currentEntry = combat.entries[combat.currentTurnIndex];

  return (
    <div className={styles.initiativePanel}>
      <div className={styles.combatHeader}>
        <h3 className={styles.panelTitle}>⚔️ Round {combat.round}</h3>
        <div className={styles.combatActions}>
          <button className="btn btn-primary btn-sm" onClick={advanceTurn}>
            Próximo →
          </button>
          <button className="btn btn-sm btn-danger" onClick={onEndCombat}>
            Encerrar
          </button>
        </div>
      </div>

      {currentEntry && (
        <div className={styles.currentTurnBanner}>
          Turno de <strong>{currentEntry.name}</strong>
        </div>
      )}

      <div className={styles.entryList}>
        {combat.entries.map((entry, idx) => {
          const isActive = idx === combat.currentTurnIndex;
          const entryChar = entry.characterId ? characters.find(c => c.id === entry.characterId) : undefined;
          const entryAvatar = entryChar?.avatarId ? avatars.find(a => a.id === entryChar.avatarId) : undefined;
          return (
            <div key={entry.id} className={`${styles.entryRow} ${isActive ? styles.entryActive : ''}`}>
              <span className={styles.entryIni}>{entry.initiative}</span>
              <CharacterPortrait
                name={entry.name}
                avatarDataUrl={entryAvatar?.dataUrl}
                size="sm"
              />
              <div className={styles.entryInfo}>
                <div className={styles.entryNameRow}>
                  <span className={styles.entryName}>{entry.name}</span>
                  {entry.isNPC && <span className={styles.npcBadge}>NPC</span>}
                  {isActive && <span className={styles.activeTick}>●</span>}
                </div>
                {entry.conditions.length > 0 && (
                  <div className={styles.entryConditions}>
                    {entry.conditions.map(c => (
                      <span key={c} className={styles.miniCondBadge} title={CONDITION_DESCRIPTIONS[c as keyof typeof CONDITION_DESCRIPTIONS] ?? ''}>
                        {CONDITION_LABELS[c as keyof typeof CONDITION_LABELS]?.slice(0, 4) ?? c.slice(0, 4)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className={styles.entryHpCol}>
                <HpBar hp={entry.hp} hpMax={entry.hpMax} />
                <span className={styles.entryHpText}>{entry.hp}/{entry.hpMax}</span>
              </div>
              <span className={styles.entryAc}>CA {entry.ac}</span>

              {inlineTarget === entry.id ? (
                <div className={styles.inlineDmg}>
                  <input
                    className={styles.inlineDmgInput}
                    type="number" min="1" value={inlineDmg}
                    onChange={e => setInlineDmg(e.target.value)}
                    autoFocus
                    onKeyDown={e => { if (e.key === 'Escape') { setInlineTarget(null); setInlineDmg(''); } }}
                  />
                  <button className={`btn btn-sm ${styles.btnDmg}`} onClick={() => handleInlineDmgHeal(entry.id, true)}>D</button>
                  <button className={`btn btn-sm ${styles.btnHeal}`} onClick={() => handleInlineDmgHeal(entry.id, false)}>C</button>
                  <button className="btn btn-sm" onClick={() => { setInlineTarget(null); setInlineDmg(''); }}>✕</button>
                </div>
              ) : (
                <button
                  className={`btn btn-sm ${styles.entryHpBtn}`}
                  onClick={() => { setInlineTarget(entry.id); setInlineDmg(''); }}
                  title="Aplicar dano ou cura"
                >±</button>
              )}
            </div>
          );
        })}
      </div>

      {/* Quick add NPC mid-combat */}
      {showAddNpc ? (
        <div className={styles.addNpcForm}>
          <input className={styles.setupName} value={npcName} onChange={e => setNpcName(e.target.value)}
            placeholder="Nome do NPC" autoFocus />
          <input className={styles.setupNum} type="number" value={npcIni}
            onChange={e => setNpcIni(e.target.value)} placeholder="Ini" />
          <input className={styles.setupNum} type="number" value={npcHp}
            onChange={e => setNpcHp(e.target.value)} placeholder="HP" />
          <input className={styles.setupNum} type="number" value={npcAc}
            onChange={e => setNpcAc(e.target.value)} placeholder="CA" />
          <button className="btn btn-sm btn-primary" onClick={() => {
            if (!npcName.trim()) return;
            const entries = [...combat.entries, {
              id: 'npc_' + Date.now().toString(36),
              name: npcName.trim(),
              initiative: parseInt(npcIni, 10) || 0,
              hp: parseInt(npcHp, 10) || 10,
              hpMax: parseInt(npcHp, 10) || 10,
              ac: parseInt(npcAc, 10) || 10,
              isNPC: true,
              conditions: [],
            }].sort((a, b) => b.initiative - a.initiative);
            startCombat(entries);
            setNpcName(''); setNpcHp('10'); setNpcAc('10'); setNpcIni('');
            setShowAddNpc(false);
          }}>Add</button>
          <button className="btn btn-sm" onClick={() => setShowAddNpc(false)}>✕</button>
        </div>
      ) : (
        <button className="btn btn-sm" style={{ alignSelf: 'flex-start', marginTop: '0.5rem' }}
          onClick={() => setShowAddNpc(true)}>+ NPC</button>
      )}
    </div>
  );
}

// ── Connection Bar ────────────────────────────────────────────────────────────

function ConnectionBar({
  onClose, showAudio, onToggleAudio, showBattle, onToggleBattle, showBestiary, onToggleBestiary,
  showNotebooks, onToggleNotebooks, showChanges, onToggleChanges,
}: {
  onClose: () => void;
  showAudio: boolean;
  onToggleAudio: () => void;
  showBattle: boolean;
  onToggleBattle: () => void;
  showBestiary: boolean;
  onToggleBestiary: () => void;
  showNotebooks: boolean;
  onToggleNotebooks: () => void;
  showChanges: boolean;
  onToggleChanges: () => void;
}) {
  const { session, activeSessionName } = useSessionStore();
  const [qrUrl, setQrUrl] = useState('');
  const [showQr, setShowQr] = useState(false);
  const [copied, setCopied] = useState(false);

  const code = session.myPeerId ?? '';
  const sessionUrl = buildSessionUrl(code);

  useEffect(() => {
    if (!code || !showQr) return;
    generateQRDataUrl(code).then(setQrUrl).catch(console.warn);
  }, [code, showQr]);

  function copyLink() {
    navigator.clipboard.writeText(sessionUrl).catch(() => {
      const el = document.createElement('textarea');
      el.value = sessionUrl;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    });
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className={styles.connectionBar}>
      <div className={styles.codeCompact}>
        <span className={styles.codeLabel}>{activeSessionName ?? 'Código'}</span>
        <span className={styles.codeValue}>{code.toUpperCase()}</span>
      </div>
      <button className="btn btn-sm" onClick={copyLink}>{copied ? '✓ Copiado' : '🔗 Link'}</button>
      <button className="btn btn-sm" onClick={() => setShowQr(s => !s)}>QR</button>
      <div className={styles.barSpacer} />
      <span className={styles.peerCountBar}>{session.peers.length}/6 jogadores</span>
      <button
        className={`btn btn-sm ${showAudio ? styles.btnAudioActive : ''}`}
        onClick={onToggleAudio}
        title="Mesa de Som"
      >
        🎵
      </button>
      <button
        className={`btn btn-sm ${showBattle ? styles.btnAudioActive : ''}`}
        onClick={onToggleBattle}
        title="Mapa"
      >
        🗺️
      </button>
      <button
        className={`btn btn-sm ${showBestiary ? styles.btnAudioActive : ''}`}
        onClick={onToggleBestiary}
        title="Bestiário"
      >
        📖
      </button>
      <button
        className={`btn btn-sm ${showNotebooks ? styles.btnAudioActive : ''}`}
        onClick={onToggleNotebooks}
        title="Cadernos dos jogadores"
      >
        📝
      </button>
      <button
        className={`btn btn-sm ${showChanges ? styles.btnAudioActive : ''}`}
        onClick={onToggleChanges}
        title="Alterações dos jogadores"
      >
        📋
      </button>
      <button className="btn btn-sm btn-danger" onClick={onClose}>Encerrar Sessão</button>

      {showQr && (
        <div className={styles.qrPopover}>
          {qrUrl
            ? <img src={qrUrl} alt="QR da sessão" className={styles.qrImg} />
            : <div className={styles.qrLoading}>Gerando QR...</div>
          }
          <p className={styles.qrHint}>
            Link: <a href={sessionUrl} target="_blank" rel="noreferrer" className={styles.qrLink}>{sessionUrl}</a>
          </p>
        </div>
      )}
    </div>
  );
}

// ── Main Export ───────────────────────────────────────────────────────────────

export function MasterDashboard({ onClose }: { onClose: () => void }) {
  const { activeWorldId } = useWorldStore();
  const { session, endCombat } = useSessionStore();
  const [characters, setCharacters] = useState<Character[]>([]);
  const [avatars, setAvatars] = useState<AvatarEntry[]>([]);
  const [showAudio, setShowAudio] = useState(false);
  // Abre direto no grid quando já há um mapa ativo (ex: veio de "Enviar ao Grid" no Mapa do Mundo)
  const [showBattle, setShowBattle] = useState(() => session.activeBattleMapId !== null);
  const [showBestiary, setShowBestiary] = useState(false);
  const [showNotebooks, setShowNotebooks] = useState(false);
  const [showChanges, setShowChanges] = useState(false);
  // Snapshot da iniciativa no início do combate (host-local, nunca sincronizado) —
  // usado só pelo CombatReport para calcular dano sofrido/causado ao encerrar
  const combatStartRef = useRef<InitiativeEntry[]>([]);
  const [report, setReport] = useState<CombatReportData | null>(null);

  useEffect(() => {
    if (!activeWorldId) return;
    loadCharactersDB(activeWorldId).then(setCharacters).catch(console.warn);
    loadAvatars().then(setAvatars).catch(console.warn);
  }, [activeWorldId]);

  // Qualquer gravação de ficha (editor do PC, jogador, mesa) troca a cópia deste painel
  useEffect(() => onCharacterSaved(char => {
    setCharacters(prev => prev.map(c => c.id === char.id ? char : c));
  }), []);

  // Lê, mescla e grava na fila: a cópia deste painel pode estar atrás de uma edição do jogador
  function savePatch(characterId: string, patch: Partial<Character>) {
    patchCharacterDB(characterId, c => ({ ...c, ...patch, updatedAt: new Date().toISOString() }))
      .then(saved => { if (saved) emitCharacterSaved(saved, 'live'); })
      .catch(console.warn);
  }

  function handleEndCombat() {
    for (const entry of session.combat.entries) {
      if (!entry.characterId) continue;
      savePatch(entry.characterId, {
        hpCurrent: Math.max(0, Math.min(entry.hpMax, entry.hp)),
        conditions: entry.conditions as Condition5e[],
      });
    }

    setReport({
      finalEntries: session.combat.entries,
      initialEntries: combatStartRef.current,
      round: session.combat.round,
    });
    combatStartRef.current = [];
    endCombat();
  }

  // Mantém a ficha no SQLite em dia a cada edição de HP/condição, não só ao fim do combate
  function persistCharacterPatch(characterId: string, patch: Partial<Character>) {
    setCharacters(prev => prev.map(c => c.id === characterId ? { ...c, ...patch } : c));
    savePatch(characterId, patch);
  }

  return (
    <div className={styles.dashboard}>
      <ConnectionBar
        onClose={onClose}
        showAudio={showAudio}
        onToggleAudio={() => setShowAudio(s => !s)}
        showBattle={showBattle}
        onToggleBattle={() => { setShowBattle(s => !s); setShowBestiary(false); setShowNotebooks(false); setShowChanges(false); }}
        showBestiary={showBestiary}
        onToggleBestiary={() => { setShowBestiary(s => !s); setShowBattle(false); setShowNotebooks(false); setShowChanges(false); }}
        showNotebooks={showNotebooks}
        onToggleNotebooks={() => { setShowNotebooks(s => !s); setShowBattle(false); setShowBestiary(false); setShowChanges(false); }}
        showChanges={showChanges}
        onToggleChanges={() => { setShowChanges(s => !s); setShowBattle(false); setShowBestiary(false); setShowNotebooks(false); }}
      />
      {showAudio && <AudioMixer />}
      {showChanges && activeWorldId ? (
        <ChangesPanel worldId={activeWorldId} />
      ) : showNotebooks ? (
        <NotebooksPanel characters={characters} />
      ) : showBestiary ? (
        <Bestiary />
      ) : showBattle ? (
        <BattleMapView />
      ) : (
        <div className={styles.panels}>
          <div className={styles.peersPanel}>
            <PeersPanel characters={characters} avatars={avatars} onPersistCharacterUpdate={persistCharacterPatch} />
            <NpcSection />
            <PinsSection characters={characters} />
          </div>
          <InitiativeTracker
            characters={characters}
            avatars={avatars}
            onEndCombat={handleEndCombat}
            onCombatStart={entries => { combatStartRef.current = entries; }}
          />
          <LogPanel />
        </div>
      )}
      {report && <CombatReport report={report} onClose={() => setReport(null)} />}
    </div>
  );
}
