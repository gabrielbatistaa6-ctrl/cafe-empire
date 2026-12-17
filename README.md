# cafe-empire

Jogo de simulação e gerenciamento de cafeterias, em câmera isométrica 2D, para navegador.

- Versão estável: https://gabrielbatistaa6-ctrl.github.io/cafe-empire/ (após o primeiro merge)
- Cada pull request recebe um link de preview em um comentário automático.

## Estrutura

| Pasta | Conteúdo |
| --- | --- |
| `packages/core` | Regras do jogo, sem dependência de tela ou rede |
| `apps/web` | Interface (React) e mundo isométrico (Phaser) |
| `docs/decisions` | Registro das decisões técnicas |

## Desenvolvimento

Feito na nuvem: nada precisa ser instalado para jogar ou aprovar uma entrega. O GitHub Actions roda tipos, lint, testes unitários, build e testes de tela a cada pull request.
