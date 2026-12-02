# Ficha interativa — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Ficha inteira interativa: escolhas (classe/subclasse/nível/raça/antecedente/talentos/inventário) a partir do conteúdo do SRD em pt-BR + biblioteca própria, calculadora com ajuste manual (✎/❗), registro de alterações do jogador com desfazer.

**Architecture:** Regras puras em `src/rules/` (calculadora, conversão de fichas antigas, diff do registro) testadas com `node --test`. Conteúdo do SRD em JSON pt-BR carregado sob demanda. Números calculados continuam gravados nos campos atuais do `Character` (compatibilidade com sessão/combate/mapa). Escolhas em `Character.build`, ajustes em `Character.overrides`.

**Tech Stack:** React 18 + Vite 5 + TS 5 + CSS Modules, PeerJS, wa-sqlite. Sem dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-02-ficha-interativa-design.md`

## Global Constraints

- Sem dependência nova; sem `any`; CSS Modules; reducer puro; ops SQLite só via `dbRun`/`dbQuery`.
- Testes em `tests/rules/` ou `tests/session/` ou `tests/data/`, importando `.ts` com extensão; `node:test` + `node:assert/strict`; sem lookbehind em regex.
- `npm test` e `npm run build` (build pelo PowerShell — Git Bash quebra um `import.meta.glob`, pré-existente) passam ao fim de cada tarefa.
- Host autoritativo: personagem do remetente vem de `getPeerInfo(from).characterId`. Campos protegidos do jogador (já em `sheetPolicy.ts`) continuam protegidos; `build`/`inventory`/`coins`/`overrides` são editáveis com a ficha liberada.
- Textos da interface em pt-BR, exatos quando a tarefa fixa. Medidas: peso em kg, distância em metros nos textos do conteúdo; o deslocamento da ficha continua em pés (campo existente).
- Celular ≤ 767 px sem rolagem lateral a 360 px; campos com fonte 16 px; alvos de toque ≥ 44 px.
- Não usar a porta 4173/4174 (servidores de teste do usuário).
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Ficha antiga (sem `build`) aberta no mestre/celular: converte sem perder nenhum número (tudo que difere vira ajuste sem ❗) — Tarefa 1 testa a conversão.
2. Ajuste manual + mudança de escolha (subir de nível, trocar armadura): valor ajustado preservado, ❗ aparece só quando o cálculo muda, "Manter" limpa o ❗ até o próximo cálculo diferente — Tarefa 1.
3. Conteúdo próprio removido/ausente no celular (id que não existe mais no catálogo): a ficha abre, mostra o nome guardado e não quebra o cálculo — Tarefas 1 e 3.
4. `SHEET_UPDATE` com `build`/`inventory`/`overrides` malformados ou enormes: host recusa sem quebrar; ficha travada só aceita equipar/desequipar e diminuir quantidade — Tarefa 5.
5. Desfazer no registro quando o campo mudou de novo: pede confirmação e não sobrescreve calado — Tarefa 6.

---

### Task 1: Modelo, conteúdo (tipos) e calculadora

**Files:**
- Create: `src/rules/content.ts` (tipos do conteúdo + `Content` + `buildContent`), `src/rules/engine.ts` (calculadora), `src/rules/overrides.ts` (ajustes/alertas), `src/rules/migrate.ts` (ficha antiga → build)
- Modify: `src/types/character.ts`, `src/session/normalizeCharacter.ts`, `src/session/playerSheet.ts` (se precisar)
- Test: `tests/rules/engine.test.ts`, `tests/rules/overrides.test.ts`, `tests/rules/migrate.test.ts` (com conteúdo de teste montado à mão no próprio teste: ex. Guerreiro, Mago, Bárbaro, Monge, Anão da Colina, Espada Longa, Cota de Malha, Escudo)

**Interfaces (Produces):**
```ts
// src/rules/content.ts
export interface ContentSource { kind: 'srd' | 'custom' }
export interface ClassLevel { level: number; profBonus: number; featureIds: string[]; spellSlots: number[] /*9 posições*/; cantripsKnown: number | null; spellsKnown: number | null; asi: boolean; specific: Record<string, number | string> }
export interface ContentClass extends ContentSource { id: string; name: string; hitDie: number; savingThrows: Ability5e[]; armorProf: string[]; weaponProf: string[]; toolProf: string[]; skillChoices: { choose: number; from: Skill5e[] }; spellcastingAbility: Ability5e | null; subclassIds: string[]; levels: ClassLevel[] }
export interface ContentSubclass extends ContentSource { id: string; classId: string; name: string; description: string; levels: { level: number; featureIds: string[] }[] }
export interface FeatureOption { id: string; name: string; description: string }
export interface ContentFeature extends ContentSource { id: string; name: string; description: string; level: number; classId: string | null; subclassId: string | null; options: { choose: number; items: FeatureOption[] } | null }
export interface ContentRace extends ContentSource { id: string; name: string; speed: number /*pés*/; size: string; abilityBonuses: Partial<Record<Ability5e, number>>; traitIds: string[]; languages: string[]; description: string; subraceIds: string[]; skillProfs: Skill5e[]; weaponProf: string[] }
export interface ContentSubrace extends ContentSource { id: string; raceId: string; name: string; description: string; abilityBonuses: Partial<Record<Ability5e, number>>; traitIds: string[] }
export interface ContentTrait extends ContentSource { id: string; name: string; description: string }
export interface ContentBackground extends ContentSource { id: string; name: string; description: string; skillProfs: Skill5e[]; toolProfs: string[]; languages: number; featureName: string; featureDescription: string }
export interface ContentFeat extends ContentSource { id: string; name: string; prerequisite: string; description: string }
export type ItemCategory = 'weapon' | 'armor' | 'gear' | 'tool' | 'mount' | 'magic'
export interface ContentItem extends ContentSource { id: string; name: string; category: ItemCategory; subcategory: string; weightKg: number; cost: { qty: number; unit: 'pc' | 'pp' | 'pe' | 'po' | 'pl' } | null; description: string;
  weapon?: { group: 'simple' | 'martial'; range: 'melee' | 'ranged'; damage: string; damageType: string; versatileDamage: string | null; rangeNormal: number | null; rangeLong: number | null; properties: string[] /*ids: finesse, versatile, thrown, two-handed, light, heavy, reach, loading, ammunition, special, monk*/ };
  armor?: { group: 'light' | 'medium' | 'heavy' | 'shield'; baseAc: number; dexBonus: boolean; maxDex: number | null; strMin: number; stealthDisadvantage: boolean };
  magic?: { rarity: string; attunement: boolean; type: string } }
export interface ContentData { classes: ContentClass[]; subclasses: ContentSubclass[]; features: ContentFeature[]; races: ContentRace[]; subraces: ContentSubrace[]; traits: ContentTrait[]; backgrounds: ContentBackground[]; feats: ContentFeat[]; items: ContentItem[]; spells: Spell[] }
export interface Content extends ContentData { byId: Map<string, unknown> /* lookups via helpers */ }
export function buildContent(srd: ContentData, custom: ContentData): Content
export function emptyContent(): ContentData
// helpers: getClass(c,id), getFeature(c,id), getItem(c,id) ... retornam undefined se não existe
```
```ts
// src/types/character.ts (acréscimos, todos opcionais na leitura e preenchidos por normalizeCharacter)
export interface CharacterBuild { classId: string | null; subclassId: string | null; raceId: string | null; subraceId: string | null; backgroundId: string | null; baseAbilities: CharacterAbilities; asi: Record<string /*nível*/, { kind: 'asi'; bonuses: Partial<Record<Ability5e, number>> } | { kind: 'feat'; featId: string }>; featIds: string[] /*talentos fora de ASI*/; featureChoices: Record<string /*featureId*/, string[]>; classSkills: Skill5e[] }
export interface InventoryItem { id: string; itemId: string | null; name: string; qty: number; equipped: boolean; attuned: boolean; notes: string }
export interface Coins { pc: number; pp: number; pe: number; po: number; pl: number }
export type OverrideKey = string // 'hpMax' | 'armorClass' | 'initiative' | 'speed' | 'proficiencyBonus' | 'spellSaveDC' | 'spellAttackBonus' | `slot:${1-9}` | `ability:${Ability5e}` | `resource:${id}` | `attack:${invId}:bonus` | `attack:${invId}:damage`
export interface Override { autoAck: number | string }
// Character ganha: build: CharacterBuild | null; inventory: InventoryItem[]; coins: Coins; overrides: Record<OverrideKey, Override>
// Attack ganha: source?: string ('item:<invId>' para automático); Feature ganha source pode ser 'auto:<id>' via campo autoId?: string; ClassResource ganha autoId?: string
```
```ts
// src/rules/engine.ts
export interface Derived { values: Record<OverrideKey, number | string>; abilities: CharacterAbilities; savingThrows: Ability5e[]; skillProfs: Skill5e[]; attacks: Attack[] /*automáticos*/; resources: ClassResource[] /*automáticos, max*/; features: Feature[] /*automáticos*/; spellSlots: Partial<Record<SpellSlotLevel, number>>; carriedKg: number; attunedCount: number }
export function computeDerived(char: Character, content: Content): Derived
export function applyBuild(char: Character, content: Content): Character  // grava automáticos nos campos (respeitando overrides), mantém current de recursos e used de espaços, mantém ataques/características manuais
// src/rules/overrides.ts
export interface SheetAlert { key: OverrideKey; label: string; auto: number | string; current: number | string }
export function sheetAlerts(char: Character, content: Content): SheetAlert[]
export function setOverride(char: Character, key: OverrideKey, value: number | string, content: Content): Character // grava valor + autoAck = automático atual
export function recalc(char: Character, key: OverrideKey, content: Content): Character // remove override, volta ao automático
export function keep(char: Character, key: OverrideKey, content: Content): Character // autoAck = automático atual
export function overrideLabel(key: OverrideKey, char: Character): string // "PV máximo", "CA", "Bônus de ataque (Espada Longa)", "Espaços de 3º círculo"...
// src/rules/migrate.ts
export function migrateToBuild(char: Character, content: Content): Character // build a partir de classe/raça digitadas (casamento por nome normalizado, inclusive feminino: Paladina/Feiticeira/Ladina/Humana/Meio-elfa…), baseAbilities = abilities − bônus raciais; todo valor que difere do cálculo vira override com autoAck = cálculo
```

**Regras de cálculo:** as da spec ("Decisões do executor"). Recursos automáticos (`autoId`):
- `rage` (Fúria, `rage_count`, recarga longa);
- `ki` (`ki_points`, curta);
- `sorcery` (Pontos de Feitiçaria, longa);
- `channel` (Canalizar Divindade, curta);
- `action-surge` (`action_surges`, curta);
- `indomitable` (longa);
- `bardic` (Inspiração de Bardo = mod CAR mín. 1; longa, curta a partir do 5º);
- `second-wind` (Retomar o Fôlego = 1, curta, guerreiro);
- `lay-on-hands` (Impor as Mãos = 5 × nível, longa);
- `wild-shape` (Forma Selvagem = 2, curta);
- `arcane-recovery` (1, longa).

Ataque Furtivo e Artes Marciais vão como característica com o valor do nível no nome (ex. "Ataque Furtivo (3d6)").

- [ ] **Step 1: testes que falham.**
  - Guerreiro 1 com CON 14 → PV 12; Guerreiro 5 com CON 14 → 12 + 4×(6+2) = 44.
  - Anão da Colina +1/nível.
  - CA: Cota de Malha + Escudo = 18; couro + DES 16 = 14; Bárbaro sem armadura DES 14 CON 16 = 15; Monge DES 16 SAB 14 = 15.
  - Mago 3: espaços [4,2]; CD = 8 + prof + INT.
  - Espada Longa equipada com FOR 16 prof 2 → bônus +5, dano "1d8+3", versátil "1d10+3"; Adaga (acuidade) com DES maior usa DES.
  - Override: setOverride hpMax 38 com auto 44 → valor 38, sem alerta; subir de nível (auto 52) → alerta {auto 52, current 38}; `keep` limpa; `recalc` volta a 52.
  - `applyBuild` preserva `used` dos espaços e `current` dos recursos; preserva ataques/características manuais.
  - `migrateToBuild` com ficha antiga "Paladina"/"Humana" e números quaisquer → nada muda nos números e nenhum alerta.
  - Ficha sem `build` (null) passa por `applyBuild` sem mudança.
- [ ] **Step 2:** falham. **Step 3:** implementar. **Step 4:** `npm test` + build passam.
- [ ] **Step 5: Commit** `feat(regras): calculadora da ficha, ajustes manuais e conversão de fichas antigas`.

---

### Task 2: Conteúdo do SRD em pt-BR

**Files:**
- Create: `src/data/srd/srdCore.json` (classes, subclasses, features, races, subraces, traits, backgrounds, feats), `src/data/srd/srdItems.json` (equipamento + itens mágicos), `src/data/srd/index.ts` (`loadSrdContent(): Promise<ContentData>` via `import()` dos dois JSON + `spells` de `loadSrdSpells`)
- Test: `tests/data/srdContent.test.ts`

**Fonte (pronta, fora do repo):** `C:/Users/gabri/AppData/Local/Temp/claude/90a25ec81f07fff2/db601944-d75b-4bf4-86a9-daffb7c193b8/scratchpad/srd/`
- `*.json` do 5e-bits (Classes, Subclasses, Levels, Features, Races, Subraces, Traits, Backgrounds, Feats, Equipment, Equipment-Categories, Magic-Items, Proficiencies, Languages, Weapon-Properties, Skills…);
- traduções em `lib/out/batch-*.json` (`{id, pt}`) casando com `lib/src/batch-*.json` (`{id, en}`). É um mapa texto-inglês → texto-pt para todo `name`/`desc`/etc;
- script de montagem no próprio scratchpad (não no repo).

**Regras de montagem:**
- Ids = `index` do SRD.
- Textos pelo mapa de tradução: `desc` = parágrafos juntados por `\n\n`.
- Pés → número em pés no campo `speed` de raça. Peso de item: lb × 0,45, arredondado em 2 casas → `weightKg`. Moedas: gp → po, sp → pp, cp → pc, ep → pe, pp → pl.
- `ClassLevel.spellSlots` vem de `spellcasting.spell_slots_level_1..9`; `asi = ability_score_bonuses` aumentou naquele nível; `specific = class_specific`.
- `skillChoices` vem de `proficiency_choices` de perícias (ids `skill-xxx` → `Skill5e` do app).
- Opções de habilidade vêm de `feature_specific.subfeature_options` ou `expertise_options`.
- Raça: `ability_bonuses`, `traits`, `languages`, `starting_proficiencies` (perícias/armas).
- Item mágico: `rarity.name` traduzido, `attunement` = o texto da 1ª linha de `desc` contém "requires attunement", `type` = 1ª linha.

- [ ] **Step 1: teste que falha** (lê os JSON):
  - 12 classes, 12 subclasses, 9 raças, 4 sub-raças, 1 antecedente, 1 talento, ≥ 230 itens não mágicos, ≥ 350 mágicos.
  - `fighter.hitDie` 10; `wizard` nível 3 `spellSlots` começa com [4,2].
  - `longsword`: dano 1d8, versátil 1d10, tipo "cortante".
  - `chain-mail`: pesada, CA 16, FOR 13.
  - `hill-dwarf` existe; textos sem "feet"/" lb.".
- [ ] **Step 2–4:** montar, testar, build. Confirmar chunks separados no relatório do build.
- [ ] **Step 5: Commit** `feat(fichas): conteúdo do SRD em português (classes, raças, itens)`.

---

### Task 3: Biblioteca de conteúdo próprio + carregamento do conteúdo

**Files:**
- Create: `src/utils/customContentDB.ts` (tabela `custom_content (id TEXT PK, world_id TEXT, kind TEXT, data_json TEXT)` + índice; `loadCustomContentDB(worldId)`, `upsertCustomContentDB`, `deleteCustomContentDB`), `src/components/Characters/ContentLibrary/` (tela "📚 Biblioteca"), `src/rules/useContent.ts` (hook)
- Modify: `src/utils/db.ts` (`_boot` cria a tabela), `src/components/Characters/CharacterList/CharacterList.tsx` (sub-vista Biblioteca ao lado de Avatares), `src/net/protocol.ts` (`CONTENT_LIBRARY { data: ContentData }` host → guest), `src/store/sessionContext.tsx` (host envia ao entrar e a cada mudança da biblioteca; guest guarda em `SessionState.customContent`)

**Interfaces:**
- Produces:
  - `useContent(): Content | null` — mestre: SRD + biblioteca do mundo ativo; jogador: SRD + `session.customContent`.
  - `emitCustomContentChanged()` (ou evento equivalente) para o host reenviar.

**Biblioteca — tela com abas por tipo:**
- Subclasses: classe-mãe, nome, descrição, habilidades por nível (nível, nome, descrição).
- Raças: deslocamento, tamanho, bônus de atributo, traços com nome/descrição.
- Sub-raças: raça-mãe.
- Antecedentes: perícias, ferramentas, idiomas, característica.
- Talentos: pré-requisito, descrição.
- Itens: categoria e campos de arma/armadura/mágico.
- Magias: reusa `SpellEditor`.

Lista + "+ Novo" + editar/excluir; selo "Próprio". O conteúdo próprio recebe ids `custom:<uuid>` e `kind: 'custom'`.

- [ ] **Step 1:** teste puro de `buildContent` (mescla SRD + próprio; id próprio não colide; item ausente → undefined) e de validação do `CONTENT_LIBRARY` recebido (rejeita malformado).
- [ ] **Step 2–4:** implementar; build. **Step 5: Commit** `feat(fichas): biblioteca de conteúdo próprio do mestre`.

---

### Task 4: Ficha interativa — escolhas, progressão e ajustes (✎/❗)

**Files:** `src/components/Characters/CharacterSheet/CharacterSheet.tsx` (+ CSS; dividir em arquivos por aba se crescer), novos componentes em `src/components/Characters/CharacterSheet/` (`Picker`, `OverrideField`, `AlertsBanner`)

**Comportamento:**
- **Aba Básico:**
  - seletores de Classe, Subclasse (só a partir do nível em que a classe ganha subclasse), Nível (1–20, botão "Subir de nível" mostra o que ganhou), Raça, Sub-raça e Antecedente;
  - cada seletor abre lista com busca e descrição completa antes de escolher; o conteúdo próprio aparece com selo "Próprio";
  - o texto livre antigo de classe/raça só aparece se não houver escolha.
- **Atributos:** valores-base editáveis; bônus raciais e de Aumento no Valor de Atributo mostrados; total calculado. Nos níveis com aumento: escolher "+2 em um / +1 em dois" ou um talento (lista).
- **Perícias da classe:** escolher N da lista da classe.
- **Opções de habilidade** (Estilo de Luta, Especialização…): seletor dentro da habilidade.
- **Campos com ✎/❗** (via `OverrideField`): PV máximo, CA, Iniciativa, Deslocamento, Proficiência, CD de magia, Ataque mágico, espaços por círculo, atributos finais, máximo de cada recurso automático, bônus/dano de cada ataque automático. Editar à mão = `setOverride`. ✎ quando ajustado; ❗ quando `sheetAlerts` lista a chave. Tocar no ❗ abre a janela com o texto e botões exatos:
  > **{label}**
  > Calculado agora: **X** · Seu valor: **Y**
  > [Recalcular (X)] [Manter Y]
- **Faixa de alertas** no topo: "❗ N valores ajustados à mão ficaram diferentes do cálculo: a, b, c" (nomes clicáveis levam ao campo) + botão "Revisar todos" (lista com Recalcular/Manter por item).
- **Recálculo:** toda mudança passa por `applyBuild` antes do `onChange`.
- **Habilidades e Talentos:** automáticas com selo da origem (Classe/Subclasse/Raça/Antecedente/Talento), só leitura; manuais como hoje.
- Funciona no modo `master` e `player`. A 360 px, nada passa da largura.

- [ ] Steps: testes puros novos se surgir lógica (ex.: quais níveis têm aumento, quando a subclasse libera); implementar; build; **Commit** `feat(fichas): ficha interativa com escolhas, progressão e ajustes`.

---

### Task 5: Equipamento, ataques automáticos e ficha do jogador

**Files:** nova aba "🎒 Equipamento" no `CharacterSheet`; `PlayerSheetView.tsx`; `src/session/sheetPolicy.ts` (+testes); `src/store/sessionContext.tsx` (host roda `applyBuild` após a política quando tem conteúdo)

**Comportamento:**
- **Inventário:**
  - "+ Adicionar item" abre o catálogo, com busca, filtro por categoria (Armas, Armaduras, Equipamento, Ferramentas, Montarias, Itens mágicos) e descrição; há também "Item livre";
  - cada item tem quantidade, ✓ Equipado (armas/armaduras/escudo), 🔗 Sintonizado (itens que exigem; máx. 3, aviso ao passar), notas e excluir;
  - mostra o peso total em kg e as moedas pc/pp/pe/po/pl.
- **Armas e armaduras:**
  - arma equipada vira ataque automático (com ✎/❗ em bônus e dano);
  - armadura/escudo equipados definem a CA;
  - armadura pesada com FOR abaixo do mínimo mostra aviso; desvantagem em Furtividade mostra aviso.
- **Ficha do jogador:**
  - seção "🎒 Equipamento": lista, equipar/desequipar e − de quantidade, que funcionam com a ficha **travada**;
  - os ataques automáticos aparecem em Ataques e rolam com rótulo como os outros;
  - a faixa de ❗ também aparece.
- **Política travada:** aceita também `inventory[i].equipped` e diminuir `inventory[i].qty` (casado por id).
- **Política liberada:** valida `build` (ids string ≤ 120; mapas ≤ 50 entradas), `inventory` (≤ 300 itens), `coins` (inteiros 0–10.000.000), `overrides` (≤ 200 chaves; `autoAck` número finito ou texto ≤ 50).
- **Host:** depois de aceitar, roda `applyBuild(result, content)` quando o conteúdo está carregado, para a CA/ataques refletirem o que foi equipado.

- [ ] Steps:
  - testes da política (travada: equipar ok, aumentar qty recusado; liberada: build malformado → null);
  - implementar; build;
  - **Commit** `feat(fichas): inventário, ataques automáticos e equipamento no celular`.

---

### Task 6: Registro de alterações com desfazer

**Files:** `src/rules/sheetDiff.ts` (+teste), `src/utils/storageDB.ts` ou novo módulo (tabela `sheet_changes (id TEXT PK, world_id TEXT, character_id TEXT, ts TEXT, data_json TEXT)` + índice; manter as 200 mais novas por personagem), `src/store/sessionContext.tsx`, `src/components/Session/MasterDashboard/ChangesPanel.tsx` (+CSS), `ConnectionBar` (botão 📋)

**Interfaces:**
```ts
export interface SheetChange { id: string; path: string /*ex. 'hpMax', 'inventory:<id>', 'build.classId', 'override:hpMax'*/; label: string /*pt-BR*/; before: unknown; after: unknown; kind: 'edit' | 'counter' | 'override' }
export interface SheetChangeEntry { id: string; characterId: string; characterName: string; ts: string; changes: SheetChange[] }
export function diffSheets(before: Character, after: Character, content: Content | null): SheetChange[]
export function revertChange(current: Character, change: SheetChange): { result: Character; conflict: boolean } // conflict = valor atual ≠ change.after
```
- **Quando gravar:** o host grava uma entrada a cada `SHEET_UPDATE` aceito, com o diff da ficha guardada antes × depois.
  - `counter`: espaços usados, recursos atuais, preparada, quantidade, equipado.
  - `override`: Recalcular/Manter.
- **Painel 📋 "Alterações dos jogadores":**
  - filtro por personagem; caixa "Mostrar contadores de jogo" (desmarcada);
  - cada linha: "HH:MM · Nome · Campo: antes → depois" + "↩ Desfazer".
- **Desfazer:**
  - aplica `revertChange` via `patchCharacterDB` com origem `master` (sobe versão, reenvia `MY_SHEET`);
  - com conflito, pede confirmação: "Este campo mudou depois. Desfazer mesmo assim?";
  - a linha desfeita fica marcada "desfeito".
- **Labels:** "PV máximo: 38 → 44", "Item adicionado: Espada Longa", "Magia removida: Bola de Fogo", "Classe: Guerreiro → Mago", "CA: ajustado 18 (auto 16)".

- [ ] Steps: testes de `diffSheets`/`revertChange`; implementar; build; **Commit** `feat(sessao): registro de alterações do jogador com desfazer`.

---

### Task 7: Mundo-demo, verificação no navegador e documentação

- **Mundo-demo:** os 5 PCs ganham `build` (classe/raça/antecedente do SRD quando houver), inventário com as armas/armadura deles e moedas. Os números atuais que diferirem do cálculo viram ajustes (via `migrateToBuild`), ou se ajusta o build para bater.
- **Verificação:** playwright-core + Chrome do sistema (script fora do repo), com mestre desktop e jogador iPhone emulado. Cenários:
  - escolher classe/raça/nível no celular (ficha liberada) → PV/CA/espaços mudam;
  - ajustar PV à mão → ✎; subir de nível → ❗, janela, Manter e Recalcular;
  - adicionar arma do catálogo e equipar → ataque automático rola com rótulo;
  - equipar armadura → CA muda (ficha travada permite);
  - biblioteca: mestre cadastra uma subclasse própria → aparece no seletor do celular;
  - registro: mestre vê "PV máximo: … → …" e desfaz;
  - ficha antiga abre sem alerta;
  - 360 px sem rolagem lateral.
- **CLAUDE.md:** nova "Fase 16 — Ficha interativa".
- **Commit** `docs: registra ficha interativa`.
