# Etapa 31 | Arremesso no esqueleto do MLB

O arremessador agora usa `SA_MLB_Pitch`, uma sequência gravada no esqueleto nativo do atleta de beisebol. O script `unreal/tools/bake_mlb_pitch.py` adapta as rotações do movimento existente `bb_pitch` para o atleta MLB, preservando o comprimento dos membros do modelo, e salva uma sequência separada com 37 intervalos de quadro e 11 trilhas. Nenhum modelo, esqueleto ou clipe original é sobrescrito.

O evento PITCH já representa o instante da soltura. O espectador começa a sequência na região da soltura (0,62 s do clipe) e mostra a continuação do gesto, não a preparação completa. O ponto inicial da bola continua no montinho, como antes; velocidade e posição no plate continuam vindo da simulação quando presentes. Se a sequência estiver ausente ou não pertencer ao esqueleto do atleta, o espectador usa o arremesso anterior.

## Validação

- Unreal 5.8, alvo de editor Win64 Development: compilado.
- Replay MLB, duas capturas de arremesso distintos a 1280×720: bola visível e log confirmou `native_baseball`, velocidade e posição recebidas nos dois lances. Terceira captura sem a nova sequência: `qb_overhand` confirmado e asset restaurado sem mudança de hash.
- Ponte: 18/18 testes aprovados.
- Pasta do novo clipe incluída na configuração de empacotamento; cook completo e APK não testados. Nenhuma mudança nos saves, PlayCanvas ou ponte. Rebatida fica para a etapa 32.
