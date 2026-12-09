# Etapa 28 | Placar e interface do espectador

O HUD organiza placar, mandante e visitante em colunas e lê os nomes enviados pelo MatchInit, com sigla como alternativa. Mostra o modo de câmera ativo e distingue placar e lances da simulação de posições e movimentos que podem ser ilustrativos. Os lances mais recentes ficam em painel próprio, com destaque no último. O painel ocupa até 38% da largura para não cobrir a área central de jogo. Em telas de até 960 pixels, mostra até três lances. As etiquetas de atletas em destaque têm fundo escuro para manter contraste no gelo. Textos são ajustados à largura disponível e recebem reticências quando necessário.

O comportamento das câmeras, os controles e o protocolo da ponte não foram alterados. PlayCanvas, regras, elencos, saves e assets ficam fora desta etapa.

## Validação

- Unreal Engine 5.8: SportAmericansEditor Win64 Development compilado.
- Ponte: 18/18 testes aprovados.
- Replays nativos com inspeção visual: NFL em 1280×720, NHL em 960×540, MLB em 800×600.
- Não foram testados o acionamento manual dos atalhos, Android nem uma partida transmitida ao vivo.
