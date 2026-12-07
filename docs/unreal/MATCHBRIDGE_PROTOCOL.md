# MatchBridge v2 — protocolo

Fonte da verdade: `core/matchbridge/schema.js` (validadores) e `core/matchbridge/session.js`. Versão do contrato: **2.0.0** (compatível quando o *major* é igual). Texto JSON, uma mensagem por quadro WebSocket, no máximo 256 KB.

## Transporte e segurança
- Relay em `ws://127.0.0.1:<porta>/ws?role=manager|viewer&session=<id>&token=<token>`; **só loopback** (o relay recusa outro host).
- Token aleatório por execução, comparado em tempo constante. `Origin` do navegador precisa estar na lista (`ASU_ORIGINS`); clientes nativos não enviam `Origin`.
- `/handshake` só entrega o token a uma origem permitida; `/launch` exige o token no cabeçalho `x-asu-token`.
- O relay lança o espectador a partir de `unreal/viewer.config.json` (arquivo local). A requisição só informa o `sessionId` (validado, `^[A-Za-z0-9_-]{8,64}$`); os argumentos são fixos (`-MatchSession=`, `-MatchRelay=`) e o token vai por variável de ambiente `ASU_MATCH_TOKEN`. Nenhum argumento arbitrário.
- Para páginas fora de loopback o relay responde `Access-Control-Allow-Private-Network` apenas a origens permitidas.

## Mensagens
| Tipo | De → Para | Campos obrigatórios (além de `schema`, `type`, `sessionId`) |
|---|---|---|
| `MatchInit` | gerente → espectador | `sport`, `leagueId`, `seasonId`, `matchId`, `ruleset`, `teams{home,away}`, `lineups{home,away}`, `venue`, `coords`, `caps[]`, `playback` |
| `ViewerReady` | espectador → gerente | `viewer`, `viewerVersion`; opcional `cursor` (último seq que não perderá; 0 = estado perdido) |
| `SportEvent` | gerente → espectador | `seq` (≥1, contíguo), `t` (s de simulação), `kind`, `payload`; opcional `score` (placar no instante do evento) |
| `StateSnapshot` | gerente → espectador | `reason` (`checkpoint`/`frame`/`recovery`), `cursor`, `t`, `phase`, `score`, `state`; opcional `entities` |
| `ViewerCommand` | espectador → relay | `cmdId`, `command` ∈ {`pause`,`resume`,`setRate`,`requestSnapshot`,`requestReplay`,`cancel`}; `setRate` com `args.rate` 0,25–16 |
| `CommandAck` | relay → espectador | `cmdId`, `ok`; opcional `reason`, `effect` |
| `MatchComplete` | gerente → espectador | `result`, `stats`, `lastSeq`, `eventCount`, `digest` (só liberado depois do último evento: sem spoiler) |
| `ResultAck` | gerente → espectador | `committed`, `digest` |
| `ViewerExit` | espectador → gerente | `reason` ∈ {`completed`,`cancelled`,`error`,`closed`}; opcional `lastSeq`, `digest` |
| `BridgeError` | qualquer | `code`, `message` |
| `Heartbeat` | qualquer | `at` |

**Não existe comando que altere placar, relógio oficial, escalação ou resultado.** O replay é só leitura e nunca volta ao gerente.

## Ordem, duplicatas e recuperação
- Eventos têm `seq` contíguo a partir de 1. Duplicata é descartada; evento adiantado espera o buraco fechar (fila limitada a 512; excedente vira `BridgeError queue_overflow`).
- `digest` = FNV-1a 64 do fluxo ordenado (`seq|t|kind|payload|score`). O gerente confere antes de enviar; o relay recusa `MatchComplete` que não bate com os eventos recebidos.
- Recuperação: espectador que reconecta com `cursor=0` depois de já ter assistido recebe o último `StateSnapshot` já exibido (`reason: recovery`, `cursor ≤` entregue) e retoma logo depois; com `cursor>0` retoma dali. Nunca recebe eventos futuros.
- Após recuperação por snapshot o log local é parcial: o espectador confere só `lastSeq`. Espectadores nativos (C++) não recomputam o digest (depende da formatação JSON do JavaScript).

## Máquina de estados
`prepared → launching → ready → running ⇄ paused → completed → acknowledged → closed`; `failed` (de launching/ready/running/paused/completed) volta a `launching` por nova tentativa. Reconexão: `running → launching`.

## Resultado oficial
`core/matchbridge/ledger.js`: um resultado por `sessionId` **e** por `matchId` (partida do calendário). `commit` devolve `committed`, `duplicate` ou `conflict`; o `apply` do gerente (ex.: gravar na carreira) só roda em `committed`. Sobrevive a recarregar (localStorage) e a armazenamento corrompido (ignora).

## Capacidades anunciadas (`caps`) — só o que o fluxo entrega
MLB: `eventStream`, `checkpoints`, `pitchByPitch` (tipo e velocidade vindos do motor). NHL e NFL: `eventStream`, `checkpoints`, `penalties`, `overtime`.
**Não anunciadas (não transmitidas ainda):** `tickPositions`, `ballTrajectory`, `playClock`, `replaySeek`. O contrato prevê `StateSnapshot reason:'frame'` com `entities`, mas nenhum produtor existe.

## Coordenadas
MLB e NHL: unidades do motor (pés); NFL: jardas, `x` 0–120 incluindo end zones, `y` 0–53,33, facing em radianos (1 jarda = 91,44 cm). Ver `COORDS` em `adapters.js`.

## Eventos por esporte
Listas exatas em `EVENT_KINDS` (MLB: 21, NHL: 26, NFL: 25 tipos). O gravador **falha** se o motor emitir um tipo fora do contrato (o teste empírico em 80 jogos MLB e 14 NHL achou `ERROR` no MLB, que foi incluído).
Granularidade NFL: jogada a jogada (`PLAY_START`…`PLAY_END`) com eventos internos do `playSim`; chutes e punts são eventos de jogada instantâneos; PAT vem dentro do touchdown.
