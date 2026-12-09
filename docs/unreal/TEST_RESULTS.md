# Resultados de teste (execuções reais neste ambiente, 2026-12-07)

| Suíte | Comando | Antes | Depois |
|---|---|---|---|
| Raiz (Node) | `node --test tests/*.test.mjs` | 250/250 | **268/268** (+10 `matchbridge`, +8 `matchbridge_relay`) |
| NFL | `cd nfl && node --test tests/*.test.mjs` | 60/60 | **60/60** |
| Navegador — opção Unreal | `node tests/browser/unreal_option.mjs` | — | **25/25** (Chromium 153; telas reais MLB/NHL/NFL; relay e espectador **de teste**) |
| C++ puro (g++) | `unreal/tests/run_core_test.sh` | — | **OK** nas 3 fixtures (880/3170/1225 eventos, embaralhadas e repetidas) |

## O que cada teste prova (e o que não prova)
- `matchbridge.test.mjs`: validação de mensagens e versões; fixtures válidas, `seq` contíguo, placar monótono = resultado oficial, digest; **regravar com a mesma semente reproduz byte a byte**; observer NFL não altera a partida; paridade do motor avançado por quadros × gravador (MLB, NHL); extra innings (MLB), walk-off, prorrogação+powerplay+penalidade e shootout (NHL), prorrogação (NFL); caixa de entrada; máquina de estados; ledger; ids; fluxo inválido recusado antes do envio.
- `matchbridge_relay.test.mjs` (relay real em loopback + espectador **mock**): segurança (host, token, origem, id de sessão, tamanho, `/launch`), ponta a ponta com resultado gravado uma vez e segunda sessão da mesma partida em `conflict`, entrega desordenada/duplicada, mensagens inválidas, pausa/retomada/cancelar/replay somente leitura, queda do espectador e recuperação por checkpoint, timeout de lançamento + "concluir sem espectador", cancelamento no gerente avisa o espectador. Rodada 3× seguidas sem instabilidade (antes da última inclusão; 2× depois).
- `unreal_option.mjs`: botão presente; sem relay → chip "indisponível" e instruções; a partida original continua avançando; com relay → chip "pronto", partida enviada, espectador mock conecta, painel mostra "concluída", **exatamente 1 registro no ledger**; Spectator NFL original ainda inicia; flag `asu_unreal=0` remove a opção; sem erros de JS.

## Falhas encontradas e corrigidas durante o teste
1. `matchId` com `@`/`#` (ex.: `BOS@NYY#0`) era recusado pelo contrato → o espectador nunca ficava pronto na UI real. Corrigido com `toId()` + validação antecipada no gerente.
2. Tipo de evento `ERROR` (MLB) fora da lista do contrato, descoberto rodando 80 jogos. Incluído; o gravador agora falha alto para tipo desconhecido.
3. Capacidades anunciadas que o fluxo não entrega (`tickPositions`, `ballTrajectory`, `playClock`, `replaySeek`) removidas.
4. `relay.close()` não terminava com WebSockets abertos (suíte pendurada). Corrigido.
5. Chrome 153 bloqueia página "pública" → loopback (Local Network Access). Harness usa `--disable-features=LocalNetworkAccessChecks`; registrado como requisito de produção para PWA hospedado.

## Não executado / sem evidência
- `tests/browser/{smoke,career,mlb3d,nhl3d,nfl3d}.mjs` **não foram reexecutados nesta fase** (exigem servidor HTTP em segundo plano; o ambiente negou). O comportamento da partida original foi verificado apenas pelos testes da raiz e pelo `unreal_option.mjs` (partida avança, sem erro de JS).
- Carreira com resultado vindo do Unreal (MLB/NHL/NFL): código escrito, **não exercitado** no navegador.
- Qualquer coisa dentro do Unreal: não compilada, não aberta, não empacotada.
- Android/PWA hospedado.

## Windows com Unreal 5.8 (2026-12-08)
| O quê | Resultado |
|---|---|
| `node --test tests/matchbridge*.test.mjs` | 18/18 |
| Relay real + `.exe` empacotado, gerente de teste, gravações | MLB 880/880, NHL 3170/3170, NFL 1225/1225; `ViewerExit: completed` |
| Gravações no modo `-game` | capturas das três cenas conferidas |
Não testado: teclas de pausa/velocidade/câmera, carreira com resultado vindo do Unreal, FPS.
Atletas HD importados (3 malhas, 419 animações) e pacote regerado; relay + .exe repetido com sucesso nos três esportes.
