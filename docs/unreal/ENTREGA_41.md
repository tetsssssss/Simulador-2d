# Etapa 41 | Fundo e acessos da arena da NHL

A arena agora tem parede interna atrás da arquibancada mais distante e atrás dos dois gols. Seis vãos com piso, batentes e corredor recuado dão profundidade às entradas. As faixas de acabamento diferenciam os acessos do restante da parede. O lado das câmeras continua aberto para não bloquear a transmissão.

A estrutura se ajusta à altura tanto do conjunto importado quanto da arquibancada alternativa. As 63 peças são exclusivas da NHL, sem colisão e sem lançar sombras sobre o gelo. Uma luz separada realça as paredes em um canal que não atinge o gelo nem os atletas. A checagem de contorno protege o vidro, as tabelas, os bancos e os gols. As regras, o disco, as câmeras e a iluminação existentes foram preservados.

## Reprodução

- Use o replay NHL original, resolução 1280×720, `-MatchRate=2 -SAShot=9 -SATestNhlShell -SATestNhlPuck`. Ângulo aberto: `-SAShotCamera=0`; diagonal com arquibancada alternativa: `-SAShotCamera=1 -SAFallbackStands`.
- Use também `-SALegacyNhlShell` para o antes, com os mesmos argumentos por câmera. Nomeie capturas e logs `nhl-wide` e `nhl-oblique` e rode `unreal/tools/check_nhl_shell.ps1 -Baseline <pasta-anterior> -Updated <pasta-nova>`.
- O teste exige o modelo certo nos dois modos, seis vãos, nenhuma peça rejeitada, um chute que ainda aponta para o gol e redução do fundo preto sem diferença relevante no trecho amostrado do gelo.
- Build Unreal 5.8 Win64 Development e 18/18 testes da ponte. Na amostra do fundo, os pixels quase pretos caíram de 100% para 0% nos dois ângulos; a diferença média de cor no gelo amostrado ficou abaixo de 0,4 ponto por canal (escala 0–255). APK e cook completo não testados.
