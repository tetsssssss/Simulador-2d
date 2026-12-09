# Etapa 44 | Câmera da NHL nas bordas e atrás do gol

Nas disputas junto à borda, a câmera deixa de reagir a cada pequeno deslocamento do disco. Atrás do gol, ela sobe e abre o quadro para mostrar disco e baliza juntos, sem trocar de câmera. Quando o goleiro cobre o disco, a câmera estabiliza no local; um rebote solto continua sendo acompanhado.

O alvo vem do disco já desenhado, sem usar a posição futura da animação nem inventar rastreamento. O ajuste vale para as duas câmeras de transmissão da NHL; a vista aérea, a troca manual e as tomadas de inspeção mantêm seu comportamento. As regras, o disco, os goleiros, o cenário e o PlayCanvas não mudam.

## Reprodução

- `node unreal/tools/check_nhl_tracking_camera.mjs <jsonl>` gera uma gravação controlada com disputa na borda, dois trechos atrás dos gols, defesa com cobertura e rebote sem dono.
- Execute no Unreal com `-SATestNhlCamera -SATestNhlPuck -SAShotCamera=1 -MatchRate=1 -SAShot=16`; acrescente `-SALegacyNhlCamera` para capturar a referência anterior. Passe os logs como segundo e terceiro argumentos do verificador.
- A comparação verifica deslocamento, rotação e abertura por quadro, disco e baliza no mesmo enquadramento, e imobilidade no trecho final da cobertura. O enquadramento é verificado geometricamente; não estima oclusão de cada atleta.

## Validação

- Unreal 5.8 Win64 Development, replay controlado antes/depois, duas capturas dos gols e replay original da NHL. Ponte: 18/18. Na disputa controlada, a rotação acumulada da câmera caiu de 3,81° para 1,09° (cerca de 71% a menos); disco e baliza estiveram juntos nas amostras verificadas atrás dos dois gols. APK e cook completo não testados.
