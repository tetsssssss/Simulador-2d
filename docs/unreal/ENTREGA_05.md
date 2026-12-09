# Sport Americans: entrega 05/30

## Arquibancada modular do NFL
Modelei no Blender 5.2.2 um módulo original de 23,10 × 7,76 × 3,48 m, com cinco fileiras, assentos, escada central e guarda-corpos. A cena usa cinco cópias da mesma malha, atrás dos bancos já existentes, sem colisão e sem marcas comerciais. O GLB tem 238.140 bytes, 4.332 triângulos por módulo, cinco materiais e nenhuma textura externa.

O Unreal carrega as peças importadas que acompanham o ZIP. Se o modelo estiver ausente, usa a arquibancada anterior. A opção de teste “-SAFallbackStands” força a versão anterior sem apagar arquivos. NHL, MLB, PlayCanvas, regras e saves não mudaram.

## Aplicação e edição
- Extraia apenas o ZIP cumulativo 05 sobre uma **cópia** da base 11f2592. Mantenha os caminhos, Content/Athletes, Build, .git e os scripts .sh. A pasta Content/Scenery/NFL contém apenas o novo cenário.
- Para editar/regenerar, rode no Blender 5.2: “blender --background --python-exit-code 1 --python tools/blender/nfl_stand_bay.py”. O arquivo GLB sai em “unreal/assets/NFLStandBay.glb”.
- Para reimportar, rode UnrealEditor-Cmd.exe com o .uproject, “-run=pythonscript”, “-script=<caminho absoluto de unreal/tools/import_nfl_stand.py>”, “-EnablePlugins=PythonScriptPlugin”, “-unattended” e “-NullRHI”. O script reimporta só a pasta Scenery/NFL, não os atletas.
- Para voltar à versão anterior, mantenha a pasta original separada. O ZIP 04 também preserva a versão procedural.

## Verificação
Blender exportou o GLB, o Unreal 5.8 importou a malha e confirmou a escala, e o editor Win64 compilou. Conferi o replay NFL nas câmeras alta e lateral e forcei a versão procedural em uma terceira execução. Os 18 testes de MatchBridge/relay passaram. O diretório foi incluído na configuração de cook, mas não gerei um executável empacotado nem medi FPS nesta etapa.
