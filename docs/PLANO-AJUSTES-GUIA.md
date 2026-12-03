# Ajustes do guia — 03/12/2026

Base: `feat/criacao-interativa-personagem`, `d627a4b`. Execução isolada em
`fix/guia-biblioteca-equipamento`, pois a árvore original contém alterações de terceiros.
Sem push, deploy ou alterações na main. Conteúdo privado fica fora do Git.

1. Reproduzir as escolhas de equipamento antes da correção; padronizar os botões de detalhes.
2. Estender o antecedente da Biblioteca com metadados opcionais de criação 2014,
   equipamento/ouro e escolhas. Registros antigos continuam legíveis e explicam as lacunas.
3. Usar os mesmos registros, validação e persistência da Biblioteca para importação JSON.
4. Limpar seleções dependentes ao trocar pacote; preservar escolhas independentes e inventário pronto.
5. Cobrir antecedente fictício, duplicatas, fontes, edição, equipamento, retorno e rascunho;
   executar testes, tipos e build pelo PowerShell; documentar formato e resultados e commitar localmente.

Reprodução inicial pelo motor: Guerreiro com Espada Longa em arma/escudo → duas armas
começa sem escolhas; voltar a arma/escudo restaura Espada Longa sem clique.
Ordem retornada: arma/escudo, duas armas (estável). A verificação visual ficou bloqueada
porque o host de controle do navegador está indisponível.
