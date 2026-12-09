# Etapa 37 | Direção dos ataques na NFL

O espectador usa uma referência fixa: o mandante avança para um extremo do campo; o visitante, para o outro. Formação, orientação, recuo do quarterback, passes, interceptações e chutes seguem o ataque da jogada em curso. Após a mudança de posse, o ponto físico é preservado quando o motor fornece a jarda complementar. Punt e field goal usam o estado pré-jogada do próprio evento, pois não são precedidos por `PLAY_START`.

O motor mantém `ballOn` como distância da linha de gol do ataque e fornece `x`/`spotX` com as 10 jardas da zona inicial já incluídas. O Unreal usa essas coordenadas diretamente para o mandante e `120 − x` para o visitante. Isso não muda placar, relógio, descida ou distância exibidos. A referência fixa não simula troca das cabeceiras por quarto; formação lateral e deslocamentos sem dados continuam ilustrativos. O ajuste de parada após o apito fica na etapa 38.

## Verificação

- `unreal/tools/check_nfl_direction.mjs`: gera um replay controlado de dois ataques, uma interceptação e dois chutes. Execute no Unreal com `-SATestNflDirection -MatchRate=1 -SAShot=13` e passe o log como segundo argumento do script. A versão anterior formava o visitante na coordenada 70 em vez de 50 e punha os 22 jogadores nos lados errados da linha nessa formação.
- Build Unreal 5.8 Win64 Development, replay controlado e trecho inicial do replay NFL original em 1280×720; testes da ponte: 18/18. Android e cook completo não testados.
