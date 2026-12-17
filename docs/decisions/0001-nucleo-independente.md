# 0001. Regras do jogo em um núcleo independente

Data: 2026-12-17

## Contexto
O jogo precisará de economia offline validada no servidor e de multiplayer. Se as regras nascerem dentro de componentes React ou cenas Phaser, teriam de ser reescritas para rodar no servidor.

## Decisão
- `packages/core` contém as regras, em TypeScript puro, sem DOM, React ou Phaser.
- React cuida da interface e Phaser do desenho; nenhum dos dois calcula regras.
- Ações do jogador serão comandos serializáveis, validáveis depois no servidor.
- Tempo entra como parâmetro e aleatoriedade usa semente.
- Dinheiro é inteiro em centavos.
- Todo estado de cafeteria pertencerá a um `establishmentId`.

## Consequências
O ESLint bloqueia no núcleo os atalhos mais comuns (`window`, `Date`, `Math.random`, imports de React/Phaser). O servidor (E8) importará o mesmo pacote.
