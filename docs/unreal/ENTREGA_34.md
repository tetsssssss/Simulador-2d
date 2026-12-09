# Etapa 34 | Chegada ao home plate no MLB

O corredor que marca sai da lista ativa, mas continua visível até atingir o home plate pelo percurso entre bases. A próxima formação pode aparecer sem apagar quem ainda está concluindo a corrida. Ao tocar o plate, o corredor fica em cena por uma fração de segundo e então sai. Uma proteção de 20 s descarta uma animação travada sem alterar o placar. A troca de sessão ou a retomada por checkpoint também limpa as animações obsoletas.

O placar continua vindo dos eventos da simulação, inclusive enquanto a animação termina. Uma repetição do evento com o mesmo corredor, meia-entrada e placar não inicia outra corrida nem duplica a linha do painel. Sem um ator válido, o espectador não inventa uma chegada.

## Validação

- Unreal 5.8, Win64 Development: compilado. Replay MLB original e cenário controlado inspecionados em 1280×720.
- Cenário controlado: dois corredores em movimento na troca de meia-entrada, placar 2 x 0, um evento duplicado descartado. Os dois tocaram 1ª, 2ª, 3ª e home em ordem e foram retirados uma única vez após chegar. No replay original acelerado, as corridas chegaram à fila de apresentação com o placar esperado no trecho inspecionado.
- `unreal/tools/check_mlb_scoring.mjs` gera o JSONL e, com o log nativo como segundo argumento, verifica placar, toques e saída da cena. Use `-SATestMlbScore -SATestMlbRoute -MatchRate=1 -SAShot=21`.
- Ponte: 18/18 testes. Sem mudanças em PlayCanvas, regras, saves e assets. APK e cook completo não testados.
