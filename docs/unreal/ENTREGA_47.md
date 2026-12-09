# Etapa 47 — Ritmo da transmissão em rajadas

O espectador separa o ritmo de apresentação do relógio do MatchBridge e do placar da partida. Antes, acima de 30 eventos pendentes, a espera caía abruptamente para 20 ms, e o letreiro final encobria o último evento no mesmo quadro.

- Espera-base contínua de 400 ms a 180 ms com pressão de fila crescente; mudanças de placar, apitos e finais de período preservam pelo menos 280 ms no ritmo-base de 1x.
- A escala de apresentação continua proporcional à raiz da velocidade escolhida. Trocas de velocidade passam a valer também para a espera já em curso. A pausa não consome essa espera, não apresenta novos eventos e não dispara o fechamento.
- A fila consome na ordem original, com no máximo uma aplicação por quadro. Um índice de leitura evita mover os eventos pendentes a cada lance. O resultado final usa a mensagem original e espera a exibição do último evento.
- Não foram alterados o protocolo, o produtor, o relógio oficial do jogo, os dados de placar, o PlayCanvas ou o fluxo de recuperação. A pausa desta etapa controla o avanço dos eventos e o encerramento; não é uma promessa de congelar todas as animações de cenário.

## Reproduzir

`node unreal/tools/check_spectator_pacing.mjs <burst.jsonl>` gera uma gravação controlada com 49 eventos da NFL, incluindo 42 no mesmo instante e placar sintético.

Execute a gravação no editor Win64 com `-SATestPacing` a 1x, 4x e 1x com `-SATestPaceControls` para acionar pausa, troca para 2x e retorno pelos mesmos métodos do teclado. Passe os três logs, nessa ordem, ao mesmo script: `node unreal/tools/check_spectator_pacing.mjs <burst.jsonl> <1x.log> <4x.log> <controles.log>`. Os marcadores e controles automáticos ficam restritos a gravações com opção explícita.

## Evidência

- Antes da correção: 20 ms como menor intervalo em 1x; o letreiro final e o evento 49 saíram no mesmo quadro. O verificador reprovou.
- Depois: 49/49 eventos em ordem, sem duplicidade e com placar idêntico, nas três execuções. Menores intervalos: 181 ms (1x), 90 ms (4x) e 128 ms (pausa/2x). Fim único após 14,99 s, 7,70 s e 10,71 s de apresentação ativa, respectivamente. Durante a pausa não houve aplicação de eventos nem encerramento.
- Build Unreal 5.8 Win64 Development aprovado; 18/18 testes do MatchBridge/relay passaram. A gravação original da NFL também avançou a 2x em execução nativa, com captura inspecionada.

Não foi testada uma reconexão real nesta etapa; ela pertence à etapa 48.
