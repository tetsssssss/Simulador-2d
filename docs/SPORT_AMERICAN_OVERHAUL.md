# Sport American — Premium Overhaul (NFL): relatório da 1ª execução

Fonte: `SPORT_AMERICAN_PREMIUM_OVERHAUL.zip` (PROMPT + PLANO + 7 mockups). Mockups usados só como direção de arte.

## Feito (VERIFICADO)
- **Camada de atributos premium** `nfl/src/ui/attrView.js` — só exibição; o motor segue lendo os 50 ratings 1–200 (física, IA, saves, lineups intactos).
  - Escala de exibição 0–99 = round(rating/200×99).
  - Atributos posicionais por grupo (QB, RB, WR, TE, OL, DL, LB, DB, K, P, LS), mais Físicos e Mentais. Todos são **views de ratings reais**; quando mistura 2+ ratings aparece `≈`.
  - **OVR ponderado por posição** (pesos documentados em `OVR_WEIGHTS`) e **arquétipo** derivado (rótulo, não afeta jogo).
  - Teste automático garante que nenhum atributo/peso referencia rating inexistente.
- **Perfil do atleta** redesenhado: OVR 0–99, arquétipo, 3 colunas (Principais/Físicos/Mentais), pontos fortes/fracos em 0–99. Painel antigo de atributos completos preservado.
- **Tokens de tema** da referência (#10151D, painéis #202936, texto #F3F5F7, vermelho #C92335, dourado #D6B45C), foco visível, layout 1 coluna ≤900 px.
- Testes: `nfl/tests/attrview.test.mjs` (5), suíte NFL 49/49, smoke 33/33. Screenshot real: `docs/upgrade/evidence/nfl_perfil_premium.png`.

## NÃO feito nesta rodada (honesto)
- **Atributos sem equivalente nos dados** não foram criados: pocket awareness, read progression, play action, snap accuracy de C separado, hang time, gap discipline, edge contain, return vision (KR/PR), etc. Criá-los exigiria novos ratings + efeito no motor + testes pareados.
- **Potencial / curvas de desenvolvimento**: os dados do NFL não registram potencial; não inventei. Simulação de 5/10/20 temporadas: não executada.
- **Roster e depth chart** agora mostram o OVR ponderado 0–99 (filtro, ordenação e badge); a escolha dos titulares segue o motor (1–200). Outras tabelas (liga, trades) ainda em 1–200.
- Menu principal cinematográfico, hub de franquia, playbook com diagramas, HUD de partida, estatísticas avançadas, draft/finanças, virtualização de tabelas, métricas de frame time: **não iniciados**.
- Android: não testado (sem aparelho). Medição de FPS em GPU real: não feita.

## Compatibilidade de saves
Nenhuma estrutura de save alterada (camada só de exibição).

## Recomendação (crítica)
O plano pede ~16 frentes; em uma sessão só a camada de dados + perfil é entregável com teste honesto. Ordem sugerida: (1) OVR 0–99 em roster/depth, (2) HUD de partida ligado ao motor, (3) hub de franquia com dados reais da carreira, (4) novos ratings só se houver efeito medido no motor.

## Rodada 3 — HUD de partida (VERIFICADO)
- Placar/logos/posse/quarto/relógio/play clock/down&distance **já existiam** e são lidos do motor.
- Novo: **faixa de posição de campo** (`nfl/src/ui/hudStrip.js`): bola, linha do 1º down, red zone, "Goal to go"; função pura do estado `g`, sem relógio próprio; oculta no modo HUD compacto e no fim de jogo. Teste `hudstrip.test.mjs`; suíte NFL 50/50; smoke 33/33; screenshot `docs/upgrade/evidence/nfl_hud_strip.png` (partida real em modo espectador).
- **Fora do HUD por não existir no motor:** timeouts, flags/revisão, special teams, 2-minute drill (Settings já lista como não implementado). Não criei indicadores fictícios.

## Rodada 4 — Hub de franquia (VERIFICADO)
- O hub (Home) **já tinha** dados reais: recorde, posição na divisão/liga, próximo jogo, calendário, classificação, lesões, transações, notícias, destaques. Mantido.
- Novo: barra de **progresso da temporada** (jogos disputados/total do calendário), **destaques do elenco em OVR 0–99**, botão **"Continuar"** na tela inicial (último save ativo, com equipe/temporada/semana/recorde reais).
- **Não existe nos dados (não criado):** objetivos de temporada, finanças, contratos/salary cap. Screenshot: `docs/upgrade/evidence/nfl_hub.png`. Suíte NFL 50/50.

## Rodada 5 — Novos ratings (análise, sem alteração de motor)

Verificação do que o motor realmente consome (`nfl/src/sim/*`):

| Rating do plano | Consumidor no motor? | Veredito |
|---|---|---|
| Pocket awareness | `awareness` + `composure` já decidem sair da pocket, jogar fora e sobreviver à pressão (`qb.js` l.100, 197–246) | Duplicaria rating existente |
| Read progression | `decisionMaking`/`awareness`/`anticipation` definem `evalTime` e a troca de leitura (`qb.js` l.43, 222–234) | Duplicaria rating existente |
| Play action | Não existe play action no motor | Sem consumidor: seria rating de enfeite |
| Hang time / return vision | Não existe special teams nem retorno | Sem consumidor |
| Ball security | `carrying` já existe | Duplicaria |

Conclusão: criar esses ratings agora seria display-only (número que não afeta o jogo) ou duplicata. Não criei.
Para um rating novo valer, antes precisa existir a mecânica (play action, special teams). Anexar novos ratings ao fim de `ATTRIBUTES`
preserva os valores atuais (o RNG por jogador é sequencial), mas qualquer consumo novo muda o `golden.json` e exige medição em seeds pareadas.

## Rodada 6 — Playbook com diagramas

- Nova tela **Playbook** (`#playbook`, menu TIME): 28 diagramas SVG gerados de `ROUTES`, `PLAYBOOK.pass/deep/run` e `DEF_CALLS`/`zoneDef` (`src/ui/playbookSvg.js`, `src/ui/views/playbook.js`). Só leitura; motor, saves e regras intactos.
- Fidelidade: teste `playbook.test.mjs` compara cada rota desenhada com a geometria real de `initRoute` (todas as rotas, os dois lados) e garante que todo conceito/cobertura renderiza. Suíte NFL 52/52; smoke 33/33 (1ª rodada 32/33 por flake de rAF no MLB, esporte não tocado; 2ª rodada limpa).
- Limites honestos: a corrida mostra a lane de projeto (`aim`) e os pulls como esquema, não a trajetória medida em jogo; rotas verticais saem do quadro (45 jd no motor); não há formações alternativas porque o motor tem uma só (11 personnel). Sem edição de jogadas (o motor não aceita playbook customizado).
- Evidência: `docs/upgrade/evidence/nfl_playbook.png`, `nfl_playbook_defesa.png` (sem erros de JS).
