# Etapa 45 | Enquadramento da NFL no snap, na corrida e no passe longo

A câmera de transmissão usa a linha de scrimmage como referência antes do snap e na saída da jogada. Na corrida, ela acompanha a bola sem perder de vista a linha. Num passe longo para um recebedor identificado, a câmera abre para mostrar tanto o lance quanto o ponto de partida, sem trocar automaticamente de ângulo. Funciona para os ataques nos dois sentidos.

A câmera usa a bola e o jogador que já são desenhados e a mesma estimativa de destino que o espectador usa para animar o passe. Não introduz rastreamento real, não altera a recepção, jardas, placar, regras ou o PlayCanvas. A tecla C continua alternando perspectivas com um corte deliberado; a vista aérea permanece disponível.

## Reprodução

- Gere o fixture com `node unreal/tools/check_nfl_broadcast_camera.mjs <jsonl>`. Ele contém snap, entrega ao corredor, tackle, passe longo do mandante, passe longo do visitante e três solicitações da mesma função usada pela tecla C.
- Abra o fixture com `-SATestNflCamera -SATestNflDirection -SATestNflSpot -SAShotCamera=0 -MatchRate=1 -SAShot=16.5` e com `-SALegacyNflCamera` na referência anterior. Rode o script de novo com o log novo e o anterior como segundo e terceiro argumentos.
- O verificador mede enquadramento da linha, da bola, do recebedor e do destino visual do passe; confirma também os sentidos opostos, a saída suave e a ocorrência de cortes apenas na abertura ou nas três trocas solicitadas. Não é uma medição de oclusão individual.

## Validação

- Build Unreal 5.8 Win64 Development, replay controlado antes/depois, capturas no passe dos dois lados e trecho inicial do replay original da NFL. 18/18 testes da ponte. No replay de comparação, a linha e o destino visual dos dois passes longos ficaram juntos no quadro em 94,3% das amostras, contra 22,3% antes. APK e cook completo não testados.
