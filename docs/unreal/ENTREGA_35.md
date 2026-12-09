# Etapa 35 | Goleiro do NHL acompanha o disco

Os goleiros viram suavemente para o disco exibido, em vez de apontar de uma vez para o destino estimado do lance. O giro tem limite de 62° em relação à frente da baliza, inclusive com o disco atrás da rede. O centro do atleta desliza numa área interna do semicírculo pintado, entre 2,2 e 3,1 pés à frente da linha e até 2,35 pés para cada lado. A parada do jogo suspende novos ajustes laterais. As animações de espera, deslize e defesa foram preservadas.

As posições são ilustrativas. Não foram alterados a posse, o resultado das defesas, os rebotes, os saves do jogador ou o PlayCanvas. Rebotes ficam para a etapa 36.

## Validação

- Unreal 5.8, Win64 Development: compilado. Capturas inspecionadas em 1280×720 no replay original e em cenário controlado.
- Cenário controlado: 192 amostras dos dois goleiros; aproximação dos dois lados, disco atrás da rede, limites do centro do atleta e duas defesas validados. O replay original executou defesas com eventos da simulação.
- `unreal/tools/check_nhl_crease.mjs` gera o cenário de teste e verifica os logs nativos (`-SATestNhlCrease -MatchRate=1 -SAShot=16`). Os pontos controlados só existem no modo diagnóstico com replay local.
- Ponte: 18/18 testes. APK e cook completo não testados.
