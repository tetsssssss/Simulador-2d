# Etapa 29 | Desempenho e modos alternativos

A interface reaproveita uma referência fraca ao palco em vez de procurar o ator a cada quadro. A busca é refeita se a referência perder validade. A mudança não toca PlayCanvas, saves, regras, elencos nem a ponte.

## Tempos observados

Unreal 5.8, Win64 Development, i5-10400F e Radeon RX 6600 (D3D12). Seis execuções sequenciais em 1280×720, renderização fora da tela, áudio desligado, replay 2x e câmera 0/1/2 para NFL/NHL/MLB. O teste geral do Node ainda estava ativo durante parte da primeira execução, portanto não é uma medição de máquina isolada. A opção `-SAFrameProbe` (em modo de captura com `-SAShot=12`) ignora os primeiros 3 s após o palco ficar disponível, mede intervalos de relógio entre atualizações até 10 s e registra `SA_FRAME_PROBE` no log antes da captura. Para testar a geometria procedural, acrescente `-SAFallbackStands`.

| Esporte | Cenário | Amostras | Mediana (ms) | p95 (ms) |
| --- | --- | ---: | ---: | ---: |
| NFL | Importado | 1302 | 5,286 | 5,957 |
| NHL | Importado | 1348 | 5,171 | 5,602 |
| MLB | Importado | 1535 | 4,551 | 4,864 |
| NFL | Procedural | 1340 | 5,221 | 5,565 |
| NHL | Procedural | 1370 | 5,099 | 5,403 |
| MLB | Procedural | 1585 | 4,411 | 4,752 |

Os números descrevem estes replays curtos, não são tempo de GPU isolado, não comparam com a etapa anterior e não demonstram ganho percentual da mudança no HUD.

## Validação

- Unreal Win64 compilou. Seis capturas inspecionadas: cenários importados e procedurais nos três esportes.
- PlayCanvas 3D abriu em WebGL2 no Edge headless com Unreal desativado no NFL, NHL e MLB, sem exceções observadas na inicialização. Não foi jogada uma partida completa no navegador.
- Ponte: 18/18 no reteste isolado. A suíte ampla parou em 267/268: o relançamento do espectador após queda devolveu 409 em vez de 202. O teste passou isoladamente depois; a instabilidade ainda precisa de verificação. Não houve mudanças na ponte nem nos testes. A suíte separada do NFL não chegou a executar nessa rodada ampla.
