# Jogador no Celular — Design

**Data:** 30/11/2026 · **Status:** aguardando aprovação · **Fase sugerida:** 15

## 1. Intenção

O mestre conduz a sessão **apenas pelo PC**. Os jogadores precisam poder jogar **pelo celular**:
ver o mapa ao vivo, usar o chat, consultar a própria ficha e escrever num caderno de anotações
individual que o mestre consegue ler. Hoje a tela do jogador (`SessionGuestShell`) é um grid de
3 colunas que, abaixo de 900px, só empilha tudo numa rolagem longa — inutilizável no celular.

Junto com isso muda a forma de entrar: em vez de digitar o próprio nome, o jogador **escolhe o
personagem numa lista e digita um PIN de 4 números**. O personagem passa a ser a identidade do
jogador na sessão (hoje é o nome digitado).

## 2. Objetivos

1. Entrada por personagem + PIN (celular e PC).
2. Tela do jogador utilizável no celular, com abas: **Mapa, Chat, Ficha, Caderno**.
3. Ficha completa, só leitura, no celular (hoje o jogador recebe um resumo).
4. Caderno individual por personagem, persistido no PC do mestre, visível ao mestre.
5. Bloquear a tela / trocar de app / recarregar a página não tira o jogador da sessão nem
   perde o que ele estava escrevendo.

## 3. Não-objetivos

- **Mestre no celular.** O `MasterDashboard`, a `BattleMapView` e as abas do grimório continuam
  só para PC. Nenhuma adaptação mobile do lado do mestre.
- **Acesso fora da sessão.** O celular só funciona com o app do mestre aberto e a sessão ativa.
  Nada (ficha, caderno) fica guardado no celular para consulta posterior.
- **Livro do Jogador (PDF).** Adiado — ver §9.
- **Editar a ficha pelo celular** (gastar slot, recurso etc.). Continua o fluxo atual: HP e
  condições são controlados pelo mestre.
- Instalar como app nativo / funcionar em segundo plano. É um app web; o celular pode suspender
  a página. Tratamos o retorno (§6.4), não evitamos a suspensão.

## 4. Anti-objetivos (falharia mesmo "funcionando")

- PIN de um personagem chegar a qualquer celular (na lista, no snapshot, em log).
- O caderno de um jogador aparecer no celular de outro (ele **nunca** pode ir no `STATE_SYNC`,
  que é broadcast).
- Campo `Character.notes` (anotações do mestre sobre o personagem) chegar ao jogador junto com a
  ficha completa.
- Jogador perder texto do caderno por ter bloqueado a tela ou por queda de conexão.
- A tela do jogador no PC piorar em relação a hoje.

## 5. Abordagens consideradas

**Layout do celular**
- *(escolhida)* **Um único `SessionGuestShell` que troca de layout pela largura** — abaixo de
  768px, abas no rodapé; acima, as 3 colunas atuais. Os painéis (ficha, mapa, chat…) viram
  componentes reutilizados pelos dois layouts. Mantém as duas versões sempre com os mesmos
  recursos.
- *(descartada)* Um shell separado só para celular — duplicaria lógica e as versões divergiriam.

**Ficha no celular**
- *(escolhida)* Visão de leitura nova, desenhada para tela pequena.
- *(descartada)* Reaproveitar o `CharacterSheet` do mestre com campos desabilitados — é um
  editor denso, ficaria ruim no celular e arriscaria expor edição.

**Onde vive o caderno**
- *(escolhida)* Tabela SQLite própria no PC do mestre (`notebooks`). Editar a ficha nunca
  sobrescreve o caderno, e vice-versa.
- *(descartada)* Campo dentro do `data_json` da ficha — o `upsertCharacterDB` do mestre
  sobrescreveria o texto do jogador ao salvar a ficha.

**Livro do Jogador** (decisão adiada pelo usuário — ver §9).

## 6. Design

### 6.1 Entrada por personagem + PIN

**Decidido com o usuário:**
- O jogador abre link / QR / código como hoje, **sem digitar nome**.
- Vê a lista de personagens (retrato, nome, classe, nível), toca no seu e digita o PIN de 4
  números. Com o PIN certo, entra já com a ficha vinculada — o mestre não precisa mais vincular.
- O mestre tem acesso ao PIN de todos os personagens.
- Vale igual no celular e no PC.

**Detalhes aprovados (propostos e aceitos):**
- **Quais personagens aparecem:** só fichas do mundo ativo que têm PIN definido. NPCs (sem PIN)
  não aparecem. Definir o PIN é o que libera o personagem para os jogadores.
- **Onde o mestre vê/define o PIN:** campo na sub-aba Básico do `CharacterSheet` (com botão
  "gerar aleatório") **e** uma lista de todos os PINs num painel da sessão no `MasterDashboard`.
- **Validação só no host.** A lista enviada aos celulares nunca contém PIN.
- **Tentativas:** 5 erros seguidos num personagem → aquele personagem bloqueado por 30s
  (estado em memória no host, por `characterId`).
- **Personagem em jogo:** aparece marcado e não pode ser escolhido por outro aparelho; exceção
  quando o aparelho que o usava caiu (o mesmo jogador retoma).
- **Nome no chat/log:** o nome do personagem.

**Protocolo** (`src/net/protocol.ts`):
- `ROSTER_REQUEST` (guest → host, logo após abrir a conexão).
- `ROSTER { characters: RosterEntry[] }` (host → aquele guest). `RosterEntry = { id, name, race,
  class, level, avatarThumb?: string, status: 'free' | 'in_use' | 'locked' }`.
- `JOIN_REQUEST` passa a ser `{ peerId, characterId, pin, deviceId }` (some `playerName`).
- `JOIN_REJECTED.reason` ganha `'wrong_pin' | 'locked' | 'in_use' | 'unknown_character'`, mais
  `attemptsLeft?` / `retryInSec?`. **Erro de PIN não fecha a conexão** — o jogador tenta de novo.
- Conexões que ainda não fizeram `JOIN_REQUEST` válido não contam no limite de 6 e não recebem
  broadcasts.

**Host:**
- O `sessionContext` monta o roster lendo `loadCharactersDB(worldId)` **a cada**
  `ROSTER_REQUEST` e valida o PIN lendo a ficha do SQLite a cada `JOIN_REQUEST`. Assim, PIN ou
  ficha alterados pelo mestre na aba Fichas durante a sessão valem na hora, sem sincronizar com
  a lista local que o `MasterDashboard` mantém hoje. Retrato reduzido (~96px) gerado no host
  para não pesar a mensagem.
- `JOIN_REQUEST` válido → `PeerInfo { characterId, playerName: character.name }` + vínculo
  automático (reusa o caminho do `assignCharacter`).
- Reconexão graciosa passa a casar por **`characterId`**, não por nome (`SessionHost._accept`,
  `onReturningPeer`, `migratePeerId`).
- **Retomada pelo mesmo aparelho:** o celular gera um `deviceId` aleatório (guardado no
  `sessionStorage`). Se chega `JOIN_REQUEST` com PIN certo para um personagem cujo peer ainda
  consta como conectado **e o `deviceId` é o mesmo**, o host derruba a conexão antiga e aceita
  a nova. Necessário porque, ao voltar do bloqueio, o WebRTC pode levar segundos para perceber
  que a conexão antiga morreu — sem isso o próprio dono receberia "em jogo". `deviceId` diferente
  → `in_use`, como aprovado.
- Removidos: dropdown "Ficha" do `PeersPanel` (identidade agora vem do jogador) e a
  auto-reatribuição por nome (`assignmentsByPlayer`, `autoAssignAttemptedRef`). Sessões salvas
  antigas continuam carregando — o campo só passa a ser ignorado.

**Mundo-demo (Vháleth):** as 5 fichas de PC ganham PIN padrão (ex.: 1111…5555) em
`demoCharacters.ts`, para o demo funcionar de ponta a ponta. NPCs ficam sem PIN. Mundos-demo já
carregados antes não são alterados (o carregamento é idempotente).

### 6.2 Ficha completa no celular

- Hoje `AssignedCharacter` (resumo) vai no snapshot para **todos**. Isso continua igual — os
  outros jogadores seguem vendo o resumo de quem está na mesa.
- A ficha completa vai **só para o dono**, numa mensagem nova `MY_SHEET { sheet: PlayerSheet }`,
  enviada ao aceitar o join. `PlayerSheet` = `Character` **sem** `notes`, `worldId` e metadados
  internos; avatar como data URL.
- HP, HP temporário e condições continuam vindo do estado ao vivo (`HP_UPDATE` /
  `CONDITION_CHANGE`), não da cópia estática.
- Conteúdo da visão: cabeçalho (retrato, nome, classe/nível, HP, CA, iniciativa, velocidade),
  atributos com modificador, salvaguardas, perícias, ataques (com o botão atual de rolar +
  anunciar), magias por nível com slots, recursos (botão de anunciar), traços de personalidade,
  aparência e história. Seções colapsáveis.

### 6.3 Caderno

**Aprovado:** um caderno por personagem e por mundo, salvo no PC do mestre, continua de uma
sessão para a outra; o jogador escreve, o mestre só lê.

- **Tabela** `notebooks (world_id, character_id, text, updated_at)`, PK `(world_id,
  character_id)`, criada em `_boot()`; CRUD em `storageDB.ts` via `dbRun`/`dbQuery`.
- **Protocolo:**
  - `NOTEBOOK { text, updatedAt }` host → dono, enviado ao aceitar o join.
  - `NOTEBOOK_SAVE { text, rev }` dono → host. O host só aceita se o remetente está vinculado ao
    `characterId` (ignora o resto); persiste e responde `NOTEBOOK_SAVED { rev, updatedAt }`.
- **Celular:** texto livre (textarea grande, fonte ≥16px). Salva ~1s após parar de digitar.
  Indicador "Salvo" / "Salvando…" / "Não salvo — sem conexão". O rascunho fica no
  `sessionStorage` até o host confirmar; ao reconectar, o rascunho não confirmado é reenviado.
  Um só aparelho por personagem → última escrita vence, sem merge.
- **Mestre:** painel "📝 Cadernos" no `MasterDashboard` (mesma barra dos toggles 🗺️/📖) com a
  lista de personagens e o texto de cada um, só leitura, atualizado ao vivo. Mostra também
  cadernos de personagens que não estão conectados agora (lidos do SQLite).
- Limite de 50.000 caracteres por caderno.

### 6.4 Tela bloqueada, troca de app, recarregar

- **Voltar à página** (`visibilitychange` → visível): se a conexão com o host não está aberta,
  reconecta **na hora**, zerando o contador de tentativas. Enquanto a página está oculta, o app
  **não gasta** as 5 tentativas atuais (timers ficam congelados em segundo plano e esgotariam as
  tentativas antes do jogador voltar).
- **Recarregar a página / o celular descartar a aba:** `sessionStorage` guarda `hostId`,
  `characterId`, `pin` e `deviceId`; ao abrir com `?join=`, entra direto sem mostrar a lista.
  Some ao fechar a aba ou ao sair da sessão (aprovado: "lembra até a aba ser fechada").
- **Tela acesa:** Wake Lock API enquanto a sessão está aberta e a página visível, com botão no
  cabeçalho para desligar. Navegadores sem suporte simplesmente ignoram.
- Enquanto reconecta, faixa "Reconectando…" no topo — o jogador continua vendo a última versão
  do mapa e da ficha, e pode continuar escrevendo no caderno (vai para o rascunho).

### 6.5 Layout do celular

Abaixo de 768px de largura:

```
┌──────────────────────┐
│ 🧝 Aria · 24/31 PV ⏳ │  ← cabeçalho fixo: retrato, nome, HP, "pronto"
├──────────────────────┤
│                      │
│     (aba ativa)      │
│                      │
├──────────────────────┤
│  🗺️   💬   📜   📝    │  ← abas fixas no rodapé
└──────────────────────┘
```

- **Mapa:** ocupa toda a área. Arrastar com 1 dedo, zoom com 2 (já existe). Botão "centralizar
  no meu token". Durante combate, faixa compacta no topo do mapa com o turno atual e o próximo
  (toque expande a ordem completa). Área de toque dos tokens com no mínimo ~32px na tela,
  independente do zoom (hoje, no "caber na tela", o token pode ficar com ~6px).
- **Chat:** alterna entre *Chat*, *Log* (interações) e *Mesa* (jogadores conectados). Selo de
  não lidas na aba quando chega mensagem com o jogador em outra aba.
- **Ficha:** §6.2, com o rolador de dados livre no fim.
- **Caderno:** §6.3.
- "Pronto para o combate": vira botão compacto no cabeçalho no celular (o banner grande
  continua no PC).
- Acertos de tela: `100dvh` no lugar de `100vh` na tela do jogador; `viewport-fit=cover` +
  `env(safe-area-inset-*)` para o rodapé não ficar sob a barra do sistema; inputs com fonte
  ≥16px (o iOS dá zoom ao focar campos menores).
- Ao entrar, ao terminar o combate e ao reconectar, o app não troca de aba sozinho.

Acima de 768px: as 3 colunas atuais, com a ficha completa no lugar do resumo e o caderno como
mais uma seção colapsável do painel direito.

## 7. Restrições

- Nenhuma dependência nova.
- Toda escrita SQLite via `dbRun`/`dbQuery` (fila `_enqueue()`).
- Host autoritativo: PIN, vínculo e escrita de caderno sempre validados no host.
- `SessionState` segue efêmero; o caderno é persistido pelo host em tabela própria, nunca no
  `AppState`.
- Host e guest rodam sempre a mesma versão do app (servida da mesma URL) — mudanças de
  protocolo não precisam de compatibilidade com versões antigas.

## 8. Ordem sugerida e verificação

1. Entrada por personagem + PIN (base para o resto).
2. Reconexão / tela bloqueada.
3. Caderno (host + jogador + painel do mestre).
4. Ficha completa.
5. Layout do celular.

Verificação: `npm run build` sem erros a cada etapa; roteiro Playwright com dois contextos (mestre
em desktop, jogador em emulação de celular com toque) cobrindo: lista de personagens sem PIN no
tráfego, PIN errado → bloqueio após 5, entrada certa, personagem em uso, simular página oculta e
voltar, recarregar a página, caderno salvo e visto pelo mestre, caderno de outro jogador nunca
chegando ao celular. Depois, teste em aparelhos reais (pendência já existente da Fase 10). Ao
concluir, registrar a fase no `CLAUDE.md`.

## 9. Adiado: Livro do Jogador (PDF)

Decidido: o mestre importa o PDF pelo app e o envia — o arquivo **nunca** vai para a pasta do
projeto (`public/` o publicaria no site; o `.gitignore` não bloqueia PDFs). Navegadores de
celular não exibem PDF dentro da página, então será preciso `pdf.js` (nova exceção às convenções).
Opções registradas para quando o tema voltar:
- **A.** Enviar o PDF inteiro para cada celular no início da sessão — leitura instantânea, mas
  envio lento para arquivos grandes e cópia completa em cada aparelho.
- **B.** Página sob demanda — o PC desenha a página pedida e envia uma imagem; busca roda no PC.
  Abre na hora e não deixa cópia, ao custo de uma pequena espera por página. Recomendada, com
  cache das páginas já vistas durante a sessão.

## 10. Decisões tomadas pelo designer (não discutidas com o usuário)

- `deviceId` para o próprio dono retomar o personagem sem cair em "em jogo" (§6.1).
- Ficha completa só para o dono; o resumo continua público na mesa; `notes` nunca é enviado (§6.2).
- Mudanças que o mestre faz na ficha durante a sessão (exceto HP/condições) só chegam ao
  celular quando o jogador reconecta — reenvio ao vivo fica fora deste escopo.
- Caderno: texto puro, 50.000 caracteres, salvamento ~1s, última escrita vence (§6.3).
- Wake Lock ligado por padrão, desligável (§6.4).
- Breakpoint de 768px; Chat/Log/Mesa agrupados na aba Chat; iniciativa como faixa no mapa (§6.5).
- PINs padrão nas fichas de PC do mundo-demo (§6.1).
- Remoção do dropdown de vínculo manual e da auto-reatribuição por nome (§6.1).
