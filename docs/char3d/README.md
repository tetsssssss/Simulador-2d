# Sport American — 3D Character System (etapa 1)

Referência de qualidade: **não há modelos "Triplo 3D" no repositório** (busca por nome e por formato GLB/glTF/FBX/OBJ/.blend).
As referências existentes são as duas esculturas **Meshy AI** enviadas pelo usuário (`assets/models/meshy/`, NFL e NHL; não há MLB).
Se os modelos Triplo/Tripo3D existirem, basta colocá-los em `assets/models/` e rodar `tools/blender/audit_models.py`.

## Auditoria (`tools/blender/audit_models.py` → `audit.json`, Blender/bpy 5.3)
| Asset | Tris | Esqueleto / clipes | Classificação |
|---|---|---|---|
| `assets/models/meshy/football_player.glb`, `hockey_player.glb` | 72 610 / 49 656 | nenhum (malha estática, sem UV/material) | **Referência de qualidade**; reaproveitável (já riggada, ver abaixo) |
| `exports/anim/athlete_football_hd.glb`, `athlete_hockey_hd.glb` (Meshy riggada, 12 000 tris) | 12 080 | 11 ossos / 147 clipes | **Necessita correção**: bordas serrilhadas entre zonas de cor (pintura por triângulo), taco de hóquei deformado, rosto sob o capacete. Disponível no Lab (`football_meshy`/`hockey_meshy`) |
| `assets/models3d/*_hd.glb` (football, hockey, goalie, baseball, ref) — **usados hoje no modo 3D** | 4 448–7 588 | 11 ossos / 147 clipes | **Reaproveitável, abaixo da referência**: corpo de primitivas (cápsulas/esferas). Comparação lado a lado: `evidence/lab_compare_meshy_nfl.png` |
| `assets/models3d/*.glb` (low-poly) | 566–816 | 11 ossos / 147 clipes | Aprovado como LOD distante / fallback |
| `exports/props/*.glb` | 24–140 | — | Aprovado (props) |
Nenhum asset tem textura, shape keys ou morph targets. O esqueleto tem 11 ossos (sem mãos, dedos, pés, pescoço, twist bones).
Todas as 9 702 chaves de escala das animações valem 1 (medido) — base da variação de corpo abaixo.

## Implementado
- **Character Factory** (`core/char3d/factory.js`): identidade visual determinística por (esporte, id) — biotipo (**NFL 25, NHL 15, MLB 20**),
  proporções do corpo, tom de pele, cabelo/grisalho, barba, rosto (60 configurações por esporte, como dados), mão dominante, equipamento
  individual (viseira, face mask, mangas, luvas, fita, flex/comprimento do taco, luvas de rebatida, óculos...), perfil de movimento (14).
  Usa altura/peso reais da NFL (nflverse) e mão de rebatida/arremesso real do MLB; o que falta no banco (altura/peso NHL/MLB, mão NHL) é
  **estimado pela posição e marcado em `estimated`**. Idade muda grisalho, rugas, barba e massa gradualmente sem mudar o rosto.
  Jogadores do draft (ids novos) ganham identidade própria. Não afeta a simulação.
- **Corpo no 3D** (`athletes.js` → `setLook`, `boneScales`): altura, ombros, tronco, braços, pernas por escala de osso aplicada depois da
  animação; cabeça e antebraço recebem a escala inversa (equipamento rígido — taco, bastão, luva — não estica). Tom de pele por atleta.
  Ligado nos renderizadores 3D da NFL, NHL e MLB.
- **3D Character Lab** (`core/char3d/lab.html`): modalidade, posição, jogador real do banco (NFL 2 817, NHL 774, MLB 778) ou procedural,
  idade, cores e número, todas as animações, 360°/zoom, wireframe, comparação base × identidade × referência Meshy, malha Meshy riggada,
  triângulos, tempo de quadro, JSON da identidade, registro de problemas.

## Testes
- `tests/char3d_factory.test.mjs` (7): 400 configurações (150/100/150) distintas a partir dos bancos reais; OL ≠ WR (girth/ombros/biotipo);
  dados reais × estimados; persistência e envelhecimento; limites de proporção; equipamento rígido e cabeça sem deformação.
- Navegador: `nfl3d` 7/7, `nhl3d` 5/5, `mlb3d` 6/6 sem erros de JS; Lab sem erros. Capturas em `evidence/`.

## Atualização (rodada seguinte)
- **LOD (`core/char3d/lod.js`)**: orçamentos do pedido (LOD 0–3) e política por distância (`lodFor`). Medido contra os assets:
  LOD 1 ← malha Meshy riggada (12 080 tris, dentro de 10–20k); LOD 2 ← `football_hd` (7 588, dentro de 3–8k);
  LOD 3 ← `football` low-poly (712, dentro de 0,5–2k). **LOD 0 não tem asset** (nenhum asset chega a 25k): usa o do LOD 1.
  Os limiares de distância (6 m e 30 m) são hipótese, não medidos. Testes: `tests/char3d_lod.test.mjs` (4).
  Não está ligado aos renderizadores: a troca por distância precisa ser medida em GPU real antes.

## Não feito / bloqueios (honesto)
- Modelos Triplo 3D: ausentes. MLB sem escultura de referência.
- Rostos, cabelo, barba e equipamentos opcionais existem **como dados**; os modelos atuais não têm geometria/textura de rosto nem peças
  separadas para mostrá-los. Mão esquerda/switch hitter: dado pronto, espelhamento do modelo não implementado.
- Sem texturas/PBR maps, shape keys, IK, twist bones, mãos com dedos, LOD 0–3 com os orçamentos do pedido, sprites novos a partir das
  identidades, personagens secundários novos, uniformes alternativos. Cada item exige malhas/texturas novas.
- Com cotovelo dobrado a compensação do antebraço não é exata (eixos girados): pode restar leve cisalhamento no equipamento.
- Desempenho medido só em Chromium headless com SwiftShader (CPU), não em GPU real nem Android.

## Próximo passo recomendado
1. Corrigir as bordas de zona da malha Meshy riggada (transferir a pintura para limites por loop de aresta ou bake em textura) e o taco;
   então trocar o padrão NFL/NHL do modo 3D para ela, com a malha de primitivas como LOD distante.
2. Gerar escultura MLB (Meshy/Tripo) e passar pelo mesmo pipeline.
