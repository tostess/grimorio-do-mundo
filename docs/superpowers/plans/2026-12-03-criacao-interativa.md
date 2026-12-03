# Criação Interativa de Personagem — plano e decisões (03/12/2026)

Branch única: `feat/criacao-interativa-personagem`, criada a partir de `feat/jogador-mobile` em `559cfeb`
(o branch que contém o fluxo do jogador no celular, PIN, ficha interativa e combate; igual à `main` neste commit).
Execução autônoma pedida pelo usuário: sem portões de aprovação. O contrato v1 proposto em
`docs/superpowers/specs/2026-12-03-character-builder-contract.md` (arquivo não versionado do usuário, deixado
intocado no working tree) foi usado como especificação de partida; os desvios estão listados abaixo.

## Edição e fonte

- **D&D 5e (2014)**, coerente com o SRD 5.1 que o app já distribui em pt-BR (CC-BY 4.0). Nada de 2024.
- Só nível 1. Multiclasse e níveis acima ficam para depois (o editor da ficha já sobe de nível).
- Conteúdo oficial = SRD 5.1. Pacotes de equipamento inicial e listas de idiomas foram modelados a partir do
  próprio SRD 5.1 (estão nele). Nada do Livro do Jogador fora do SRD foi copiado.

## Arquitetura (camadas separadas)

| Camada | Onde | O quê |
|---|---|---|
| Contrato | `src/domain/character-builder/contract.ts` | Tipos do rascunho, política, avaliação, mudanças |
| Catálogo do guia | `src/data/character-builder/` | Pacotes iniciais, idiomas, extras de raça, métodos de atributo, textos de guia por classe, matriz de cobertura |
| Regras (puras) | `src/domain/character-builder/` | `evaluateBuilder`, `changeBuilderChoice`, `finalizeBuilder`, rascunho local, borda do protocolo |
| Interface | `src/components/Characters/CharacterBuilder/` | Guia em telas (celular primeiro), usado no PC e no celular |
| Integração | `CharacterList`, `sessionContext`, `protocol`, `SessionGuestShell`, `types/character.ts` | Nova Ficha (guia/manual/reservar), reserva com PIN, envio e confirmação no mestre |

- O motor do guia **não calcula números**: monta o `Character` a partir das escolhas e chama o `applyBuild`
  de `src/rules/engine.ts` (a mesma calculadora da ficha). A prévia é essa ficha materializada.
- Sem mock separado: o motor real foi escrito na mesma sessão; os testes de contrato rodam contra ele com o
  SRD real (desvio do contrato v1, que previa mock + motor em paralelo por dois agentes).

## Decisões (registradas para revisão)

1. **Escolhas inválidas não somem**: ao trocar classe/raça, escolhas que deixaram de valer saem do rascunho
   efetivo e vão para `draft.parked` (listadas em `changes`); voltando à opção anterior, elas retornam.
   Excesso de escolhas (ex.: preparadas acima do limite após baixar a INT) não é cortado: vira erro a resolver.
2. **Reserva = ficha com `creation.status = 'reserved'`** (campo novo em `Character`), com a política dentro
   (`creation.policy`). O jogador entra pelo roster com o PIN de sempre; o celular mostra o guia em vez do jogo.
   A política viaja na própria `MY_SHEET` (sem `BUILDER_CONTEXT` à parte — desvio do contrato).
3. **Envio**: `BUILDER_SUBMIT` leva só o rascunho (escolhas). O host revalida com o próprio catálogo, monta a
   ficha, grava com `patchCharacterDB` (o recibo `creation.submissionId` vai na mesma gravação) e só então
   responde `BUILDER_SAVED`. Reenvio com o mesmo `submissionId` é idempotente (não duplica nem regrava).
4. **Política/catálogo divergentes** → `BUILDER_REJECTED` recuperável; o rascunho fica.
5. **Conteúdo próprio do mestre** aparece como referência (não conclui o guia) até validação futura.
6. **Equipamento**: só pacotes iniciais (sem ouro inicial alternativo); armas/armadura/escudo do pacote
   entram equipados; arma de duas mãos com escudo gera aviso (não erro).
7. **Recomendações** por objetivo + palavras-chave do conceito (sem IA). Nunca escolhem pelo jogador.

## Etapas e testes

1. Contrato + dados do guia + motor → `tests/character-builder/rules/` (guerreiro e mago do contrato, conjunto
   padrão/compra de pontos, troca de classe mago→guerreiro, raça, duplicatas, determinismo, ids forjados).
2. Rascunho local + borda do protocolo → testes de parse/idempotência.
3. Interface (guia) → helpers puros testados em `tests/character-builder/ui/`.
4. Integração PC (Nova Ficha: guia/manual/reservar) e celular (reserva + PIN → guia → envio → confirmação).
5. Verificação: `npm test`, `npx tsc --noEmit`, `npm run build`, navegador automatizado (mestre + jogador
   em viewport de celular). Resultado final em `docs/CRIACAO-INTERATIVA.md`.
