# Guia: Biblioteca e equipamento — 03/12/2026

Base `d627a4b` de `feat/criacao-interativa-personagem`. Alterações em
`fix/guia-biblioteca-equipamento`, worktree `.codex-worktrees/guia-ajustes`.
A árvore original (CLAUDE.md modificado, especificação e uploads não versionados)
foi preservada. Sem push, deploy, merge ou modificação da main.

## Alterações

- Botões do guia e das magias: **Detalhes / Esconder detalhes**, mantendo as explicações.
- Acólito preservado. Antecedentes completos da Biblioteca podem concluir o guia em qualquer
  uma das 12 classes, com fonte permitida pela política do mestre.
- O mesmo modelo `ContentBackground` recebe `creation` opcional. Cadastros antigos continuam
  legíveis, mas explicam a falta de edição e equipamento/ouro estruturados. Dados de 2024
  continuam só referência: o guia usa 2014. Não foram criados substitutos de antecedentes do livro.
- Aplicação de perícias, ferramentas (fixas ou escolhidas), idiomas à escolha, característica,
  itens, escolhas de pacote e ouro. Campos não suportados dentro de `creation` são recusados.
- Perícias e ferramentas repetidas com raça/classe oferecem substituição. Escolhas restritas
  do antecedente mantêm suas listas mesmo quando uma substituição também é necessária.
- A importação usa a Biblioteca, sua fila, validação, cache, SQLite e distribuição existentes.
  Não existe uma segunda Biblioteca nem leitura automática de pastas privadas.
- Trocar pacote descarta seleções manuais dependentes, inclusive as guardadas de ambas as
  alternativas. Voltar exige novo clique. Ordem estável, campos de busca reiniciados por requisito,
  itens fixos identificados como **Inclusos** e escolhas independentes preservadas.
  O editor e o inventário das fichas prontas não foram alterados.
- A versão do catálogo considera os dados dos registros próprios, além dos IDs, para que uma
  edição do antecedente também seja detectada no envio ao host.

## Importar e editar

1. Abra uma campanha → Fichas → Biblioteca → **Importar JSON**.
2. Selecione o arquivo local. Use o formato de categorias do `ContentData` já aceito pela Biblioteca.
   Exemplo inteiramente fictício: [biblioteca-antecedente-ficticio.json](examples/biblioteca-antecedente-ficticio.json).
3. IDs importados precisam de prefixo `custom:`. Colisões com registros existentes e IDs
   repetidos no arquivo recusam a importação inteira; nada é sobrescrito. Para atualizar,
   use **Editar** na Biblioteca. Máximo de 3 MB por arquivo e limites existentes da Biblioteca.
4. Em **Antecedentes → Editar**, os campos antigos continuam iguais. O campo opcional
   **Dados de criação (JSON)** recebe apenas o objeto `creation` do exemplo, não o arquivo inteiro.
5. Abra **Nova Ficha → Criar com guia**, escolha qualquer classe e selecione o antecedente.
   Complete perícias, idiomas, ferramentas, equipamento e demais requisitos até a revisão.

O exemplo concede Sobrevivência, uma perícia entre Intuição/Investigação, uma ferramenta
entre Carpinteiro/Pedreiro, um idioma, corda, caderno ou bolsa, característica fictícia e 7 po.
Os idiomas da raça/classe se somam aos do antecedente e não podem repetir os já conhecidos.

### Campos do antecedente

| Campo | Obrigatório / significado |
|---|---|
| `id`, `name` | Strings não vazias; ID único com `custom:` na importação |
| `description` | String; descrição de referência |
| `skillProfs` | Lista de IDs de perícias fixas (ex.: `survival`) |
| `toolProfs` | Lista de ferramentas fixas; aceita o texto antigo ou o ID do item. Prefira IDs para detectar duplicatas |
| `languages` | Quantidade de idiomas à escolha; no guia, inteiro de 0 a 2 |
| `featureName`, `featureDescription` | Strings, ambas preenchidas para usar no guia |
| `creation` | Opcional para referência, obrigatório para antecedente próprio concluir pelo guia |
| `creation.ruleset` | `dnd5e-2014` para concluir; `dnd5e-2024` apenas referência |
| `creation.skillChoices` | Opcional: `{choose, from}` com quantidade e IDs de perícias distintos |
| `creation.toolChoices` | Opcional: `{choose, from}` com quantidade e IDs de itens da categoria `tool` |
| `creation.equipment` | Obrigatório: `{fixed, fixedPicks, choices, coinsGp}`; listas vazias e ouro zero são explícitos, não ausência de dados |

Regras de 2014 verificadas: duas perícias distintas entre fixas e escolhas; duas proficiências
entre ferramentas e idiomas, contando ferramentas à escolha; sem duplicatas. Duplicatas
com outras fontes geram requisitos de substituição. Faltas impedem finalizar e aparecem
como pendências. Ouro inteiro de 0 a 10.000 po; quantidades de itens de 1 a 100.

`fixed` e `options[].items`: lista `{itemId, qty}`. Itens devem existir no catálogo combinado
(SRD ou Biblioteca) e não podem ser mágicos. Não se infere equipamento a partir de prosa.
Cadastre/importe os itens próprios junto ou antes dos antecedentes que os referenciam.

`choices`: lista `{id, label, options}`; cada opção tem `{id, label, items, picks}`.
`fixedPicks` e `picks`: lista `{id, label, filter}`. Filtros aceitos: `martial`, `martial-melee`,
`simple`, `simple-melee`, `instrument`, `arcane-focus`, `holy-symbol`, `druidic-focus`.
Esses filtros usam os itens não mágicos do SRD e respeitam proficiência de arma; itens próprios
podem ser concedidos por ID em `fixed`/`items`. IDs locais de escolha/opção/pick têm 1–30
caracteres (letras ASCII, números, `_`, `-`), são únicos por grupo e `fixedPicks` não pode
usar o ID de uma `choice`. O importador adiciona `kind: custom`; não é necessário enviá-lo.

### O que é importável e o que o guia valida

O formato já aceito pela Biblioteca contém listas `subclasses`, `features`, `races`, `subraces`,
`traits`, `backgrounds`, `feats`, `items`, `spells`. Categorias omitidas ficam vazias na entrada.
Classes próprias não são importáveis. A ponte recusa categorias desconhecidas.

Esta rodada habilita **antecedentes compatíveis de 2014** e seus itens concedidos. Raças,
subclasses e magias próprias continuam com a cobertura anterior do guia (só referência).
Talentos, bônus de atributo e regras de origem de 2024 não são novos campos suportados.
Texto descritivo nunca é interpretado como concessão mecânica. Dados privados reais,
PDFs e a biblioteca produzida pelo Claude permanecem fora do Git; não foram lidos ou incorporados.

Novas políticas de criação liberam antecedentes compatíveis da Biblioteca da campanha
(`allowedSources` inclui `biblioteca-do-mestre`). Uma reserva antiga que permite só `srd-5.1`
continua assim: crie nova reserva para usar a Biblioteca; o jogador não pode ampliar a fonte
do host por conta própria.

## Reprodução e verificação

Antes da correção, pelo motor do guia: arma marcial/escudo + Espada Longa → duas armas
começava vazia; voltar a arma/escudo restaurava Espada Longa sem clique. A ordem das opções
não mudou nessa reprodução. Não foi possível confirmar o comportamento visual inicial:
o controle de navegador retornou **“The browser access host is unavailable”**.

Roteiro após a correção:

1. Guerreiro, equipamento → arma marcial/escudo → Espada Longa.
2. Volte a Armas e escolha duas armas: os dois espaços ficam vazios e a ordem permanece.
3. Preencha os dois espaços (podem ser duas Espadas Longas), recarregue o rascunho: as escolhas
   explícitas ficam e o inventário da prévia contém quantidade 2.
4. Volte a arma/escudo: o escudo está incluso; a arma exige clique. Troque novamente para duas
   armas: ambos os espaços vazios. Armadura e símbolo do antecedente permanecem.
5. Importe o exemplo fictício e conclua uma ficha com ele; confira perícias, ferramentas,
   idiomas, característica, itens e 7 po na ficha criada.

Resultados reais desta rodada, executados pelo PowerShell na worktree isolada:

| Verificação | Resultado |
|---|---|
| `npm.cmd test` | **418 passaram, 0 falhas** |
| `tsc.cmd --noEmit` (binário local de `node_modules`) | Sem erros |
| `npm.cmd run build` | OK; 557 módulos, PWA com 33 entradas |
| `git diff --check` | Sem erros |
| Busca de rótulos antigos no código do guia | Nenhuma ocorrência |

O PowerShell bloqueia `npm.ps1` nesta máquina, por isso os comandos usam `npm.cmd`.
O build precisou da permissão de execução fora do sandbox: o esbuild recebeu “Acesso negado”
ao resolver diretórios do perfil no ambiente restrito. Não houve alteração na política de
execução do Windows nem instalação de dependências. Avisos não bloqueantes do build:
chunk acima de 500 kB e base Browserslist antiga.

Testes novos cobrem: importação do JSON documentado, ida/volta das linhas da Biblioteca,
12 classes com antecedente fictício, materialização das concessões, dados incompletos/2024,
fonte fechada, duplicatas e substituições sem ampliar listas restritas, itens ausentes,
colisões sem sobrescrita, mudança de versão ao editar conteúdo e decisão autoritativa do host
(preserva ID, PIN e notas do mestre). Equipamento cobre as duas armas iguais em espaços distintos,
retorno, escolhas guardadas antigas, recarga pelo armazenamento real do rascunho, ordem,
itens inclusos, escolhas independentes e inventário pronto intacto.

Commit de implementação: `247477b`. Plano e relatório em commit local posterior.
A validação visual em PC, 360 px e aparelho real permanece pendente pelo bloqueio de controle
de navegador. Não foi realizada uma importação visual por seletor de arquivo nem gravação
de uma nova ficha pelo navegador nesta rodada; esses caminhos estão cobertos nas funções
de importação, materialização e decisão de envio, sem alegar validação visual/SQLite em navegador.
