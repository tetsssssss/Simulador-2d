# Etapa 46 | Placar compacto e legível

O painel seleciona automaticamente um modo compacto em janelas de baixa resolução. A tecla H alterna entre Automático, Compacto e Completo durante a partida; C continua trocando a câmera. Uma janela muito pequena mantém a proteção compacta para que os painéis não tomem a área central.

A linha de placar reserva espaço para os números antes de acomodar os nomes dos times. O nome longo pode aparecer abreviado, mas as siglas e os rótulos de visitante e mandante ficam separados. O lance mais recente é identificado por texto, e o rodapé mantém o nome da câmera, os controles, a velocidade e a origem da posição da bola. O modo compacto deixa só o lance mais recente no canto. O placar final usa a faixa superior em vez da área de ação. Se duas etiquetas de atletas coincidirem na tela, fica visível a do foco mais recente, sem sobrepor os nomes.

## Reprodução

- `node unreal/tools/check_hud_responsive.mjs <jsonl>` gera o replay de teste com nomes longos, placar 118 x 129 e três trocas pela mesma função usada pela tecla H.
- Execute no Unreal com `-SATestHudLayout -MatchRate=1 -SAShot=8 -ForceRes` a 800×600 e 1920×1080. Rode o script novamente passando os logs como argumentos adicionais.
- O teste confere as coordenadas dos elementos, ausência de sobreposição do placar, siglas, controles sem corte, aviso de origem e a área central livre dos painéis. As capturas foram inspecionadas no modo automático, de volta após as três trocas.
- Build Unreal 5.8 Win64 Development e 18/18 testes da ponte. Sem alteração na simulação, câmeras, saves ou PlayCanvas. Android e cook completo não testados.
