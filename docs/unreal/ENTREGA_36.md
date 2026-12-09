# Etapa 36 | Chute, defesa e rebote no NHL

A apresentação agora separa a viagem do chute, o contato da defesa, o disco solto e a recuperação. Quando a simulação indica rebote, o disco toca a região da defesa antes de se afastar para o gelo, sem atribuir posse ao goleiro ou ao chutador. Uma recuperação com atleta válido aproxima o disco dele antes de prender a posse visual. Um rebote sem atleta ou com ID fora do elenco não entrega o disco a ninguém.

A defesa sem rebote encerra a jogada, conforme o motor. Sem indicação de rebote nem de cobertura, o espectador mostra só o contato, sem inventar o desfecho. A direção do desvio e as posições são ilustrativas; o resultado, o placar e o registro da posse continuam vindo dos eventos da simulação. A etapa não altera a ponte, o PlayCanvas, as regras ou os saves.

## Validação

- Unreal 5.8, Win64 Development: compilado. Replay NHL original e cenário controlado inspecionados em 1280×720.
- O cenário controlado registra chute, contato, desvio, dois rebotes sem posse válida, aproximação ao atleta identificado, defesa sem rebote e defesa de desfecho desconhecido. O verificador confere a ordem e as coordenadas da cena no log, não apenas a captura. No replay original também foi observado um rebote solto.
- Para repetir, rode `node unreal/tools/check_nhl_puck_flow.mjs <jsonl>`, abra o replay com `-SATestNhlPuck -MatchRate=1 -SAShot=10` e rode o verificador de novo com o log como segundo argumento.
- Ponte: 18/18 testes. APK e cook completo não testados.
