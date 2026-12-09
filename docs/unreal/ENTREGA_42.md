# Etapa 42 | Entorno do estádio da MLB

O estádio ganhou uma camada de paisagismo atrás do campo externo: passeio curvo, mureta baixa, jardineiras e dois pavilhões laterais. O centro do campo externo continua aberto para a câmera acompanhar rebatidas. Na câmera aérea, o terreno se estende para além da borda que antes aparecia preta.

Há uma base nova abaixo do plano do jogo e 73 peças fora de um raio protegido de 472 pés. As peças não têm colisão, não fazem sombra no diamante nem influenciam a iluminação existente. Muro, bullpen, bases, linhas de falta, câmera e informação de origem dos dados da bola não foram alterados. O cenário é original, sem reproduzir um estádio real.

## Reprodução

- No replay MLB original, use resolução 1280×720, `-MatchRate=2 -SAShot=12 -SATestMlbBackdrop -SATestSpatial`. Câmera diagonal de transmissão: `-SAShotCamera=0`; aérea: `-SAShotCamera=2`.
- Para o antes, inclua `-SALegacyMlbBackdrop`. Nomeie PNGs e logs `mlb-oblique` e `mlb-aerial` nas duas pastas. Rode `unreal/tools/check_mlb_backdrop.ps1 -Baseline <anterior> -Updated <nova>`.
- O teste verifica limites, marcações do diamante, uso das medidas de rebatida, redução do preto na amostra do fundo e manutenção da cor na amostra do campo.

## Validação

- Build Unreal 5.8 Win64 Development, dois ângulos em replay nativo e 18/18 testes da ponte. O preto nas amostras de fundo caiu de 100% para 11% na diagonal e para 0% na aérea. A diferença média de cor no campo amostrado ficou abaixo de 0,3 ponto por canal (escala 0–255). APK e cook completo não testados.
