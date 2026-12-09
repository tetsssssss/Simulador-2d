# Etapa 40 | Céu e entorno do estádio da NFL

O estádio ganhou um céu procedural original, com degradê e névoa distante, além de um entorno com passeios, vegetação e construções baixas. A câmera aberta mostra o entorno atrás das arquibancadas; a aérea deixa de revelar as bordas pretas da plataforma.

O fundo usa uma cúpula sem iluminação própria no campo. As peças do entorno não têm colisão, não projetam sombras sobre a área de jogo e não participam da captura de iluminação do céu. Uma checagem rejeita peças acima do campo dentro da margem protegida. A iluminação, as câmeras, o gramado, os atletas, o visor e os demais estádios não foram alterados.

## Reprodução

- O material original está em `Content/Scenery/NFL/Exterior/M_SA_NFL_Horizon.uasset`, já coberto pela pasta NFL da configuração existente de cook. Recrie só esse material rodando `UnrealEditor-Cmd.exe` com o projeto, `-run=pythonscript -script=<caminho de unreal/tools/build_nfl_horizon_material.py> -EnablePlugins=PythonScriptPlugin -NullRHI -unattended`.
- Com o replay NFL original, faça capturas nativas em 1280×720 com `-SATestNflExterior -SAShot=12 -MatchRate=2`, câmera `-SAShotCamera=0` e `-SAShotCamera=2`. Use `-SALegacyNflExterior` para repetir a referência sem o novo entorno. Nomeie PNGs e logs `nfl-wide` e `nfl-aerial` nas duas pastas e rode `unreal/tools/check_nfl_exterior.ps1 -Baseline <pasta-anterior> -Updated <pasta-nova>`.
- O teste exige a cúpula carregada, 73 peças seguras, câmera correta, redução dos pixels quase pretos na amostra do fundo e preservação de cor no trecho amostrado do gramado. Os valores se referem às regiões analisadas, não à tela inteira.

## Validação

- Unreal 5.8 Win64 Development, replay original nas duas câmeras e 18/18 testes da ponte. Na amostra do fundo, os pixels quase pretos caíram de 100% para 1% na câmera aberta e para 0% na aérea; a diferença média de cor no gramado ficou abaixo de 1 ponto por canal (escala 0–255). APK e cook completo não testados.
