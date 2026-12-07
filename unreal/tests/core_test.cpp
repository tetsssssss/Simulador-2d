// Teste nativo (g++) da lógica pura do espectador, alimentado com as sequências reais das fixtures (embaralhadas e repetidas).
// Entrada (stdin): primeira linha N (total de eventos); depois uma lista de seqs na ordem de chegada (com repetições/inversões).
#include <cassert>
#include <cstdio>
#include <iostream>
#include "../SportAmericans/Source/SportAmericans/Public/MatchBridgeCore.h"
using namespace MatchBridge;
static int failures = 0;
#define CHECK(c, msg) do { if (!(c)) { std::printf("FAIL %s\n", msg); ++failures; } else std::printf("ok   %s\n", msg); } while (0)
int main() {
  CHECK(VersionCompatible("2.0.0") && VersionCompatible("2.9.1") && !VersionCompatible("1.0.0") && !VersionCompatible("3.0.0") && !VersionCompatible("abc") && !VersionCompatible("2.0"), "versao: major igual compativel, outros nao");
  { Inbox I; CHECK(I.Push(1).Released.size() == 1, "seq 1 libera");
    CHECK(I.Push(1).Duplicate, "repetido descartado"); auto E = I.Push(3); CHECK(E.Gap && E.Released.empty() && I.Last() == 1, "seq 3 sem o 2 espera");
    auto F = I.Push(2); CHECK(F.Released.size() == 2 && F.Released[0] == 2 && F.Released[1] == 3 && !I.HasGap(), "buraco fecha e libera 2,3 em ordem"); }
  { Inbox I(3); I.Push(6); I.Push(7); I.Push(8); auto O = I.Push(10); CHECK(O.Overflow && I.Overflows() == 1, "fila limitada recusa o excedente"); }
  { Inbox I; I.Push(1); I.Push(6); auto R = I.RecoverTo(5); CHECK(R.size() == 1 && R[0] == 6 && I.Last() == 6 && !I.HasGap(), "snapshot cursor 5 fecha o buraco e libera o 6"); }
  long n = 0; if (!(std::cin >> n)) { std::printf("sem entrada de fixture (rode run_core_test.sh)\n"); return failures ? 1 : 0; }
  Inbox I(100000); long seq, delivered = 0, prev = 0; bool ordered = true; while (std::cin >> seq) { for (auto s : I.Push(seq).Released) { ordered &= (s == prev + 1); prev = s; ++delivered; } }
  CHECK(delivered == n && ordered && I.Last() == n && !I.HasGap(), "fixture embaralhada+repetida: cada evento entregue uma vez e em ordem");
  CHECK(I.Duplicates() > 0, "duplicatas da fixture foram detectadas");
  std::printf("%s (%ld eventos)\n", failures ? "FALHOU" : "OK", n); return failures ? 1 : 0;
}
