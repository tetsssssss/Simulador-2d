# Sport Americans: entrega 04/30

## Laterais do campo de NFL
O espectador Unreal ganhou duas áreas técnicas delimitadas e quatro bancos baixos, dois por lateral. As peças ficam fora da linha de jogo e à frente da arquibancada atual, sem colisão e sem marcas de terceiros. A geometria é decorativa, não uma homologação das dimensões oficiais de banco. O campo jogável, as câmeras, o motor e os saves não mudaram.

## Verificação
- Build de editor Win64 no Unreal 5.8.
- Replay NFL conferido em duas capturas, nas câmeras alta e lateral. A tomada alta mostra as duas áreas; a lateral acompanha o lance sem confundir o banco com a área de jogo.
- 18 testes do MatchBridge e relay aprovados. Não foi feito cook nem novo instalador.

## Aplicação
Use apenas o ZIP cumulativo 04 sobre uma cópia da base 11f2592. Ele inclui o gramado, as marcas de jarda e as zonas finais das etapas anteriores. Preserve os caminhos, Content/Athletes, Build, .git e os scripts .sh. Para empacotar use BUILD_UNREAL.bat na cópia; volte à pasta original para desfazer.
