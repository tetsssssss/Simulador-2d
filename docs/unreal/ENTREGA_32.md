# Etapa 32 | Rebatida no esqueleto do MLB

O rebatedor usa a sequência separada `SA_MLB_Swing`, adaptada ao esqueleto nativo do beisebol a partir de `bb_swing`. O script `unreal/tools/bake_mlb_swing.py` gera 22 intervalos de quadro e 11 trilhas, preserva a proporção dos membros e aproxima os quadros finais da pose atlética de guarda. O clipe de arremesso da etapa 31 e os assets originais não foram alterados.

`CONTACT` aciona a sequência perto do contato e mostra a continuação da rebatida. A trajetória da bola continua usando direção, distância e altura da simulação quando presentes. Um strike só aciona a rebatida ao receber `kind=swinging`; strike marcado sem tentativa e strike de foul não disparam uma segunda animação. Sem o clipe nativo, a apresentação mantém o `bb_swing` anterior.

## Validação
- Unreal 5.8, alvo Win64 Development: compilado.
- Dois contatos (bola rasteira e line drive) a 1280×720: a bola aparece em voo e os logs confirmam o clipe nativo com distância e altura recebidas.
- Em replay acelerado, strike marcado ficou sem gesto e strike por tentativa tocou o clipe nativo. Retorno à guarda confirmado no log. O teste sem o asset confirmou o clipe anterior; a sequência foi restaurada sem mudança de hash.
- Ponte: 18/18 testes aprovados. Sem mudanças em PlayCanvas, saves ou regras. O taco não ganhou um modelo 3D nesta etapa. Cook completo e APK não testados.
