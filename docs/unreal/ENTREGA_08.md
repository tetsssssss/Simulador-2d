# Sport Americans: entrega 08/30

## Bordas e vidro do rinque NHL
Substituí as bordas retas simples por painéis baixos com rodapé, cantos curvos e postes. O vidro translúcido fica nos fundos e no lado distante. O lado da câmera principal tem uma borda mais baixa, sem painel de vidro, para não encobrir o disco. As peças ficam fora das coordenadas originais de jogo e não têm colisão. Trata-se de cenário, não de revisão das regras nem das dimensões regulamentares.

O ZIP já inclui o material de vidro do Unreal. Se ele estiver indisponível, os painéis opacos e a moldura continuam visíveis, sem escurecer a vista. O script “unreal/tools/create_nhl_glass.py” só recria o material dedicado. Não altera os atletas, as trajetórias do disco ou os outros esportes.

## Verificação
Editor Win64 compilado no Unreal 5.8. Conferi o replay Toronto x Boston nas câmeras alta e lateral e confirmei o uso do material translúcido. Os 18 testes do MatchBridge e relay passaram. Não houve cook, instalador nem medição de FPS.

## Aplicação
Use só o ZIP cumulativo 08 sobre uma cópia da base 11f2592, mantendo os caminhos, Content/Athletes, Build, .git e scripts .sh. O caminho “Content/Scenery/NHL” é exclusivo do cenário NHL. O PlayCanvas e os saves não mudaram.
