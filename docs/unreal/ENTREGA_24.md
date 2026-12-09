# Etapa 24 - Transicoes NFL

Pre-snap: QB cadence e postura atletica dos demais; orientacao oposta de ataque e defesa restaurada ao chegar na formacao. Snap: bloqueio dos linemen, recepcao do snap pelo QB e backpedal da secundaria; quem possui bola retorna a locomocao normal. Apito/PLAY_END interrompe deslocamento, preserva animacao de tackle ja iniciada e retorna ao repouso; apenas spotX efetivamente fornecido indica a jarda da bola, Y ilustrativo central. Formacao e rotas permanecem ilustrativas.

Build UnrealEditor Win64 aprovado; 18/18 testes MatchBridge; duas execucoes da fixture NFL a 12 e 22 segundos, com verificacoes SA_NFL_READY, SA_NFL_SNAP, SA_NFL_BACKPEDAL, SA_NFL_WHISTLE e capturas 1280x720. Conteudo Athletes e PlayCanvas preservados. Sem tracking real ou avaliacao de movimento de atletas reais.
