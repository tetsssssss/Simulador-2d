# Sport Americans: entrega 03/30

## Zonas finais do NFL
As zonas finais do espectador Unreal agora mostram as siglas das duas equipes sobre as cores que já vinham da partida. Usei tipografia simples, sem logos nem ativos novos, com contraste definido pela cor do fundo. A camada é visual: linhas, campo, regras, eventos e saves mantêm o comportamento anterior.

## Verificação
- Compilação do editor Win64 no Unreal Engine 5.8.
- Replay NFL conferido nas câmeras alta e lateral. A câmera alta mostra as duas zonas; a lateral acompanha a jogada e pode enquadrar só uma.
- 18 testes do MatchBridge e do relay aprovados. Não foi gerado instalador nem feito cook nesta etapa.

## Aplicação
Extraia apenas o ZIP cumulativo 03 sobre uma cópia da base 11f2592. Ele já inclui as faixas do gramado e as marcações curtas das etapas 01 e 02. Preserve Content/Athletes, Build, .git e os scripts .sh. Use BUILD_UNREAL.bat na cópia se quiser empacotar; para reverter, volte à pasta original.
