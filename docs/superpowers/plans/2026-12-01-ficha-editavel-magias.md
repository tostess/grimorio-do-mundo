# Ficha editável, magias estilo Roll20 e rolagens com nome — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rolagens da ficha com rótulo, habilidades com descrição, magias como cartão Roll20 com compêndio SRD em pt-BR e "Conjurar", e ficha editável pelo jogador sob cadeado do mestre.

**Architecture:** Regras puras em `src/session/` (rótulos, conjuração, política de edição, sincronização da ficha) testadas com `node --test`. Componentes React reaproveitam o editor do mestre (`CharacterSheet`) em modo `player`. Host autoritativo: o jogador envia a ficha inteira (`SHEET_UPDATE`) com a versão-base; o host aplica uma política de campos, grava em fila no SQLite e responde.

**Tech Stack:** React 18 + Vite 5 + TypeScript 5 + CSS Modules, PeerJS, wa-sqlite. Sem dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-01-ficha-editavel-magias-design.md`

## Global Constraints

- Sem dependência nova; sem `any`; CSS Modules por componente; reducer puro.
- Testes: `npm test` (`node --test "tests/**/*.test.ts"`), arquivos em `tests/session/` ou `tests/utils/`, importando `.ts` com extensão (`'../../src/session/x.ts'`), estilo `import { test } from 'node:test'` + `assert from 'node:assert/strict'`. Nada de lookbehind em regex (iOS < 16.4).
- `npm test` e `npm run build` passam ao fim de cada tarefa.
- Host autoritativo: personagem do remetente vem sempre de `hostRef.current?.getPeerInfo(from)?.characterId`, nunca de campo da mensagem.
- Toda op SQLite via `dbRun`/`dbQuery` (fila `_enqueue`).
- Campos que o jogador **nunca** altera (vêm sempre da ficha guardada): `id, worldId, pin, notes, avatarId, createdAt, playerName, hpCurrent, hpTemp, conditions, exhaustionLevel, deathSaves`. `updatedAt` é definido pelo host.
- Textos da interface em pt-BR, exatamente como escritos nas tarefas.
- Medidas em metros. Atribuição CC-BY exata (Tarefa 4).
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Ficha antiga (SQLite, sessão retomada, JSON importado) sem `features`/campos novos de magia abrindo no editor do mestre, na ficha do jogador e na conjuração — deve abrir com padrões, sem quebrar (Tarefa 2: teste de `normalizeCharacter` com ficha antiga).
2. `SHEET_UPDATE` malformado ou malicioso (tipos errados, listas gigantes, campos protegidos, número infinito) — host descarta ou corta, nunca grava `notes`/`pin`, nunca quebra (Tarefa 5: testes da política).
3. Mestre e jogador editando quase ao mesmo tempo — o mestre prevalece, o jogador vê o aviso, nenhuma edição do mestre some calada (Tarefa 5: testes de `sheetSync` + verificação na Tarefa 7).
4. Conjurar sem espaço livre, com escala não linear ou sem dano — nenhum dado inválido é rolado, espaço não é gasto quando bloqueado (Tarefa 3: testes de `spellCastRolls`; Tarefa 6: bloqueio na UI).
5. Celular a 360 px abrindo editor e compêndio — sem rolagem lateral, botão de fechar alcançável (Tarefa 6 e Tarefa 7).

---

### Task 1: Rolagens com rótulo

**Files:**
- Modify: `src/net/protocol.ts` (DICE_ROLL), `src/session/diceRoll.ts`, `src/types/session.ts` (LogEntry), `src/store/sessionContext.tsx` (rollDice + 2 handlers de DICE_ROLL), `src/components/Session/SessionGuestShell/tablePanels.tsx` (+ CSS module), `src/components/Session/SessionGuestShell/PlayerSheetView.tsx`
- Test: `tests/session/diceRoll.test.ts`

**Interfaces:**
- Produces: `DICE_ROLL` ganha `label?: string`; `MAX_ROLL_LABEL_LEN = 80` exportado de `diceRoll.ts`; `LogEntry.diceLabel?: string`; `rollDice(notation: string, label?: string): DiceResult | null` no contexto.

- [ ] **Step 1: Testes que falham** em `tests/session/diceRoll.test.ts`: `isValidDiceRoll` aceita mensagem sem `label` e com `label: 'Furtividade'`; recusa `label: 5`, `label: {}` e texto com 81 caracteres.
- [ ] **Step 2:** `npm test` — falham.
- [ ] **Step 3: Implementar.**
  - Validação de `label` em `isValidDiceRoll`.
  - `rollDice(notation, label?)` põe `label` na mensagem e `diceLabel` no log local (texto do rótulo aparado, vazio vira ausente).
  - Host e guest copiam `msg.label` para `diceLabel`.
  - Texto do log com rótulo: `` `${playerName} rolou ${label} (${notation}): ${total} (${breakdown})` ``; sem rótulo, igual a hoje.
- [ ] **Step 4: `RollsFeed`.** Quando há `diceLabel`, uma linha própria em destaque (classe `rollLabel`, cor `--gold-light`, peso 600) entre a linha nome/hora e a fórmula.
- [ ] **Step 5: `PlayerSheetView` passa rótulos.**

  | Rolagem | Rótulo |
  |---|---|
  | Atributo | `Teste de ${ABILITY_LABELS[ab]}` |
  | Salvaguarda | `Resistência de ${ABILITY_LABELS[ab]}` |
  | Perícia | `sk.label` |
  | Iniciativa | `Iniciativa` (`1d20${formatMod(summary.initiative)}`) |
  | Ataque, acerto | `${attack.name} — ataque` |
  | Ataque, dano | `${attack.name} — dano` (só se `attack.damage` não vazio e válido) |

  - Iniciativa: o card "Iniciativa" do `statGrid` vira botão com `title="Rolar iniciativa"`.
  - Testes de atributo, salvaguarda, perícia e iniciativa **não** chamam mais `sendPlayerAction`.
  - Ataque chama `sendPlayerAction(\`usou ${attack.name}\`)` (sem números) e as duas rolagens.
- [ ] **Step 6:** `npm test` e `npm run build` passam.
- [ ] **Step 7: Commit** `feat(sessao): rolagens da ficha com rótulo na aba Rolagens`.

---

### Task 2: Modelo da ficha — habilidades, descrições, campos de magia e normalização

**Files:**
- Modify: `src/types/character.ts`, `src/session/playerSheet.ts`, `src/utils/storageDB.ts` (`loadCharactersDB`), `src/store/sessionContext.tsx` (recepção de `MY_SHEET`), `src/data/demoCharacters.ts`, `src/components/Characters/CharacterSheet/CharacterSheet.tsx` (+ CSS) (aba Recursos → Habilidades), `src/components/Session/SessionGuestShell/PlayerSheetView.tsx` (seção de habilidades), `src/utils/assignedCharacter.ts` se o tipo exigir.
- Create: `src/session/normalizeCharacter.ts`
- Test: `tests/session/normalizeCharacter.test.ts`

**Interfaces:**
- Produces, em `types/character.ts`:
  ```ts
  export const FEATURE_SOURCES = ['Classe', 'Raça', 'Talento', 'Antecedente', 'Outro'] as const;
  export type FeatureSource = typeof FEATURE_SOURCES[number];
  export interface Feature { id: string; name: string; source: FeatureSource; description: string }
  export type SpellAttack = 'none' | 'melee' | 'ranged';
  export interface Spell {
    id: string; name: string; level: number; school: string;
    castingTime: string; range: string; target: string;
    components: string;      // "V, S, M"
    material: string;
    duration: string; concentration: boolean; ritual: boolean; prepared: boolean;
    attack: SpellAttack;
    damage: string; damageType: string;
    higherLevelDice: string; // somado por círculo acima do nível da magia (dano, ou cura se não houver dano); ex. "1d6", "5"
    cantripScaling: boolean; // truque: dados ×2/×3/×4 nos níveis 5/11/17
    save: Ability5e | ''; saveEffect: string;
    healing: string; addModifier: boolean;
    description: string; higherLevels: string;
    classes: string[]; srdIndex?: string;
  }
  ```
  - `ClassResource` ganha `description: string`.
  - `Character` ganha `features: Feature[]`.
  - Helper `createBlankSpell(): Spell`, com `name: 'Nova Magia'`, `level: 1`, `school: 'Evocação'`, `castingTime: '1 ação'`, `components: 'V, S'`, `duration: 'Instantânea'`, `prepared: true` e o resto vazio/falso/`'none'`.
- `normalizeCharacter(raw: unknown): Character` em `src/session/normalizeCharacter.ts`: preenche ausentes com padrões. Também vale para cada magia, recurso e característica, e para `features` ausente (`[]`).
- `normalizePlayerSheet(raw: PlayerSheet): PlayerSheet` (mesma lógica, sem os campos que a ficha do jogador não tem).

- [ ] **Step 1: Testes que falham.**
  - Ficha no formato antigo: magia só com `{id,name,level,school,castingTime,range,components,duration,concentration,ritual,prepared,description}`, recurso sem `description`, sem `features`. Sai com `features: []`, magia com `attack: 'none'`, `target: ''`, `classes: []`, `save: ''`, recurso com `description: ''`.
  - Ficha completa passa intacta (`deepEqual`).
  - Lixo (`null`, número, objeto sem `id` string): `normalizeCharacter` lança `Error`. Teste do lançamento.
- [ ] **Step 2:** falham.
- [ ] **Step 3: Implementar tipos e `normalizeCharacter`/`normalizePlayerSheet`.**
  - `loadCharactersDB` mapeia por `normalizeCharacter`, pulando com `console.warn` linhas que lançam.
  - Guest aplica `normalizePlayerSheet` ao receber `MY_SHEET`.
  - `createDefaultCharacter` e os helpers do mundo-demo produzem os campos novos.
- [ ] **Step 4: Mestre.**
  - Aba `recursos` passa a se chamar **"Habilidades"** (ícone ⚡ mantido), com duas seções.
    - **"Características e Talentos":** "+ Adicionar". Item recolhível: nome, `<select>` de origem (`FEATURE_SOURCES`), descrição (`<textarea>`), ✕.
    - **"Recursos de Classe":** como hoje, mais a descrição recolhível.
  - Nome padrão de item novo: `'Nova característica'`.
- [ ] **Step 5: Jogador.**
  - `PlayerSheetView` ganha a seção `🧩 Habilidades e Talentos` (antes de "🔧 Recursos"). Cada item é um `<details>` com nome + origem no `summary` e descrição com `white-space: pre-wrap`.
  - Vazio: "Nenhuma habilidade cadastrada."
  - Recursos com descrição também abrem em `<details>`.
- [ ] **Step 6: Mundo-demo.** Cada um dos 5 PCs ganha 2–4 `features` com descrição curta escrita por você (mecânica em palavras próprias; não copiar texto de livro).
- [ ] **Step 7:** `npm test` e `npm run build` passam.
- [ ] **Step 8: Commit** `feat(fichas): habilidades com descrição e modelo novo de magia`.

---

### Task 3: Cartão de magia (Roll20) e regra de conjuração

**Files:**
- Create: `src/session/spellCast.ts`, `src/components/Characters/SpellCard/SpellCard.tsx` (+ `.module.css`): leitura e formulário.
- Modify: `src/components/Characters/CharacterSheet/CharacterSheet.tsx` (+ CSS) (`TabMagias`).
- Test: `tests/session/spellCast.test.ts`

**Interfaces:**
- Consumes: `Spell` (Tarefa 2), `parseDiceRoll` de `src/session/dice.ts`.
- Produces:
  ```ts
  export interface CastContext { level: number; spellAttackBonus: number; spellSaveDC: number; spellMod: number }
  export interface CastPlan { rolls: { label: string; notation: string }[]; announce: string }
  export function scaleNotation(notation: string, times: number): string | null; // "1d6",3 -> "3d6"; "5",2 -> "10"; "1d8+1d6",2 -> "2d8+2d6"; inválido -> null
  export function spellCastRolls(spell: Spell, castLevel: number, ctx: CastContext, opts?: { asRitual?: boolean }): CastPlan;
  export function freeSlotLevels(spellLevel: number, slots: SpellSlots): number[]; // círculos >= spellLevel com used < max
  ```
  - `SpellCard` exporta `SpellCardView({ spell })` (leitura) e `SpellEditor({ spell, onChange, onDelete })` (formulário).

**Regras de `spellCastRolls`:**
- Ataque `melee`/`ranged`: `{ label: \`${name} — ataque mágico\`, notation: \`1d20${formatMod(spellAttackBonus)}\` }`.
- Dano (se `damage` válido):
  - círculo > 0: `damage` + `scaleNotation(higherLevelDice, castLevel - level)` quando `castLevel > level` e `higherLevelDice` válido;
  - truque com `cantripScaling`: `scaleNotation(damage, tier)`, com tier 1/2/3/4 em nível <5/≥5/≥11/≥17;
  - `+ spellMod` se `addModifier` e não houver cura.
  - Rótulo: `` `${name} — dano de ${damageType}` `` (ou `` `${name} — dano` `` sem tipo), mais ` (${castLevel}º círculo)` se nível > 0.
- Cura (se `healing` válido): mesma escala (via `higherLevelDice` quando não há dano) + `spellMod` se `addModifier`. Rótulo `` `${name} — cura` `` + ` (${castLevel}º círculo)` se nível > 0.
- Notação inválida (ex.: texto livre) não gera rolagem.
- `announce`: `` `conjurou ${name}` `` + ` (${castLevel}º círculo)` se nível > 0 + ` como ritual` se `asRitual` + `` ` — CD ${spellSaveDC} de ${ABILITY_LABELS[save]}` `` se `save` + `` `, ${saveEffect} se passar` `` se `saveEffect`.

- [ ] **Step 1: Testes que falham.**
  - `scaleNotation` com os casos da interface e `'abc'` → null.
  - Bola de Fogo (nível 3, `8d6`, fogo, `1d6`, save `dex`, "metade do dano") a 5º círculo → rolagem `10d6` (ou `8d6+2d6`, desde que total de dados = 10d6 em `parseDiceRoll`), rótulo `Bola de Fogo — dano de fogo (5º círculo)`, announce `conjurou Bola de Fogo (5º círculo) — CD 15 de Destreza, metade do dano se passar`.
  - Raio de Fogo (truque, `1d10`, `cantripScaling`, ranged) com nível de personagem 11 → ataque `1d20+7` e dano `3d10`.
  - Curar Ferimentos (`healing: '1d8'`, `addModifier`, `higherLevelDice: '1d8'`) a 2º com spellMod 3 → `2d8+3`.
  - Magia sem dano/cura/ataque → `rolls: []`.
  - `damage: 'veja descrição'` → sem rolagem de dano.
  - `freeSlotLevels(3, slots)` ignora círculos sem espaço livre e abaixo de 3.
- [ ] **Step 2:** falham.
- [ ] **Step 3:** implementar `spellCast.ts`.
- [ ] **Step 4: `SpellCardView`** (leitura): cabeçalho com nome, "Truque de {escola}" ou "{n}º círculo · {escola}" e selos "concentração"/"ritual". Linhas rotuladas na ordem e com os rótulos exatos: "Tempo de conjuração", "Alcance", "Alvo/Área", "Componentes" (+ ` (${material})`), "Duração", "Ataque", "Dano", "Resistência", "Cura". Linhas vazias não aparecem. Depois a descrição em parágrafos e "Em níveis superiores." em negrito antes de `higherLevels`.
- [ ] **Step 5: `SpellEditor`** (formulário, grupos com estes títulos):
  - **Básico:** nome, círculo 0–9 (0 = "Truque"), escola (`SPELL_SCHOOLS`), ritual, preparada.
  - **Conjuração:** tempo, alcance, alvo/área, caixas V/S/M (escrevem `components` como `"V, S, M"` na ordem), material (visível com M), concentração, duração.
  - **Efeito:** ataque (Nenhum/Corpo a corpo/À distância), dano + tipo de dano, "Dado por círculo acima", "Escala de truque (níveis 5, 11, 17)", resistência (`—` + `ABILITIES`) + efeito, cura, "Somar modificador de conjuração".
  - **Texto:** descrição e "Em níveis superiores" (textareas).
  - Botão "Excluir magia".
- [ ] **Step 6: `TabMagias` do mestre.**
  - Cada magia vira uma linha: ☑ preparada · nome (abre/fecha o `SpellCardView`) · selos C/R · ✏️ (abre o `SpellEditor` no lugar do cartão).
  - "+ Adicionar" cria `createBlankSpell()` e já abre o editor. A Tarefa 4 troca esse botão pelo compêndio.
- [ ] **Step 7:** `npm test` e `npm run build` passam.
- [ ] **Step 8: Commit** `feat(fichas): cartão de magia estilo Roll20 e regra de conjuração`.

---

### Task 4: Compêndio SRD em pt-BR

**Files:**
- Create: `src/data/srdSpells.json` (gerado), `src/data/srdSpells.ts` (tipo + `loadSrdSpells()` via `import()`), `src/data/SRD-CREDITS.md`, `src/components/Characters/SpellCompendium/SpellCompendium.tsx` (+ `.module.css`)
- Modify: `TabMagias` em `CharacterSheet.tsx`, `src/data/demoCharacters.ts`
- Test: `tests/data/srdSpells.test.ts`

**Fonte (já pronta, fora do repo):** `C:/Users/gabri/AppData/Local/Temp/claude/90a25ec81f07fff2/db601944-d75b-4bf4-86a9-daffb7c193b8/scratchpad/srd/`
- `spells.json`: dataset SRD em inglês, 319 magias (campos 5e-bits: `level`, `school.name`, `classes[].index`, `components`, `ritual`, `concentration`, `attack_type`, `damage[]` com `damage_type.index` + `damage_at_slot_level`/`damage_at_character_level`, `heal_at_slot_level`, `dc.dc_type.index` + `dc.dc_success`, `area_of_effect {type,size}`).
- `out/batch-01.json` … `out/batch-10.json`: traduções `{index, name, castingTime, range, duration, material|null, desc[], higherLevel[]}`.
- Escreva o script de montagem na mesma pasta do scratchpad (não no repositório). Só o JSON entra no repo.

**Interfaces:**
- Produces: `export type SrdSpell = Omit<Spell, 'id' | 'prepared'> & { srdIndex: string }`; `export function loadSrdSpells(): Promise<SrdSpell[]>`; `export function srdToSpell(s: SrdSpell): Spell` (id novo, `prepared: true`); `SpellCompendium({ owned: Spell[], onAdd(spell: Spell), onAddBlank(), onClose })`.

**Regras de montagem (por magia, casando por `index`):**

| Campo | Regra |
|---|---|
| `name`, `castingTime`, `range`, `duration` | Da tradução. |
| `material` | Da tradução ou `''`. |
| `description` | `desc.join('\n\n')`. |
| `higherLevels` | `higherLevel.join('\n\n')`. |
| `level`, `ritual`, `concentration` | Do original. |
| `components` | `components.join(', ')`. |
| `school` | Abjuration→Abjuração, Divination→Adivinhação, Conjuration→Conjuração, Enchantment→Encantamento, Evocation→Evocação, Illusion→Ilusão, Necromancy→Necromancia, Transmutation→Transmutação. |
| `classes` | bard→Bardo, cleric→Clérigo, druid→Druida, paladin→Paladino, ranger→Patrulheiro, sorcerer→Feiticeiro, warlock→Bruxo, wizard→Mago. |
| `attack` | `attack_type` (`melee`/`ranged`) ou `'none'`. |
| `save` | `dc.dc_type.index` (`str`…`cha`) ou `''`. |
| `saveEffect` | `half`→`'metade do dano'`, `none`→`'nenhum efeito'`, outro→`''`. |

- **Dano** (`damage` é lista):
  - `damageType` = tipos traduzidos juntados por `' e '`, com acid ácido, bludgeoning concussão, cold frio, fire fogo, force energia, lightning elétrico, necrotic necrótico, piercing perfurante, poison veneno, psychic psíquico, radiant radiante, slashing cortante, thunder trovejante.
  - Base de cada entrada: `damage_at_slot_level[level]` (ou o menor nível presente) ou `damage_at_character_level['1']`.
  - `damage` = bases juntadas com `'+'`, sem espaços.
  - Incremento por círculo: diferença termo a termo entre níveis consecutivos. Termos `NdM` são somados por face; constantes, por valor; "MOD" é ignorado. Se todos os deltas consecutivos de todas as entradas forem iguais, `higherLevelDice` = soma dos deltas formatada (ex. `'1d8'`, `'1d6+1d6'` vira `'2d6'` se mesma face). Senão, `''`.
  - `cantripScaling` = true quando `damage_at_character_level` tem 5/11/17 iguais à base ×2/×3/×4.
- **Cura** (`heal_at_slot_level`):
  - `healing` = valor do nível base sem `" + MOD"`, sem espaços;
  - `addModifier` = o valor tinha `MOD`;
  - `higherLevelDice` (quando não há dano) = delta linear como acima.
- **`target`** de `area_of_effect`, com tamanho em pés × 0,3, vírgula decimal e sem `,0`:

  | Tipo | Texto |
  |---|---|
  | sphere | `esfera de X metros de raio` |
  | cylinder | `cilindro de X metros de raio` |
  | cone | `cone de X metros` |
  | cube | `cubo de X metros` |
  | line | `linha de X metros` |

  Sem área: `''`.
- Saída: array ordenado por nome (`localeCompare('pt-BR')`), JSON com 1 espaço de indentação.

- [ ] **Step 1: Teste que falha** `tests/data/srdSpells.test.ts`, lendo o JSON com `readFileSync`:
  - 319 itens, `srdIndex` únicos;
  - todo item tem os campos de `SrdSpell` com tipos certos, `level` 0–9 e `school` ∈ `SPELL_SCHOOLS`;
  - nenhum texto contém `feet`/`foot`;
  - `fireball` → `damage '8d6'`, `damageType 'fogo'`, `higherLevelDice '1d6'`, `save 'dex'`, `saveEffect 'metade do dano'`, `target 'esfera de 6 metros de raio'`;
  - `fire-bolt` → `cantripScaling true`, `attack 'ranged'`;
  - `cure-wounds` → `healing '1d8'`, `addModifier true`, `higherLevelDice '1d8'`.
- [ ] **Step 2:** falha (arquivo não existe).
- [ ] **Step 3:** script de montagem no scratchpad → `src/data/srdSpells.json`. Teste passa.
- [ ] **Step 4: `srdSpells.ts`** (tipo, `loadSrdSpells` com `import('./srdSpells.json')`, `srdToSpell`) e **`SRD-CREDITS.md`** com o texto exato:

  > Este trabalho inclui material do System Reference Document 5.1 ("SRD 5.1") da Wizards of the Coast LLC, disponível em https://dnd.wizards.com/resources/systems-reference-document. O SRD 5.1 é licenciado sob a Creative Commons Attribution 4.0 International License. Tradução para o português: Grimório do Mundo.
- [ ] **Step 5: `SpellCompendium`** (modal em portal, `role="dialog"`, Esc/✕ fecham).
  - Topo: "✨ Magia em branco" (chama `onAddBlank`).
  - Busca "Buscar magia…", sem acento e sem diferenciar maiúsculas.
  - Filtros `<select>`:
    - "Todos os círculos" / "Truques" / "1º círculo"…"9º círculo";
    - "Todas as classes" + as 8 classes;
    - "Todas as escolas" + `SPELL_SCHOOLS`.
  - Lista: nome + "Truque"/"{n}º" + escola. Tocar expande o `SpellCardView`. Botão "Adicionar" (ou selo "✓ na ficha" quando `owned` já tem o `srdIndex`).
  - Rodapé com a atribuição (mesmo texto).
  - "Carregando magias…" enquanto o `import()` resolve.
  - Celular: tela cheia; PC: janela ~640 px.
- [ ] **Step 6: Integração.**
  - "+ Adicionar" do `TabMagias` abre o compêndio; adicionar não fecha o modal.
  - Mundo-demo: cada magia dos PCs que casar pelo nome normalizado (sem acento, minúsculas) recebe os campos do compêndio, mantendo `id` e `prepared`. Fazer na geração dos dados demo lendo o JSON de forma síncrona (`import srd from './srdSpells.json'` em `demoCharacters.ts` é aceitável: só roda ao carregar o demo).
  - Se isso puxar o JSON para o bundle principal, mover para `import()` dentro de `handleLoadDemoWorld`.
- [ ] **Step 7:** `npm test` e `npm run build` passam. Confira no relatório do build que o JSON está num chunk separado.
- [ ] **Step 8: Commit** `feat(fichas): compêndio com as 319 magias do SRD em português`.

---

### Task 5: Sincronização da ficha e cadeado

**Files:**
- Create: `src/session/sheetPolicy.ts`, `src/session/sheetSync.ts`, `src/utils/characterEvents.ts`
- Modify: `src/net/protocol.ts`, `src/types/session.ts`, `src/store/sessionContext.tsx`, `src/utils/storageDB.ts`, `src/components/Characters/CharacterList/CharacterList.tsx`, `src/components/Session/MasterDashboard/MasterDashboard.tsx` (+ CSS)
- Test: `tests/session/sheetPolicy.test.ts`, `tests/session/sheetSync.test.ts`

**Interfaces:**
- **Protocolo:**
  - `MY_SHEET { sheet, version: number }`;
  - `SHEET_UPDATE { sheet: PlayerSheet; baseVersion: number; rev: number }` (jogador → host);
  - `SHEET_SAVED { rev: number; version: number }` (host → dono);
  - `SHEET_LOCK { unlocked: boolean }` (host → dono).
- **`sheetPolicy.ts`:** `applyPlayerSheetUpdate(stored: Character, incoming: unknown, unlocked: boolean): Character | null`. Limites:
  - textos curtos ≤ 200, descrições/textos longos ≤ 10.000;
  - `attacks`, `classResources`, `features` ≤ 100; `spells` ≤ 300; `classes` ≤ 10;
  - `level` 1–20; atributos 1–30; `armorClass` 0–50; `hpMax` 1–9999; `speed` 0–500; `proficiencyBonus` 0–10; `experience` 0–10.000.000;
  - `spellSaveDC` 0–50; `spellAttackBonus` −20–30; espaços `max`/`used` 0–20;
  - qualquer número não finito → `null`.
  - **Travada:** só `spellSlots[n].used` (0..max guardado), `classResources[i].current` (0..max guardado, casado por id) e `spells[i].prepared` (casado por id).
  - **Liberada:** todos os campos editáveis (lista na spec), protegidos sempre da ficha guardada.
  - Resultado passa por `normalizeCharacter`; `updatedAt` = agora (injete `now` como parâmetro opcional para teste).
- **`sheetSync.ts`** (estado do celular, puro):
  ```ts
  export interface SheetSync { base: PlayerSheet | null; version: number; local: PlayerSheet | null; inFlight: { rev: number } | null; nextRev: number; notice: string | null }
  export const SHEET_DISCARDED_NOTICE = 'O mestre atualizou sua ficha; sua última alteração não foi salva.';
  export function sheetOnRemote(s: SheetSync, sheet: PlayerSheet, version: number): { state: SheetSync; resend: boolean };
  export function sheetOnEdit(s: SheetSync, sheet: PlayerSheet): SheetSync;            // guarda local
  export function sheetTakeSend(s: SheetSync): { state: SheetSync; msg: { sheet: PlayerSheet; baseVersion: number; rev: number } | null }; // só se há local e nada em voo
  export function sheetOnSaved(s: SheetSync, rev: number, version: number): SheetSync; // base = local enviado, version nova
  export function sheetDisplayed(s: SheetSync): PlayerSheet | null;                   // local ?? base
  ```
  - `sheetOnRemote` com edição pendente: se `version === s.version` (nada mudou no host, ex. reconexão), mantém `local` e devolve `resend: true`; senão descarta `local`/`inFlight` e põe `notice = SHEET_DISCARDED_NOTICE`.
- **`storageDB.ts`:** `patchCharacterDB(id: string, fn: (c: Character) => Character | null): Promise<Character | null>`. Lê, normaliza, aplica, grava; serializado por uma fila própria (`createSerialQueue` de `src/session/join.ts`) para que dois patches nunca intercalem.
- **`characterEvents.ts`:** `type CharacterSavedSource = 'master' | 'player' | 'live'`; `emitCharacterSaved(char: Character, source)`; `onCharacterSaved(cb: (char, source) => void): () => void`.
- **Estado:**
  - `SessionState.sheetUnlocked: Record<string, boolean>` (host) e `PersistedSessionData.sheetUnlocked?` (salvo e restaurado no `RESTORE_SESSION`);
  - `SessionState.mySheetUnlocked: boolean` (guest);
  - `SessionState.sheetNotice: string | null` (guest).
- **Contexto:**
  - `setSheetUnlocked(characterId: string, unlocked: boolean)` (host);
  - `editMySheet(sheet: PlayerSheet)` (guest; envio ~800 ms após a última edição; um envio em voo por vez);
  - `dismissSheetNotice()`;
  - `sheetSaving: boolean` exposto.
  - `session.mySheet` passa a ser `sheetDisplayed(...)`.

- [ ] **Step 1: Testes que falham.**
  - `sheetPolicy`:
    - travada ignora mudança de nome/magias novas mas aplica `used`, `current`, `prepared` com limites;
    - liberada aplica nome/magias/features;
    - campos protegidos (`notes`, `pin`, `hpCurrent`, `conditions`, `worldId`, `id`) nunca mudam mesmo vindo na mensagem;
    - `incoming` não-objeto, `spells` com 301 itens, nome com 201 caracteres (cortado ou recusado — escolha e teste), `level: Infinity` → `null`;
    - magia de formato antigo em `incoming` é normalizada.
  - `sheetSync`:
    - edição → `sheetTakeSend` gera msg com `baseVersion` atual e trava novos envios até `sheetOnSaved`;
    - edição durante voo é enviada depois do `SAVED` com a versão nova;
    - `sheetOnRemote` com versão nova descarta local e põe aviso;
    - com a mesma versão mantém local e pede reenvio.
- [ ] **Step 2:** falham.
- [ ] **Step 3:** implementar `sheetPolicy.ts`, `sheetSync.ts`, `characterEvents.ts`, `patchCharacterDB`. Testes passam.
- [ ] **Step 4: Host em `sessionContext.tsx`.**
  - `sheetVersionsRef: Map<characterId, number>`, que começa em 1 no primeiro `MY_SHEET`. `MY_SHEET` leva `version`; após ele, enviar `SHEET_LOCK { unlocked: sheetUnlocked[id] ?? false }`.
  - `SHEET_UPDATE` processado numa `createSerialQueue`:
    - personagem do remetente;
    - `baseVersion` diferente da atual → reenvia `MY_SHEET` atual (lido do SQLite);
    - senão `patchCharacterDB(id, c => applyPlayerSheetUpdate(c, msg.sheet, unlocked))`;
    - `null` → reenvia `MY_SHEET`;
    - ok → versão+1, `SHEET_SAVED { rev, version }`, `assignCharacter(peerId, id, toAssignedCharacter(char, avatars))`, `emitCharacterSaved(char, 'player')`.
  - Assina `onCharacterSaved`: fonte `'master'` de personagem vinculado a peer conectado → versão+1 e `MY_SHEET` (debounce 800 ms por personagem) + resumo via `assignCharacter`.
  - `setSheetUnlocked`: atualiza estado, envia `SHEET_LOCK` ao peer do personagem (se conectado) e loga `` `Ficha de ${nome} liberada para edição.` `` / `` `Ficha de ${nome} travada.` ``.
- [ ] **Step 5: Guest.** `MY_SHEET` → `sheetOnRemote` (reenvio se pedido), `SHEET_SAVED` → `sheetOnSaved` e envia o próximo, `SHEET_LOCK` → `mySheetUnlocked`. Ao reconectar com local pendente, segue a regra de `sheetOnRemote`.
- [ ] **Step 6: Telas do mestre.**
  - `CharacterList`: `handleChange` emite `'master'` após gravar; assina `onCharacterSaved` e troca a ficha na lista (inclusive a aberta no editor).
  - `MasterDashboard`: `persistCharacterPatch` e a gravação do fim de combate usam `patchCharacterDB` + `emitCharacterSaved(char, 'live')`; assina `onCharacterSaved` para atualizar `characters`.
  - Cadeado no `PeersPanel`: botão em cada cartão de jogador com personagem. `🔒` com `title="Ficha travada — clique para liberar edição"`, ou `🔓` com `title="Ficha liberada para edição — clique para travar"`. Área de toque ≥ 32 px.
- [ ] **Step 7:** `npm test` e `npm run build` passam.
- [ ] **Step 8: Commit** `feat(sessao): ficha sincronizada com o mestre e cadeado de edição`.

---

### Task 6: Ficha do jogador — magias, contadores, cadeado e editor

**Files:**
- Modify: `src/components/Session/SessionGuestShell/PlayerSheetView.tsx` (+ CSS), `src/components/Characters/CharacterSheet/CharacterSheet.tsx` (+ CSS), `src/components/Characters/SpellCompendium/SpellCompendium.tsx` se precisar de ajuste no celular.
- Create (se útil): `src/session/sheetAdapter.ts` com `toEditableCharacter(sheet: PlayerSheet): Character` e `fromEditableCharacter(c: Character, avatarDataUrl?: string): PlayerSheet` + teste em `tests/session/sheetAdapter.test.ts` (ida e volta preserva a ficha).

**Interfaces:**
- Consumes: `editMySheet`, `session.mySheetUnlocked`, `session.sheetNotice`, `dismissSheetNotice`, `sheetSaving` (Tarefa 5); `spellCastRolls`, `freeSlotLevels`, `SpellCardView` (Tarefa 3).
- Produces: `CharacterSheet` ganha `mode?: 'master' | 'player'` e `backLabel?: string`.

- [ ] **Step 1: Contadores** (valem com a ficha travada, via `editMySheet`):
  - tocar num pip de espaço alterna usado/livre;
  - recursos com − / + (0..max);
  - caixa "preparada" na lista de magias.
- [ ] **Step 2: Magias na ficha do jogador.**
  - Lista por círculo. Tocar no nome abre/fecha o `SpellCardView`.
  - Botão **▶ Conjurar**, sempre (preparada ou truque).
  - Truque rola direto.
  - Magia de círculo:
    - abre escolha de círculo com `freeSlotLevels`, padrão o menor;
    - lista vazia → botão "Sem espaços livres" desabilitado;
    - ritual → opção "Como ritual (sem gastar espaço)".
  - Ao confirmar:
    - gasta o espaço (`editMySheet` com `used + 1`), exceto ritual;
    - `sendPlayerAction(plan.announce)`;
    - `rollDice(r.notation, r.label)` para cada rolagem;
    - contexto: `level`, `spellAttackBonus`, `spellSaveDC`, `spellMod = spellcastingAbility ? abilityMod(abilities[...]) : 0`.
- [ ] **Step 3: Cadeado no topo da ficha** (abaixo do hero).
  - Travada: `🔒 Travada pelo mestre`.
  - Liberada: `🔓 Edição liberada` + botão `✏️ Editar ficha`.
  - Estado de gravação: "Salvando…" enquanto `sheetSaving`, "Salvo" depois.
  - `sheetNotice` aparece como faixa com ✕ (`dismissSheetNotice`).
- [ ] **Step 4: Editor em modo player.** `✏️ Editar ficha` abre o `CharacterSheet` (`mode="player"`, `backLabel="✓ Concluir"`) ocupando o painel/aba Ficha.
  - Com `onChange` → `editMySheet(fromEditableCharacter(...))`.
  - No modo `player`:
    - sem campo de PIN e sem seletor de avatar;
    - sem o campo "Notas do Mestre" na aba Notas;
    - PV atuais, PV temporários, condições, exaustão e salvaguardas contra a morte aparecem só para leitura;
    - o rolador da faixa do topo continua local.
  - Se `mySheetUnlocked` virar `false` com o editor aberto: fecha e mostra a faixa "O mestre travou a ficha." (usar `sheetNotice` local ou estado próprio).
- [ ] **Step 5: Celular ≤ 767 px** (`CharacterSheet.module.css` + `SpellCard`/`SpellCompendium`):
  - barra de sub-abas com rolagem horizontal;
  - grids com 1–2 colunas;
  - inputs com `font-size: 16px`;
  - nenhum elemento mais largo que a tela a 360 px.
- [ ] **Step 6:** `npm test` e `npm run build` passam.
- [ ] **Step 7: Commit** `feat(sessao): magias, contadores e edição da ficha no celular`.

---

### Task 7: Verificação no navegador e documentação

**Files:**
- Modify: `CLAUDE.md` (nova seção "Fase 15.3 — Ficha editável, magias e rolagens com nome", ajustes nas Regras de Negócio "Log de Interações vs. Chat" e "Fichas e Permissões de Guest", árvore de arquitetura, tabela de mensagens)

- [ ] **Step 1: Ambiente.** `npm run dev`, mais `playwright-core` + Chrome do sistema, num script **fora do projeto** (scratchpad). Mestre em desktop 1400×900 com o mundo-demo Vháleth e sessão nova; jogador Lyanea (PIN 2222) em iPhone 13 emulado; jogador Alaric (PIN 1111) em desktop.
- [ ] **Step 2: Cenários** (registrar passa/falha com print quando falhar):
  1. Perícia "Furtividade" no celular → Rolagens do mestre e do outro jogador mostram "Furtividade"; o Log do jogador **não** tem anúncio do teste.
  2. Ataque → duas entradas ("— ataque", "— dano") em Rolagens e "usou …" no Log.
  3. Mestre: compêndio abre, busca "bola" acha "Bola de Fogo", filtro 3º círculo + Mago funciona, Adicionar põe na ficha e mostra "✓ na ficha"; cartão mostra alcance "45 metros".
  4. Mestre cria característica com descrição → aparece na ficha do jogador (via `MY_SHEET`) em "Habilidades e Talentos".
  5. Jogador com ficha travada: não vê "✏️ Editar ficha"; conjura magia de círculo → espaço gasto no celular e no PC do mestre; rolagens com rótulo de círculo.
  6. Mestre libera 🔓 → jogador vê "✏️ Editar ficha", muda o nome de um ataque → PC do mestre (Fichas) mostra a mudança.
  7. Conflito: jogador edita e o mestre edita o mesmo personagem antes do envio → celular mostra o aviso e fica com a versão do mestre.
  8. Mestre trava com o editor aberto no celular → editor fecha com "O mestre travou a ficha."
  9. Celular 360×640: editor e compêndio sem rolagem lateral (`scrollWidth === clientWidth`), ✕ visível.
  10. Ficha antiga: sessão retomada/mundo existente abre sem erro de console.
- [ ] **Step 3:** corrigir o que falhar (commits `fix(...)`), repetir os cenários afetados.
- [ ] **Step 4:** atualizar `CLAUDE.md` (inclui atribuição CC-BY e a nota de que magias fora do SRD não entram) e commitar `docs: registra ficha editável, magias e rolagens com nome`.
