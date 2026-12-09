# Etapa 43 | Câmera de acompanhamento da MLB

A câmera 2 deixou de pular para o enquadramento amplo ao cruzar uma única distância. A abertura agora aumenta gradualmente conforme a bola avança ou se afasta para o lado, como nas faltas. Uma rebatida curta mantém o home plate e o infield como referência, enquanto uma longa abre o quadro. No próximo arremesso, a câmera volta suavemente a enquadrar o home plate.

A mudança vale só para a câmera de acompanhamento da MLB. A visão aérea, os cortes quando o jogador troca de câmera e as tomadas de inspeção foram mantidos. A câmera usa a posição da bola que já está sendo desenhada; não altera a trajetória, os eventos, o placar, os cenários nem as regras.

## Reprodução e medição

- `node unreal/tools/check_mlb_tracking_camera.mjs <jsonl>` cria um replay com rebatida curta, longa, foul e retorno ao arremesso.
- Abra com `-SATestMlbCamera -SAShotCamera=1 -MatchRate=1 -SAShot=16` e repita com `-SALegacyMlbCamera` para obter o antes. Execute o mesmo script com o log novo e o anterior como segundo e terceiro argumentos.
- O verificador mede deslocamento, rotação e zoom por amostra, presença da bola no quadro e retorno ao home plate. A posição percorre no máximo 52 m/s no espaço virtual, a rotação 85°/s e o campo de visão 24°/s no modo contínuo; mudanças explícitas de câmera são cortes intencionais.

## Validação

- Win64 Development, replay controlado antes/depois e replay original da MLB, mais 18/18 testes da ponte. No teste controlado, o pico de deslocamento ficou em cerca de 52 m/s no novo modo ante 170 m/s no anterior (espaço virtual); a bola esteve no enquadramento em 94% das amostras da falta, ante 26%. As duas rebatidas em jogo ficaram em quadro em todas as amostras medidas. APK e cook completo não testados.
