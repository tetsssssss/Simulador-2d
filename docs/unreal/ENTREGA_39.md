# Etapa 39 | Origem das posições no espectador

O rodapé diferencia dados posicionais fornecidos pelo simulador de imagens aproximadas. Não é rastreamento oficial: nenhum dos três fluxos fornece uma série contínua de coordenadas de atletas ou da bola/disco para o Unreal. A rodada, o placar e os lances continuam vindo da simulação.

| Esporte / campo | Unidade, limites e origem | Quando não há valor aproveitável |
|---|---|---|
| NFL `PLAY_START/PUNT/FIELD_GOAL.ballOn` | Jardas desde a linha de gol do ataque, 0–100; estado pré-jogada em `recordNfl`. | Não reposiciona a formação com valor inválido. O HUD da jogada continua separado. |
| NFL `x` em recepção, interceptação, fumble, recuperação, tackle e sack | Jardas 0–120 no eixo do ataque, originadas no motor; o visitante é espelhado no Unreal. Zero é coordenada, não ausência. | Mantém o ator existente em vez de deslocá-lo para uma jarda arbitrária; um fumble ainda solta a bola onde estava. |
| NFL `SNAP.losX`, `PASS_ATTEMPT.airYards` | Linha indicada pelo motor e distância do passe em jardas, não posições completas. O Unreal monta a linha de `PLAY_START` e usa o alcance do passe para a animação. | Nenhum desses campos prova a posição lateral ou uma trajetória real. |
| NFL `WHISTLE.spotX` | Jarda final no mesmo eixo, 0–120. `contactX` é relativo à linha de scrimmage; `after.ballOn` é dado da situação seguinte. | Preserva a última posição exibida após o apito; não atribui uma jarda ao lance. Lateral é sempre ilustrativa. |
| MLB `PITCH.x/z`, `mph` | Cruzamento simulado do arremesso no home plate em pés (x: −15 a 15; z: −5 a 20), velocidade em mph (1–150). | O cruzamento só é usado com o par completo; na ausência ou erro mantém a animação central. Velocidade inválida usa tempo padrão. |
| MLB `CONTACT.spray/dist/apex` | Ângulo inicial em graus (−120 a 120), distância radial em pés (0–900) e altura máxima em pés (0–600), de `baseballEngine.flight`. Não são uma amostra XYZ do ponto de queda. | Sem par ângulo/distância usa uma direção e alcance ilustrativos; a altura é validada separadamente. O arco desenhado continua aproximado. |
| MLB `OUT.depth`, `HOME_RUN.dist` | Medidas escalares em pés; não são coordenadas. | Não são utilizadas como XY do defensor ou da bola. |
| NHL `SHOT.dist`, `PASS.dist`; faceoff `zone` | Distâncias escalares em pés do motor e zona categórica. Não são coordenadas. `snapshotMsg` não carrega XY do puck ou atletas. | Mantém o modelo visual de formação, disco e defesas. O HUD não afirma ter localização proveniente do simulador. |

Os limites MLB são proteções do espectador, não limites oficiais do esporte. Campos mal tipados, não finitos ou fora desses intervalos são inválidos; campos omitidos são ausentes. Ambas as condições têm uma alternativa visual explícita. O PlayCanvas, as regras e os saves não foram alterados.

## Validação

- Unreal 5.8 Win64 Development e 18/18 testes da ponte.
- `unreal/tools/check_spatial_provenance.mjs <jsonl> [log]`: replay controlado MLB com zero válido, dado parcial, valor textual, valores fora do limite e conversão de pés para centímetros. Para repetir, use `-SATestSpatial -MatchRate=1 -SAShot=11`. Confere os estados, destinos, arco e a escolha da indicação de origem.
- Replays MLB e NHL originais em trecho inicial e replay controlado da etapa 38 na NFL. APK e empacotamento completo do Unreal não testados.
