# Checkpoint de execução

| Req. | Estado | Arquivos | Teste | Evidência | Bloqueio | Próxima tarefa |
|---|---|---|---|---|---|---|
| M00 auditoria/baseline | verificado | docs/unreal/MATCH_INTEGRATION_MATRIX.md | suítes 250+60 antes | TEST_RESULTS.md | — | — |
| M01 contrato, sessão, ledger, fixtures | verificado | core/matchbridge/*, unreal/fixtures | tests/matchbridge.test.mjs (10) | 10/10 | — | — |
| M02 seletor, lançamento, retorno, fallback | verificado (mock) | core/matchbridge/{ui,manager}.js, tools/matchbridge/relay.mjs, mlb/nhl/nfl views | relay 8/8 + unreal_option 25/25 | TEST_RESULTS.md | espectador real | testar carreira com resultado do Unreal no navegador |
| UEC lógica C++ pura | verificado (g++) | unreal/.../MatchBridgeCore.h | run_core_test.sh | OK ×3 | — | — |
| UE cliente do relay | implementado-não-verificado | unreal/SportAmericans/Source | — | não compilado | **sem Unreal Editor** | compilar e corrigir no Editor |
| M03 MLB (cena, atletas, câmeras, HUD) | **bloqueado** | — | — | — | sem Unreal Editor | criar mapa do diamante e atletas; consumir `OnEvent` |
| M04 NHL | **bloqueado** | — | — | — | idem | depois do M03 |
| M05 NFL | **bloqueado** | — | — | — | idem | depois do M04 |
| POS posições por tick no fluxo | pendente | — | — | — | — | produtor de `StateSnapshot reason:frame` (decisão de largura de banda) |
| M06–M08 broadcast, pacote, perf | **bloqueado** | — | — | — | sem Unreal/Windows/GPU | — |

**Próxima tarefa executável sem Unreal:** exercitar no navegador a gravação de resultado de carreira (MLB/NHL/NFL) com o espectador mock, e implementar o produtor de posições por tick no relay.
**Próxima tarefa que exige o usuário:** instalar o Unreal Engine 5 e abrir `unreal/SportAmericans`.
