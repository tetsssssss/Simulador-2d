# Sport Americans | Entrega 30: aplicação, retorno e regressão

Esta entrega fecha a primeira rodada do espectador com instruções de instalação isolada e o [plano das etapas 31–50](PLANO_ESPECTADOR_31_50.md). Não muda regras, dados, saves, PlayCanvas, ponte nem o código do espectador em relação à etapa 29.

## Aplicar o ZIP cumulativo sem tocar no projeto em uso

1. Crie uma pasta de teste nova a partir da base `11f2592`. Use o ZIP base ou uma cópia limpa nesse commit. Mantenha a instalação atual e quaisquer alterações locais na pasta original. Não extraia sobre a pasta em que você joga ou edita.
2. Abra o ZIP da entrega 30. Ele contém arquivos alterados com seus caminhos relativos à raiz, não o projeto inteiro, um instalador ou executável. Extraia somente esse ZIP sobre a **pasta de teste** da base, mantendo a estrutura de diretórios. Não é necessário aplicar os ZIPs anteriores.
3. Preserve `Content/Athletes` da cópia se já estiver gerado. Se faltar, `BUILD_UNREAL.bat` chama a importação dos atletas a partir de `exports/anim`. O cenário alternativo não depende da malha importada das arquibancadas; para forçar o modo alternativo no replay, use `-SAFallbackStands`.
4. Para usar o Unreal a partir do navegador, gere o executável na cópia com `BUILD_UNREAL.bat` (UE 5.8 e Visual Studio 2022 Build Tools com C++). Siga a seção Windows do [README](README.md), mantendo `viewer.config.json` local e apontando apenas para o executável da cópia. Esta entrega verificou o alvo de editor Win64 e replays nativos, não um novo instalador ou cook completo.
5. Para experimentar o app no navegador sem compartilhar saves da instalação atual, use um perfil de teste separado e não importe seus saves nele. A validação da entrega usou replay local e navegador de teste.
6. **Para voltar:** feche a cópia de teste e reabra a instalação original no navegador/perfil de sempre. Não apague saves, não use `git reset --hard` na pasta original e não faça rollback sobre arquivos locais editados. Para comparar com uma entrega anterior, aplique o ZIP daquela entrega em outra cópia da mesma base.

## Conferir um replay local sem iniciar a ponte

Com o projeto já compilado e aberto a partir da cópia de teste, use o espectador de Windows ou o editor em modo jogo. O segundo aceita o projeto seguido de `-game`. Aponte `-MatchReplayFile=` para o caminho absoluto de `unreal/fixtures/nfl.matchbridge.jsonl`, `nhl.matchbridge.jsonl` ou `mlb.matchbridge.jsonl` e use `-MatchRate=2` se quiser acelerar. O replay não grava resultado. Sem Unreal, mantenha o modo 3D PlayCanvas como alternativa; não é necessário abrir o relay.

## Validação desta entrega

- Unreal 5.8: o alvo `SportAmericansEditor Win64 Development` foi verificado com sucesso e já estava atualizado.
- Replays nativos inspecionados: NFL 1280×720, NHL 960×540 e MLB 800×600.
- Edge headless de teste: a opção PlayCanvas 3D abriu em WebGL2 nas três modalidades com Unreal desativado, sem exceções observadas durante a inicialização. Não foi jogada uma partida completa no navegador.
- `npm test`: 268/268 da raiz e 60/60 do NFL, total 328/328.
- O retorno 409 após queda do espectador simulado, registrado na entrega 29, não se repetiu nesta suíte nem em cinco execuções direcionadas. O código mostra uma possível janela entre a notificação de desconexão e o encerramento do processo: a primeira libera a opção de tentar de novo, enquanto o relançamento ainda rejeita a partir de um processo sem código de saída. Hipótese, não correção confirmada. A ponte e os testes não foram alterados.
- O ZIP foi validado por inventário e por comparação da árvore de arquivos após aplicação sobre uma cópia limpa da base.
