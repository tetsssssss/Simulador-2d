# Sport Americans: entrega 06/30

## Luz diurna do NFL
Ajustei o ângulo, a cor e a abertura da luz principal. Adicionei luz de preenchimento suave, sem projetar uma segunda sombra, para separar melhor os uniformes do gramado. A exposição da câmera e a iluminação de NHL e MLB não foram alteradas. O argumento de diagnóstico “-SALegacyNflLight” conserva a luz anterior sem modificar saves.

## Verificação
Compilei o editor Win64 no Unreal 5.8. Comparei o replay NFL antes/depois com a mesma câmera lateral e conferi a nova cena também na câmera alta. As capturas registram o mesmo confronto no simulador; são inspeção visual, não medição de FPS, exposição física ou estabilidade durante toda a partida. Os 18 testes do MatchBridge e relay passaram. Não houve cook, instalador ou mudança nas regras.

## Aplicação
Use só o ZIP cumulativo 06 sobre uma cópia da base 11f2592. Ele conserva o modelo da arquibancada, as etapas de campo anteriores e as versões de reserva. Preserve Content/Athletes, Build, .git e scripts .sh. O PlayCanvas fica como está.
