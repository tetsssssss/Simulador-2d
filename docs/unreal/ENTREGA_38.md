# Etapa 38 | Marcação da bola no apito da NFL

O espectador agora encerra o acompanhamento do portador e qualquer arco da bola no apito. Se o motor envia `WHISTLE.spotX` numérico no campo de 0 a 120, a bola fica parada nessa jarda levando em conta a direção do ataque. A posição lateral não é fornecida pelo motor nesse evento: conserva-se a última posição lateral exibida.

Não há substituição pelo primeiro contato (`contactX`, medido a partir da linha de scrimmage), por jardas arredondadas nem por `PLAY_END.after.ballOn`, que descreve a próxima situação. Se faltar uma marca válida, a bola fica onde estava na tela; o lance não ganha uma jarda inventada. Eventos tardios ou apitos repetidos não reativam seu movimento. O arco de punts e field goals segue separado, pois a ponte emite seu `PLAY_END` no mesmo instante do chute. PlayCanvas, regras, placar, relógio e arquivos de save não mudam.

## Verificação

- `node unreal/tools/check_nfl_dead_spot.mjs <jsonl>` gera o teste. Abra o fixture com `-SATestNflSpot -SATestNflDirection -MatchRate=1 -SAShot=16`; passe o log como segundo argumento para verificar ganho após recepção, passe incompleto, sack do visitante, interceptação, dado ausente ou inválido, ausência de apito e imobilidade do indicador. Na versão anterior os logs registravam um segundo ponto por apito atrasado e deslocavam a bola para a extremidade do campo quando o valor era inválido.
- Build Unreal 5.8 Win64 Development, replay controlado e trecho inicial do replay original da NFL em 1280×720. Testes da ponte: 18/18. APK e cook completo não testados.
