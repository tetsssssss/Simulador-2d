# Etapa 25 - Patinacao NHL

Viradas em crossover, transicao de desaceleracao para repouso, goleiros deslizam lateralmente mantendo orientacao ao disco. Icing, gol, fim de periodo e SAVE com cover=true param deslocamento, preservando acao em andamento. Faceoff usa o vencedor efetivamente informado; deslocamentos de apoio seguem a posicao cenica do portador em vez do destino antigo. O adapter NHL possui eventos de posse, mas nao coordenadas de jogadores nos snapshots; o relay transmite eventos sem alterar payload. Portanto posicoes continuam ilustrativas.

Build Win64 aprovado, 18/18 MatchBridge. Replay original de 12s e excerto da mesma fixture reindexado/retemporizado para incluir icing, 22s; sem alterar payload de eventos ou fixture original. Logs SA_NHL_MOTION confirmam crossover e gk_slide, SA_NHL_STOP confirma parada. Duas capturas nativas 1280x720. PlayCanvas e Athletes intocados.
