# Design — Celular e tablet entram só como jogador

Data: 01/12/2026 · Tamanho: mudança pequena

## Intenção

Em celular e tablet o app serve apenas para jogar. O mestre conduz a mesa pelo computador.
Hoje o celular que abre o site sem o link da sessão (inclusive pelo ícone instalado) cai na tela
de campanhas do mestre.

No futuro haverá uma tela para escolher entre entrar como mestre ou como jogador. Por enquanto,
celular e tablet entram sempre como jogador.

## Objetivos

- Celular e tablet abrem numa **tela nova com só o código da sessão** → escolher personagem + PIN → jogo.
  Nada do mestre aparece.
- **O jogador continua na sessão até tocar em "Sair da sessão"**: fechar o app, recarregar ou
  reiniciar o celular não o tira da sessão. Ao abrir de novo, o app reconecta sozinho ao mesmo
  personagem, sem pedir código nem PIN.
- Computador: igual a hoje.
- A decisão de modo fica em um único ponto, onde a futura tela de seleção vai entrar.

## Fora do escopo

- A tela de seleção mestre/jogador.
- Retirar o código do mestre do que o celular baixa (pode ser feito depois, sobre este design).
- Mudar o layout do jogo, o protocolo de sessão ou os links/QR code.
- Apagar dados: campanhas que existam no aparelho continuam salvas, apenas não aparecem.
- Proteção de segurança. É uma restrição de interface; não há conta nem senha de mestre.
- Mudar a persistência do jogador no computador (continua valendo só enquanto a aba estiver aberta).

## Abordagens consideradas

| Abordagem | Troca | Resultado |
|---|---|---|
| A. Uma decisão na abertura do app | Simples; o celular ainda baixa o código do mestre | **Escolhida** |
| B. A mesma decisão, sem baixar a parte do mestre | Download menor; exige mudar o cache offline, com risco no PC | Adiada |
| C. Endereço separado (`/jogar`) | Separação total; muda links, QR e ícone instalado; atrapalha a tela de seleção | Descartada |

## Como funciona

### Quem é "celular ou tablet"

Pelo tipo de aparelho, não pela largura da tela (um celular deitado passa de 767px). Vale como
aparelho de jogador:

- sistema Android, iPhone ou iPad (inclusive o iPad que se apresenta como Mac); ou
- qualquer outro aparelho cujo controle principal é o toque, sem cursor.

Notebook com tela de toque, usado com mouse ou touchpad, conta como computador. Um notebook 2-em-1
em modo tablet conta como tablet. A decisão é tomada uma vez, ao abrir o app, e não muda se a tela
girar ou um mouse for conectado.

A regra é uma função pura em `src/session/`, coberta por `npm test`.

### Abertura

```
abriu o app
 ├─ celular/tablet → SessionProvider → app do jogador (sem WorldProvider, sem SQLite)
 └─ computador     → SessionProvider → WorldProvider → App (como hoje)
```

O app do jogador decide a tela assim:

1. O endereço tem `?join=código` → conecta com esse código. Se for a mesma sessão salva no
   aparelho, volta ao personagem salvo; se for outra, a sessão salva é trocada pela nova (o jogador
   abriu um link novo de propósito).
2. Senão, tem sessão salva no aparelho → conecta direto (personagem salvo, ou lista de personagens
   se ainda não escolheu).
3. Senão → **tela do código**.

Ao abrir sem internet (ou com o serviço de conexão fora do ar), o app não pode ficar preso em
"Conectando…": depois de ~10 s mostra a tela de falha com **Tentar novamente** e **Sair da sessão**.

Tela do código (nova, só isso na tela):

```
┌──────────────────────────┐
│     ⚔ Mesa Digital       │
│                          │
│  Código da sessão        │
│  [ abc123              ] │
│  [  Entrar na Sessão  ]  │
└──────────────────────────┘
```

Depois vem o que já existe em `SessionGuestShell`: "Conectando…", lista de personagens + PIN, jogo.

### Continuar na sessão ao fechar o app

No aparelho de jogador, o que hoje fica no `sessionStorage` (apagado ao fechar o app) passa para o
`localStorage` (permanece):

- código da sessão — guardado já ao entrar com o código, para quem fechar o app na lista de
  personagens voltar a ela;
- personagem e PIN — guardados quando o mestre aceita a entrada;
- identificador do aparelho — o mestre reconhece o mesmo aparelho e devolve o personagem mesmo
  que ainda não tenha notado a queda da conexão anterior;
- rascunho do caderno — texto escrito sem conexão não se perde ao fechar o app.

Código, personagem e PIN são apagados **só** quando o jogador toca em "Sair da sessão" (o
identificador do aparelho fica; rascunho de caderno ainda não confirmado pelo mestre também fica,
para não perder texto). Se o mestre trocar o PIN,
o personagem salvo é esquecido e a lista de personagens aparece (como hoje), mas o código fica.

Consequência útil: como sessões retomadas pelo mestre reutilizam o mesmo código (Fase 9.5), o
jogador que deixou o app na sessão entra sozinho quando o mestre retoma a sessão na semana seguinte.

Se o mestre não estiver com a sessão aberta, o jogador vê a tela de falha que já existe
("Não foi possível conectar ao mestre") com **Tentar novamente** e **Sair da sessão**.

### Onde fica "Sair da sessão"

Hoje, no celular, está escondido em Chat › Mesa. Passa a ser:

- **Cabeçalho do jogo**: botão 🚪 ao lado do botão de tela acesa, com confirmação
  ("Sair da sessão? Para voltar você vai precisar do código e do PIN.") — evita saída por toque
  acidental. O botão de Chat › Mesa é removido.
- **Lista de personagens**: o "← Sair" atual vira "Sair da sessão" (sem confirmação: nada se perde).
- **Tela de falha de conexão**: o "← Voltar" vira "Sair da sessão" (sem confirmação).

Ao sair, o código também é removido do endereço, para o app não reconectar sozinho pelo link; a
tela do código aparece vazia.

## Verificação

- `npm test`:
  - regra de aparelho: Android, iPhone, iPad disfarçado de Mac, computador comum, notebook com
    toque, aparelho de toque sem sistema reconhecido;
  - credenciais: código salvo sem personagem, personagem esquecido mantém o código, sair apaga tudo.
- `npm run build` sem erros.
- No navegador, com aparelho emulado: abrir sem link (tela do código), abrir com link, entrar,
  fechar a aba e abrir de novo (volta ao mesmo personagem sem PIN), fechar na lista de personagens
  e abrir de novo (volta à lista), sair pelo cabeçalho (confirmação, volta ao código vazio), girar a
  tela, mestre fora do ar (tela de falha com "Sair da sessão"). No computador: abertura,
  "Nova Sessão" e entrada como jogador por link sem mudança.
- Registrar a mudança no `CLAUDE.md`.

## A critério de quem implementar

Nomes de arquivos e componentes, a organização interna do app do jogador e o visual da tela do
código (seguindo o tema existente).
