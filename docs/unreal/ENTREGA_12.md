# Entrega 12/30 · Diamante do MLB

O campo no espectador Unreal ganhou um contorno curvo de terra voltado para o campo externo, borda de terra ligeiramente mais escura e um losango de grama entre os caminhos das bases. O círculo do home plate e o montículo são apresentados separadamente; o topo do montículo tem perfil arredondado.

- Os dois tons de terra são superfícies visuais em lotes, sem colisão ou sombras próprias. O arco usa faixas estreitas e contínuas.
- As coordenadas das bases e do arremessador, a posição dos atletas, as regras, as linhas de falta e as câmeras não mudaram. O traçado é cenográfico, não uma certificação de dimensões oficiais.
- Alteração de código: `unreal/SportAmericans/Source/SportAmericans/Private/SAStage.cpp`.

## Verificação

- Editor Unreal 5.8 Win64 Development compilado; replay Yankees x Red Sox conferido nas câmeras alta e lateral.
- 18 testes MatchBridge/relay aprovados. ZIP cumulativo de fontes e assets alterados sobre `11f2592`, sem instalador, cook ou medição de FPS.
