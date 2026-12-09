# Partida 3D opcional no Unreal — como usar e o que é verdade hoje

**Estado após a entrega 30:** o espectador opcional foi verificado no Unreal 5.8 (alvo de editor Win64 e replays NFL, NHL e MLB). O HUD mostra placar e lances da simulação; a trajetória visual pode ser ilustrativa. Não há transmissão de posições por quadro.

Para aplicar ou voltar sem tocar nos saves, consulte o [guia da entrega 30](ENTREGA_30.md). Para ver as próximas entregas, abra o [plano 31–50](PLANO_ESPECTADOR_31_50.md).

## O que continua igual
Simulação rápida, PlayCanvas 3D, gerente, carreiras e saves não mudaram. Sem Node, sem relay e sem Unreal o app inicia e joga normalmente; o botão apenas aparece desativado com instruções.
Para esconder a opção por completo: `localStorage.setItem('asu_unreal','0')` (ou apague a chave para reativar).

## Arquitetura (uma simulação, dois apresentadores)
```
Gerente (navegador) + motor oficial ──simula a partida inteira──▶ fluxo oficial (MatchBridge v2)
        │                                                          │
        │ POST /launch + WebSocket (loopback, token)               ▼
        └──────────────▶ relay local (tools/matchbridge/relay.mjs) ──▶ espectador Unreal | mock de teste
                                   ▲  ViewerExit / comandos de apresentação
        resultado oficial gravado UMA vez (ledger) ◀──────────────┘
```
- O gerente simula primeiro (mesma semente e elencos do PlayCanvas; paridade testada) e envia eventos + checkpoints. O espectador **só apresenta**.
- Pausa e velocidade valem para a apresentação; o jogo oficial já está decidido (o painel diz isso). Replay é somente leitura.
- O resultado só é gravado quando o espectador conclui (ou quando você escolhe "Concluir sem o espectador"). Cancelar ou queda do espectador não gravam nada.

## Como usar (Windows)
1. Uma vez (ou após mudar o código): rode `BUILD_UNREAL.bat` (Unreal 5.8 + Visual Studio 2022 Build Tools).
2. Copie `unreal/viewer.config.example.json` para `unreal/viewer.config.json` e ajuste o caminho (o relay só lança o que estiver nesse arquivo; aponte para o `.exe` de `Binaries/Win64`, não o atalho da raiz do pacote).
3. Rode `START_APP.bat` e, em outra janela, `START_UNREAL.bat` (Node.js 22+).
4. Abra uma partida de MLB, NHL ou NFL (NFL: **Spectator** ou **Assistir (CPU)**) e clique em **🎮 Partida 3D - Unreal**.
5. No espectador: **Espaço** pausa, **setas** mudam a velocidade (0,25x–16x), **C** troca a câmera, **Esc** sai (antes do fim, cancela sem gravar). `-MatchRate=8` na configuração define a velocidade inicial.
6. Se algo falhar: **Tentar abrir de novo**, **Cancelar** ou **Concluir sem o espectador**. Nada é gravado duas vezes.

Sem relay, para ver uma gravação: `SportAmericans.exe -MatchReplayFile=<caminho>/unreal/fixtures/nfl.matchbridge.jsonl -MatchRate=8`.

## Limites conhecidos
- O fluxo entrega eventos e checkpoints; **posições por tick não são transmitidas**. O espectador infere o movimento a partir dos eventos e diz isso na tela.
- NFL: chutes e 4ª descida estão no fluxo oficial como eventos de jogada (sem movimento por tick); kickoff e PAT não são jogadas separadas no motor (PAT vem dentro do touchdown).
- PWA hospedado (https) falando com o relay em loopback exigirá a permissão de *Local Network Access* do navegador (descoberto em teste: o Chrome 153 bloqueia sem ela). Testado só com página servida de `localhost`/harness.
- Android: fora do escopo desta fase; o PlayCanvas segue como está.
- Arquibancadas originais importadas têm alternativa geométrica nos três esportes. Não são usadas marcas de liga no cenário. `IMPORT_UNREAL.bat` reimporta os atletas de `exports/anim`.
- Tempos de quadro em replay local estão registrados na [entrega 29](ENTREGA_29.md); não são estimativas para outros computadores.
