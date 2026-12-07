# Relatório de desempenho

**Unreal: nenhuma medição.** Sem Unreal Editor, GPU ou Windows aqui — FPS, tempos de quadro, CPU/GPU/memória do espectador, tempo de carga e estabilidade de partida longa **não foram medidos** e nenhuma meta (60 FPS @ 1080p) deve ser lida como resultado.

## O que foi medido (gerente, Node 22, 4 CPUs, 3 execuções por esporte, mesma máquina de teste)
| Esporte | Gravar a partida oficial inteira | Tamanho do fluxo | Eventos |
|---|---|---|---|
| MLB | 220–299 ms | ≈ 287 KB | ≈ 841 |
| NHL | 1986–2399 ms | ≈ 793 KB | ≈ 2769 |
| NFL | 1034–1865 ms | ≈ 372 KB | ≈ 1157 |
RSS do processo de medição após as 9 gravações: ≈ 176 MB.
No navegador, a gravação roda em fatias de 20 000 ticks cedendo ao laço de eventos (`recordEngineAsync`) para a interface não travar; tempo no navegador **não foi cronometrado** (o teste de interface só confere a conclusão).
A suíte do relay (8 testes, incluindo partidas MLB completas entregues ao espectador mock) leva ≈ 17 s no total.

## Custo para o app original
A opção só carrega `core/matchbridge/ui.js` por `import()` dinâmico depois da tela montar, e nada de WebSocket é aberto até o clique (o chip faz um `GET /status` ao relay local, com timeout de 1,5 s). Impacto no tempo de inicialização do PlayCanvas **não foi medido**.
