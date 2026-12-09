# Sport Americans: entrega 01/30

## Gramado do NFL no Unreal
Foram adicionadas cinco faixas alternadas de dez jardas ao gramado existente, sem mover linhas, zonas finais ou postes. O código do PlayCanvas, o motor de regras e os saves não mudaram. A captura é de um replay de teste do próprio simulador, não de uma transmissão real.

## Validação
- Build de editor para Win64, Unreal Engine 5.8: concluído.
- Replay NFL aberto no Unreal em modo jogo, sem janela visível. Captura em 1280 × 720: faixas, linhas, atletas e placar visíveis.
- Contrato e relay do MatchBridge: 18 testes aprovados.
- Não foi gerado instalador nem efetuado cook/pacote do Unreal nesta etapa.

## Aplicação
O ZIP só contém arquivos novos/alterados. Extraia sobre uma cópia de Sport Americans na base 11f2592 e mantenha os caminhos. Não remova Content/Athletes, Build ou .git e não substitua os scripts .sh. Use o BUILD_UNREAL.bat da sua cópia para empacotar. Se voltar à base anterior, basta manter a pasta original ou restaurar os arquivos alterados a partir do seu backup. O arquivo PLANO_ESPECTADOR_30.md tem os critérios dos próximos marcos.
