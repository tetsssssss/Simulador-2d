# Entrega 10/30 · Arquibancadas da arena NHL

O espectador Unreal usa um módulo original do Blender, com seis fileiras de assentos, escada central, corrimãos e passagem traseira. São oito instâncias de uma única malha: quatro na lateral ao fundo e duas atrás de cada gol. O lado da câmera permanece aberto. Nenhuma marca externa foi usada.

- Módulo: 15 × 6,5 × 3,3 m; 3.972 triângulos na malha de origem; cinco materiais sem texturas externas; GLB de 218.708 bytes.
- A origem está no centro da borda frontal. A importação UE 5.8 confirmou 1.500 × 650 × 330 cm e profundidade em −Y. O módulo não colide e não projeta sombras sobre o jogo.
- A geometria simples anterior continua disponível quando o asset não carrega ou quando se inicia com `-SAFallbackStands`. Não há mudanças nas regras, replay, HUD ou câmeras.

## Reprodução e validação

- Blender 5.2.2: `--background --factory-startup --python-exit-code 1 --python tools/blender/nhl_bowl_bay.py`.
- Importação: `unreal/tools/import_nhl_bowl.py` no editor Unreal com Python; cria a malha e cinco materiais em `/Game/Scenery/NHL/NHLBowlBay`.
- Editor Win64 compilado; câmeras alta e lateral renderizadas com o replay Toronto x Boston; alternativa simples testada. 18 testes MatchBridge/relay aprovados.
- ZIP cumulativo para aplicar sobre `11f2592`. Não inclui embalagem para distribuição ou estimativa de FPS.
