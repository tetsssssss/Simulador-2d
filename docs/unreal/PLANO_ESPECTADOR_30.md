# Sport Americans: 30 etapas do espectador 3D

Base: ZIP `Sport_Americans_unreal_11f2592.zip` e checkout `11f2592`. A comparação dos 549 arquivos não encontrou diferença de conteúdo após normalizar as quebras de linha. Preservar PlayCanvas, gerenciador, regras, saves e scripts `.sh`. As melhorias são do espectador Unreal. Onde o motor já fornecer coordenadas ou formações, validar e transportar somente a informação existente, com compatibilidade com replays antigos. Sem essa informação, manter a posição ilustrativa identificada; nunca inventar rastreamento real. Não publicar nem redistribuir ativos sem confirmar direitos. Os marcos abaixo são planejados; não equivalem a implementação.

Cada etapa é uma mudança revisável, com teste adequado e ZIP cumulativo dos arquivos alterados. A próxima etapa é agendada para um minuto após o aceite da entrega anterior no chat; compilar e testar pode demorar além desse intervalo. Interromper ao fim da entrega 30, em caso de pausa do usuário ou de bloqueio real.

| Etapa | Mudança | Critério de aceite |
|---:|---|---|
| 01 | Gramado NFL | Faixas discretas sem cobrir as marcações; captura NFL e build. |
| 02 | Linhas e hashes NFL | Marcas legíveis e sem cintilação em câmera lateral e alta. |
| 03 | Zonas finais NFL | Distinguir equipes por paleta e tipografia, sem adicionar marcas não licenciadas. |
| 04 | Laterais NFL | Áreas técnicas e bancos fora do campo; sem ocultar atletas. |
| 05 | Arquibancada NFL no Blender | Módulo original com degraus, acesso e escala, exportado e importado com substituição opcional. |
| 06 | Iluminação NFL | Preset dia e contraste das duas equipes; comparar capturas. |
| 07 | Rinque NHL | Superfície com faixas, zonas e contraste do disco; replay NHL. |
| 08 | Grades e vidro NHL | Boards segmentados, cantos e vidro sem esconder o disco. |
| 09 | Gols NHL | Geometria de rede e áreas da baliza coerentes no enquadramento. |
| 10 | Arena NHL no Blender | Módulo interior original com escala e substituto simples. |
| 11 | Iluminação NHL | Iluminação interna uniforme sem estourar o gelo. |
| 12 | Diamante MLB | Contornos da grama, área de terra e transições; replay MLB. |
| 13 | Marcas MLB | Linhas de falta, bases e caixas do rebatedor legíveis. |
| 14 | Paredes e bullpens MLB | Paredes com distância visual legível e zonas exteriores. |
| 15 | Arquibancada MLB no Blender | Módulo original para home plate e laterais; manter geometria simples de fallback. |
| 16 | Iluminação MLB | Separação bola/gramado em ângulos críticos. |
| 17 | Materiais dos atletas | Paletas alternativas com contraste entre adversários; preservar rig. |
| 18 | Números NFL | Números legíveis; não atribuir número real sem campo de roster confirmado. |
| 19 | Números NHL | Números de camisa legíveis em replay e fallback neutro. |
| 20 | Números MLB | Identificação no uniforme a partir de dados disponíveis ou padrão neutro explícito. |
| 21 | Capacetes e rosto NFL | Melhor silhueta e materiais com modelo original, sem retratos inventados como reais. |
| 22 | Equipamentos dos atletas NHL | Luvas, capacete e silhueta do goleiro visíveis sem alterar animação. |
| 23 | Equipamentos MLB | Boné, capacete e acessórios legíveis e sem atravessar o rig. |
| 24 | Animações NFL | Transições de começo/fim; usar posição apenas quando disponível na simulação e comparar dois replays. |
| 25 | Animações NHL | Paradas e viradas; conferir se a simulação fornece posse ou posição utilizável pelo relay. |
| 26 | Animações MLB | Lançamento e corrida coerentes com as bases registradas, sem estimativas apresentadas como dados do motor. |
| 27 | Câmeras de transmissão | Enquadramento e alternância em três esportes sem perder a ação. |
| 28 | HUD e marcas de simulação | Placar, nomes e aviso de posições ilustrativas preservados em resoluções distintas. |
| 29 | Desempenho e fallback | Medir tempos de quadro; conferir fallback visual e opção PlayCanvas nas três modalidades. |
| 30 | Pacote e regressão final | Verificar replays NFL/NHL/MLB, ponte e PlayCanvas; guiar aplicação e retorno sem alterar saves. |
