# Partida 3D opcional no Unreal — como usar e o que é verdade hoje

**Estado honesto (2026-12):** a camada de integração (contrato MatchBridge, relay local, gerente, opção na tela de MLB/NHL/NFL, fixtures, testes) existe e foi testada.
**O espectador Unreal em si NÃO existe como jogo executável**: não havia Unreal Editor neste ambiente, então não há estádio, atletas animados nem pacote Windows.
O que há em `unreal/SportAmericans/` é um **esqueleto de código não compilado** (cliente do relay) mais uma parte pura em C++ compilada e testada com g++.
Por isso o botão "Partida 3D - Unreal" funciona de ponta a ponta apenas com o espectador de **teste** (`tools/matchbridge/mock_viewer.mjs`), que não desenha nada.

## O que continua igual
Simulação rápida, PlayCanvas 3D, gerente, carreiras e saves não mudaram. Sem Node, sem relay e sem Unreal o app inicia e joga normalmente; o botão apenas aparece desativado com instruções.
Para esconder a opção por completo: `localStorage.setItem('asu_unreal','0')` (ou apague a chave para reativar).

## Arquitetura (uma simulação, dois apresentadores)
```
Gerente (navegador) + motor oficial ──simula a partida inteira──▶ fluxo oficial (MatchBridge v2)
        │                                                          │
        │ POST /launch + WebSocket (loopback, token)               ▼
        └──────────────▶ relay local (tools/matchbridge/relay.mjs) ──▶ espectador Unreal (futuro) | mock de teste
                                   ▲  ViewerExit / comandos de apresentação
        resultado oficial gravado UMA vez (ledger) ◀──────────────┘
```
- O gerente simula primeiro (mesma semente e elencos do PlayCanvas; paridade testada) e envia eventos + checkpoints. O espectador **só apresenta**.
- Pausa e velocidade valem para a apresentação; o jogo oficial já está decidido (o painel diz isso). Replay é somente leitura.
- O resultado só é gravado quando o espectador conclui (ou quando você escolhe "Concluir sem o espectador"). Cancelar ou queda do espectador não gravam nada.

## Como usar (Windows) — quando houver um espectador instalado
1. Tenha Node.js 22+. Rode `START_APP.bat` (app em `http://localhost:8765`) e, em outra janela, `START_UNREAL.bat` (relay em `127.0.0.1:8777`).
2. Copie `unreal/viewer.config.example.json` para `unreal/viewer.config.json` e ponha o caminho do `SportAmericans.exe` (o relay só lança o que estiver nesse arquivo; os argumentos são fixos).
3. Abra uma partida de MLB, NHL ou NFL (NFL: modo **Spectator** ou **Assistir (CPU)** da carreira) e clique em **🎮 Partida 3D - Unreal**. O chip mostra: *indisponível*, *espectador não configurado* ou *pronto*.
4. Se algo falhar: **Tentar abrir de novo**, **Cancelar** ou **Concluir sem o espectador (gravar resultado)**. Nada é gravado duas vezes (ledger por sessão e por partida do calendário).

Teste sem Unreal: aponte `command` para `["node","tools/matchbridge/mock_viewer.mjs"]` (caminho absoluto do node) — o espectador de teste confere ordem e digest, mas não desenha.

## Limites conhecidos
- Sem Unreal Editor aqui: **nada do lado Unreal foi compilado, aberto no Editor, empacotado ou medido (FPS)**.
- O fluxo entrega eventos e checkpoints; **posições por tick não são transmitidas**. Um espectador Unreal hoje teria de inferir movimento visual a partir dos eventos (e rotular como inferido).
- NFL: chutes e 4ª descida estão no fluxo oficial como eventos de jogada (sem movimento por tick); kickoff e PAT não são jogadas separadas no motor (PAT vem dentro do touchdown).
- PWA hospedado (https) falando com o relay em loopback exigirá a permissão de *Local Network Access* do navegador (descoberto em teste: o Chrome 153 bloqueia sem ela). Testado só com página servida de `localhost`/harness.
- Android: fora do escopo desta fase; o PlayCanvas segue como está.
- Nenhum ativo (estádio, uniformes, logos) foi criado para o Unreal; nada de licenciamento foi resolvido.
