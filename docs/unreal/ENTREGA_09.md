# Entrega 09/30 · Gols e áreas da baliza (NHL)

No espectador Unreal, as duas balizas passaram a ter armação traseira, travessão arredondado e rede vazada. A área diante de cada gol ganhou pintura azul com contorno vermelho; a posição e a camada superior da linha de gol foram mantidas.

- Uma única geometria espelhada entre as duas extremidades da pista. Rede e pintura em três lotes instanciados, sem colisão, sem sombras próprias e sem impacto na navegação.
- As dimensões decorativas não são uma certificação regulamentar. O motor de jogo, as coordenadas do replay e o aviso de visualização ilustrativa não foram alterados.
- Alteração de código: `unreal/SportAmericans/Source/SportAmericans/Private/SAStage.cpp`.

## Verificação

- Build do editor Unreal 5.8, Win64 Development.
- Replay Toronto x Boston nas câmeras alta e lateral: duas balizas, 48 faixas de pintura e 76 fios de rede registrados. O cenário manteve 58 painéis e 34 placas de vidro.
- 18 testes de MatchBridge/relay; o ZIP cumulativo é uma sobreposição sobre `11f2592`, não um instalador.
- Não inclui cook, executável distribuível ou medição de FPS.
