#pragma once
#include "CoreMinimal.h"

inline FVector Dia(float X, float Y, float Z = 0) {
  return FVector(Y * 30.48f, X * 30.48f, Z);
}
inline FVector BasePos(int32 Base) {
  constexpr float D = 63.64f;
  switch (Base) {
  case 1: return Dia(D, D);
  case 2: return Dia(0, 2 * D);
  case 3: return Dia(-D, D);
  default: return Dia(0, 0); // 0 is departure; 4 is arrival at home.
  }
}
