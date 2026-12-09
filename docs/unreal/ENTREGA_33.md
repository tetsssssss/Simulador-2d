# Etapa 33 | Percurso dos corredores MLB

O espectador separa a base indicada pelo evento da última base que o atleta já alcançou na cena. Quando chega outro avanço, preserva o trecho em curso e acrescenta as bases ainda não percorridas. Repetir uma rebatida ou destino não reinicia a corrida. Manter a posição corta apenas os trechos além da base indicada; retornar pode inverter o trecho atual sem cortar o diamante. Uma intenção de roubo não avança o corredor: o movimento é feito quando o evento de roubo confirma a base.

A geometria das bases é compartilhada com o campo. Não há rastreamento real nem alteração do placar, da ordem dos eventos ou da lista de lances. A remoção após marcar corrida e a troca de entrada ficam para a etapa 34.

## Validação

- Unreal 5.8, Win64 Development: compilado. Replay MLB original e cenário controlado renderizados e inspecionados em 1280×720.
- O cenário controlado confirmou a ordem 1 → 2 → 3, com novos destinos enquanto a primeira corrida estava em andamento; outro corredor tocou 1, iniciou o avanço a 2, retornou a 1 e só alcançou 2 após a confirmação do roubo.
- O verificador `unreal/tools/check_mlb_runner_route.mjs` gera o cenário a partir dos elencos da gravação existente e compara filas e toques reais no log nativo. Rode com o caminho de um novo JSONL e depois repita com o JSONL e o caminho do log do Unreal (`-SATestMlbRoute`, `-MatchRate=1`, `-SAShot=21`). Eventos duplicados no cenário são deliberados.
- Ponte: 18/18 testes aprovados. Nenhuma mudança em assets, regras, saves ou PlayCanvas.
