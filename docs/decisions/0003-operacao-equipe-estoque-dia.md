# 0003. Operação: produtos, estoque, equipe e dia de jogo

Data: 2026-12-18

## Decisões
- Um pedido só é aceito se houver equipamento, funcionário habilitado e ingredientes. Cliente nunca entra para um produto que não pode ser feito; os ingredientes são descontados quando o preparo começa.
- Bebidas exigem barista; bolo pode ser servido por qualquer funcionário (atendentes primeiro).
- O cliente tem um limite de preço sorteado entre 90% e 170% do preço-base. Preço acima do limite perde a venda (contada como cliente perdido). O jogador pode fixar preços de 50% a 200% do base.
- O dia dura 180 s de simulação. No fim, os salários são pagos; sem dinheiro, o funcionário pede demissão. O relatório guarda 7 dias.
- Funcionários e o estoque são estado persistente do estabelecimento; a posição da equipe é só visual.
- Save versão 2, com migração automática da versão 1. Campos de relatório corrompidos não invalidam o save.
- O relógio do dia (`Live.dayClock`) não é salvo: um dia incompleto recomeça ao carregar. Isso será substituído pelo tempo do servidor (E9).

## Pendências conhecidas
- Valores de preço, salário e velocidade são provisórios; o balanceamento fica para a fase de economia (E9).
- Atendente e barista compartilham o mesmo pool de equipamento; sem especialização por estação.
