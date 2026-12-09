# Relatório de build

## Windows (2026-12-08) — substitui o que está abaixo sobre o Unreal
Windows 10, Unreal Engine 5.8, Visual Studio 2022 Build Tools (MSVC 14.44), Node 24.
`SportAmericansEditor` e o pacote Win64 Development (`BUILD_UNREAL.bat` usa o mesmo comando) compilaram; pacote ≈ 900 MB.
Corrigido: plugin `WebSockets` inexistente no `.uproject`; módulo `InputCore` faltando; relay e gravador não rodavam no Windows (comparação de caminho por `URL.pathname`); relay recusava o `Origin: http://127.0.0.1` que o Unreal envia.

## Histórico (ambiente Linux anterior)

## Ambiente observado
Linux 6.18, 4 CPUs, 16 GB RAM, **sem GPU**. Node v22.23.4, Python 3.13.18, g++ 13.3.0, clang 18.1.3, Chromium (Chrome for Testing) 153.0.8010.12 + Playwright.
**Unreal Engine: não instalado** (`UnrealEditor` ausente). Windows/MSVC/Wine: ausentes. Nenhuma versão do Unreal foi escolhida: `SportAmericans.uproject` deixa `EngineAssociation` vazio de propósito (o plano antigo cita UE 5.8 sem verificação; confirmar na instalação).

## O que foi construído e como foi verificado
| Parte | Build | Verificação |
|---|---|---|
| Contrato/ledger/sessão/adaptadores/gravador (JS) | sem build (ES modules) | testes da raiz |
| Relay + espectador mock (Node) | sem build | testes do relay + navegador |
| `MatchBridgeCore.h` (C++17 puro) | `g++ -std=c++17 -Wall -Wextra -Werror` | `unreal/tests/run_core_test.sh` |
| `MatchBridgeClient` + módulo/uproject/targets (Unreal) | **não compilado** | revisão por leitura apenas; nomes de API do Unreal não conferidos |
| `START_UNREAL.bat` | — | **não testado** (sem Windows) |

## Reproduzir
```
node --test tests/*.test.mjs && (cd nfl && node --test tests/*.test.mjs)
node tests/browser/unreal_option.mjs        # precisa do Chromium do Playwright em /opt/pw-browsers
unreal/tests/run_core_test.sh               # precisa de g++
node tools/matchbridge/make_fixtures.mjs    # regrava unreal/fixtures (diff = deriva do motor)
```
Para abrir o esqueleto: instalar Unreal 5, abrir `unreal/SportAmericans/SportAmericans.uproject`, gerar projetos do Visual Studio e compilar; esperar ajustes (esqueleto nunca foi compilado).

## Licenças e ativos
Nenhum ativo novo de estádio/uniforme/rosto/áudio foi criado. Os GLB existentes (`exports/anim/*.glb`) vêm do pipeline Blender/Meshy do projeto; **redistribuição no pacote Unreal não foi verificada**. Sem logos ou licenças de liga.
