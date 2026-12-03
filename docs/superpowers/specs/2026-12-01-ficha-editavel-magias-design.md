# Design: rolagens com nome, habilidades com descrição, magias no estilo Roll20 e ficha editável pelo jogador

Data: 01/12/2026 · Tamanho: projeto · Aguarda aprovação do usuário

## Intenção

O jogador usa a ficha pelo celular durante a sessão. Hoje a ficha dele está pobre e travada:
- as rolagens não dizem o que foi rolado;
- as habilidades não têm descrição;
- as magias são só um nome;
- o jogador não consegue corrigir nem completar nada.

O usuário quer quatro coisas:
- **Rolagens com nome:** na aba Rolagens aparece qual teste foi rolado (ex.: "Furtividade"), e não só o valor.
- **Ficha editável pelo jogador:** o jogador edita qualquer coisa da ficha, mas só quando o mestre libera. Um cadeado 🔒/🔓 por ficha, controlado num painel do mestre.
- **Habilidades e talentos com descrição.**
- **Magias como no Roll20:**
  - cada magia é um cartão completo;
  - um compêndio com **todas** as magias, em português, para adicionar já preenchidas;
  - conjurar rola ataque, dano ou cura e manda ao chat.

Pedido explícito do usuário: "pegue todas as magias do livro do jogador com suas descrições e detalhes e adicione no projeto, tudo em pt-br".

## Objetivos

1. Toda rolagem feita a partir da ficha leva um rótulo, que aparece na aba Rolagens e no feed do mestre.
2. Lista nova **Características e Talentos** (nome, origem, descrição). Os recursos de classe ganham descrição.
3. Magia vira um cartão completo com as funções da magia do Roll20, editável no PC do mestre e no celular (quando liberado).
4. **Compêndio de magias:** as 319 magias do SRD 5.1, traduzidas para pt-BR, com busca e filtros. Um toque adiciona a magia à ficha, já preenchida.
5. **Conjurar** a partir da ficha do jogador:
   - escolhe o círculo e gasta o espaço;
   - rola ataque, dano ou cura com a escala do círculo;
   - anuncia a CD e o efeito da salvaguarda.
6. **Cadeado por ficha:** o mestre trava ou libera a edição pelo painel de jogadores. Liberada, o jogador edita a ficha toda (com exceções listadas abaixo) e a edição é gravada no PC do mestre.

## Fora do escopo

- **As ~42 magias do Livro do Jogador que não estão no SRD** (ex.: Bruxaria/Hex, Marca do Caçador). O texto delas é protegido por direito autoral e não pode ser reproduzido nem traduzido. O mestre ou o jogador pode cadastrá-las à mão no formulário completo. Isso é dito ao usuário.
- Compêndio de talentos, raças ou itens (só magias).
- Crítico automático (dobrar dados), rolagem secreta e fórmulas favoritas.
- Edição simultânea fina, campo a campo: a última gravação vence (ver Conflitos).

## Anti-objetivos

- **Jogador não pode alterar o que o mestre controla ao vivo:**
  - PV atuais e temporários;
  - condições;
  - exaustão;
  - salvaguardas contra a morte.
- **Jogador também nunca vê nem altera:** PIN, anotações do mestre (`notes`), avatar (a galeria está só no PC do mestre) e o id ou o mundo da ficha.
- **Ficha travada não pode virar ficha editável** por um cliente modificado. O host é quem decide, sempre pelo remetente da conexão.
- **Não copiar texto de edição publicada:** a tradução é nossa, feita a partir do SRD em inglês.

## Restrições

- Offline-first, sem dependência nova. O compêndio vai no bundle como JSON, **carregado sob demanda** (chunk separado), e o PWA o pré-carrega.
- **Licença:** SRD 5.1 em CC-BY 4.0. Atribuição obrigatória no rodapé do compêndio e num arquivo de créditos:

  > "Este trabalho inclui material do System Reference Document 5.1 ("SRD 5.1") da Wizards of the Coast LLC, disponível em https://dnd.wizards.com/resources/systems-reference-document. O SRD 5.1 é licenciado sob a Creative Commons Attribution 4.0 International License. Tradução para o português: Grimório do Mundo."
- **Medidas em metros** (5 pés = 1,5 m), como já fazem as descrições de condição do app.
- Regras puras em `src/session/` ou `src/utils/`, com testes `node --test`.
- O host continua autoritativo. Toda mensagem nova é validada na borda.

## Abordagens

| Decisão | Opções | Escolha e motivo |
|---|---|---|
| Edição do jogador | (A) reaproveitar o editor do mestre (`CharacterSheet`) num modo "jogador" · (B) campos editáveis dentro do `PlayerSheetView` | **A.** Um só editor: o cartão de magia, as habilidades e o compêndio novos servem aos dois. Custo: o `CharacterSheet` precisa funcionar bem a 360 px. |
| Sincronização | (A) jogador envia a ficha inteira e o host aplica uma política de campos · (B) uma mensagem por tipo de alteração (`PLAYER_INTENT`) | **A.** Uma mensagem, uma função pura de política testável. A ficha cabe folgada numa mensagem (dezenas de KB). |
| Compêndio | (A) JSON no bundle, importado sob demanda · (B) API externa (5e-srd-api) em tempo de uso | **A.** Funciona offline, em português e sem servidor de terceiros. |
| Tradução | Feita por nós, a partir do dataset aberto do SRD (5e-bits/5e-database, `2014/en/5e-SRD-Spells.json`), com glossário fixo | Os nomes seguem os mais conhecidos no Brasil. As descrições são tradução própria. |

## Desenho

### 1. Rolagens com rótulo

- **Protocolo:**
  - `DICE_ROLL` ganha `label?: string` (≤ 80 caracteres);
  - `isValidDiceRoll` aceita `label` ausente ou texto ≤ 80; acima disso, a mensagem é descartada;
  - `LogEntry` ganha `diceLabel?`;
  - `rollDice(notation, label?)`.
- **Aba Rolagens (`RollsFeed`):** o rótulo ocupa a linha vazia entre o nome de quem rolou e a fórmula, em destaque. Exemplo:

  ```
  17   Brenna Drûval · 20:41
       Furtividade
       1d20 + 5
       1d20 [12] + 5 = 17
  ```

  Sem rótulo, a linha some, como hoje.
- **Feed do mestre:** "Brenna rolou Furtividade (1d20+5): 17".
- **Rótulos usados pela ficha:**

  | Rolagem | Rótulo |
  |---|---|
  | Atributo | "Teste de Força" |
  | Perícia | "Furtividade" |
  | Salvaguarda | "Resistência de Destreza" |
  | Iniciativa | "Iniciativa" (botão novo no bloco de stats) |
  | Ataque | "Espada longa — ataque" e "Espada longa — dano" |
  | Magia com ataque | "Raio de Fogo — ataque mágico" |
  | Magia com dano | "Bola de Fogo — dano de fogo (3º círculo)" |
  | Magia de cura | "Curar Ferimentos — cura (1º círculo)" |
- O painel de dados (🎲) e o rolador livre continuam sem rótulo.
- **Minha decisão: tocar num teste não manda mais o anúncio "teste de X — …" ao Log,** porque a rolagem com rótulo já diz tudo. Ataque, magia e recurso continuam anunciando no Log, sem números:
  - "usou Espada longa";
  - "conjurou Bola de Fogo (3º círculo) — CD 15 de Destreza, metade do dano se passar".
- **Ataque rola acerto e dano num toque**, como no Roll20 (duas entradas em Rolagens). O dano só rola se `damage` for uma notação válida.

### 2. Características e Talentos; descrição dos recursos

- **Tipos:**
  - `Feature { id, name, source, description }`, com `source` ∈ "Classe" | "Raça" | "Talento" | "Antecedente" | "Outro";
  - `Character.features: Feature[]`;
  - `ClassResource.description: string`.
- **Mestre (PC):** a aba "Recursos" vira **"Habilidades"**, com duas seções: "Características e Talentos" e "Recursos de Classe". Cada item é recolhível e tem nome, origem, contador (nos recursos) e descrição em área de texto.
- **Jogador:** seção nova **"🧩 Habilidades e Talentos"**. Tocar no item abre a descrição. Os recursos também mostram a descrição ao abrir.
- **`normalizeCharacter(raw)`** preenche os campos novos (de habilidades e de magias) em fichas antigas. É aplicada ao ler do SQLite e ao receber `MY_SHEET`.
- **Mundo-demo:** cada um dos 5 PCs ganha 2 a 4 características com descrição curta escrita por nós. As magias deles passam a vir do compêndio, casadas pelo nome.

### 3. Magia como cartão (Roll20)

Campos de `Spell`:

| Grupo | Campos (★ = novo) |
|---|---|
| Básico | nome · círculo (0 = truque) · escola · ritual · preparada |
| Conjuração | tempo · alcance · ★alvo/área · componentes V/S/M (continua texto "V, S, M"; o editor mostra caixas) · ★material · concentração · duração |
| Efeito | ★ataque (`none`/`melee`/`ranged`) · ★dano (dados) + ★tipo · ★dado por círculo acima (ex.: "1d6") · ★escala de truque (níveis 5/11/17) · ★salvaguarda (atributo ou nenhum) + ★efeito ("metade do dano") · ★cura (dados) · ★somar modificador de conjuração |
| Texto | descrição · ★em níveis superiores |
| Origem | ★classes (para filtro) · ★`srdIndex` (quando veio do compêndio) |

- **Lista** (mestre e jogador): agrupada por círculo, com espaços de magia no topo.
  - Linha: ☑ preparada · nome · selos ©/® · ▶ Conjurar.
  - Tocar no nome abre o cartão de leitura.
  - ✏️ abre o formulário (só para o mestre, ou para o jogador com a ficha liberada).
  - Formulário em grupos como no Roll20: Básico / Conjuração / Efeito / Texto.
- **"+ Adicionar magia"** abre o compêndio, com a opção "Magia em branco" no topo.
- **Conjurar** (ficha do jogador, mesmo travada):
  - Truque: rola sem escolher círculo.
  - Magia de círculo: escolhe o círculo entre os que têm espaço livre, do círculo da magia para cima; o padrão é o menor livre. Gasta o espaço.
  - Magia ritual: tem também "Como ritual (sem gastar espaço)".
  - Sem espaço livre: o botão avisa "Sem espaços livres" e não conjura.
  - Rolagens:
    - ataque `1d20 + bônus de ataque mágico`;
    - dano/cura = base + (círculo − nível) × dado por círculo, ou escala de truque pelo nível do personagem;
    - mais o modificador, se marcado.
  - O Log recebe o anúncio, com a CD da salvaguarda quando houver.
- **Regra pura `spellCastRolls(spell, castLevel, sheet)`** devolve `{ rolls: {label, notation}[], announce: string }`. É testada.

### 4. Compêndio

- **Arquivo `src/data/srdSpells.json`:** 319 magias no formato `Spell` sem `id`/`prepared`, mais `classes`, `srdIndex` e escola em pt-BR.
- **Geração única** por script a partir do dataset e das traduções. O script não é parte do app; só o JSON é versionado.
- **Mecânica derivada do dataset:**
  - `attack_type` → ataque;
  - `damage_at_slot_level` → dano base e dado por círculo (só quando a progressão é linear; senão, só no texto);
  - `damage_at_character_level` → escala de truque;
  - `dc` → salvaguarda/efeito;
  - `heal_at_slot_level` → cura e "somar modificador";
  - `area_of_effect` → alvo.
- **`SpellCompendium` (modal):**
  - busca sem acento;
  - filtros por círculo, classe (Bardo, Bruxo, Clérigo, Druida, Feiticeiro, Mago, Paladino, Patrulheiro) e escola;
  - lista com círculo e escola; tocar abre o cartão;
  - **Adicionar** copia para a ficha com id novo e `prepared: true`, e o selo "✓ na ficha" aparece se já existe;
  - rodapé com a atribuição CC-BY.
- **Carregado com `import()`:** não pesa na abertura do app.

### 5. Cadeado e edição pelo jogador

- **Estado:**
  - host: `SessionState.sheetUnlocked: Record<characterId, boolean>`, padrão travado, salvo junto com a sessão (`PersistedSessionData`);
  - jogador: `mySheetUnlocked: boolean`.
- **Protocolo:**
  - `SHEET_LOCK { unlocked }`, do host para o dono: enviado ao trocar o cadeado e logo após `MY_SHEET` na entrada.
  - `SHEET_UPDATE { sheet: PlayerSheet, rev: number }`, do jogador para o host.
  - `SHEET_SAVED { rev }`, do host para o dono.
  - `MY_SHEET` passa a ser reenviado sempre que a ficha do jogador muda no PC: edição do mestre, recusa ou correção.
- **Política pura `applyPlayerSheetUpdate(stored: Character, incoming: unknown, unlocked: boolean): Character | null`:**
  - valida tipos e limites: textos ≤ 200 (campos curtos) e ≤ 10.000 (descrições); listas ≤ 100 itens; até 300 magias; números finitos em faixas (nível 1–20, atributos 1–30, CA 0–50…);
  - **travada:** aceita só o que é jogo (`spellSlots[n].used`, `classResources[i].current`, limitados ao máximo guardado, e `spells[i].prepared`, todos casados por id);
  - **liberada:** aceita tudo, exceto os campos protegidos (anti-objetivos);
  - inválida: devolve `null`. O host então reenvia `MY_SHEET` com a ficha guardada, e o celular volta a ela.
- **Host ao aceitar:**
  - grava no SQLite (ler, mesclar e gravar na fila);
  - atualiza o resumo (`assignCharacter`, que faz o broadcast);
  - responde `SHEET_SAVED`;
  - avisa as telas do mestre (abaixo).
- **Mestre (PC):** botão 🔒/🔓 em cada cartão de jogador no `PeersPanel`, com o título "Ficha travada" ou "Ficha liberada para edição". Uma linha no Log: "Ficha de Brenna liberada para edição."
- **Jogador:**
  - no topo da ficha, 🔒 "Travada pelo mestre" ou 🔓 + **"✏️ Editar ficha"**;
  - "Editar" abre o `CharacterSheet` em modo `player`: sem PIN, sem "Notas do mestre" e sem seletor de avatar; PV atuais/temp., condições, exaustão e salvaguardas contra a morte só para leitura; "← Personagens" vira "✓ Concluir";
  - cada alteração é enviada ~800 ms depois de parar de digitar, com "Salvando…" e depois "Salvo";
  - se o mestre travar durante a edição, o editor fecha com o aviso "O mestre travou a ficha" e o texto não salvo é descartado;
  - edição pendente é reenviada ao reconectar (fica em memória).
- **Conflitos:**
  - Hoje o PC do mestre guarda cópias da ficha em `MasterDashboard` e `CharacterList`. `persistCharacterPatch` regrava a ficha inteira a partir da cópia, o que apagaria a edição do jogador.
  - Correção: toda gravação parcial passa a usar `patchCharacterDB(id, patch)` (ler, mesclar e gravar na fila do SQLite).
  - O contexto da sessão emite "ficha gravada" (`characterSaved`), e as duas telas trocam a ficha na sua lista.
  - Se o mestre estiver com a ficha aberta no editor, ela é atualizada.
  - Edição quase simultânea: a última gravação vence, e os dois lados recebem o resultado.

### 6. Detalhes resolvidos na revisão do design

- **Tradução (já em andamento):** o dataset foi baixado sem problema. Os 319 nomes estão traduzidos e as descrições saem em 10 lotes paralelos, com um glossário fixo (termos, conversão para metros, tipos de dano, condições iguais às do app). Os arquivos de trabalho ficam fora do repositório; só o `srdSpells.json` final é versionado. Entrega única, todas as 319.
- **"Preparada" com a ficha travada:** permitido. Preparar magia é jogo, como gastar espaço. A política aceita, travada: `spellSlots[n].used`, `classResources[i].current` e `spells[i].prepared` (casados por id).
- **Conflito mestre × jogador:** mesma regra que o usuário definiu para o caderno, **o mestre prevalece**.
  - O host guarda uma versão por ficha (`sheetVersion`, contador em memória), que sobe a cada gravação de qualquer lado.
  - `MY_SHEET` leva a versão; `SHEET_UPDATE` leva `baseVersion`.
  - Se `baseVersion` estiver atrasada, o host recusa e reenvia `MY_SHEET`. O celular troca a ficha e avisa: "O mestre atualizou sua ficha; sua última alteração não foi salva."
  - `MY_SHEET` que chega com edição local pendente substitui a cópia local, e a edição pendente é descartada com o mesmo aviso.
- **Modo jogador do `CharacterSheet`:** ele já recebe `character` + `onChange` e não grava sozinho. O modo `player` só esconde/trava campos e troca o rodapé. Para 360 px, a barra de sub-abas rola na horizontal, os grids viram 1–2 colunas e nada estoura a largura. Sem redesenho.
- **Conjurar sem rolagem derivável:** quando a progressão não é linear ou não há dano/cura, conjurar gasta o espaço e só anuncia. Escala de truque usa `level` da ficha.
- **Magias do mundo-demo:** os nomes já estão em português. Casamento pelo nome normalizado (sem acento, minúsculas) com o compêndio; o que não casar fica como está.

## Ordem de entrega

1. Rolagens com rótulo.
2. Tipos novos + `normalizeCharacter` + habilidades com descrição + cartão de magia e conjurar.
3. Compêndio (tradução + JSON + modal).
4. Cadeado e edição pelo jogador (inclui correção de conflitos e `CharacterSheet` no celular).

## Decisões que tomei (o usuário pode corrigir)

- Testes não mandam mais anúncio ao Log; o rótulo vai na rolagem.
- Ataque rola acerto e dano juntos.
- Conjurar gasta o espaço automaticamente e bloqueia sem espaço livre. O ritual não gasta.
- Gastar espaço e recurso é permitido mesmo com a ficha travada (é jogo, não edição).
- O cadeado vale até o mestre trocar e é salvo com a sessão.
- PV, condições, exaustão e salvaguardas contra a morte continuam só do mestre.
- Medidas das magias em metros.
- Magias fora do SRD ficam de fora (direito autoral) e podem ser cadastradas à mão.

## A critério de quem implementar

- Visual dos cartões e do compêndio (seguindo o tema).
- Nomes internos de componentes.
- Ordem dos campos dentro de cada grupo do formulário.
