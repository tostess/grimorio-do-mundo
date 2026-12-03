# Criação Interativa de Personagem — relatório da branch (03/12/2026)

> Atualização local posterior, a partir de `d627a4b`: [ajustes do guia, formato da Biblioteca e
> resultados](AJUSTES-GUIA-BIBLIOTECA.md), branch isolada `fix/guia-biblioteca-equipamento`.
> Habilita antecedentes estruturados da Biblioteca, padroniza Detalhes e corrige a troca
> de pacote. As descrições de cobertura e recuperação abaixo registram a entrega anterior.

Branch `feat/criacao-interativa-personagem`, a partir de `feat/jogador-mobile` em `559cfeb` (igual à `main` nesse commit).
Tudo local. **Nada foi enviado (sem push, merge ou deploy).** Plano e decisões: `docs/superpowers/plans/2026-12-03-criacao-interativa.md`.

O arquivo não versionado `docs/superpowers/specs/2026-12-03-character-builder-contract.md` é seu. Ele serviu de especificação de partida e ficou intocado: nunca entrou em commit.

## Commits

| Commit | O quê |
|---|---|
| `15f61b4` | Motor puro da criação de nível 1 (contrato, catálogo do guia, requisitos, materialização via `applyBuild`) |
| `17892d3` | Rascunho local, decisão do host para o envio (`decideBuilderSubmit`), campo `Character.creation` |
| `42561b5` | Telas do guia (objetivo, nome, classe com comparação, raça, antecedente, atributos, requisitos, revisão, ensaio do turno) |
| `4f15bc0` | Integração: Nova Ficha (guia / manual / reservar) no PC, protocolo `BUILDER_*`, guia no celular |
| `ac11e35` | Ajustes vindos da verificação no navegador |
| `5242494` | Este relatório e a Fase 18 no CLAUDE.md |

## O que está pronto

### Edição e regras
- **D&D 5e (2014), SRD 5.1, só nível 1.** Nenhuma regra de 2024.
- O motor do guia **não faz conta**. Ele monta a ficha a partir das escolhas e chama `applyBuild`, a mesma calculadora da ficha (Fase 16). A prévia, a revisão e a ficha gravada vêm dessa mesma fonte.

### Guia, celular primeiro (uma decisão por tela)
1. **Objetivo.** A primeira tela pergunta "O que você quer fazer bem?" (proteger, magia, investigar, conversar, não sei). Depois vêm nome e ideia do herói; palavras como "espada" ou "cura" na ideia ajudam a recomendar.
2. **Classe.** Mostra 2–3 recomendadas, cada uma com o motivo, e o botão "Ver todas (12)". Cada opção tem "Explica melhor" (com glossário) e há "⚖️ Comparar duas classes": pontos fortes, o que você gerencia, turno típico e quando outra escolha é melhor.
3. **Raça e antecedente.** Cada escolha leva às telas que dependem dela: sub-raça, ancestralidade dracônica, +1 em dois atributos do meio-elfo, ferramenta do anão.
4. **Atributos.** Usa o método definido pela mesa: conjunto padrão (escolher um valor troca com o atributo que o tinha) ou compra de pontos de 27. "✨ Sugerir pela classe" preenche os valores, e a tela mostra o total já com o bônus de raça e o modificador.
5. **Perícias, idiomas, equipamento e magias.** Uma tela por requisito do motor. A lista de magias tem busca.
6. **Revisão.**
   - **Erros de regra** aparecem em "Falta resolver"; cada item é um link que leva à tela que precisa de correção.
   - **Dicas e avisos** ficam separados e não bloqueiam (ex.: arma de duas mãos com escudo, atributo-chave baixo).
   - O resto da revisão: ataques, perícias, magias, equipamento, o que já vem **automático** com cada escolha e o que é **liberado depois** (nível 2–4).
7. **Primeiro turno.** Explica o turno (movimento, ação, ação bônus) e oferece rolagens de treino. Nada vai para a mesa e nada é gasto.

**Trocar uma escolha anterior:**
- A ficha é recalculada.
- As escolhas que ainda valem ficam.
- As que deixaram de valer **são guardadas, não apagadas**, e voltam se você desfizer a troca.
- Um aviso no rodapé (visível logo após o toque) mostra o efeito na ficha (ex.: "PV máximo 7 → 11") e o que saiu ou voltou.
- O que faltar aparece como pendência.

**Sempre visíveis:** a barra de etapas com ✓, a marcação Obrigatório / Opcional / Feito em cada tela e o "Resumo da ficha" recolhível.

### PC — "+ Nova Ficha"
- **🧭 Criar com guia:** o mestre monta a ficha pelo guia. O rascunho fica salvo por mundo e aparece "↻ Continuar o rascunho". O botão "Criar ficha" grava e abre a ficha no editor normal, com o selo "🧭 Criada pelo guia".
- **✍️ Criar manualmente:** o fluxo antigo, sem mudança.
- **📱 Reservar para o jogador criar no celular:**
  - Cria uma ficha vazia "Personagem a criar" com PIN e a regra de atributos escolhida (conjunto padrão ou compra de pontos).
  - O cartão mostra "⏳ Aguardando o jogador criar · PIN NNNN" (só o mestre vê).

### Celular — reserva + PIN de sempre
- Na lista de personagens da sessão, a reserva aparece com "✨ Criar personagem". O PIN nunca vai na lista.
- Depois do PIN, o celular abre o guia em tela cheia em vez do jogo. O "🚪 Sair da sessão" continua disponível.
- **O rascunho fica no aparelho** (`localStorage` no celular). Ele sobrevive a recarregar, fechar o app e a queda de conexão.
- **"Enviada" só aparece depois que o mestre gravou.** O jogador vê "✓ Ficha enviada e gravada pelo mestre" e depois "Ir para a mesa", que leva ao jogo normal com a ficha nova.
- **Sem conexão:** aparece "Sem conexão com o mestre… rascunho salvo", e "Enviar ao mestre" fica desabilitado.
- **Envio sem resposta:** ao reconectar, o mesmo envio é repetido com o mesmo `submissionId`. O host não duplica nem regrava. Se a ficha já voltou completa com esse id, o celular apenas confirma.
- **Recusa do mestre** (rascunho inválido, regras ou catálogo mudaram, falha de gravação): as mensagens aparecem e o rascunho continua salvo.

### Protocolo e host
- Mensagens novas:
  - `BUILDER_SUBMIT { schemaVersion, submissionId, draft, policyVersion, catalogVersion }`, do jogador para o host
  - `BUILDER_SAVED { submissionId }`, do host para o dono
  - `BUILDER_REJECTED { submissionId, reason, messages }`, do host para o dono
- O personagem vem **sempre da conexão** (`getPeerInfo(from).characterId`). O rascunho só leva escolhas.
- O host faz tudo numa única gravação (`patchCharacterDB`, na mesma fila das edições de ficha): revalida com o próprio catálogo, monta a ficha e grava o recibo `creation.submissionId` junto.
- Depois da gravação, o host envia ao dono `BUILDER_SAVED` e `MY_SHEET` com a ficha completa, atualiza o resumo da mesa e escreve "X foi criado pelo guia (…)" no log.
- `id`, `pin`, notas do mestre e avatar da ficha reservada são preservados.
- `creation` é protegido em `applyPlayerSheetUpdate`: o jogador não consegue forjar "completa" pela edição normal.

## Cobertura do catálogo (nível 1)

| Categoria | Validado no guia | Só referência | Pendente / fora |
|---|---|---|---|
| Classes | 12/12 do SRD (pacotes iniciais, perícias, opções de nível 1, magias) | Classes próprias não existem no app | — |
| Subclasses de nível 1 | Domínio da Vida (Clérigo), Linhagem Dracônica (Feiticeiro), O Corruptor (Bruxo) | Subclasses próprias do mestre | As outras 9 do SRD entram no nível 2–3 ("liberado depois"); as do Livro do Jogador fora do SRD não estão no app |
| Raças / sub-raças | 9 raças + 4 sub-raças do SRD; teste completa **12 classes × 9 raças = 108** combinações sem alerta | Raças próprias | Humano variante, Tiefling variante etc. (fora do SRD) |
| Antecedentes | Acólito (único do SRD), com pacote | Antecedentes próprios | Os do Livro do Jogador fora do SRD (o mestre pode cadastrar na Biblioteca; aparecem como referência) |
| Talentos | — (não há talento no nível 1 sem o humano variante) | — | Agarrador (SRD) só entra em níveis de aumento |
| Magias | Truques e 1º círculo das listas de classe do SRD (319 magias no compêndio) | Magias próprias | ~42 magias do Livro do Jogador fora do SRD |
| Equipamento | Pacotes iniciais das 12 classes + Acólito | Itens próprios | Ouro inicial alternativo (não implementado) |
| Idiomas | 16 do SRD | — | — |
| Atributos | Conjunto padrão e compra de pontos (27) | — | Rolagem de dados (decisão: não oferecida) |

Conteúdo próprio da Biblioteca do mestre aparece com o selo "Só referência" e não conclui o guia. Nada fora do SRD foi copiado. Os textos de orientação (resumos, pontos fortes, turno típico) foram escritos para o app.

## Como testar

```bash
npm test            # 397 testes
npx tsc --noEmit
npm run build
npm run dev         # ou: npx vite --host (celular na mesma rede)
```

**Roteiro manual:**
1. **Guia no PC.** Abra 🌍 Mundos → "✨ Carregar mundo de exemplo", depois Fichas → "+ Nova Ficha" → "🧭 Criar com guia". Siga até "Criar ficha".
2. **Reserva.** Em "+ Nova Ficha", toque em "📱 Reservar para o jogador…" e anote o PIN do cartão.
3. **Sessão.** Abra Sessão → "⚔️ Nova Sessão".
4. **Celular.** Abra o link ou código, escolha "Personagem a criar", digite o PIN e monte o personagem.
5. **Troca dependente.** Troque a classe (ex.: Mago → Guerreiro → Mago) e veja o aviso no rodapé e as pendências na Revisão.
6. **Retomar o rascunho.** Feche ou recarregue o celular: ele volta ao guia com o rascunho.
7. **Conferir no mestre.** Envie. No PC, o log mostra a linha "foi criado pelo guia", e a ficha em Fichas aparece no lugar da reserva (sem duplicar).

## Comandos executados e resultados reais

| Comando | Resultado |
|---|---|
| `npm test` | **397 pass, 0 fail**. Inclui os testes novos em `tests/character-builder/`: regras, mudanças, cobertura 108 combinações, envio/idempotência, reserva/roster, telas |
| `npx tsc --noEmit` | sem erros |
| `npm run build` | ok (PWA: precache de 33 entradas) |
| Navegador automatizado (`playwright-core` 1.x + Chrome do sistema, scripts fora do repositório) | **43/43 verificações**, zero erros de console ou página |

As verificações no navegador usaram o mestre em 1400×900 e o jogador em iPhone 13 (390×664) ou Android (360×640) emulados, com o mundo-demo Vháleth:

- **Mestre (9):**
  - a ficha antiga (Rei Aldric, sem `build`) abre no editor;
  - o menu tem guia, manual e reservar;
  - "manual" abre o editor livre;
  - "proteger" recomenda 3 classes e oferece "Ver todas";
  - a comparação mostra duas colunas;
  - Guerreiro completo: revisão sem pendências (PV 12, CA 19), ficha criada e aberta, cartão "Criada pelo guia".
- **Jogador no celular (21):**
  - a reserva aparece com "✨ Criar personagem" e o PIN abre o guia;
  - "usar magia" recomenda Mago, Feiticeiro e Bruxo;
  - Mago completo mostra CD de magia e magias;
  - Mago → Guerreiro avisa "PV máximo 7 → 11" e as escolhas guardadas, e a revisão lista as pendências; voltar a Mago traz as escolhas de volta (com nomes) e a revisão fica sem pendências;
  - recarregar e fechar/reabrir o app sem link retomam o rascunho;
  - **queda de conexão** (as conexões WebRTC da página foram fechadas à força): aparece o aviso de sem conexão, o envio fica desabilitado, o rascunho fica na tela, e a reconexão sozinha libera o envio;
  - **confirmação perdida** (página fechada logo após "Enviar"): ao reabrir, aparece "Ficha enviada e gravada pelo mestre";
  - "Ir para a mesa" leva ao jogo com a ficha nova;
  - no mestre, o log tem a linha da criação e a ficha substituiu a reserva (**9 → 9 fichas, sem duplicar**), abrindo como Mago/Elfo.
- **Celular a 360 px com compra de pontos (11):**
  - a tela explica os 27 pontos, a sugestão gasta exatamente 27, e passar disso vira **erro de regra** ("Você gastou 28 de 27 pontos");
  - Clérigo completo, e **nenhuma tela com rolagem lateral**;
  - ao trocar a raça para Meio-Elfo, o aviso aparece dentro da tela e as 3 pendências novas viram links, que resolvem tudo;
  - o ensaio do primeiro turno rola o treino.
- **Regressão (2):** fichas normais aparecem sem o selo; Alaric (PIN 1111) entra direto no jogo, sem guia.

Um alarme falso durante a verificação: um seletor do teste pegou "Bárbaro" (cujo texto cita "Guerreiro"). Os números do Bárbaro estavam corretos (PV 13, CA 14), então o erro era do teste, que foi corrigido.

## O que NÃO foi testado

- **Celular físico e dois aparelhos reais.** Tudo foi em viewport emulado do Chrome (motor Chromium, não o Safari do iPhone).
- **Queda de rede real** (Wi-Fi caindo, troca de rede). Foi simulada fechando as `RTCPeerConnection` da página. O `setOffline` do navegador não derruba WebRTC em `localhost`.
- **Se, no teste de confirmação perdida, o host gravou o primeiro envio ou o reenvio.** Os dois caminhos levam ao mesmo resultado, e a idempotência está coberta por teste unitário.
- **Biblioteca própria do mestre no guia**, além de aparecer como referência.
- **Uso do broker público do PeerJS fora do ambiente local**, como em todas as fases anteriores.

## Pendências e limitações conhecidas

- O método de atributos é fixado na reserva. Para mudar, o mestre precisa excluir e reservar de novo (não há "editar reserva").
- Não há "cancelar reserva": se o mestre preencher a ficha reservada à mão, ela continua reservada e o jogador ainda vê o guia. Hoje o caminho é excluir e criar de novo.
- Envio "Enviando…" com a conexão viva mas sem resposta do host (bug do host) fica parado até reconectar. Não há reenvio por tempo.
- O guia do mestre guarda um rascunho por mundo; começar outro apaga o anterior (com aviso no menu, "começar de novo").
- O aviso de troca diz "aparecem como pendências" mesmo quando a escolha saiu por já vir da raça (ex.: Élfico do meio-elfo), caso em que não há pendência. Ajustar o texto é um detalhe.
- Fora do escopo desta entrega: níveis acima do 1º, multiclasse, ouro inicial, rolagem de atributos e talentos de nível 1 (humano variante não é SRD).
- Acessibilidade: as opções são `div` com `role=radio/checkbox` e navegação por teclado. Não houve auditoria com leitor de tela.

## Rodada 2 (03/12/2026) — pedidos do usuário

- **Raça com medalhas** 🥇🥈🥉 (ouro/prata/bronze): as 3 raças cujos bônus mais somam nos atributos prioritários da classe (peso 4/2/1; desempate pelo bônus no atributo principal). Também nas sub-raças e na escolha de +1 do meio-elfo. Regra pura em `src/domain/character-builder/ranking.ts`. Com o SRD: guerreiro → Meio-Orc, Draconato, Humano; mago → Gnomo, Elfo, Humano.
- **Atributos com 1ª, 2ª e 3ª prioridade** (mesma ordem da sugestão da classe, que continua no botão "Sugerir pela classe").
- **Magias: botão DETALHES** no lugar de "Explica melhor", abrindo o bloco clássico (nome, círculo/escola, Tempo de Conjuração, Alcance, Componentes, Duração, texto, Em Níveis Superiores, Classes). O `SpellCardView` do app inteiro passou a usar esse formato.
- **Marca de ritual** (R dentro de um pentagrama) na frente do nome em todas as listas de magia: guia, revisão, ficha do mestre, ficha do jogador, compêndio e biblioteca.
- **Barra de etapas** quebra linha em vez de cortar (PC e celular).
- **Etapa nova "Detalhes"**: Alinhamento (obrigatório, 9 opções explicadas) e Personalidade e aparência (opcional: traços, ideais, vínculos, defeitos, aparência) — vão para a ficha. Rascunhos antigos sem esses campos continuam abrindo.
- **Perícias**: a tela mostra as perícias que já vêm prontas da raça/antecedente.
- Verificado: `npm test` 407/407, `tsc`, build, navegador em 1400, 1024 e 390 px (sem rolagem lateral, barra inteira, sem erros de console) e os fluxos anteriores (mestre, jogador no celular, 360 px, regressão).
- O "dndtools" citado não foi encontrado para 5e; o formato segue o bloco clássico usado por referências como o 5etools.
- O Codex não está instalado neste PC; tudo foi feito pelo Claude.
