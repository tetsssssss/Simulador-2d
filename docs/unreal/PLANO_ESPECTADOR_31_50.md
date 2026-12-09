# Sport Americans | Plano do espectador Unreal, entregas 31–50

O Unreal apresenta partidas; as regras, o resultado da simulação, carreiras, saves e PlayCanvas continuam no app original. O visual não vira fonte de estatísticas. Não inventar rastreamento: indicar quando um movimento é ilustrativo. Nada de marcas de terceiros não autorizadas ou de alterações em outro jogo.

| Etapa | Entrega | Como verificar |
| --- | --- | --- |
| 31 | Animação de arremesso no esqueleto de beisebol. Auditar o asset existente e criar ou retargetar o clipe nativo, sem alterar o release da bola do evento. | Confirmar no Unreal o skeleton e clipe aplicados e confrontar dois arremessos com o instante de soltura. Ausência do clipe não pode travar o replay. |
| 32 | Rebatedor MLB: swing e recuperação de pose próprios, sem mover o contato fornecido pelo motor. | Capturar dois contatos e um strike; comparar direção/momento da bola com o evento e confirmar que o personagem volta à pose base. |
| 33 | Corredores MLB: encadear trechos entre bases e evitar diagonais quando chegar outro lance. | Fixture com avanço rápido por duas bases; conferir ordem dos pontos e preservar corredores nas bases entre eventos. |
| 34 | Corridas MLB: levar o corredor até o home plate antes da remoção do ator; atualização do placar continua sendo do evento. | Fixture com duas corridas na mesma jogada e troca de entrada; validar ordem de chegada, placar final e limpeza dos atores. |
| 35 | Goleiro NHL: orientar o corpo para o disco e manter o atleta dentro da área defensiva. | Replay com aproximação dos dois lados e uma defesa; verificar que não vira as costas nem atravessa a rede. |
| 36 | NHL: separar tentativa, defesa e rebote no movimento do disco, só seguindo novo portador quando o evento o identifica. | Fixture com chute, defesa e rebote; conferir que o disco não salta para atleta arbitrário e que falta de autor usa alternativa identificável. |
| 37 | NFL: normalizar referência de lado do campo e orientação de ataque/defesa em troca de posse. | Comparar drives dos dois lados, mudança de posse, linha de scrimmage e distância sem espelhamento indevido. |
| 38 | NFL: encerrar a jogada no ponto enviado pelo motor nos eventos que fornecem a jarda. Preservar alternativa lateral ilustrativa. | Fixture com passe corrido, incompleto e perda de jardas; comparar ponto longitudinal e impedir que o indicador persiga a animação depois do apito. |
| 39 | Proveniência espacial: catalogar campos realmente presentes e distinguir coordenada válida, ausente e inválida no espectador. | Fixar três casos no replay, testar escala e limites e conferir que ausência não vira coordenada zero nem rastreamento inventado. |
| 40 | NFL: preencher o fundo preto com céu/horizonte originais e entorno simples, preservando luz do campo. | Capturar câmera aberta e aérea; verificar contraste e ausência de sobreposição ao gramado e aos atletas. |
| 41 | NHL: fechar o fundo da arena com estrutura e áreas de acesso originais, sem bloquear visão da pista. | Capturar dois ângulos com modelo normal e procedimento alternativo; verificar vidro, gols e visibilidade do disco. |
| 42 | MLB: melhorar entorno atrás das arquibancadas e leitura da profundidade nas câmeras de home plate. | Conferir o diamante por cima e na diagonal; preservar linhas de falta, a bola e as quatro bases. |
| 43 | Câmera MLB: fazer transição entre home plate e campo externo sem corte ao surgir uma rebatida fraca. | Rodar rebatida curta, longa e bola de falta; câmera deve acompanhar a bola sem perder home plate no retorno. |
| 44 | Câmera NHL: reduzir oscilações em disputas junto à borda e melhorar leitura do disco atrás do gol. | Comparar três lances em sequência, referenciando posição do disco da cena e orientação da câmera. |
| 45 | Câmera NFL: manter linha e recebedor visíveis na saída da jogada e impedir cortes automáticos contraditórios. | Inspecionar snap, corrida e passe longo no enquadramento aberto e em uma troca manual de câmera. |
| 46 | Interface: modo compacto e rótulos legíveis sem depender só de cores. | Verificar 800×600 e 1920×1080, nomes longos, placar com três dígitos e controle de câmera. O painel não deve cobrir ação central. |
| 47 | Ritmo da transmissão: organizar rajadas de eventos sem alterar ordem e placar; preservar pausa e ajustes de velocidade. | Replay lento e acelerado com rajada de eventos; conferir sequência, pausa sem avanço e conclusão sem duplicidade. |
| 48 | Robustez do espectador ao reconectar: tratar a reentrada em checkpoint e validar continuidade visual; separar eventuais correções do relay desta fila, salvo autorização. | Forçar interrupção local, verificar retomada a partir do checkpoint e registro único de resultado; discriminando erro do relay de erro de apresentação. |
| 49 | Regressão de desempenho: roteiro repetível de três modalidades, cenário normal/alternativo e verificação de que PlayCanvas independe do Unreal. | Duas rodadas equivalentes por modalidade com aquecimento e mediana/p95; comparar com a 29 apenas nas mesmas condições, documentando limitações. |
| 50 | Candidato final desta fila: build, replays, integridade do ZIP e roteiro de instalação e retorno. | Verificar o delta a partir de 11f2592, preservação de binários e arquivos de usuário, três replays nativos e testes aplicáveis; listar explicitamente lacunas restantes. |

Ponto de partida da 31: o GLB de beisebol contém 125 animações, incluindo `qb_overhand`, mas não contém `bb_pitch`. O GLB de futebol americano contém `bb_pitch` e `bb_swing`. O código atual usa `qb_overhand` no arremesso e procura `bb_swing` no esqueleto de futebol americano. Preserve a alternativa do arremesso até comprovar o clipe nativo.

A etapa só entra como entregue depois de alteração útil, teste e documentação. Se o material do jogo não fornecer algo prometido, registrar a ausência e resolver apenas o que pode ser verificado, sem inventar dados. A fila termina depois da entrega 50.
