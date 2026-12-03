# Painel de Dados do Jogador & Aba Rolagens — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Botão 🎲 no mapa do jogador abre um painel de dados completo; todas as rolagens da mesa vão para uma nova aba "Rolagens".

**Architecture:** A rolagem da sessão vira regra pura em `src/session/dice.ts` (várias parcelas + keep highest/lowest, RNG injetável). As entradas de log de dado passam a carregar `diceNotation/diceTotal/diceBreakdown`; a visão do jogador ganha um feed `RollsFeed` (`type === 'dice'`) e o `LogFeed` deixa de mostrar dados. O painel (`DicePanel`) monta a notação e chama `rollDice` do store — mesma mensagem `DICE_ROLL` de hoje.

**Tech Stack:** React 18 + TypeScript + CSS Modules; testes `node --test` (Node roda `.ts` direto; imports com extensão `.ts`).

**Spec:** `docs/superpowers/specs/2026-12-01-painel-de-dados-design.md`

## Global Constraints

- Sem dependências novas. Sem `any`. CSS Modules por componente; variáveis do tema (`--gold`, `--bg-card`, etc.).
- Protocolo inalterado: `DICE_ROLL { peerId, playerName, notation, total, rolls, breakdown }`.
- Dados do painel: d4, d6, d8, d10, d12, d20, d100; contador 0–20 por dado.
- Vantagem/Desvantagem só quando há exatamente 1d20: notação `2d20kh1` / `2d20kl1`.
- Rótulos (copy exata): botão `🎲` com `aria-label="Rolar dados"`; segmento `Rolagens`; seção PC `🎲 Rolagens`; botões `Rolar`, `Limpar`; opções `Normal`, `Vantagem`, `Desvantagem`; feed vazio `Nenhuma rolagem ainda.`
- O que já funciona continua: `1d20+5`, `d8`, `2d6-1`, `1d20` (o `PlayerSheetView` rola `1d20${mod}` e anuncia).
- Feed do mestre (`MasterDashboard`) inalterado (continua vendo tudo junto).
- Celular = layout ≤ 767px (`MobileShell`); campos com fonte 16px (sem zoom no iOS); áreas de toque ≥ 44px no painel.

## Review Focus

- Bônus digitado vazio, só "-", ou texto: deve contar como 0 e nunca gerar notação inválida (teste em Task 1 para `buildNotation` com bônus 0/negativo; Task 3 trata o campo).
- Notação malformada ou abusiva (`1000d6`, `1d1`, `d`, `2d6++3`, 30 parcelas) → `null`, sem travar (testes Task 1).
- Vantagem selecionada e depois d20 ≠ 1 → a rolagem não pode virar `2d20kh1` com outros d20 somados (teste Task 1 em `buildNotation`).
- Rolagens antigas no log (sem `diceTotal`) e rolagens do mestre/outros jogadores aparecem na aba Rolagens (Task 2: fallback para `text`).
- Painel aberto no celular não pode ficar atrás das abas do rodapé nem do teclado; Esc/toque no fundo fecha (Task 3, verificado em Task 4).

---

### Task 1: Regra pura de rolagem

**Files:**
- Create: `src/session/dice.ts`
- Create: `tests/session/dice.test.ts`
- Modify: `src/store/sessionContext.tsx:55-81` (remover `DiceResult`/`parseDiceRoll` locais; importar e re-exportar de `../session/dice`)

**Interfaces:**
- Produces:
  - `export interface DiceResult { notation: string; rolls: number[]; modifier: number; total: number; breakdown: string }` (mesmo formato de hoje; `rolls` = dados mantidos, achatados na ordem das parcelas)
  - `export function parseDiceRoll(notation: string, rand?: (sides: number) => number): DiceResult | null` — `rand` padrão `Math.floor(Math.random()*sides)+1`
  - `export const DIE_SIDES = [4, 6, 8, 10, 12, 20, 100] as const; export type DieSides = typeof DIE_SIDES[number]`
  - `export type D20Mode = 'normal' | 'advantage' | 'disadvantage'`
  - `export function buildNotation(counts: Partial<Record<DieSides, number>>, bonus: number, d20Mode: D20Mode): string | null`
  - `export function formatNotation(notation: string): string` — exibição com espaços: `'2d6+1d8+3'` → `'2d6 + 1d8 + 3'`, `'1d20-2'` → `'1d20 - 2'`

**Gramática:** espaços ignorados, minúsculas. Parcelas separadas por `+`/`-` (primeira pode ter sinal). Parcela = `[N]dS[(kh|kl)K]` ou inteiro. Limites: 1 ≤ N, total de dados ≤ 100, 2 ≤ S ≤ 10000, 1 ≤ K ≤ N, até 20 parcelas; fora disso → `null`. Parcela de dado com sinal `-` subtrai sua soma.

**Breakdown:** parcelas na ordem, unidas por ` + `/` - `; dado → `NdS [a, b]` (descartados como `✗x` dentro dos colchetes, ex. `2d20kh1 [17, ✗3]`); constante → número; termina em ` = total`. Ex.: `2d6 [4, 5] + 1d8 [5] + 3 = 17`. `notation` = normalizada (minúsculas, sem espaços).

- [ ] **Step 1: Write the failing tests** (`tests/session/dice.test.ts`, RNG fixo via fila `seq(...values)`)

```ts
test('1d20+5 com rand 14 → total 19', () => {
  const r = parseDiceRoll('1d20+5', seq(14))!;
  assert.equal(r.total, 19); assert.deepEqual(r.rolls, [14]); assert.equal(r.modifier, 5);
  assert.equal(r.notation, '1d20+5');
});
test('d8 sem quantidade vale 1d8', () => assert.equal(parseDiceRoll('d8', seq(3))!.total, 3));
test('várias parcelas: 2d6+1d8-1d4+3', () => {
  const r = parseDiceRoll('2d6 + 1d8 - 1d4 + 3', seq(4, 5, 5, 2))!;
  assert.equal(r.total, 4 + 5 + 5 - 2 + 3);
  assert.equal(r.breakdown, '2d6 [4, 5] + 1d8 [5] - 1d4 [2] + 3 = 15');
});
test('vantagem 2d20kh1 mantém o maior', () => {
  const r = parseDiceRoll('2d20kh1', seq(3, 17))!;
  assert.equal(r.total, 17); assert.deepEqual(r.rolls, [17]);
  assert.equal(r.breakdown, '2d20kh1 [17, ✗3] = 17');
});
test('desvantagem 2d20kl1+2 mantém o menor', () => assert.equal(parseDiceRoll('2d20kl1+2', seq(3, 17))!.total, 5));
test('modificador negativo: 2d6-1', () => assert.equal(parseDiceRoll('2d6-1', seq(1, 1))!.total, 1));
for (const bad of ['', 'd', '1d1', '101d6', '2d6++3', 'abc', '3d6kh4', '1d20+x', Array(21).fill('1').join('+')])
  test(`inválida: ${JSON.stringify(bad)}`, () => assert.equal(parseDiceRoll(bad), null));
test('buildNotation ordena por dado e soma bônus', () =>
  assert.equal(buildNotation({ 8: 1, 6: 2 }, 3, 'normal'), '2d6+1d8+3'));
test('buildNotation bônus negativo', () => assert.equal(buildNotation({ 20: 1 }, -2, 'normal'), '1d20-2'));
test('buildNotation vantagem com 1d20', () => assert.equal(buildNotation({ 20: 1, 6: 1 }, 0, 'advantage'), '1d6+2d20kh1'));
test('buildNotation desvantagem com 1d20', () => assert.equal(buildNotation({ 20: 1 }, 1, 'disadvantage'), '2d20kl1+1'));
test('buildNotation ignora vantagem quando d20 ≠ 1', () => assert.equal(buildNotation({ 20: 2 }, 0, 'advantage'), '2d20'));
test('buildNotation sem dados → null', () => assert.equal(buildNotation({ 6: 0 }, 5, 'normal'), null));
test('toda notação do buildNotation é aceita pelo parseDiceRoll', () =>
  assert.ok(parseDiceRoll(buildNotation({ 4: 20, 100: 20, 20: 1 }, -7, 'advantage')!)));
test('formatNotation põe espaços', () => assert.equal(formatNotation('2d6+1d8-3'), '2d6 + 1d8 - 3'));
```

- [ ] **Step 2: Run** `npm test` — Expected: FAIL (módulo `src/session/dice.ts` não existe)
- [ ] **Step 3: Implement** `src/session/dice.ts` conforme Interfaces/Gramática/Breakdown (sem React, sem DOM).
- [ ] **Step 4: Run** `npm test` — Expected: todos passam (os 65 anteriores + novos)
- [ ] **Step 5: Wire** `sessionContext.tsx`: apagar as linhas 55-81, `import { parseDiceRoll, type DiceResult } from '../session/dice';` e `export { parseDiceRoll, type DiceResult };` (mantém quem importa do store). Run `npm run build` — Expected: sem erros.
- [ ] **Step 6: Commit** `feat(dados): rolagem com varias parcelas e vantagem/desvantagem`

---

### Task 2: Aba Rolagens e dados fora do Log

**Files:**
- Modify: `src/store/sessionContext.tsx` (os 3 `_addLog(..., 'dice', ...)`: `rollDice` ~1233-1239, host recebendo `DICE_ROLL` ~675-679, guest recebendo `DICE_ROLL` ~955-959)
- Modify: `src/components/Session/SessionGuestShell/tablePanels.tsx` (`LogFeed`, novo `RollsFeed`)
- Modify: `src/components/Session/SessionGuestShell/MobileShell.tsx` (`ChatView` + segmentos)
- Modify: `src/components/Session/SessionGuestShell/SessionGuestShell.tsx` (`GuestSidePanel`: nova seção)
- Modify: `src/components/Session/SessionGuestShell/SessionGuestShell.module.css` (estilos do item de rolagem)

**Interfaces:**
- Consumes: `formatNotation` (Task 1)
- Produces: `export function RollsFeed()` em `tablePanels.tsx`

- [ ] **Step 1:** Nos 3 pontos, passar `extra = { diceNotation: notation, diceTotal: total, diceBreakdown: breakdown }` ao `_addLog`, e unificar o texto para `` `${playerName} rolou ${notation}: ${total} (${breakdown})` `` (o local hoje usa `**${total}**`, que aparece literal).
- [ ] **Step 2:** `LogFeed` filtra `e.type !== 'chat' && e.type !== 'dice'`. `RollsFeed` lista `type === 'dice'`, mais recente no topo, vazio `Nenhuma rolagem ainda.`; cada item: nome de quem rolou, hora, total em destaque (dourado, grande), `formatNotation(diceNotation)` e o detalhe (`diceBreakdown`). Sem `diceTotal` (entradas antigas) → mostra `entry.text`.
- [ ] **Step 3:** `MobileShell`: `type ChatView = 'chat' | 'rolls' | 'log' | 'table'`; segmentos na ordem `Chat | Rolagens | Log | Mesa`; `rolls` → `<RollsFeed />`. `GuestSidePanel`: seção `🎲 Rolagens` com `<RollsFeed />` entre "Log de Interações" e "💬 Chat".
- [ ] **Step 4: Run** `npm test` e `npm run build` — Expected: tudo passa, zero erros de tipo
- [ ] **Step 5: Commit** `feat(sessao): aba Rolagens reune todas as rolagens da mesa`

---

### Task 3: Painel de dados e botão 🎲 no mapa

**Files:**
- Create: `src/components/Session/SessionGuestShell/DicePanel.tsx` + `DicePanel.module.css`
- Modify: `src/components/Session/BattleMap/GuestBattleView.tsx` (botão na toolbar e também no estado vazio "O mestre ainda não ativou um grid")

**Interfaces:**
- Consumes: `DIE_SIDES`, `DieSides`, `D20Mode`, `buildNotation`, `formatNotation` (Task 1); `rollDice` do `useSessionStore()` (retorna `DiceResult | null`)
- Produces: `export function DicePanel({ onClose }: { onClose: () => void })`

- [ ] **Step 1: Implement `DicePanel`:** estado local `counts`, `bonus` (texto do campo; `parseInt` inválido/vazio → 0), `d20Mode`, `last: DiceResult | null`. Grade com os 7 dados (rótulo `d4`…`d100`, − / contador / +, 0–20). Bônus: − / campo numérico (`inputMode="numeric"`, fonte 16px) / +. Seletor `Normal | Vantagem | Desvantagem` desabilitado quando `counts[20] !== 1`. Prévia `formatNotation(buildNotation(...))` ou "Escolha os dados". `Rolar` (desabilitado sem notação) chama `rollDice(notação)` e guarda em `last`; `Limpar` zera contadores, bônus, modo e `last`. Resultado: total grande + detalhe. Título "🎲 Dados" com ✕ (`aria-label="Fechar"`). `role="dialog"`, `aria-modal`, Esc e toque no fundo fecham. CSS: overlay `position: fixed; inset: 0` com `z-index` acima das abas do `MobileShell`; ≤ 767px folha presa ao rodapé (`padding-bottom: env(safe-area-inset-bottom)`, `max-height: 85dvh`, rolável); > 767px janela centralizada ~380px.
- [ ] **Step 2: Botão:** em `GuestBattleView`, estado `diceOpen`; botão `🎲` (`className="btn btn-sm"`, `title="Rolar dados"`, `aria-label="Rolar dados"`) na toolbar antes do 🎯; no estado vazio, o mesmo botão abaixo do texto. `{diceOpen && <DicePanel onClose={() => setDiceOpen(false)} />}`.
- [ ] **Step 3: Run** `npm test` e `npm run build` — Expected: tudo passa
- [ ] **Step 4: Commit** `feat(sessao): painel de dados no mapa do jogador`

---

### Task 4: Verificação no navegador + CLAUDE.md

**Files:**
- Modify: `CLAUDE.md` (nova seção "✅ Fase 15.2 — Painel de dados do jogador e aba Rolagens" após a Fase 15.1; atualizar "Log de Interações vs. Chat" com a aba Rolagens; árvore de arquivos: `session/dice.ts`, `DicePanel`)

- [ ] **Step 1:** `npm run dev` já serve em 5173 (não iniciar outro). Com `playwright-core` + Chrome do sistema (script fora do projeto), mestre desktop + jogador iPhone 13 emulado, mundo-demo, PIN Brenna `4444`. Verificar: 🎲 aparece sem mapa ativo; painel abre como folha; 2d6 + 1d8 + bônus 3 → resultado no painel; aparece em Chat › Rolagens do jogador e no log do mestre; segundo jogador (PC, layout 3 colunas) vê a rolagem na seção "🎲 Rolagens"; rolagem de ataque da ficha aparece em Rolagens e não no Log (o anúncio do ataque continua no Log); vantagem com 1d20 mostra `✗`; bônus apagado/"-" rola sem bônus; Esc e toque no fundo fecham; painel não fica atrás das abas do rodapé.
- [ ] **Step 2:** Atualizar `CLAUDE.md` (o que foi feito, desvios, pendências).
- [ ] **Step 3: Commit** `docs: registra painel de dados e aba Rolagens`
