# Checkpoint de execução

| Req. | Estado | Arquivos | Teste | Evidência | Bloqueio | Próxima tarefa |
|---|---|---|---|---|---|---|
| M00 auditoria/baseline | verificado | docs/unreal/MATCH_INTEGRATION_MATRIX.md | suítes 250+60 antes | TEST_RESULTS.md | — | — |
| M01 contrato, sessão, ledger, fixtures | verificado | core/matchbridge/*, unreal/fixtures | tests/matchbridge.test.mjs (10) | 10/10 | — | — |
| M02 seletor, lançamento, retorno, fallback | verificado (mock) | core/matchbridge/{ui,manager}.js, tools/matchbridge/relay.mjs, mlb/nhl/nfl views | relay 8/8 + unreal_option 25/25 | TEST_RESULTS.md | espectador real | testar carreira com resultado do Unreal no navegador |
| UEC lógica C++ pura | verificado (g++) | unreal/.../MatchBridgeCore.h | run_core_test.sh | OK ×3 | — | — |
| UE cliente do relay | verificado | unreal/SportAmericans/Source | e2e relay + .exe (MLB/NHL/NFL) | TEST_RESULTS.md | — | — |
| M03–M05 cena MLB/NHL/NFL | verificado (versão simples) | SAStage.cpp, SAFigure.cpp, SAGameMode.cpp | gravações + capturas | TEST_RESULTS.md | — | — |
| POS posições por tick no fluxo | pendente | — | — | — | — | produtor de `StateSnapshot reason:frame` (decisão de largura de banda) |
| M06–M08 broadcast, pacote, perf | pacote verificado; broadcast e perf pendentes | BUILD_UNREAL.bat | BuildCookRun | BUILD_REPORT.md | — | medir FPS; replay e som |

**Próxima tarefa:** medir FPS; replay e som.
