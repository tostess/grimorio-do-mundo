# Design: ficha totalmente interativa, biblioteca do livro e registro de alterações

Data: 02/12/2026 · Tamanho: projeto · O usuário pediu execução sem novas perguntas; as decisões abaixo são do executor.

## Intenção

O jogador abre o celular, cria ou edita a ficha e escolhe tudo de listas com o conteúdo do livro, em português e com
descrição, sem digitar: classe, subclasse, nível, raça, antecedente, talentos, armas, armaduras, equipamento,
itens mágicos. O app calcula o resto (PV, CA, ataques, espaços de magia, recursos, habilidades por nível). Tudo
pode ser ajustado à mão; ajustes ficam marcados e avisam quando o cálculo muda. O mestre vê um registro do que o
jogador mudou, com desfazer. É a base da criação guiada de personagem, que vem na próxima atualização.

## Pedidos do usuário (regras fixas)

- Valores calculados automáticos, com **ajuste manual** por mestre e jogador, inclusive durante a sessão.
- Valor ajustado fica como está e mostra **✎**. Quando o cálculo passaria a dar outro número, ganha **❗**.
  Tocar no ❗ abre janela "Calculado agora: X · Seu valor: Y" com **[Recalcular (X)]** e **[Manter Y]**.
  Faixa no topo da ficha lista todos os campos com ❗ ("Revisar todos").
- **Registro de alterações só do mestre**: cada alteração do jogador com campo, antes → depois, hora; botão
  **↩ Desfazer** por linha; aviso se o campo mudou de novo depois.
- **Biblioteca de conteúdo próprio**: o mestre cadastra subclasses, raças, antecedentes, talentos, itens e magias
  que o SRD não tem; aparecem nas listas como o conteúdo oficial.
- Criação de personagem guiada **fica fora** desta atualização.

## Restrição legal

Só o SRD 5.1 (CC-BY 4.0), tradução nossa. Não tem: subclasses além de 1 por classe, antecedentes além do Acólito,
talentos além do Agarrador, raças/itens exclusivos do livro. Isso é coberto pela biblioteca de conteúdo próprio.
Atribuição CC-BY já existente (`SRD_ATTRIBUTION`) vale para todo o conteúdo novo.

## Abordagem escolhida

**Escolhas + calculadora + ajustes.** A ficha guarda as escolhas (`build`, inventário, moedas) e uma calculadora
pura gera os números. Os números calculados continuam **gravados** nos campos atuais (`hpMax`, `armorClass`,
`attacks`, `spellSlots`, `classResources`, `features`…) para que mestre, combate, mapa, resumo e sessão sigam
funcionando sem mudança. Ajustes manuais ficam em `overrides` com o valor automático "reconhecido" (`autoAck`);
❗ = o automático atual difere do reconhecido. Alternativa descartada: só preencher números ao mudar escolhas
(❗ impreciso, valores velhos sem aviso).

Ficha antiga (sem `build`) continua funcionando como hoje. Ao ser aberta com o conteúdo carregado, é convertida:
classe/raça digitadas que casam com o conteúdo viram escolha; todo número que difere do cálculo vira ajuste com
`autoAck` = cálculo atual (sem ❗, nada se perde).

## Decisões do executor

- Regras de 2014 (SRD 5.1). Uma classe por personagem (modelo aceita lista no futuro; UI de multiclasse depois).
- PV: dado de vida máximo no 1º nível + média arredondada para cima nos seguintes + CON por nível; Anão da Colina
  +1/nível; Resistência Dracônica (feiticeiro dracônico) +1/nível.
- CA: armadura leve base+DES; média base+min(DES,2); pesada base; sem armadura 10+DES; Bárbaro sem armadura
  10+DES+CON; Monge sem armadura e sem escudo 10+DES+SAB; escudo +2.
- Ataques automáticos para cada arma equipada: bônus = proficiência (se proficiente) + FOR (corpo a corpo) ou DES
  (distância); Acuidade usa o maior; dano = dado + mesmo modificador; versátil mostra o dano de duas mãos.
- Espaços de magia, truques/magias conhecidas, recursos de classe (Fúria, Ki, Pontos de Feitiçaria, Canalizar
  Divindade, Surto de Ação, Inspiração de Bardo = CAR, etc.) e bônus de proficiência pela tabela de nível.
- Habilidades por nível (classe, subclasse), traços de raça/sub-raça, característica do antecedente e talentos entram
  sozinhos em "Habilidades e Talentos" com descrição. Opções dentro de habilidades (Estilo de Luta, Especialização…)
  viram seletor. Aumento no Valor de Atributo: +2 em um / +1 em dois, ou um talento.
- Proficiências de perícia/salvaguarda ganhas por classe/raça/antecedente são marcadas sozinhas; marcações manuais
  nunca são desmarcadas pelo cálculo. Iniciativa = DES. Deslocamento = raça (+ Monge/Bárbaro pelo nível).
- Inventário: item do catálogo ou livre, quantidade, equipado, sintonizado (máx. 3), peso total (kg); moedas
  pc/pp/pe/po/pl.
- Cadeado: travada também permite equipar/desequipar e **diminuir** quantidade (gastar poção, flecha). Moedas não.
- Registro de alterações guardado por personagem no SQLite (últimas 200); contadores de jogo agrupados e ocultos
  por padrão; alterações do mestre não entram; decisões Recalcular/Manter entram.
- Biblioteca própria por mundo no SQLite do mestre; enviada aos celulares ao entrar e a cada mudança.
- Conteúdo do SRD em JSON pt-BR carregado sob demanda (como o compêndio de magias).

## Fora do escopo

Criação guiada; multiclasse na interface; regras de 2024; compêndio de monstros novo; carga/sobrecarga com
penalidade (só mostra o peso).
