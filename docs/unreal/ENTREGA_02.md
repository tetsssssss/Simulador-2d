# Sport Americans: entrega 02/30

## Marcações do campo do NFL
O espectador Unreal recebeu duas fileiras de marcas curtas de jarda no interior do campo, sem duplicar a tinta nas linhas longas a cada cinco jardas. As 160 marcas usam uma única malha instanciada e não têm colisão. As dimensões e a posição transversal de referência vieram das [marcações do regulamento da NFL](https://operations.nfl.com/rules-officiating/2026-nfl-rulebook). Isso não é uma revisão completa das medidas de todo o estádio.

O argumento de teste “-SAShotCamera=0” seleciona a câmera lateral e “-SAShotCamera=2” seleciona a câmera alta. Só funciona junto de “-SAShot”, sem mudar a câmera padrão quando você joga.

## Verificação
- Compilação do editor para Win64 no Unreal 5.8.
- Replay NFL com duas capturas: lateral (888 × 500) e alta (1280 × 720). É uma inspeção de quadros, não uma medição de estabilidade ou desempenho ao longo da partida.
- 18 testes do MatchBridge aprovados. Sem cook, instalador ou alteração de motor, PlayCanvas, saves ou scripts .sh.

## Aplicação
Use só este ZIP cumulativo sobre uma cópia da base 11f2592. Ele inclui as faixas de gramado da etapa 01. Preserve os caminhos e as pastas Content/Athletes, Build e .git; compile na cópia com BUILD_UNREAL.bat se quiser gerar o executável. Volte à cópia original para reverter.
