# Design — Painel de dados do jogador e aba Rolagens

Data: 01/12/2026 · Tamanho: mudança pequena · Aprovado pelo usuário em 01/12/2026

## Intenção

O jogador precisa de um rolador de dados completo à mão no mapa — escolher quais dados, quantos e o
bônus — sem digitar notação. Todas as rolagens da mesa ficam reunidas numa aba própria, **Rolagens**,
em vez de misturadas ao Log de Interações.

## Objetivos

- Botão **🎲** na barra do mapa do jogador (`GuestBattleView`), visível também quando o mestre ainda
  não ativou mapa.
- Painel de dados: d4, d6, d8, d10, d12, d20, d100, cada um com contador − / + (0–20), combináveis
  numa mesma rolagem; bônus com − / + ou digitado (aceita negativo); para o d20, **Normal /
  Vantagem / Desvantagem** (vale quando há exatamente 1d20); prévia da fórmula (`2d6 + 1d8 + 3`);
  **Rolar** e **Limpar**; resultado em destaque no painel com o detalhe de cada dado. O painel fica
  aberto para rolar de novo. Celular: folha que sobe do rodapé. PC: janela sobre o mapa.
- Aba **Rolagens**: no celular, a aba Chat vira **Chat | Rolagens | Log | Mesa**; no PC, seção
  "🎲 Rolagens" no painel direito. Mostra **todas** as rolagens da mesa (painel, ficha, rolador do fim
  da ficha, mestre): quem rolou, hora, total em destaque e detalhe. Rolagens **saem** do Log.
- A rolagem da sessão passa a aceitar várias parcelas (`2d6+1d8-1d4+3`) e manter o maior/menor
  (`2d20kh1`, `2d20kl1`), numa regra pura com testes; o que já funciona (`1d20+5`, `d8`) continua.

## Fora do escopo

- Fórmulas favoritas salvas; rolagem secreta só para o mestre.
- Mudança de protocolo: continua a mesma mensagem `DICE_ROLL`.
- O feed do mestre (`MasterDashboard`) continua único, com tudo junto.

## Abordagens

| Abordagem | Troca | Resultado |
|---|---|---|
| Ampliar o `parseDiceRoll` da sessão numa regra pura em `src/session/` | Testável com `npm test`, sem mexer no protocolo | **Escolhida** |
| Reaproveitar `rollDice` de `src/utils/dice.ts` (fichas) | Já tem `kh`/`kl`, mas não combina tipos e lança exceção | Descartada |

A aba Rolagens filtra `LogEntry.type === 'dice'` — sem mudança de protocolo, as rolagens recebidas já
chegam com esse tipo.

## A critério de quem implementar

Visual do painel (seguindo o tema), nomes de componentes, formato exato do detalhe da rolagem.
