# Jogador inicia a criação guiada — 03/12/2026

Continuação em `fix/guia-biblioteca-equipamento`, preservando a árvore original.
Sem push, deploy, merge ou alteração da main.

## Como usar

1. O mestre abre uma sessão em uma campanha, como antes.
2. O jogador entra pelo link/código da sessão.
3. Na lista, toca **✨ Criar novo personagem**, mesmo que não haja nenhuma ficha cadastrada.
4. Define um PIN de quatro números e toca **Começar pelo guia**.
5. Monta a ficha pelo guia existente e envia ao mestre. A validação/gravação continuam
   automáticas no host; não há uma etapa de aprovação manual do mestre.

Não precisa de reserva manual. A reserva técnica é criada pelo host para reutilizar o fluxo
de PIN, propriedade da ficha, rascunho, Biblioteca e conclusão já existentes.
O personagem também passa a aparecer na lista de fichas do mestre sem recarregar a página.

## Decisões e proteção dos dados

- Novas criações iniciadas pelo jogador usam a política padrão do host: nível 1, 2014,
  conjunto padrão de atributos e pacotes iniciais; antecedentes compatíveis da Biblioteca
  ficam liberados. Reservas antigas com regras próprias seguem seu fluxo anterior.
- O pedido é enviado antes de entrar na mesa, mas só prepara a própria ficha nova.
  A entrada continua por `JOIN_REQUEST` e PIN, com proteção existente contra tentativas e ficha em uso.
- Novas mensagens privadas: `BUILDER_START`, `BUILDER_STARTED`, `BUILDER_START_REJECTED`.
  PIN não aparece em roster, snapshot, broadcast nem rascunho do guia.
- Host define mundo e ID; cliente não pode enviar um ID de ficha para sobrescrever.
  ID do pedido + mundo permite retomar a mesma criação depois de recarga/resposta perdida.
  O pedido/PIN ficam no armazenamento de credenciais do aparelho até a entrada aceita.
- Início é serializado com as entradas. Respeita a mesa de seis jogadores e limita a seis
  fichas ainda em criação por campanha; fichas abandonadas podem ser removidas pelo mestre.
- SQLite usa `dbRun`/`dbQuery` e a fila de patches. `INSERT OR IGNORE` preserva qualquer
  ficha existente. Confirmação inicial aguarda persistência; falha devolve erro e permite retomada.
  Persistência ganhou modo estrito opcional, também usado antes de `BUILDER_SAVED` na conclusão.
- Sem resposta em 12 segundos, a interface oferece retomar o mesmo pedido. Fechar/reabrir
  antes da entrada retoma o pedido salvo no próximo roster; depois da entrada, usa as credenciais
  normais e o rascunho do guia. Nova geração de ID funciona também em HTTP no celular.

## Resultados reais

- `npm.cmd test`: **422 passaram, 0 falhas**.
- `tsc.cmd --noEmit`: sem erros durante a implementação; build final executou `tsc` novamente.
- `npm.cmd run build` pelo PowerShell: OK, 558 módulos, PWA com 33 entradas.
- `git diff --check`: sem erros.
- Novos testes: início sem reserva, PIN próprio, conclusão pelo host, PIN inválido,
  limite da mesa, pedidos malformados, reenvio serial sem duplicação, isolamento por mundo
  e armazenamento/retomada por sessão. Suíte anterior do guia e da Biblioteca segue passando.

Pendente: validação visual do seletor/formulário e sessão P2P real em dois aparelhos.
O controle de navegador desta execução está indisponível, conforme registrado na rodada anterior.
Os testes automatizados desta rodada validam decisões e armazenamento com adaptador em memória;
não simulam uma transação IndexedDB nem a rede PeerJS real.
