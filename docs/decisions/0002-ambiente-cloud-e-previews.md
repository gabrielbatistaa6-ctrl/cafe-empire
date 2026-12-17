# 0002. Ambiente cloud e previews no GitHub Pages

Data: 2026-12-17

## Contexto
O proprietário não instala nem executa nada; precisa avaliar cada entrega por um link.

## Decisão
- Cada pull request roda tipos, lint, testes, build e Playwright no GitHub Actions.
- Se tudo passar, o build é publicado no branch `gh-pages`, na pasta `pr-N/`. O push na `main` publica na raiz.
- O job que executa o código do projeto tem token somente de leitura; a publicação roda em job separado. PRs de forks não publicam.
- Ao fechar o PR, a pasta do preview é removida.

## Consequências
- Sem custo e sem serviço externo. Os previews são públicos, como o repositório.
- GitHub Pages é só estático: o backend da E8 precisará de outra hospedagem.
- `gh-pages` é gerado; não editar à mão.
