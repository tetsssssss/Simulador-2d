# Matriz de integração de partidas (MLB • NHL • NFL)

Estados: `pendente`, `parcial`, `implementado-não-verificado`, `verificado`, `bloqueado`, `n/a`. "Verificado" = executado neste ambiente; "mock" = contrato testado com espectador de teste (**não** é o Unreal).

| ID | Item | MLB | NHL | NFL | Evidência |
|---|---|---|---|---|---|
| SIM | Simulação rápida original | verificado | verificado | verificado | suíte raiz 250/250 e NFL 60/60 **antes** das mudanças; 268/268 e 60/60 depois |
| PC3D | PlayCanvas 3D original | verificado (exec. anterior) | verificado (exec. anterior) | verificado (exec. anterior) | `tests/browser/{mlb,nhl,nfl}3d.mjs` rodaram na fase anterior; **não reexecutados depois desta fase** (servidor HTTP em segundo plano foi negado pelo ambiente). Telas reais carregam e a partida avança com a opção Unreal presente: `unreal_option.mjs` |
| DATA | Dados e regras | verificado | verificado | verificado | motores determinísticos; mesma semente = mesmo fluxo (`fixtures não derivam`) |
| ADAPT | Adaptador MatchBridge | verificado | verificado | verificado | `core/matchbridge/{adapters,record}.js`; paridade ao vivo × gravador (MLB, NHL); observer NFL sem efeito (`paridade`) |
| FIX | Fixtures gravadas | verificado | verificado | verificado | `unreal/fixtures/*.jsonl` (880 / 3170 / 1225 eventos), casos: extra innings, walk-off, OT, powerplay, shootout, OT NFL |
| LAUNCH | Seletor + lançamento | verificado (mock) | verificado (mock) | verificado (mock) no modo Spectator; "Assistir (CPU)" da carreira implementado-não-verificado | `tests/browser/unreal_option.mjs` 25/25; relay `tests/matchbridge_relay.test.mjs` 8/8 |
| RETURN | Retorno e resultado único | verificado (mock) | verificado (mock) | verificado (mock); carreira NFL implementado-não-verificado | ledger: 1 registro por sessão/partida; career MLB/NHL: `reportToCareer` implementado-não-verificado no navegador |
| FALLBACK | Falha/timeout/queda/cancelar | verificado (mock) | verificado (mock) | verificado (mock) | queda no meio, recuperação por checkpoint, timeout, cancelar, "concluir sem espectador" |
| UE | Espectador Unreal (cena, atletas, câmeras, HUD) | **bloqueado** | **bloqueado** | **bloqueado** | sem Unreal Editor; só esqueleto C++ **não compilado** em `unreal/SportAmericans/` |
| UEC | Lógica pura C++ do espectador (ordem/versão) | verificado (g++) | verificado (g++) | verificado (g++) | `unreal/tests/run_core_test.sh`: 3 fixtures embaralhadas+repetidas |
| PERF | Desempenho no Unreal | **bloqueado** | **bloqueado** | **bloqueado** | sem Unreal/GPU. Só custo de gravação no gerente: ver `PERFORMANCE_REPORT.md` |
| BUILD | Pacote Windows | **bloqueado** | **bloqueado** | **bloqueado** | sem toolchain Windows/Unreal; `START_UNREAL.bat` **não testado** |
| POS | Posições por tick transmitidas | pendente | pendente | pendente | motores têm o estado; o relay ainda não o transmite |
| ANDROID | Unreal no Android | n/a | n/a | n/a | fora do escopo; PlayCanvas segue |

## Granularidade real de cada motor (M00)
- **MLB:** estado por tick (defensores, bola, corredores) e eventos arremesso a arremesso (tipo, mph, zona, contagem). Placar por evento: capturado do motor.
- **NHL:** estado por tick (patinadores, disco, goleiros), eventos de passe/chute/defesa/gol/penalidade/powerplay/prorrogação/shootout.
- **NFL:** estado por tick por jogada (`playSim`). Chutes (FG/punt) e decisão de 4ª descida são resolvidos instantaneamente (sem movimento). PAT vem dentro do TD; kickoff não existe como jogada.
- **Achado:** `tools/unreal/nfl_stream.mjs` (fase anterior) **não** cobria punts/FG/4ª descida e divergia do `simulateGame` oficial; o MatchBridge usa o caminho oficial via `observer`.
