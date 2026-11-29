# Melhorias, implementação, correções e ideias — American Sports Universe (2D + 3D)

**Data:** 2026-11-29 · **Base testada:** commit `ea37fcb` (branch `ccr-1d32cd32-jtupys`) · **Subagente:** 8 (Relatório de bugs e prioridades)

## 1. Resumo

| Item | Resultado |
|---|---|
| Testes unitários (`node --test tests/*.test.mjs`) | **233 passaram / 0 falharam** |
| Testes unitários do NFL (`nfl/tests`) | **44 / 44** |
| Navegador — smoke, career, career_ui | **33/33 · 11/11 · 952/952** |
| Navegador — 3D (nfl3d, nhl3d, mlb3d, budget3d, fullhd3d, bloom3d, replay3d, stadium3d, cams3d, athletes3d, autoq3d, seed3d, weather3d, render3d) | todos passaram nas rodadas finais, exceto `render3d` (memória, oscila — ver D2) |
| Defeitos abertos de alta gravidade | **0** confirmados |
| Defeitos abertos de média/leve | **5** (D2, D4, D5, D6, D7) |
| Pendências de medição | fps real (PC e Android), teste no celular, prorrogação do NHL contra o real |

**Modo de teste:** execução real em Chromium headless com GL por software (SwiftShader) para o 3D, e Node para os testes de motor e de carreira. **Nenhum fps foi medido em GPU real.** Nada foi testado no celular. Os saves foram testados com fixtures sintéticas dos próprios testes; não houve teste com um save antigo do usuário.

**Cópia de segurança:** a auditoria anterior trabalhou em `git archive HEAD` numa pasta separada. Nenhum save ou arquivo do usuário foi alterado.

## 2. Quadro de casos (o que foi executado)

| Área | Caso | Resultado | Modo |
|---|---|---|---|
| Motor NFL | suíte `nfl/tests` (golden, stats, play, core) | passou (44/44) | executado |
| Motor MLB | flight, determinismo, totais de 10 jogos, box × placar | passou | executado |
| Motor NHL | determinismo, calibração, 12 jogos (eventos, pucks, energia, linhas) | passou | executado |
| Motor NHL | goleiro retirado (eventos, rede vazia, GA) | passou (teste novo) | executado |
| Carreira | criar, avançar, jogar, salvar, corrupção, migração, recap | passou | executado |
| Carreira UI | 952 checagens em NFL/NHL/MLB × papéis, salvar/carregar, import/export | passou | executado |
| Saves | arquivo corrompido não derruba (status `corrupt`) | passou | executado (teste) |
| 3D — atletas | 22 NFL / 12 NHL / 9 MLB dentro de 0,6–1 m da simulação | passou | executado |
| 3D — orçamento | tris Alta: NFL 229 mil · NHL 88 mil · MLB 73 mil; troca ao vivo Low/High | passou | executado |
| 3D — Full HD | buffer ≥ 1920 px em Alta; 1× quando desligado | passou (10/10) | executado |
| 3D — bloom | ativo só em Alta + opção ligada; sem erro | passou (6/6) | executado |
| 3D — câmeras / replay / clima / estádio | passou em todas as rodadas | passou | executado |
| 3D — memória (10 trocas 2D⇄3D) | oscila perto do limite de 25 MB | **falha intermitente** | executado (D2) |
| Interface Career Hub | alvos ≥ 44 px no celular 390 px | 7 → 0 abaixo de 40 px | executado |
| Interface | smoke 1980×1080 | passou | executado |
| Celular / Android / APK | — | **não testado** | — |
| fps real | — | **não testado** | — |

## 3. Defeitos

Severidade: **bloqueia** (impede jogar), **grave** (perde progresso ou resultado errado), **médio** (erro visível ou comportamento errado sem perda), **leve** (cosmético ou melhoria).

### D1 — Teste `career_ui` com caminho fixo de outra sessão · **corrigido**
- **Reproduzir:** rodar `node tests/browser/career_ui.mjs <porta>` em outra máquina.
- **Esperado:** cenário completo rodando.
- **Obtido (antes):** `ENOENT` no meio do cenário de saves; 945/946 escondia checagens que nem rodaram.
- **Correção:** `os.tmpdir()` + `process.pid` (commit `8ec0f02`). Resultado: **952/952**.
- **Evidência:** executado.

### D2 — Crescimento de memória no 3D em 10 trocas 2D⇄3D · **médio (teste), causa não confirmada**
- **Reproduzir:** `node tests/browser/render3d.mjs 8300` (com Alta como padrão e NFL).
- **Esperado:** crescimento < 25 MB.
- **Obtido:** 20 a 28 MB em Média (oscilando); **61 MB em Alta** numa execução.
- **Hipótese:** coleta de lixo tardia de canvas/texturas (o teste mede heap logo após os ciclos). Não confirmada: nenhum heap snapshot foi tirado.
- **Severidade:** médio se for vazamento real; leve se for só GC.
- **Evidência:** executado, mas não reproduzido de forma determinística.

### D3 — Torcida do NHL (lado oposto) fina e ilegível · **corrigido**
- **Causa:** faces das cabeças com winding invertido; só as laterais apareciam como riscos. Corrigido com `cull = none` e autoiluminação (commit `eaf4931`).
- **Evidência:** capturas antes/depois (`docs/upgrade/evidence/06_*`).

### D4 — Borrão de torcida no canto inferior esquerdo (MLB e NFL, câmera de transmissão) · **parcial**
- **Estado:** a arquibancada próxima é ocultada quando a câmera está nela (NFL, eaf4931). **Não reverifiquei o MLB** depois dessa mudança.
- **Severidade:** leve.

### D5 — Fiapos brancos na ponta das mangas dos atletas HD · **parcial**
- **Estado:** a ponta foi fechada (commit `815990a`); o efeito diminuiu mas **não sumiu** em close.
- **Hipótese:** z-fighting entre a manga e a pele em pose extrema; não investigado a fundo.
- **Severidade:** leve.

### D6 — Prorrogação do NHL abaixo do real · **aberto (calibração)**
- **Medições (motor, 240 jogos em 4 amostras):**

  | Versão do motor | Além do 3º período | Shootout | Gols/jogo |
  |---|---|---|---|
  | Antes (60 jogos, 1 dupla) | 7 % | — | 6,22 |
  | Motor atual, amostra 240 (sem goleiro retirado) | 14,6 % | 6,7 % | 6,37 |
  | Com goleiro retirado (4 × 60) | 13,3 % a 21,7 % (média ~17,5 %) | 1,7 % a 11,7 % | 6,4 a 6,6 |

- **Referência real:** "~23 %" usado nas conversas **não foi verificado em fonte** nesta sessão. Tratar como **a conferir** antes de usar como alvo.
- **Severidade:** médio (afeta realismo de temporada, não trava o jogo).
- **Hipótese:** o motor empata com pouca frequência em 60 min; o goleiro retirado ajuda pouco porque o gatilho (≤ 150 s, 1 gol de diferença) é raro.

### D7 — Totais do MLB um pouco abaixo (strikeouts e arremessos) · **aberto (calibração, a conferir)**
- **Medido (60 jogos NYY×BOS):** strikeouts 7,4 por time; arremessos 266 por jogo.
- **Referência usada:** ~8,5–9 K e ~290–300 arremessos — **a conferir**.
- **Severidade:** leve (afeta estatística de arremessador em carreira).

### D8 — Reservas do MLB e torcida: comportamento de comemoração não verificado visualmente · **não testado**
- **Estado:** reservas ocupam os slots (16 em campo, `mlb3d` 6/6) e a regra de comemoração está no código. Não confirmei em captura que eles comemoram após uma corrida.
- **Severidade:** leve.

### D9 — Número e nome no goleiro HD · **não verificado visualmente**
- **Estado:** decalque criado (commit `a688e68`); a câmera de teste não pegou o número. Não confirmado em tela.
- **Severidade:** leve.

### D10 — Efeitos de mudança de regra em saves em andamento · **risco de design, não bug**
- O motor NHL agora tira o goleiro e muda o empate; o modelo de carreira ganhou `tieBoost`. Partidas futuras de saves antigos terão resultados diferentes do que o usuário viu antes.
- **Recomendação:** registrar a mudança na documentação de versão (já há entradas em `PROGRESS.md` e `VALIDATION.md`) e avisar o usuário.

## 4. Hipóteses (não são defeitos confirmados)

- **H1:** a diferença de prorrogação vem da forma como o motor finaliza jogos empatados em 60 min (mais que do goleiro retirado). Teste sugerido: 500 jogos e 4 duplas, comparar o efeito de cada parâmetro isoladamente.
- **H2:** o borrão do MLB é torcida fora do frustum com LOD errado. Teste: capturar de 3 câmeras.
- **H3:** o consumo de memória em Alta vem de texturas de canvas recriadas em `setQuality`. Teste: heap snapshot antes/depois de 10 trocas.
- **H4:** fps em Alta + Full HD + bloom pode cair abaixo de 60 numa RX 6600 em NFL com 22 atletas HD. **Não medido.**

## 5. Não testado (e por quê)

| Item | Motivo |
|---|---|
| fps real em GPU (PC e Android) | ambiente sem GPU; SwiftShader não representa desempenho |
| 3D no celular e no APK | sem aparelho; APK não tem 3D (decisão de escopo) |
| Save antigo real do usuário | sem acesso ao localStorage dele; só fixtures sintéticas |
| Distribuição de placares da NFL | fora da auditoria; só suíte do projeto |
| Progressão de carreira de várias temporadas | custo alto; só testes de 1–2 temporadas |
| Acessibilidade (leitor de tela, contraste completo) | não auditado a fundo; só contraste do `--dim` |
| PWA offline e service worker após atualização | não testado nesta rodada |
| Dados online (APIs de MLB/NHL/NFL) | rede bloqueada no ambiente |
| Equilíbrio de economia da carreira | sem métrica definida |

## 6. Melhorias propostas (com implementação)

Ordem por impacto real × esforço.

1. **Medir fps no PC (ação do usuário).** Implementação já existe: 🔊 → *Mostrar FPS*. Passo: Alta, NFL inteira, ler média e pior quadro, com Full HD e bloom ligados e desligados. *Por que primeiro:* decide se o Full HD e o bloom ficam no padrão.
2. **Calibrar prorrogação do NHL contra fonte verificada.** Passo: buscar a taxa real (fonte e data), fixar a meta, rodar 500 jogos com 4 duplas e ajustar só o gatilho do goleiro retirado e o `tieBoost`. Critério: 500 jogos dentro da faixa verificada.
3. **Investigar o consumo de memória em Alta (D2/H3).** Passo: heap snapshot do Chrome em 10 trocas; se for canvas, reusar a textura de borda em `setQuality` em vez de recriar.
4. **Fechar D5 (mangas) e D9 (número do goleiro).** Passo: close em 3 poses (idle, corrida, butterfly), decidir por geometria (cuff mais largo) ou pelo decalque no ombro.
5. **Verificar o borrão do MLB (D4/H2).** Passo: capturas de 3 câmeras; se o problema persistir, usar o mesmo critério de ocultação da NFL.
6. **Calibrar strikeouts e arremessos do MLB (D7)** depois de confirmar a referência.
7. **Testes de regressão automatizados para o 3D no navegador**, em lote único, para não depender de rodar 15 arquivos à mão.

## 7. Plano de implementação sugerido

| Etapa | Entrega | Prova de que funciona |
|---|---|---|
| E1 | fps medido pelo usuário em 3 configurações | tabela de médias e piores quadros |
| E2 | calibração NHL com 500 jogos | taxa dentro da faixa verificada; sem NaN |
| E3 | heap em Alta | crescimento < 25 MB em 10 trocas |
| E4 | correções visuais D5/D9/D4 | capturas antes/depois |
| E5 | calibração MLB (D7) | totais dentro da faixa verificada |
| E6 | suíte 3D única | `node tests/browser/run3d.mjs` passa |

**Regressão a cada etapa:** unitários (233), nfl (44), smoke (33), career (11), career_ui (952), mais os browser 3D.

## 8. Ordem de correção sugerida

1. D2 (memória) — se for vazamento real, é o único item que pode afetar uso longo.
2. D6 (prorrogação) — afeta realismo de temporada; depende de referência verificada.
3. D5 e D9 — visuais, visíveis de perto.
4. D4 e D8 — visuais, na câmera de transmissão.
5. D7 — estatística do MLB.

## 9. Pendências do usuário

- Medir fps no PC em Alta (com e sem Full HD / bloom).
- Abrir uma carreira antiga e conferir se carrega.
- Dizer se quer o zip com os renders de animação (cerca de 300 MB a mais).

---

## Ideias extras

Não pedidas; separadas do escopo acima e sem prioridade fixa.

- **Painel de saúde da simulação no jogo:** médias por temporada contra a referência, para calibrar sem rodar scripts.
- **Relatório automático de regressão:** um comando que roda tudo e gera uma tabela `.md` com data e commit.
- **Preset "PC médio / PC forte / celular"** com Full HD, bloom e LOD já ajustados, em vez de só Baixa/Média/Alta.
- **Heatmap de jogadas no 2D e no 3D** para o treinador ver onde o time perde a posse.
- **Modo "teste de regra":** trocar um parâmetro do motor e mostrar, em 100 jogos, o efeito antes/depois.
