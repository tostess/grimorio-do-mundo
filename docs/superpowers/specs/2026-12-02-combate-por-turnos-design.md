# Combate por turnos — design

**Data:** 02/12/2026 · **Branch:** `feat/jogador-mobile` · **Status:** aguardando aprovação do usuário

## Intenção

Hoje o mestre não consegue iniciar combate a partir do mapa: o rastreador de iniciativa só existe na tela de painéis
do `MasterDashboard`, que some quando há mapa ativo (o painel abre direto no mapa). O "Pronto para o combate" dos
jogadores só mostra ✅/⏳ e não leva a nada, e a iniciativa é digitada à mão pelo mestre.

O usuário quer um combate por turnos de verdade, jogado na mesa com jogadores no **celular e no PC** (tudo vale para os
dois): quem marcou "pronto" entra, cada jogador rola a própria iniciativa na própria tela, o mestre rola a dos NPCs, a
ordem aparece como uma faixa de retratos no topo do mapa para todos, com a vez destacada e um X em quem caiu.

## Decisões do usuário

1. **Só entra quem marcou "Pronto".** O mestre pode marcar/desmarcar o pronto de qualquer jogador manualmente.
2. **Cada jogador rola a própria iniciativa.** Ao começar a fase de iniciativa, abre na tela do jogador (celular e PC) uma
   janela para rolar, com um **bônus manual** opcional naquele momento. O mestre rola a dos NPCs.
3. **Turno de Vantagem** (nome exato): o combate pode começar com um turno livre para um lado — jogadores **ou**
   inimigos — **antes** da iniciativa. O lado favorecido age sem ordem; o mestre encerra o turno e só então todos rolam.
4. **Quem chega depois** (marcado pronto com o combate já em andamento) entra **no fim da fila, sem rolar**. O mestre
   pode mover qualquer participante para qualquer posição da ordem.
5. **Faixa de retratos no canto superior do mapa**, com indicador de quem está na vez; quem morreu fica com **X na foto**;
   o mestre pode tirar qualquer um da ordem.
6. Arquitetura: o combate inteiro é **um estado só, enviado inteiro a cada mudança** (opção 1, ver Abordagens).

## Objetivos

- Iniciar, conduzir e encerrar combate **a partir do mapa** (e continuar podendo pelos painéis).
- PV de todos já preenchidos: jogadores pela ficha, NPCs do roster pelo roster, monstros do bestiário pela fórmula
  rolada (como hoje), NPC avulso digitado.
- Mesma experiência no celular (≤ 767 px) e no PC do jogador; janela de iniciativa com toque ≥ 44 px, fonte 16 px.
- Reconexão no meio do combate devolve o jogador ao ponto certo (inclusive à janela de rolar, se ainda não rolou).

## Não-objetivos

- Automação de regras de combate (ataque contra CA, alcance, ações por turno, testes de morte automáticos).
- Persistir combate entre sessões (continua efêmero, regra do `CLAUDE.md`).
- Jogador mexer na ordem, pular a vez ou rolar de novo por conta própria.
- Cronômetro de turno.

## Antiobjetivos (seria falha mesmo funcionando)

- Jogador no PC ficar sem a janela de iniciativa ou sem a faixa (o port mobile não pode quebrar o PC).
- Mestre e jogadores verem ordens ou vezes diferentes.
- O celular conseguir alterar a ordem/fase/PV mandando uma mensagem forjada (host autoritativo).
- A faixa cobrir os controles do mapa (🎲, 🎯, ferramentas do mestre) ou impedir arrastar o próprio token.

## Abordagens consideradas

1. **Estado único enviado inteiro (escolhida pelo usuário).** `CombatState` ganha fase, lado favorecido e iniciativa
   pendente; toda ação do mestre produz o estado novo por uma função pura e o host faz broadcast de `COMBAT_STATE`
   completo (poucos KB). O jogador só envia `INITIATIVE_ROLL`. Sem dessincronia; reconexão e late joiner ficam certos
   pelo snapshot, que já carrega `combat`.
2. **Uma mensagem por ação** (rolou, removido, movido, fase…), somadas a `COMBAT_START`/`TURN_ADVANCE`. Menos mudança
   no código existente, mas cada mensagem é um ponto a mais de divergência, sobretudo em reconexão no celular.
   Descartada.
3. **Só mover o rastreador atual para o mapa** (iniciativa continua digitada pelo mestre). Barata, mas não atende às
   decisões 2–5. Descartada.

## Design

### Modelo (`src/types/session.ts`)

```ts
type CombatPhase = 'idle' | 'advantage' | 'rolling' | 'running';
type AdvantageSide = 'players' | 'enemies';

interface InitiativeEntry {        // campos existentes mantidos
  id; name; hp; hpMax; ac; isNPC; conditions; peerId?; characterId?;
  initiative: number | null;       // null = ainda não rolou (fase rolling) ou entrou atrasado
  initBonus: number;               // bônus de iniciativa usado no desempate e na rolagem dos NPCs
  color?: string;                  // NPC: cor do token/roster para o retrato de iniciais
}

interface CombatState {
  active: boolean;                 // = phase !== 'idle' (mantido: muitos componentes leem)
  phase: CombatPhase;
  advantageSide: AdvantageSide | null;
  round: number;                   // 0 durante advantage/rolling; 1+ em running
  currentTurnIndex: number;        // só significativo em running
  entries: InitiativeEntry[];      // em running, já na ordem da rodada
}
```

Fichas e sessões antigas: `normalize` do combate preenche `phase` a partir de `active`, `initBonus: 0`.

### Regras puras (`src/session/combat.ts`, testadas com `node --test`)

Funções `(state, ...) → state` sem efeito colateral:

- `setupCombat(participants, advantageSide | null)` → fase `advantage` se houver lado, senão `rolling`; todas as
  iniciativas `null`.
- `endAdvantage(state)` → `rolling`.
- `recordInitiative(state, entryId, total)` → grava o total (aceita só em `rolling`, número finito, faixa −20…60).
- `rollNpcInitiatives(state, rng)` → d20 + `initBonus` para NPCs ainda `null`.
- `canBegin(state)` → todos com iniciativa.
- `beginRounds(state)` → ordena e vai para `running`, rodada 1, vez 0. **Desempate:** maior total → maior `initBonus` →
  jogador antes de NPC → nome. O mestre pode reordenar depois.
- `nextTurn(state)` → próximo índice, vira a rodada no fim. **NPC com PV ≤ 0 é pulado** (jogador com PV 0 não é pulado:
  na 5e ele faz teste de morte na vez dele).
- `moveEntry(state, entryId, toIndex)` → reordena mantendo a vez em quem ela estava.
- `removeEntry(state, entryId)` → tira da ordem; se era a vez, a vez passa ao próximo.
- `addLateEntry(state, entry)` → em `running`, entra no fim com `initiative: null`; em `advantage`/`rolling`, entra como
  qualquer participante (vai rolar normalmente).
- `isDown(entry)` → `hp <= 0` (é o X). Curado acima de 0, o X some.

### Protocolo (`src/net/protocol.ts`)

- **Novo** `COMBAT_STATE { combat: CombatState }` (host → todos, broadcast, e no snapshot). Substitui `COMBAT_START`,
  `COMBAT_END`, `TURN_ADVANCE` e `INITIATIVE_UPDATE` (todos os aparelhos rodam a mesma versão do app — mesmo
  argumento usado na Fase 9.5).
- **Novo** `INITIATIVE_ROLL { total: number }` (jogador → host). O host resolve a entrada pela conexão
  (`getPeerInfo(from)` → `peerId`), nunca por campo da mensagem; descarta se a fase não é `rolling`, se a entrada não
  existe, se já tem valor ou se o número é inválido.
- `HP_UPDATE`/`CONDITION_CHANGE` ficam como estão (já valem dentro e fora de combate). `PLAYER_READY` fica; o host
  ganha `setPeerReady` disparado pelo mestre também.
- A rolagem do jogador continua indo também como `DICE_ROLL` com rótulo "Iniciativa", para aparecer em Rolagens e no
  feed do mestre.

### Pronto

- Mestre: no cartão do jogador (`PeersPanel`) e na lista da janela de início, um toggle ✅/⏳ que chama
  `setPeerReady` no host (sincroniza por `syncAll`, como hoje).
- **Pronto zera ao encerrar o combate** (todos voltam a ⏳).
- Mestre marca pronto com combate em andamento → `addLateEntry`.
- Jogador que não está pronto fica fora da ordem, mas vê a faixa e o mapa normalmente.

### Fluxo do mestre

1. Botão **⚔️ Combate** na barra do mapa (`BattleMapView`) e o "Iniciar Combate" dos painéis abrem a mesma janela
   **Iniciar combate**: jogadores prontos (com toggle de pronto para os outros), NPCs a incluir (roster, NPCs no mapa
   ativo, "+ NPC" avulso com nome/PV/CA/bônus de iniciativa), e **Turno de Vantagem: Nenhum / Jogadores / Inimigos**.
   Botão "Iniciar".
2. **Fase `advantage`:** faixa mostra os participantes com o lado favorecido aceso e o outro esmaecido, rótulo
   "Turno de Vantagem — Jogadores" (ou Inimigos). Botão **"Fim do Turno de Vantagem"**.
3. **Fase `rolling`:** a faixa mostra ✅ (valor) ou ⏳ em cada retrato. Botões **"Rolar NPCs"** e **"Começar"**
   (habilitado com todos com valor). Tocando num retrato o mestre pode digitar ou rolar por aquele participante
   (para quem caiu da conexão).
4. **Fase `running`:** **"Próximo →"** e **"Encerrar"**. Tocando num retrato abre um menu: mover ← / →, remover da
   ordem, dano/cura. Bestiário "⚔️ Iniciativa" e NPC do roster durante o combate usam `addLateEntry` (fim da fila).
5. Encerrar segue para o `CombatReport` como hoje.

Os mesmos controles aparecem no `InitiativeTracker` dos painéis (que passa a usar as funções de `combat.ts`).

### Fluxo do jogador (celular e PC)

- **Janela "Role sua iniciativa"** (portal, padrão do `DicePanel`: folha no celular, janela central no PC) abre quando
  `phase === 'rolling'` e a entrada dele está `null`. Mostra "d20 + N" (N = iniciativa da ficha), campo **Bônus extra**
  com −/+ (±20), botão **Rolar**. Rola, mostra o resultado e fecha em ~1,5 s; envia `INITIATIVE_ROLL` e `DICE_ROLL`
  ("Iniciativa"). Não tem "fechar sem rolar" além de minimizar: se fechar, um botão "🎲 Rolar iniciativa" fica na faixa
  até ele rolar. Reconectando nessa fase, a janela volta.
- Durante `advantage`, faixa com o rótulo do Turno de Vantagem; nada a rolar.

### Faixa de retratos (`CombatStrip`, compartilhada mestre/jogador)

- Sobreposta no **topo do mapa**, rolagem horizontal, só aparece com combate ativo. Também aparece no estado "o mestre
  ainda não ativou um mapa" do jogador e acima dos painéis do mestre.
- Retrato: avatar da ficha (`assignedCharacters[peerId].avatarDataUrl`, já sincronizado — nada novo na rede); NPC:
  círculo com iniciais na `color`.
- **Vez:** anel dourado + retrato maior + "▶" e, no topo, "Rodada N · Vez de X". O próprio jogador tem um marcador
  discreto ("você").
- **X** vermelho sobre o retrato quando `hp <= 0`.
- Celular: substitui a faixa de turno atual da aba Mapa (`MobileShell`); tocar abre a lista de iniciativa (gaveta
  existente). Não cobre 🎲/🎯 nem a barra de ferramentas.
- Acessível: lista `sr-only` com nome, posição, vez e "caído".

## Restrições

- Sem dependência nova; sem `any`; CSS Modules; textos em pt-BR.
- Host autoritativo: só o host muda `CombatState`; identidade sempre pela conexão.
- `COMBAT_STATE` nunca carrega avatar (só ids); payload pequeno.
- `npm test` cobre `combat.ts`; build pelo PowerShell.

## Fica a critério de quem constrói

- Layout exato da janela "Iniciar combate" e do menu do retrato (desde que funcione por toque e mouse).
- Se o `InitiativeTracker` dos painéis vira um wrapper fino em volta dos mesmos controles do mapa.
- Animação da troca de vez.

## Decisões minhas (o usuário pode corrigir)

- Pronto zera ao fim do combate.
- Desempate: total → bônus → jogador antes de NPC → nome.
- NPC caído é pulado na vez; jogador caído não (teste de morte).
- Rolagem do jogador é única; correções só pelo mestre.
- Faixa de valores aceitos de iniciativa: −20…60.
- NPC adicionado durante o combate segue a mesma regra do jogador atrasado (fim da fila).
- No Turno de Vantagem, "Inimigos" = todos os NPCs (não há NPC aliado separado nesta versão).
- Jogador tirado da ordem volta só se o mestre marcar pronto de novo (entra no fim da fila).
- Jogador que cai da conexão continua na ordem; ao voltar, a entrada migra para o novo `peerId` (`migratePeerId`, já existe).
