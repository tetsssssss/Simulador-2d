#pragma once
#include "CoreMinimal.h"

namespace SANhl {
inline constexpr float Foot = 30.48f, HomeGoalX = 11.f, AwayGoalX = 189.f, CenterY = 42.5f;
inline constexpr float CreaseWidth = 4.f, CreaseDepth = 5.f;
inline constexpr float GoalieDepthMin = 2.2f, GoalieDepthMax = 3.1f, GoalieSide = 2.35f, GoalieYaw = 62.f;
}
inline FVector Rink(float X, float Y, float Z = 0) {
  return FVector((X - 100.f) * SANhl::Foot, (Y - SANhl::CenterY) * SANhl::Foot, Z);
}
