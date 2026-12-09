// Palco: mensagens -> cena. Placar, relógio e situação são copiados dos eventos da simulação; posições são ilustrativas.
#include "SAGame.h"
#include "SAMlbDiamond.h"
#include "SANhlRink.h"
#include "MatchBridgeClient.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/TextRenderComponent.h"
#include "Math/RotationMatrix.h"
#include "Dom/JsonObject.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "TimerManager.h"
#include "UnrealClient.h"
#include "UObject/ConstructorHelpers.h"

static FString Str(const TSharedPtr<FJsonObject>& O, const TCHAR* Key) { FString V; if (O) O->TryGetStringField(Key, V); return V; }
static double Num(const TSharedPtr<FJsonObject>& O, const TCHAR* Key, double Fallback = 0) { double V = Fallback; if (O) O->TryGetNumberField(Key, V); return V; }
static TSharedPtr<FJsonObject> Obj(const TSharedPtr<FJsonObject>& O, const TCHAR* Key) { const TSharedPtr<FJsonObject>* V = nullptr; return (O && O->TryGetObjectField(Key, V)) ? *V : nullptr; }
// The bridge uses black as its unknown-color sentinel. Validate hex before UE parsing.
static bool ReadPaletteHex(FString Hex, FLinearColor& Out, bool bPrimary) {
  Hex.RemoveFromStart(TEXT("#"));
  if (Hex.Len() != 6) return false;
  for (const TCHAR C : Hex) if (!FChar::IsHexDigit(C)) return false;
  if (bPrimary && Hex == TEXT("000000")) return false;
  Out = FLinearColor(FColor::FromHex(Hex));
  return true;
}
static float PaletteLuma(const FLinearColor& C) { return C.R * .2126f + C.G * .7152f + C.B * .0722f; }
static bool PaletteClash(const FLinearColor& A, const FLinearColor& B) {
  const float Distance = FVector(A.R-B.R, A.G-B.G, A.B-B.B).Size();
  return Distance < .35f || FMath::Abs(PaletteLuma(A)-PaletteLuma(B)) < .075f;
}
static FLinearColor AlternateShirt(const FLinearColor& Home, const FLinearColor& Away, const FLinearColor& Secondary, bool bSecondary) {
  if (!PaletteClash(Home, Away)) return Away;
  if (bSecondary && !PaletteClash(Home, Secondary)) return Secondary;
  return PaletteLuma(Home) < .42f ? FLinearColor(.90f,.90f,.88f) : FLinearColor(.025f,.035f,.05f);
}
static bool TestPalette() {
  FLinearColor C;
  const FLinearColor Dark(.03f,.05f,.09f), Light(.86f,.86f,.86f), Red(.8f,.03f,.02f);
  return !ReadPaletteHex(TEXT(""),C,true) && !ReadPaletteHex(TEXT("#000000"),C,true) &&
         !ReadPaletteHex(TEXT("#xyz123"),C,true) && ReadPaletteHex(TEXT("#ffffff"),C,false) &&
         !PaletteClash(Dark, AlternateShirt(Dark, Dark, Light, true)) &&
         !PaletteClash(Light, AlternateShirt(Light, Light, Light, true)) &&
         AlternateShirt(Light, Dark, Red, true).Equals(Dark) &&
         !PaletteClash(Dark, AlternateShirt(Dark, Dark, Dark, false));
}
static FString ClockText(double Seconds) { const int32 S = FMath::CeilToInt(Seconds); return FString::Printf(TEXT("%d:%02d"), S / 60, S % 60); }

// -- coordenadas (cm) ----------------------------------------------------------------------------------
// X = profundidade da câmera lateral é -Y, então o campo corre ao longo de X.
// The NFL engine always attacks toward +X. Keep its yardage and mirror only the spectator axis.
static float NflFieldX(float EngineX, bool bHomeAttack) { return bHomeAttack ? EngineX : 120.f - EngineX; }
enum class ESpatialState : uint8 { Missing, Invalid, Valid };
struct FSpatialValue {
  ESpatialState State = ESpatialState::Missing;
  float Value = 0.f;
  bool IsValid() const { return State == ESpatialState::Valid; }
  float Or(float Fallback) const { return IsValid() ? Value : Fallback; }
};
static FSpatialValue SpatialValue(const TSharedPtr<FJsonObject>& P, const TCHAR* Key, double Min, double Max) {
  if (!P->HasField(Key)) return {};
  double N = 0.0;
  if (!P->HasTypedField<EJson::Number>(Key) || !P->TryGetNumberField(Key, N) || !FMath::IsFinite(N) || N < Min || N > Max)
    return {ESpatialState::Invalid, 0.f};
  return {ESpatialState::Valid, static_cast<float>(N)};
}
static ESpatialState SpatialPair(FSpatialValue A, FSpatialValue B) {
  if (A.State == ESpatialState::Invalid || B.State == ESpatialState::Invalid) return ESpatialState::Invalid;
  return A.IsValid() && B.IsValid() ? ESpatialState::Valid : ESpatialState::Missing;
}
static const TCHAR* SpatialType(ESpatialState State) {
  return State == ESpatialState::Valid ? TEXT("valid") : State == ESpatialState::Invalid ? TEXT("invalid") : TEXT("missing");
}
static void TraceSpatial(const TCHAR* Kind, ESpatialState Main, ESpatialState Auxiliary, const FVector& Where, float Arc, bool bLabelled) {
  static const bool bTrace = FParse::Param(FCommandLine::Get(), TEXT("SATestSpatial"));
  if (bTrace) UE_LOG(LogTemp, Display, TEXT("SA_SPATIAL kind=%s state=%s auxiliary=%s x=%.2f y=%.2f z=%.2f arc=%.2f labelled=%d"),
                     Kind, SpatialType(Main), SpatialType(Auxiliary), Where.X, Where.Y, Where.Z, Arc, bLabelled);
}
static bool TraceMlbCamera() {
  static const bool bTrace = FParse::Param(FCommandLine::Get(), TEXT("SATestMlbCamera"));
  return bTrace;
}
static bool TraceNhlCamera() {
  static const bool bTrace = FParse::Param(FCommandLine::Get(), TEXT("SATestNhlCamera"));
  return bTrace;
}
static bool TraceNflCamera() {
  static const bool bTrace = FParse::Param(FCommandLine::Get(), TEXT("SATestNflCamera"));
  return bTrace;
}
static bool TraceNflDirection() { return FParse::Param(FCommandLine::Get(), TEXT("SATestNflDirection")); }
static FVector Yd(float X, float Y, float Z = 0) { return FVector((X - 60.f) * 91.44f, (Y - 26.665f) * 91.44f, Z); }   // NFL: x 0..120, y 0..53,33

ASAStage::ASAStage() {
  PrimaryActorTick.bCanEverTick = true;
  static ConstructorHelpers::FObjectFinder<UStaticMesh> CubeMesh(TEXT("/Engine/BasicShapes/Cube.Cube"));
  static ConstructorHelpers::FObjectFinder<UStaticMesh> CylMesh(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
  static ConstructorHelpers::FObjectFinder<UStaticMesh> SphereMesh(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
  static ConstructorHelpers::FObjectFinder<UMaterialInterface> Basic(TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
  Cube = CubeMesh.Object; Cylinder = CylMesh.Object; Sphere = SphereMesh.Object; Material = Basic.Object;
  RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));

  USkyAtmosphereComponent* Atmosphere = CreateDefaultSubobject<USkyAtmosphereComponent>(TEXT("Atmosphere"));
  Atmosphere->SetupAttachment(RootComponent);
  UDirectionalLightComponent* Sun = CreateDefaultSubobject<UDirectionalLightComponent>(TEXT("Sun"));
  Sun->SetupAttachment(RootComponent);
  Sun->SetMobility(EComponentMobility::Movable);
  Sun->SetRelativeRotation(FRotator(-52, 55, 0));
  Sun->Intensity = 4.f;
  Sun->bAtmosphereSunLight = true;
  USkyLightComponent* Sky = CreateDefaultSubobject<USkyLightComponent>(TEXT("Sky"));
  Sky->SetupAttachment(RootComponent);
  Sky->SetMobility(EComponentMobility::Movable);
  Sky->bRealTimeCapture = true;
}

void ASAStage::BeginPlay() {
  Super::BeginPlay();
  Camera = GetWorld()->SpawnActor<ACameraActor>(FVector(0, -4000, 2500), FRotator(-30, 90, 0));
  UCameraComponent* Lens = Camera->GetCameraComponent();
  Lens->bConstrainAspectRatio = false;
  Lens->PostProcessSettings.bOverride_AutoExposureMethod = true;
  Lens->PostProcessSettings.AutoExposureMethod = AEM_Manual;
  Lens->PostProcessSettings.bOverride_AutoExposureBias = true;
  Lens->PostProcessSettings.AutoExposureBias = 0.f;
  Lens->PostProcessSettings.bOverride_AutoExposureApplyPhysicalCameraExposure = true;
  Lens->PostProcessSettings.AutoExposureApplyPhysicalCameraExposure = false;

  Bridge = NewObject<UMatchBridgeClient>(this);
  Bridge->OnMessage = [this](const FString& Type, const TSharedPtr<FJsonObject>& Msg) { OnBridge(Type, Msg); };
  Bridge->OnError = [this](const FString& Message) { ErrorText = Message; UE_LOG(LogTemp, Warning, TEXT("MatchBridge: %s"), *Message); };
  float StartRate = 1.f;
  if (FParse::Value(FCommandLine::Get(), TEXT("-MatchRate="), StartRate)) Rate = FMath::Clamp(StartRate, 0.25f, 16.f);
  Bridge->Start();
  if (Bridge->IsReplayFile()) Bridge->SetRate(Rate);
  bTracePacing = Bridge->IsReplayFile() && FParse::Param(FCommandLine::Get(), TEXT("SATestPacing"));

  // Só para teste: -SAShot=<segundos> salva uma captura e fecha.
  FParse::Value(FCommandLine::Get(), TEXT("-SAShot="), ShotTimer);
  bFrameProbe = ShotTimer >= 11.f && FParse::Param(FCommandLine::Get(), TEXT("SAFrameProbe"));
  if (bFrameProbe) ProbeFramesMs.Reserve(4096);
  bTraceNhlPuck = FParse::Param(FCommandLine::Get(), TEXT("SATestNhlPuck"));
  bTraceNhlCrease = FParse::Param(FCommandLine::Get(), TEXT("SATestNhlCrease"));
  bTraceMlbScore = FParse::Param(FCommandLine::Get(), TEXT("SATestMlbScore"));
  bTestMlbPitch = FParse::Param(FCommandLine::Get(), TEXT("SATestMlbAnim"));
  if (ShotTimer > 0.f) {
    FParse::Value(FCommandLine::Get(), TEXT("-SATestPitchShot="), PitchShotIndex);
    FParse::Value(FCommandLine::Get(), TEXT("-SATestContactShot="), ContactShotIndex);
  }
  int32 ShotCamera = 0;
  if (ShotTimer > 0.f && FParse::Value(FCommandLine::Get(), TEXT("-SAShotCamera="), ShotCamera)) {
    CameraMode = FMath::Clamp(ShotCamera, 0, 2);
  }
}

void ASAStage::EndPlay(const EEndPlayReason::Type Reason) {
  if (Bridge) Bridge->Close();
  ClearMlbScorers();
  Super::EndPlay(Reason);
}

void ASAStage::OnBridge(const FString& Type, const TSharedPtr<FJsonObject>& Msg) {
  if (Type == TEXT("MatchInit")) {
    Setup(Msg);
    if (!Bridge->IsReplayFile() && Rate != 1.f) Bridge->SetRate(Rate);
  } else if (Type == TEXT("SportEvent")) Queue.Add(Msg);
  else if (Type == TEXT("StateSnapshot")) {
    if (Str(Msg, TEXT("reason")) != TEXT("recovery")) return;
    Queue.Reset();
    QueueRead = 0;
    SpatialCaption.Reset();
    ClearMlbScorers();
    if (Sport == TEXT("nhl")) { ResetNhlPuckFlow(); Carrier = nullptr; }
    if (const auto Score = Obj(Msg, TEXT("score"))) { HomeScore = static_cast<int32>(Num(Score, TEXT("home"))); AwayScore = static_cast<int32>(Num(Score, TEXT("away"))); }
    Ticker.Add(TEXT("Retomado a partir do último checkpoint"));
  } else if (Type == TEXT("MatchComplete")) Complete = Msg;
}

// -- montagem -------------------------------------------------------------------------------------------
UStaticMeshComponent* ASAStage::Shape(UStaticMesh* Mesh, const FVector& Location, const FVector& Scale, const FLinearColor& Color, const FRotator& Rotation) {
  UStaticMeshComponent* C = NewObject<UStaticMeshComponent>(this);
  C->SetStaticMesh(Mesh);
  C->SetMobility(EComponentMobility::Movable);
  C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
  C->SetupAttachment(RootComponent);
  C->SetRelativeLocationAndRotation(Location, Rotation);
  C->SetRelativeScale3D(Scale);
  C->RegisterComponent();
  C->SetMaterial(0, Material);
  if (UMaterialInstanceDynamic* M = C->CreateAndSetMaterialInstanceDynamic(0)) M->SetVectorParameterValue(TEXT("Color"), Color);
  return C;
}

void ASAStage::Line(const FVector& A, const FVector& B, float Width, const FLinearColor& Color) {
  const FVector D = B - A;
  Shape(Cube, (A + B) * 0.5f + FVector(0, 0, 3), FVector(D.Size() / 100.f, Width / 100.f, 0.02f), Color, D.Rotation());
}

void ASAStage::BuildNflExterior() {
  if (FParse::Param(FCommandLine::Get(), TEXT("SALegacyNflExterior"))) return;
  // Isolate distant scenery from field lighting, bounds and all other sports.
  auto Scenery = [&](UStaticMeshComponent* C) {
    C->SetCastShadow(false);
    C->SetAffectDynamicIndirectLighting(false);
    C->SetVisibleInRayTracing(false);
    C->bVisibleInReflectionCaptures = false;
    C->bVisibleInRealTimeSkyCaptures = false;
    C->MarkRenderStateDirty();
    return C;
  };
  bool bSky = false;
  if (UMaterialInterface* Horizon = LoadObject<UMaterialInterface>(nullptr,
        TEXT("/Game/Scenery/NFL/Exterior/M_SA_NFL_Horizon.M_SA_NFL_Horizon"))) {
    if (Sphere) {
      auto* Dome = NewObject<UStaticMeshComponent>(this);
      Dome->SetStaticMesh(Sphere);
      Dome->SetupAttachment(RootComponent);
      Dome->SetRelativeScale3D(FVector(2400.f)); // 1.2 km radius; all spectator cameras stay inside
      Dome->SetCollisionEnabled(ECollisionEnabled::NoCollision);
      Dome->SetMaterial(0, Horizon);
      Scenery(Dome);
      Dome->RegisterComponent();
      bSky = true;
    }
  }
  int32 Clear = 0, Rejected = 0;
  auto Exterior = [&](UStaticMesh* Mesh, const FVector& Point, const FVector& Size, const FLinearColor& Color) {
    // 120 x 53.33 yards, padded on both sides. A slab under the platform is safe.
    const FVector Half = Size * 50.f;
    const bool bOutside = FMath::Abs(Point.X) - Half.X > 5650.f || FMath::Abs(Point.Y) - Half.Y > 2630.f;
    if (!bOutside && Point.Z + Half.Z > -6.f) { ++Rejected; return; }
    Scenery(Shape(Mesh, Point, Size, Color));
    ++Clear;
  };
  const FLinearColor Park(.050f, .092f, .063f), Path(.13f, .15f, .15f), Asphalt(.055f, .072f, .083f);
  const FLinearColor Glass(.16f, .204f, .223f), Stone(.23f, .27f, .28f), Leaf(.045f, .106f, .074f);
  Exterior(Cube, FVector(0, 0, -26), FVector(216, 112, .32f), Park);
  for (float Side : {-1.f, 1.f}) {
    Exterior(Cube, FVector(0, Side * 7060, -32), FVector(222, 31, .35f), Park * .76f);
    Exterior(Cube, FVector(0, Side * 4370, -12), FVector(188, 8.8f, .18f), Path);
    Exterior(Cube, FVector(0, Side * 5060, -15), FVector(206, 4.8f, .15f), Asphalt);
    Exterior(Cube, FVector(Side * 8580, 0, -13), FVector(11, 82, .19f), Path);
    for (int32 I = 0; I < 8; ++I) {
      const float X = -9450.f + static_cast<float>(I) * 2700.f;
      const float H = 2.9f + static_cast<float>((I * 7 + (Side > 0 ? 2 : 0)) % 5) * .72f;
      const float Y = Side * (7320.f + static_cast<float>(I % 3) * 330.f);
      Exterior(Cube, FVector(X, Y, H * 50), FVector(15.8f, 8.4f, H), I % 2 ? Glass : Stone);
      Exterior(Cube, FVector(X, Y, H * 100 + 24), FVector(16.2f, 8.8f, .5f), I % 2 ? Stone : Glass);
      const float PlantX = X + 575.f, PlantY = Side * (5430.f + (I % 2) * 130.f);
      Exterior(Cylinder, FVector(PlantX, PlantY, 64), FVector(.17f, .17f, 1.4f), Glass);
      Exterior(Sphere, FVector(PlantX, PlantY, 210), FVector(3.2f, 3.05f, 3.4f), Leaf * (I % 2 ? .86f : 1.13f));
    }
  }
  if (FParse::Param(FCommandLine::Get(), TEXT("SATestNflExterior")))
    UE_LOG(LogTemp, Display, TEXT("SA_NFL_EXTERIOR sky=%d outside=%d rejected=%d"), bSky, Clear, Rejected);
}

void ASAStage::BuildNhlShell(bool bImported) {
  if (FParse::Param(FCommandLine::Get(), TEXT("SALegacyNhlShell"))) return;
  const FLinearColor Wall(.13f,.18f,.22f), Upper(.19f,.24f,.27f), Frame(.075f,.115f,.145f);
  const FLinearColor Rail(.24f,.35f,.39f), Floor(.20f,.23f,.24f), Door(.035f,.061f,.075f), Header(.63f,.35f,.085f);
  int32 Pieces = 0, Openings = 0, Rejected = 0;
  auto Piece = [&](const FVector& Point, const FVector& Half, const FLinearColor& Color) {
    // Reserve the entire boards, glass, benches and goal envelope; no roof over the camera.
    if (FMath::Abs(Point.X) - Half.X <= 3320.f && FMath::Abs(Point.Y) - Half.Y <= 1575.f) { ++Rejected; return; }
    auto* C = Shape(Cube, Point, Half / 50.f, Color);
    C->SetCastShadow(false);
    C->SetAffectDynamicIndirectLighting(false);
    C->SetVisibleInRayTracing(false);
    C->SetCanEverAffectNavigation(false);
    C->SetLightingChannels(true, true, false);
    C->bVisibleInReflectionCaptures = false;
    C->bVisibleInRealTimeSkyCaptures = false;
    C->MarkRenderStateDirty();
    ++Pieces;
  };
  auto Run = [&](bool bSide, float N, float U0, float U1, float Back, float Deck, const TArray<float>& Portals) {
    // Local U runs along the wall; N runs away from the rink.
    const float Sign = N > 0.f ? 1.f : -1.f;
    auto Box = [&](float U, float Normal, float Z, float HalfU, float HalfN, float HalfZ, const FLinearColor& Color) {
      if (bSide) Piece(FVector(U, Normal, Z), FVector(HalfU, HalfN, HalfZ), Color);
      else Piece(FVector(Normal, U, Z), FVector(HalfN, HalfU, HalfZ), Color);
    };
    const float Center = (U0+U1)*.5f, Length = (U1-U0)*.5f;
    const float Top = 2480.f, PortalHead = Deck + 260.f, PortalHalf = 150.f;
    Box(Center, (N+Back)*.5f, Deck-18.f, Length, FMath::Abs(Back-N)*.5f + 100.f, 18.f, Floor);
    Box(Center, N, Deck*.5f, Length, 24.f, Deck*.5f, Frame);
    Box(Center, N, (Top+PortalHead)*.5f, Length, 22.f, (Top-PortalHead)*.5f, Wall);
    Box(Center, N-Sign*14.f, PortalHead+61.f, Length, 15.f, 32.f, Rail);
    Box(Center, N-Sign*20.f, Top-47.f, Length, 23.f, 42.f, Upper);
    Box(Center, Back+Sign*75.f, Deck+120.f, Length, 18.f, 140.f, Door);
    float Begin = U0;
    for (float U : Portals) {
      if (U-PortalHalf <= Begin || U+PortalHalf >= U1) { ++Rejected; continue; }
      const float End = U-PortalHalf;
      Box((Begin+End)*.5f, N, Deck+130.f, (End-Begin)*.5f, 24.f, 130.f, Wall);
      // Real scene openings, not black panels: setback wall, recessed floor, ceiling and jambs.
      for (float Side : {-1.f,1.f})
        Box(U+Side*(PortalHalf+11.f), (N+Back)*.5f, Deck+130.f, 11.f, FMath::Abs(Back-N)*.5f, 130.f, Frame);
      Box(U, (N+Back)*.5f, PortalHead-13.f, PortalHalf, FMath::Abs(Back-N)*.5f, 13.f, Frame);
      Box(U, N-Sign*24.f, PortalHead+15.f, PortalHalf*.73f, 8.f, 13.f, Header);
      Box(U, Back-Sign*40.f, Deck+206.f, PortalHalf*.72f, 8.f, 7.f, Rail);
      Begin = U+PortalHalf;
      ++Openings;
    }
    Box((Begin+U1)*.5f, N, Deck+130.f, (U1-Begin)*.5f, 24.f, 130.f, Wall);
    for (float U : { U0+62.f, U1-62.f })
      Box(U, N-Sign*32.f, (Deck+Top)*.5f, 35.f, 25.f, (Top-Deck)*.5f, Frame);
  };
  // A separate channel gives the wall depth without lighting the rink or its athletes.
  for (float Yaw : {0.f, 90.f, 180.f}) {
    auto* Fill = NewObject<UDirectionalLightComponent>(this);
    Fill->SetupAttachment(RootComponent);
    Fill->SetMobility(EComponentMobility::Movable);
    Fill->SetRelativeRotation(FRotator(-22.f, Yaw, 0.f));
    Fill->SetIntensity(1.55f);
    Fill->SetLightColor(FLinearColor(.93f, .97f, 1.f));
    Fill->SetLightingChannels(false, true, false);
    Fill->SetCastShadows(false);
    Fill->SetIndirectLightingIntensity(0.f);
    Fill->SetVolumetricScatteringIntensity(0.f);
    Fill->SetForwardShadingPriority(-1);
    Fill->bAtmosphereSunLight = false;
    Fill->RegisterComponent();
  }
  // The near-side remains open behind the broadcast cameras; close the far wall and both goal ends.
  Run(true, bImported ? 2710.f : 3220.f, -4860.f, 4860.f, bImported ? 3090.f : 3610.f,
      bImported ? 335.f : 885.f, {-1510.f, 1510.f});
  for (float Sign : {-1.f,1.f})
    Run(false, Sign*4675.f, -2480.f, bImported ? 2720.f : 3225.f, Sign*5080.f, bImported ? 335.f : 160.f, {-750.f, 950.f});
  if (FParse::Param(FCommandLine::Get(), TEXT("SATestNhlShell")))
    UE_LOG(LogTemp, Display, TEXT("SA_NHL_SHELL stands=%s pieces=%d portals=%d rejected=%d"),
           bImported ? TEXT("imported") : TEXT("procedural"), Pieces, Openings, Rejected);
}

void ASAStage::BuildMlbBackdrop() {
  if (FParse::Param(FCommandLine::Get(), TEXT("SALegacyMlbBackdrop"))) return;
  constexpr float Feet = 30.48f, StandClearance = 472.f * Feet;
  const FLinearColor Ground(.046f,.092f,.067f), Walk(.28f,.255f,.205f), Brick(.20f,.119f,.081f);
  const FLinearColor Coping(.35f,.316f,.25f), Inner(.07f,.12f,.105f), Leaf(.067f,.139f,.075f);
  int32 Grounds = 0, BeyondStand = 0, Rejected = 0;
  auto Decor = [&](UStaticMesh* Mesh, const FVector& Point, const FVector& Size, const FRotator& R, const FLinearColor& Tone) {
    const FVector Half = Size * 50.f;
    const FVector Flat(Point.X, Point.Y, 0);
    const FVector Unit = Flat.GetSafeNormal();
    const FVector Width = R.RotateVector(FVector::ForwardVector), Depth = R.RotateVector(FVector::RightVector);
    const double Nearest = Flat.Size() - FMath::Abs(FVector::DotProduct(Unit, Width))*Half.X
                                       - FMath::Abs(FVector::DotProduct(Unit, Depth))*Half.Y;
    const bool bUnder = Point.Z + Half.Z < -25.f;
    if (!bUnder && Nearest < StandClearance) { ++Rejected; return; }
    auto* C = Shape(Mesh, Point, Size, Tone, R);
    C->SetCastShadow(false);
    C->SetAffectDynamicIndirectLighting(false);
    C->SetCanEverAffectNavigation(false);
    C->SetVisibleInRayTracing(false);
    C->bVisibleInReflectionCaptures = false;
    C->bVisibleInRealTimeSkyCaptures = false;
    C->MarkRenderStateDirty();
    bUnder ? ++Grounds : ++BeyondStand;
  };
  Decor(Cube, Dia(0,180,-75), FVector(280, 400, .55f), FRotator::ZeroRotator, Ground);
  // A low concourse follows the far seating arc, with a second layer of garden and screens.
  auto Ring = [&](UStaticMesh* Mesh, float Deg, float RadiusFeet, float Z, const FVector& Size, const FLinearColor& Tone) {
    const float R = FMath::DegreesToRadians(Deg), D = RadiusFeet * Feet;
    Decor(Mesh, FVector(D*FMath::Cos(R), D*FMath::Sin(R), Z), Size, FRotator(0, 90.f + Deg, 0), Tone);
  };
  for (int32 Deg = -36; Deg <= 36; Deg += 6) {
    const float D = static_cast<float>(Deg);
    Ring(Cube,D,485.f,-10.f,FVector(15.6f,6.4f,.19f),Walk);
    Ring(Cube,D,497.f,44.f,FVector(16.f,.42f,1.32f),Brick);
    Ring(Cube,D,497.f,113.f,FVector(16.f,.63f,.18f),Coping);
  }
  for (float A : {-34.f,-25.f,-16.f,-7.f,7.f,16.f,25.f,34.f}) {
    Ring(Cube,A,515.f,4.f,FVector(5.8f,4.8f,.35f),Inner);
    Ring(Cylinder,A,515.f,106.f,FVector(.24f,.24f,2.45f),Brick);
    Ring(Sphere,A,515.f,315.f,FVector(4.7f,3.95f,3.6f),Leaf * (FMath::Abs(A) > 20.f ? .90f : 1.18f));
  }
  // Twin ballpark pavilions off center leave the center-field flight lane open.
  for (float A : {-39.f,39.f}) {
    Ring(Cube,A,525.f,12.f,FVector(12.0f,8.2f,.33f),Walk);
    Ring(Cube,A,535.f,162.f,FVector(10.2f,.65f,3.15f),Brick);
    Ring(Cube,A-3.f,525.f,165.f,FVector(.62f,6.8f,3.12f),Inner);
    Ring(Cube,A+3.f,525.f,165.f,FVector(.62f,6.8f,3.12f),Inner);
    Ring(Cube,A,527.f,328.f,FVector(12.4f,8.5f,.44f),Coping);
  }
  if (FParse::Param(FCommandLine::Get(), TEXT("SATestMlbBackdrop")))
    UE_LOG(LogTemp, Display, TEXT("SA_MLB_BACKDROP ground=%d behind=%d rejected=%d"), Grounds, BeyondStand, Rejected);
}

void ASAStage::BuildField() {
  const FLinearColor White(0.7f, 0.7f, 0.7f), Grass(0.03f, 0.16f, 0.035f), Dirt(0.22f, 0.11f, 0.045f), Red(0.5f, 0.02f, 0.02f), Blue(0.02f, 0.06f, 0.45f), Concrete(0.09f, 0.095f, 0.11f);
  if (Sport == TEXT("nfl")) {
    BuildNflExterior();
    Shape(Cube, FVector(0, 0, -30), FVector(150, 80, 0.5f), Concrete);
    // Alternate mowing direction in the ten regulation-length bands between goal lines.
    // The original turf stays as a continuous base; the overlay sits below the field markings.
    Shape(Cube, FVector(0, 0, -2), FVector(120 * 0.9144f, 53.33f * 0.9144f, 0.04f), Grass);
    const FLinearColor TurfBand(0.039f, 0.198f, 0.048f);
    for (int32 Start = 10; Start < 110; Start += 20) {
      Shape(Cube, Yd(Start + 5, 26.665f, 0.5f), FVector(10 * 0.9144f, 53.33f * 0.9144f, 0.01f), TurfBand);
    }
    Shape(Cube, Yd(5, 26.665f, 1), FVector(10 * 0.9144f, 53.33f * 0.9144f, 0.02f), HomeColor);
    Shape(Cube, Yd(115, 26.665f, 1), FVector(10 * 0.9144f, 53.33f * 0.9144f, 0.02f), AwayColor);
    // Plain matchup identifiers, deliberately not stylized club marks.
    auto EndZoneLabel = [&](float X, const FString& Abbreviation, const FLinearColor& Turf) {
      FString Label;
      for (TCHAR Char : Abbreviation.ToUpper()) {
        if ((Char >= TEXT('A') && Char <= TEXT('Z')) || (Char >= TEXT('0') && Char <= TEXT('9'))) Label.AppendChar(Char);
        if (Label.Len() == 4) break;
      }
      if (Label.IsEmpty()) return;
      UTextRenderComponent* Text = NewObject<UTextRenderComponent>(this);
      Text->SetupAttachment(RootComponent);
      Text->SetRelativeLocation(Yd(X, 26.665f, 5.f));
      Text->SetRelativeRotation(FRotationMatrix::MakeFromXZ(FVector::UpVector, FVector::RightVector).Rotator());
      Text->SetHorizontalAlignment(EHTA_Center);
      Text->SetVerticalAlignment(EVRTA_TextCenter);
      Text->SetWorldSize(Label.Len() > 3 ? 225.f : 290.f);
      Text->SetTextRenderColor(Turf.GetLuminance() > 0.38f ? FColor(18, 22, 28) : FColor(244, 246, 249));
      Text->SetText(FText::FromString(Label));
      Text->SetCastShadow(false);
      Text->RegisterComponent();
    };
    EndZoneLabel(5.f, HomeAbbr, HomeColor);
    EndZoneLabel(115.f, AwayAbbr, AwayColor);
    for (int32 X = 10; X <= 110; X += 5) Line(Yd(X, 0), Yd(X, 53.33f), (X == 10 || X == 110 || X == 60) ? 22 : 10, White);
    // NFL inbounds marks: 4 in wide, 2 ft long, inner edge 70 ft 9 in from the sideline.
    // Full-width 5-yard lines already represent those stations; skip them to avoid overlapping paint.
    constexpr float MarkWidthCm = 4.f * 2.54f;
    constexpr float MarkLengthCm = 2.f * 30.48f;
    constexpr float NearMarkCenterYd = (70.75f - 1.f) / 3.f;
    constexpr float FarMarkCenterYd = 53.33f - NearMarkCenterYd;
    UInstancedStaticMeshComponent* HashMarks = NewObject<UInstancedStaticMeshComponent>(this);
    HashMarks->SetStaticMesh(Cube);
    HashMarks->SetMobility(EComponentMobility::Movable);
    HashMarks->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    HashMarks->SetCanEverAffectNavigation(false);
    HashMarks->SetCastShadow(false);
    HashMarks->SetupAttachment(RootComponent);
    HashMarks->SetMaterial(0, Material);
    if (UMaterialInstanceDynamic* Paint = HashMarks->CreateAndSetMaterialInstanceDynamic(0)) Paint->SetVectorParameterValue(TEXT("Color"), White);
    TArray<FTransform> MarkTransforms;
    MarkTransforms.Reserve(160);
    for (int32 X = 11; X < 110; ++X) {
      if (X % 5 == 0) continue;
      for (const float Y : {NearMarkCenterYd, FarMarkCenterYd})
        MarkTransforms.Emplace(FQuat::Identity, Yd(X, Y, 3.f), FVector(MarkWidthCm / 100.f, MarkLengthCm / 100.f, 0.02f));
    }
    HashMarks->AddInstances(MarkTransforms, false, false, false);
    HashMarks->RegisterComponent();
    Line(Yd(0, 0), Yd(120, 0), 20, White);
    Line(Yd(0, 53.33f), Yd(120, 53.33f), 20, White);
    // Low, symmetric sideline scenery. Inner edge (2570 cm) stays beyond the playable sideline (~2438 cm).
    // Outer edge (2930 cm) is in front of the existing first stand row (2965 cm).
    constexpr float BoxHalfLength = 2350.f;
    constexpr float BoxInside = 2570.f;
    constexpr float BoxOutside = 2930.f;
    const FLinearColor TeamPad(0.065f, 0.078f, 0.091f), Frame(0.065f, 0.085f, 0.108f), BoxLine(0.34f, 0.38f, 0.42f);
    for (const float Side : {-1.f, 1.f}) {
      Shape(Cube, FVector(0, Side * (BoxInside + BoxOutside) * 0.5f, -2),
            FVector(BoxHalfLength * 0.02f, (BoxOutside - BoxInside) * 0.01f, 0.05f), TeamPad);
      for (const float Y : {BoxInside, BoxOutside})
        Line(FVector(-BoxHalfLength, Side * Y, 0), FVector(BoxHalfLength, Side * Y, 0), 10.f, BoxLine);
      for (const float X : {-BoxHalfLength, BoxHalfLength})
        Line(FVector(X, Side * BoxInside, 0), FVector(X, Side * BoxOutside, 0), 10.f, BoxLine);
      for (const float X : {-900.f, 900.f}) {
        Shape(Cube, FVector(X, Side * 2847.f, 47.f), FVector(6.8f, 0.55f, 0.1f), BoxLine);
        Shape(Cube, FVector(X, Side * 2872.f, 74.f), FVector(6.8f, 0.1f, 0.40f), BoxLine);
        for (const float End : {-280.f, 280.f})
          Shape(Cube, FVector(X + End, Side * 2847.f, 23.f), FVector(0.12f, 0.5f, 0.46f), Frame);
      }
    }
    const FLinearColor Yellow(0.8f, 0.6f, 0.02f);
    for (int32 End : {0, 120}) {
      Line(Yd(End, 23, 300), Yd(End, 30.3f, 300), 20, Yellow);
      for (float Y : {23.f, 30.3f}) Shape(Cylinder, Yd(End, Y, 600), FVector(0.2f, 0.2f, 6), Yellow);
      Shape(Cylinder, Yd(End, 26.665f, 150), FVector(0.25f, 0.25f, 3), Yellow);
    }
  } else if (Sport == TEXT("nhl")) {
    Shape(Cube, FVector(0, 0, -30), FVector(100, 60, 0.5f), Concrete);
    Shape(Cube, FVector(0, 0, -2), FVector(200 * 0.3048f, 85 * 0.3048f, 0.04f), FLinearColor(0.55f, 0.63f, 0.7f));
    // Frosted ice with a subtle neutral-zone tint; all axes stay in the existing rink space.
    auto IceZone = [&](float Start, float End, const FLinearColor& Color) {
      Shape(Cube, Rink((Start + End) * 0.5f, 42.5f, 0.5f),
            FVector((End - Start) * 0.3048f, 85.f * 0.3048f, 0.01f), Color);
    };
    const FLinearColor EndIce(0.75f, 0.82f, 0.87f), NeutralIce(0.67f, 0.77f, 0.85f);
    IceZone(0.f, 75.f, EndIce);
    IceZone(75.f, 125.f, NeutralIce);
    IceZone(125.f, 200.f, EndIce);
    Line(Rink(100, 0), Rink(100, 85), 30, Red);
    Line(Rink(75, 0), Rink(75, 85), 30, Blue);
    Line(Rink(125, 0), Rink(125, 85), 30, Blue);
    Line(Rink(11, 0), Rink(11, 85), 8, Red);
    Line(Rink(189, 0), Rink(189, 85), 8, Red);
    auto Circle = [&](float X, float Y, const FLinearColor& Color) {
      for (int32 I = 0; I < 32; ++I) {
        const float A = I * UE_TWO_PI / 32, B = (I + 1) * UE_TWO_PI / 32;
        Line(Rink(X + 15 * FMath::Cos(A), Y + 15 * FMath::Sin(A)), Rink(X + 15 * FMath::Cos(B), Y + 15 * FMath::Sin(B)), 8, Color);
      }
    };
    // Faceoff dots are presentation-only; they do not change restart positions.
    auto FaceoffDot = [&](float X, float Y, float DiameterCm, const FLinearColor& Color) {
      auto* Mark = Shape(Cylinder, Rink(X, Y, 5.f),
                         FVector(DiameterCm * 0.01f, DiameterCm * 0.01f, 0.01f), Color);
      Mark->SetCastShadow(false);
    };
    Circle(100, 42.5f, Blue);
    FaceoffDot(100.f, 42.5f, 58.f, Blue);
    for (float X : {31.f, 169.f}) for (float Y : {20.5f, 64.5f}) {
      Circle(X, Y, Red);
      FaceoffDot(X, Y, 58.f, Red);
    }
    for (float X : {70.f, 130.f}) for (float Y : {20.5f, 64.5f}) FaceoffDot(X, Y, 58.f, Red);
    UE_LOG(LogTemp, Display, TEXT("SA_NHL_ICE zones=3 faceoffDots=9"));
    // The display barrier is just outside the existing simulation rectangle. It does not collide.
    constexpr float Radius = 12.f;
    const FLinearColor Apron(0.56f, 0.64f, 0.72f), BoardFace(0.78f, 0.81f, 0.83f),
                       Kick(0.76f, 0.49f, 0.08f), Rail(0.12f, 0.23f, 0.36f);
    Shape(Cube, Rink(100.f, 42.5f, -2.f), FVector(184.f * 0.3048f, 93.f * 0.3048f, 0.02f), Apron);
    Shape(Cube, Rink(100.f, 42.5f, -2.5f), FVector(208.f * 0.3048f, 69.f * 0.3048f, 0.02f), Apron);
    const FVector2D Corners[] = {{192, 77}, {8, 77}, {8, 8}, {192, 8}};
    TArray<FVector2D> Boundary;
    for (int32 Corner = 0; Corner < 4; ++Corner) {
      const FVector2D Center = Corners[Corner];
      Shape(Cylinder, Rink(Center.X, Center.Y, -3.f),
            FVector(2.f * Radius * 0.3048f, 2.f * Radius * 0.3048f, 0.02f), Apron);
      for (int32 Arc = 0; Arc <= 6; ++Arc) {
        const float Radians = FMath::DegreesToRadians(Corner * 90.f + Arc * 15.f);
        Boundary.Add(Center + Radius * FVector2D(FMath::Cos(Radians), FMath::Sin(Radians)));
      }
    }
    UMaterialInterface* GlassMaterial = LoadObject<UMaterialInterface>(nullptr,
        TEXT("/Game/Scenery/NHL/M_NHL_RinkGlass.M_NHL_RinkGlass"), nullptr, LOAD_NoWarn);
    int32 PanelCount = 0, GlassCount = 0;
    for (int32 Pair = 0; Pair < Boundary.Num(); ++Pair) {
      const FVector2D A = Boundary[Pair], B = Boundary[(Pair + 1) % Boundary.Num()];
      const int32 Subdivisions = FMath::Max(1, FMath::CeilToInt((B - A).Size() / 16.f));
      for (int32 I = 0; I < Subdivisions; ++I) {
        const FVector2D Start = FMath::Lerp(A, B, float(I) / Subdivisions);
        const FVector2D End = FMath::Lerp(A, B, float(I + 1) / Subdivisions);
        const FVector2D Mid = (Start + End) * 0.5f;
        const FVector Direction = Rink(End.X, End.Y) - Rink(Start.X, Start.Y);
        const bool bCameraSide = Mid.Y < 8.f;
        const float Height = bCameraSide ? 44.f : 91.f;
        const auto Panel = [&](float Z, float Thickness, float Tall, const FLinearColor& Tint) {
          return Shape(Cube, Rink(Mid.X, Mid.Y, Z),
                       FVector((Direction.Size() + 1.4f) / 100.f, Thickness / 100.f, Tall / 100.f), Tint, Direction.Rotation());
        };
        Panel(Height * 0.5f, 12.f, Height, BoardFace);
        Panel(5.f, 14.f, 10.f, Kick);
        Panel(Height + 3.f, 16.f, 6.f, Rail);
        if (!bCameraSide) {
          const float GlassHeight = (Mid.X < 11.f || Mid.X > 189.f) ? 135.f : 110.f;
          if (GlassMaterial) {
            UStaticMeshComponent* Glass = Panel(Height + 6.f + GlassHeight * 0.5f, 1.6f, GlassHeight, FLinearColor::White);
            Glass->SetMaterial(0, GlassMaterial);
            Glass->SetCastShadow(false);
            ++GlassCount;
          }
          auto* Post = Shape(Cube, Rink(Start.X, Start.Y, Height + 6.f + GlassHeight * 0.5f),
                             FVector(0.04f, 0.04f, GlassHeight / 100.f), FLinearColor(0.28f, 0.40f, 0.48f));
          Post->SetCastShadow(false);
        }
        ++PanelCount;
      }
    }
    UE_LOG(LogTemp, Display, TEXT("SA_NHL_BOARDS panels=%d glass=%d"), PanelCount, GlassCount);
    // The same visual geometry is reflected about center ice. No collision or simulation inputs.
    const auto NewGoalInstances = [&](const FLinearColor& Tint) {
      auto* Mesh = NewObject<UInstancedStaticMeshComponent>(this);
      Mesh->SetStaticMesh(Cube);
      Mesh->SetMobility(EComponentMobility::Movable);
      Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
      Mesh->SetCanEverAffectNavigation(false);
      Mesh->SetCastShadow(false);
      Mesh->SetupAttachment(RootComponent);
      Mesh->SetMaterial(0, Material);
      if (auto* Paint = Mesh->CreateAndSetMaterialInstanceDynamic(0)) Paint->SetVectorParameterValue(TEXT("Color"), Tint);
      return Mesh;
    };
    auto* Creases = NewGoalInstances(FLinearColor(0.22f, 0.46f, 0.68f));
    auto* Edging = NewGoalInstances(Red);
    auto* Net = NewGoalInstances(FLinearColor(0.61f, 0.70f, 0.75f));
    const auto Bar = [&](UInstancedStaticMeshComponent* Mesh, const FVector& A, const FVector& B, float Width, float Height) {
      const FVector D = B - A;
      Mesh->AddInstance(FTransform(D.Rotation(), (A + B) * 0.5f,
          FVector(D.Size() / 100.f, Width / 100.f, Height / 100.f)));
    };
    for (float X : {SANhl::HomeGoalX, SANhl::AwayGoalX}) {
      const float In = X < 100.f ? 1.f : -1.f;
      const auto Goal = [&](float Forward, float Across, float Z) { return Rink(X + In * Forward, 42.5f + Across, Z); };
      // Decorative half-ellipse on the playable side. The existing red line sits above the paint.
      constexpr int32 Slices = 24;
      constexpr float CreaseWidth = SANhl::CreaseWidth, CreaseDepth = SANhl::CreaseDepth;
      for (int32 I = 0; I < Slices; ++I) {
        const float Y = (2.f * (I + 0.5f) / Slices - 1.f) * CreaseWidth;
        const float D = CreaseDepth * FMath::Sqrt(1.f - FMath::Square(Y / CreaseWidth));
        Bar(Creases, Goal(0.08f, Y, 1.55f), Goal(D, Y, 1.55f), 2.f * CreaseWidth * 30.48f / Slices, 0.45f);
        const float A = UE_PI * I / Slices, B = UE_PI * (I + 1) / Slices;
        Bar(Edging, Goal(CreaseDepth * FMath::Sin(A), CreaseWidth * FMath::Cos(A), 2.15f),
            Goal(CreaseDepth * FMath::Sin(B), CreaseWidth * FMath::Cos(B), 2.15f), 5.f, 0.35f);
      }
      const auto FrameBar = [&](const FVector& A, const FVector& B, float Diameter) {
        const FVector D = B - A;
        Shape(Cylinder, (A + B) * 0.5f, FVector(Diameter / 100.f, Diameter / 100.f, D.Size() / 100.f),
            Red, FRotationMatrix::MakeFromZ(D).Rotator());
      };
      FrameBar(Goal(0, -3, 122), Goal(0, 3, 122), 8.f);
      for (float Y : {-3.f, 3.f}) {
        FrameBar(Goal(0, Y, 1), Goal(0, Y, 122), 8.f);
        FrameBar(Goal(0, Y, 122), Goal(-2.7f, Y * 0.83f, 105), 5.5f);
        FrameBar(Goal(-2.7f, Y * 0.83f, 105), Goal(-3.9f, Y * 0.83f, 5), 5.5f);
        FrameBar(Goal(-3.9f, Y * 0.83f, 5), Goal(0, Y, 5), 5.5f);
        for (int32 I = 1; I < 5; ++I) {
          const float T = I / 5.f;
          Bar(Net, FMath::Lerp(Goal(0, Y, 9), Goal(0, Y, 122), T),
              FMath::Lerp(Goal(-3.9f, Y * 0.83f, 9), Goal(-2.7f, Y * 0.83f, 105), T), 2.1f, 2.1f);
          Bar(Net, FMath::Lerp(Goal(0, Y, 9), Goal(-3.9f, Y * 0.83f, 9), T),
              FMath::Lerp(Goal(0, Y, 122), Goal(-2.7f, Y * 0.83f, 105), T), 2.1f, 2.1f);
        }
      }
      FrameBar(Goal(-3.9f, -2.49f, 5), Goal(-3.9f, 2.49f, 5), 6.f);
      FrameBar(Goal(-2.7f, -2.49f, 105), Goal(-2.7f, 2.49f, 105), 5.5f);
      for (int32 I = 1; I < 10; ++I) {
        const float T = I / 10.f, Y = FMath::Lerp(-2.49f, 2.49f, T);
        Bar(Net, Goal(-3.9f, Y, 9), Goal(-2.7f, Y, 105), 2.1f, 2.1f);
        Bar(Net, Goal(-2.7f, Y, 105), Goal(0, Y / 0.83f, 122), 2.1f, 2.1f);
      }
      for (int32 I = 1; I < 5; ++I) {
        const float T = I / 5.f, Back = FMath::Lerp(-3.9f, -2.7f, T), Z = FMath::Lerp(9.f, 105.f, T);
        Bar(Net, Goal(Back, -2.49f, Z), Goal(Back, 2.49f, Z), 2.1f, 2.1f);
      }
    }
    for (auto* Mesh : {Creases, Edging, Net}) Mesh->RegisterComponent();
    UE_LOG(LogTemp, Display, TEXT("SA_NHL_GOALS goals=2 creaseSlices=%d netStrands=%d"),
        Creases->GetInstanceCount(), Net->GetInstanceCount());
  } else {
    Shape(Cube, Dia(0, 180, -40), FVector(180, 280, 0.5f), Grass);
    // Decorative ground only. Dia(), BasePos() and the replay's player positions are unchanged.
    const FLinearColor Clay(0.255f, 0.119f, 0.055f), ClayEdge(0.182f, 0.091f, 0.043f),
                       InfieldGrass(0.041f, 0.181f, 0.042f), MoundClay(0.28f, 0.133f, 0.062f);
    constexpr float MoundFeet = 60.5f, ArcRadiusFeet = 94.f, StripFeet = 1.f;
    const auto ClayArc = [&](float Radius, float LayerZ, const FLinearColor& Tint) {
      auto* Layers = NewObject<UInstancedStaticMeshComponent>(this);
      Layers->SetStaticMesh(Cube);
      Layers->SetMobility(EComponentMobility::Movable);
      Layers->SetCollisionEnabled(ECollisionEnabled::NoCollision);
      Layers->SetCanEverAffectNavigation(false);
      Layers->SetCastShadow(false);
      Layers->SetupAttachment(RootComponent);
      Layers->SetMaterial(0, Material);
      if (auto* LayerMaterial = Layers->CreateAndSetMaterialInstanceDynamic(0))
        LayerMaterial->SetVectorParameterValue(TEXT("Color"), Tint);
      TArray<FTransform> Transforms;
      Transforms.Reserve(FMath::CeilToInt(2.f * Radius / StripFeet));
      const int32 HalfStrips = FMath::FloorToInt(Radius / StripFeet);
      for (int32 I = -HalfStrips; I < HalfStrips; ++I) {
        const float Across = (I + 0.5f) * StripFeet;
        // Follow the foul-side approaches toward home, then join the outfield arc.
        const float Start = FMath::Max(0.f, FMath::Abs(Across) - 5.f);
        const float End = MoundFeet + FMath::Sqrt(FMath::Max(0.f, FMath::Square(Radius) - FMath::Square(Across)));
        if (End <= Start) continue;
        Transforms.Emplace(FQuat::Identity, Dia(Across, (Start + End) * 0.5f, LayerZ),
                           FVector((End - Start) * 0.3048f, StripFeet * 0.3048f, 0.01f));
      }
      Layers->AddInstances(Transforms, false, false, false);
      Layers->RegisterComponent();
      return Transforms.Num();
    };
    const int32 OuterStrips = ClayArc(ArcRadiusFeet, -1.0f, ClayEdge);
    ClayArc(ArcRadiusFeet - 1.3f, -0.25f, Clay);
    // Preserve the grass island inside the dirt base paths and keep overlays below the foul paint.
    Shape(Cube, Dia(0, 63.64f, 0.65f), FVector(23.3f, 23.3f, 0.01f), InfieldGrass, FRotator(0, 45, 0))->SetCastShadow(false);
    Shape(Cylinder, Dia(0, 0, 0.9f), FVector(8.0f, 8.0f, 0.014f), Clay)->SetCastShadow(false);
    Shape(Cylinder, Dia(0, MoundFeet, 1.0f), FVector(5.2f, 5.2f, 0.014f), ClayEdge)->SetCastShadow(false);
    Shape(Sphere, Dia(0, MoundFeet, -1.f), FVector(4.75f, 4.75f, 0.24f), MoundClay)->SetCastShadow(false);
    UE_LOG(LogTemp, Display, TEXT("SA_MLB_DIAMOND strips=%d mound=center home=center"), OuterStrips);
    // Presentational chalk and markers; the underlying coordinates remain in Dia/BasePos.
    const FLinearColor Chalk(0.87f, 0.86f, 0.82f), BagSide(0.48f, 0.47f, 0.43f);
    const FRotator BagYaw(0, 45, 0);
    for (int32 B = 1; B <= 3; ++B) {
      Shape(Cube, BasePos(B) + FVector(0, 0, 4), FVector(0.52f, 0.52f, 0.08f), BagSide, BagYaw);
      Shape(Cube, BasePos(B) + FVector(0, 0, 9), FVector(0.49f, 0.49f, 0.035f), Chalk, BagYaw);
    }
    // The front rectangle envelops the front half of the rotated square, leaving a five-sided plate.
    // Keep the point on the catcher's side and the visual origin at home.
    Shape(Cube, BasePos(0) + FVector(16.f, 0, 3.6f), FVector(0.32f, 0.64f, 0.035f), Chalk)->SetCastShadow(false);
    Shape(Cube, BasePos(0) + FVector(0, 0, 3.7f), FVector(0.4525f, 0.4525f, 0.035f), Chalk, BagYaw)->SetCastShadow(false);
    for (float Side : {-1.f, 1.f}) {
      // Small break through the batter's boxes. Beyond it the same rays reach the outfield wall.
      Line(Dia(Side * 4.2f, 4.2f), Dia(Side * 233.f, 233.f), 15.f, Chalk);
      constexpr float Inner = 1.9f, Outer = 6.2f, Rear = -3.5f, Front = 3.5f;
      for (float Edge : {Inner, Outer}) Line(Dia(Side * Edge, Rear), Dia(Side * Edge, Front), 10.f, Chalk);
      for (float End : {Rear, Front}) Line(Dia(Side * Inner, End), Dia(Side * Outer, End), 10.f, Chalk);
    }
    UE_LOG(LogTemp, Display, TEXT("SA_MLB_MARKS foul=2 boxes=2 bags=3 plate=pentagon"));
    auto Wall = [](int32 Deg) {
      const float R = FMath::DegreesToRadians(static_cast<float>(Deg)), D = 400.f - 70.f * FMath::Abs(Deg) / 45.f;
      return Dia(D * FMath::Sin(R), D * FMath::Cos(R), 130);
    };
    for (int32 A = -45; A < 45; A += 5) {
      const FVector P = Wall(A), Q = Wall(A + 5);
      Shape(Cube, (P + Q) * 0.5f, FVector((Q - P).Size() / 100.f, 0.4f, 2.6f), FLinearColor(0.01f, 0.07f, 0.04f), (Q - P).Rotation());
      const FVector Mid = (P + Q) * 0.5f;
      const FVector Along = (Q - P).GetSafeNormal();
      FVector Inward = FVector::CrossProduct(FVector::UpVector, Along);
      if (FVector::DotProduct(Inward, Mid) > 0) Inward *= -1.f;
      Shape(Cube, Mid + FVector(0, 0, 132), FVector((Q - P).Size() / 100.f, 0.48f, 0.12f),
            FLinearColor(0.62f, 0.40f, 0.07f), Along.Rotation());
      Shape(Cube, FVector(Mid.X, Mid.Y, -11.f) + Inward * 195.f,
            FVector((Q - P).Size() / 100.f + 0.09f, 3.5f, 0.05f), ClayEdge, Along.Rotation())->SetCastShadow(false);
      // Actual distance to the middle of each selected panel, not a named stadium.
      if (A == -40 || A == -5 || A == 35) {
        const int32 Feet = FMath::RoundToInt(FVector2D(Mid.X, Mid.Y).Size() / 30.48f);
        UTextRenderComponent* Text = NewObject<UTextRenderComponent>(this);
        Text->SetupAttachment(RootComponent);
        Text->SetRelativeLocation(Mid + Inward * 25.f + FVector(0, 0, 8.f));
        Text->SetRelativeRotation(FRotationMatrix::MakeFromXZ(Inward, FVector::UpVector).Rotator());
        Text->SetHorizontalAlignment(EHTA_Center);
        Text->SetVerticalAlignment(EVRTA_TextCenter);
        Text->SetWorldSize(100.f);
        Text->SetTextRenderColor(FColor(245, 233, 175));
        Text->SetText(FText::FromString(FString::Printf(TEXT("%d ft"), Feet)));
        Text->SetCastShadow(false);
        Text->RegisterComponent();
      }
    }
    // Two neutral practice areas beyond the wall, never used for live players.
    for (float Side : {-1.f, 1.f}) {
      Shape(Cube, Dia(Side * 170.f, 365.f, -9.f), FVector(14.f, 8.f, 0.08f), Clay);
      for (float Lane : {-1.f, 1.f}) {
        const float X = Side * 170.f + Lane * 5.f;
        Shape(Sphere, Dia(X, 348.f, 0.f), FVector(2.1f, 2.1f, 0.22f), MoundClay);
        Shape(Cube, Dia(X, 348.f, 13.f), FVector(0.20f, 0.55f, 0.04f), Chalk);
        Shape(Cube, Dia(X, 383.f, 1.f), FVector(0.42f, 0.42f, 0.04f), Chalk);
      }
      Shape(Cube, Dia(Side * 170.f, 389.f, 48.f), FVector(0.65f, 6.7f, 0.18f), Concrete);
      for (float Leg : {-1.f, 1.f})
        Shape(Cube, Dia(Side * 170.f + Leg * 8.f, 389.f, 17.f), FVector(0.52f, 0.25f, 0.48f), Concrete);
    }
    UE_LOG(LogTemp, Display, TEXT("SA_MLB_WALL panels=18 labels=3 bullpens=2 track=18"));
  }
  // Arquibancada simples (placeholder, sem marcas)
  bool bNflStandLoaded = false;
  if (Sport == TEXT("nfl") && !FParse::Param(FCommandLine::Get(), TEXT("SAFallbackStands"))) {
    const TCHAR* StandPath = TEXT("/Game/Scenery/NFL/NFLStandBay/StaticMeshes/NFLStandBay.NFLStandBay");
    if (UStaticMesh* Stand = LoadObject<UStaticMesh>(nullptr, StandPath, nullptr, LOAD_NoWarn)) {
      for (int32 Bay = -2; Bay <= 2; ++Bay) {
        UStaticMeshComponent* Module = NewObject<UStaticMeshComponent>(this);
        Module->SetStaticMesh(Stand);
        Module->SetMobility(EComponentMobility::Movable);
        Module->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Module->SetCanEverAffectNavigation(false);
        Module->SetupAttachment(RootComponent);
        // Imported depth is negative Y; turn the bay so it rises away from the sideline.
        Module->SetRelativeLocationAndRotation(FVector(Bay * 2320.f, 2965.f, 0.f), FRotator(0, 180, 0));
        Module->RegisterComponent();
      }
      bNflStandLoaded = true;
    }
  }
  if (Sport == TEXT("nfl")) UE_LOG(LogTemp, Display, TEXT("SA_NFL_STAND %s"), bNflStandLoaded ? TEXT("mesh (5 bays)") : TEXT("procedural fallback"));
  // The near-camera side stays open. Far sideline and both ends face inward.
  bool bNhlStandLoaded = false;
  if (Sport == TEXT("nhl") && !FParse::Param(FCommandLine::Get(), TEXT("SAFallbackStands"))) {
    const TCHAR* Path = TEXT("/Game/Scenery/NHL/NHLBowlBay/StaticMeshes/NHLBowlBay.NHLBowlBay");
    if (UStaticMesh* Stand = LoadObject<UStaticMesh>(nullptr, Path, nullptr, LOAD_NoWarn)) {
      int32 Bays = 0;
      const auto AddBay = [&](float X, float Y, float Yaw) {
        auto* Module = NewObject<UStaticMeshComponent>(this);
        Module->SetStaticMesh(Stand);
        Module->SetMobility(EComponentMobility::Movable);
        Module->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Module->SetCanEverAffectNavigation(false);
        Module->SetCastShadow(false); // No seating shadow across the surface being followed.
        Module->SetupAttachment(RootComponent);
        Module->SetRelativeLocationAndRotation(FVector(X, Y, 0), FRotator(0, Yaw, 0));
        Module->RegisterComponent();
        ++Bays;
      };
      for (float X : {-2265.f, -755.f, 755.f, 2265.f}) AddBay(X, 1620.f, 180.f);
      for (float Side : {-1.f, 1.f}) for (float Y : {-755.f, 755.f}) AddBay(Side * 3400.f, Y, Side * 90.f);
      bNhlStandLoaded = true;
      UE_LOG(LogTemp, Display, TEXT("SA_NHL_BOWL bays=%d"), Bays);
    }
  }
  if (Sport == TEXT("nhl") && !bNhlStandLoaded)
    UE_LOG(LogTemp, Display, TEXT("SA_NHL_BOWL procedural fallback"));
  if (Sport != TEXT("mlb") && !bNflStandLoaded && !bNhlStandLoaded) {
    const float Half = Sport == TEXT("nfl") ? 5800.f : 3300.f, Side = Sport == TEXT("nfl") ? 2800.f : 1550.f;
    for (int32 Row = 0; Row < 7; ++Row)
      Shape(Cube, FVector(0, Side + 250 + Row * 180, 60 + Row * 130), FVector(Half * 2 / 100.f, 1.7f, 1.0f), (Row % 2) ? Concrete : HomeColor * 0.35f);
  }
  if (Sport == TEXT("nhl")) BuildNhlShell(bNhlStandLoaded);
  if (Sport == TEXT("mlb")) {
    UStaticMesh* Stand = FParse::Param(FCommandLine::Get(), TEXT("SAFallbackStands")) ? nullptr :
      LoadObject<UStaticMesh>(nullptr, TEXT("/Game/Scenery/MLB/MLBStandBay/StaticMeshes/MLBStandBay.MLBStandBay"), nullptr, LOAD_NoWarn);
    int32 Bays = 0;
    const auto AddBay = [&](FVector Front, float Yaw) {
      const FRotator Rotation(0, Yaw, 0);
      if (Stand) {
        auto* Module = NewObject<UStaticMeshComponent>(this);
        Module->SetStaticMesh(Stand);
        Module->SetMobility(EComponentMobility::Movable);
        Module->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Module->SetCanEverAffectNavigation(false);
        Module->SetCastShadow(false);
        Module->SetupAttachment(RootComponent);
        Module->SetRelativeLocationAndRotation(Front, Rotation);
        Module->RegisterComponent();
      } else {
        for (int32 Row = 0; Row < 8; ++Row) {
          const float Height = 40.f + Row * 38.f;
          Shape(Cube, Front + Rotation.RotateVector(FVector(0, -92.f - Row * 84.f, Height * 0.5f)),
                FVector(15.f, 0.84f, Height / 100.f), Row % 3 ? Concrete : HomeColor * 0.35f, Rotation)->SetCastShadow(false);
        }
      }
      ++Bays;
    };
    // Keep both behind-plate camera sightlines and the baseline foul rays open.
    for (float Y : {-1510.f, 0.f, 1510.f}) AddBay(FVector(-3850.f, Y, 0), -90.f);
    for (float Side : {-1.f, 1.f}) {
      for (int32 Bay = 0; Bay < 6; ++Bay) {
        const float Along = 450.f + Bay * 1068.f;
        AddBay(FVector(Along, Side * (Along + 1550.f), 0), Side > 0 ? 225.f : -45.f);
      }
    }
    // Far outfield backdrop, beyond the practice lanes and the original wall.
    for (int32 Deg = -36; Deg <= 36; Deg += 6) {
      const float Rad = FMath::DegreesToRadians(static_cast<float>(Deg));
      const float Radius = 445.f * 30.48f;
      AddBay(FVector(Radius * FMath::Cos(Rad), Radius * FMath::Sin(Rad), 0), 90.f + Deg);
    }
    UE_LOG(LogTemp, Display, TEXT("SA_MLB_STANDS bays=%d mode=%s"), Bays, Stand ? TEXT("mesh") : TEXT("fallback"));
    BuildMlbBackdrop();
  }
  Ball = Shape(Sphere, FVector(0, 0, 100), Sport == TEXT("nhl") ? FVector(0.5f, 0.5f, 0.2f) : Sport == TEXT("nfl") ? FVector(0.4f, 0.26f, 0.26f) : FVector(0.3f),
               Sport == TEXT("nfl") ? FLinearColor(0.25f, 0.07f, 0.02f) : Sport == TEXT("nhl") ? FLinearColor(0.005f, 0.005f, 0.005f) :
               Sport == TEXT("mlb") && !FParse::Param(FCommandLine::Get(), TEXT("SALegacyMlbLight")) ? FLinearColor(1.f, 0.98f, 0.94f) : White);
  BallFrom = BallGoal = Ball->GetRelativeLocation();
}

void ASAStage::Setup(const TSharedPtr<FJsonObject>& Init) {
  if (!Sport.IsEmpty()) return;  // reconexão: a cena já existe
  Sport = Str(Init, TEXT("sport"));
  // Broadcast daylight applies only to the NFL stage, not the shared indoor lighting baseline.
  if (Sport == TEXT("nfl") && !FParse::Param(FCommandLine::Get(), TEXT("SALegacyNflLight"))) {
    if (UDirectionalLightComponent* Sun = FindComponentByClass<UDirectionalLightComponent>()) {
      Sun->SetRelativeRotation(FRotator(-58.f, -42.f, 0.f));
      Sun->SetIntensity(4.25f);
      Sun->SetLightColor(FLinearColor(1.f, 0.97f, 0.91f));
      Sun->SetLightSourceAngle(1.25f);
      Sun->SetForwardShadingPriority(1);
    }
    // Neutral fill recovers shaded uniforms without casting a second set of shadows.
    UDirectionalLightComponent* Fill = NewObject<UDirectionalLightComponent>(this);
    Fill->SetupAttachment(RootComponent);
    Fill->SetMobility(EComponentMobility::Movable);
    Fill->SetRelativeRotation(FRotator(-37.f, 139.f, 0.f));
    Fill->SetIntensity(0.65f);
    Fill->SetLightColor(FLinearColor(0.91f, 0.96f, 1.f));
    Fill->SetCastShadows(false);
    Fill->bAtmosphereSunLight = false;
    Fill->RegisterComponent();
    UE_LOG(LogTemp, Display, TEXT("SA_NFL_LIGHT daylight"));
  }
  // Interior key and fill are confined to NHL. Only the key can cast shadows.
  if (Sport == TEXT("nhl") && !FParse::Param(FCommandLine::Get(), TEXT("SALegacyNhlLight"))) {
    if (auto* Key = FindComponentByClass<UDirectionalLightComponent>()) {
      Key->SetRelativeRotation(FRotator(-76.f, 32.f, 0.f));
      Key->SetIntensity(2.70f);
      Key->SetLightColor(FLinearColor(1.f, 0.985f, 0.96f));
      Key->SetLightSourceAngle(4.f);
      Key->SetForwardShadingPriority(1);
      Key->bAtmosphereSunLight = false;
    }
    auto* Fill = NewObject<UDirectionalLightComponent>(this);
    Fill->SetupAttachment(RootComponent);
    Fill->SetMobility(EComponentMobility::Movable);
    Fill->SetRelativeRotation(FRotator(-42.f, -115.f, 0.f));
    Fill->SetIntensity(0.88f);
    Fill->SetLightColor(FLinearColor(0.93f, 0.97f, 1.f));
    Fill->SetCastShadows(false);
    Fill->bAtmosphereSunLight = false;
    Fill->RegisterComponent();
    UE_LOG(LogTemp, Display, TEXT("SA_NHL_LIGHT indoor key=2.70 fill=0.88"));
  }
  // MLB daylight: shorter shadows, cool neutral fill and a brighter ball surface.
  if (Sport == TEXT("mlb") && !FParse::Param(FCommandLine::Get(), TEXT("SALegacyMlbLight"))) {
    if (auto* Key = FindComponentByClass<UDirectionalLightComponent>()) {
      Key->SetRelativeRotation(FRotator(-68.f, -35.f, 0.f));
      Key->SetIntensity(3.30f);
      Key->SetLightColor(FLinearColor(1.f, 0.985f, 0.95f));
      Key->SetLightSourceAngle(2.5f);
      Key->SetForwardShadingPriority(1);
    }
    auto* Fill = NewObject<UDirectionalLightComponent>(this);
    Fill->SetupAttachment(RootComponent);
    Fill->SetMobility(EComponentMobility::Movable);
    Fill->SetRelativeRotation(FRotator(-32.f, 145.f, 0.f));
    Fill->SetIntensity(0.75f);
    Fill->SetLightColor(FLinearColor(0.94f, 0.98f, 1.f));
    Fill->SetCastShadows(false);
    Fill->bAtmosphereSunLight = false;
    Fill->RegisterComponent();
    UE_LOG(LogTemp, Display, TEXT("SA_MLB_LIGHT daylight key=3.30 fill=0.75"));
  }
  const auto Teams = Obj(Init, TEXT("teams"));
  auto ReadTeam = [&](const TCHAR* Side, FString& Abbr, FString& Name, FLinearColor& Color, const FLinearColor& Fallback) {
    const auto T = Obj(Teams, Side);
    Abbr = Str(T, TEXT("abbr"));
    Name = Str(T, TEXT("name"));
    if (Abbr.IsEmpty()) Abbr = FCString::Strcmp(Side, TEXT("home")) == 0 ? TEXT("CASA") : TEXT("FORA");
    const FString Hex = Str(Obj(T, TEXT("colors")), TEXT("primary"));
    if (!ReadPaletteHex(Hex, Color, true)) Color = Fallback;  // preto padrão = sem cor definida
  };
  ReadTeam(TEXT("home"), HomeAbbr, HomeName, HomeColor, FLinearColor(0.015f, 0.05f, 0.3f));
  ReadTeam(TEXT("away"), AwayAbbr, AwayName, AwayColor, FLinearColor(0.45f, 0.03f, 0.025f));
  FLinearColor AwaySecondary;
  const bool bSecondary = ReadPaletteHex(Str(Obj(Obj(Teams, TEXT("away")), TEXT("colors")), TEXT("secondary")), AwaySecondary, false);
  HomeShirt = HomeColor;
  AwayShirt = AlternateShirt(HomeColor, AwayColor, AwaySecondary, bSecondary);
  HomeTrim = FLinearColor(.70f,.70f,.70f);
  AwayTrim = AwayShirt.Equals(AwayColor) ? FLinearColor(.10f,.10f,.11f) : AwayColor;
  UE_LOG(LogTemp, Display, TEXT("SA_PALETTE alternate=%d homeLuma=%.3f awayLuma=%.3f"), !AwayShirt.Equals(AwayColor), PaletteLuma(HomeShirt), PaletteLuma(AwayShirt));
  if (FParse::Param(FCommandLine::Get(), TEXT("SATestPalette"))) {
    if (TestPalette()) { UE_LOG(LogTemp, Display, TEXT("SA_PALETTE_TEST passed")); }
    else { UE_LOG(LogTemp, Error, TEXT("SA_PALETTE_TEST failed")); }
  }
  const auto Lineups = Obj(Init, TEXT("lineups"));
  for (const TCHAR* Side : {TEXT("home"), TEXT("away")}) {
    const TArray<TSharedPtr<FJsonValue>>* List = nullptr;
    if (!Lineups || !Lineups->TryGetArrayField(Side, List)) continue;
    for (const auto& V : *List) {
      const auto O = V->AsObject();
      FSAPlayer P;
      P.Name = Str(O, TEXT("name"));
      P.Pos = Str(O, TEXT("pos"));
      P.Jersey = Str(O, TEXT("jersey"));
      P.bHome = FCString::Strcmp(Side, TEXT("home")) == 0;
      Players.Add(Str(O, TEXT("id")), P);
    }
  }
  BuildField();
  if (Sport == TEXT("mlb")) FormationMlb(false, TEXT(""));
  else if (Sport == TEXT("nfl")) FormationNfl(35.f, true);
  else FormationNhl();
  Status = Bridge->IsReplayFile() ? TEXT("Gravação (teste)") : TEXT("Partida do gerente");
}

// -- atletas --------------------------------------------------------------------------------------------
ASAFigure* ASAStage::Figure(const FString& Id) { const auto* F = Figures.Find(Id); return F ? F->Get() : nullptr; }

ASAFigure* ASAStage::Spawn(const FString& Id, const FVector& Where, bool bFieldCatcher) {
  if (ASAFigure* Existing = Figure(Id)) { Existing->MoveTo(Where, 1200); return Existing; }
  const FSAPlayer* P = Players.Find(Id);
  if (!P) return nullptr;
  ASAFigure* F = GetWorld()->SpawnActor<ASAFigure>(Where, FRotator::ZeroRotator);
  F->Dress(Sport, Sport == TEXT("mlb") && P->Pos == TEXT("C") && !bFieldCatcher ? TEXT("BAT") : P->Pos, P->bHome ? HomeShirt : AwayShirt, P->bHome ? HomeTrim : AwayTrim, P->Jersey);
  F->SetActorScale3D(FVector(Sport == TEXT("mlb") ? 1.9f : 1.3f));  // exagero para leitura à distância
  F->Place(Where);
  F->Face(Sport == TEXT("mlb") ? Dia(0, P->Pos == TEXT("C") ? 60.5f : 0.f) : FVector(0, Where.Y, 0));
  if (Sport == TEXT("nhl") && P->Pos == TEXT("G")) {
    F->NhlSetCrease(P->bHome);
    (P->bHome ? NhlHomeGoalie : NhlAwayGoalie) = F;
  }
  F->Label = FString::Printf(TEXT("%s %s"), *P->Jersey, *P->Name);
  Figures.Add(Id, F);
  return F;
}

void ASAStage::Retire(const FString& Id) {
  ASAFigure* F = Figure(Id);
  if (!F) return;
  if (Carrier == F) Carrier = nullptr;
  if (NhlHomeGoalie.Get() == F) NhlHomeGoalie.Reset();
  if (NhlAwayGoalie.Get() == F) NhlAwayGoalie.Reset();
  Highlight.Remove(F);
  Figures.Remove(Id);
  F->Destroy();
}

void ASAStage::ClearFigures() { TArray<FString> Ids; Figures.GetKeys(Ids); for (const FString& Id : Ids) Retire(Id); }

TArray<FString> ASAStage::Pick(bool bHome, const TCHAR* Positions, int32 Count, const TSet<FString>& Used) const {
  TArray<FString> Wanted, Out;
  FString(Positions).ParseIntoArray(Wanted, TEXT(","));
  for (const FString& Pos : Wanted)
    for (const auto& It : Players)
      if (Out.Num() < Count && It.Value.bHome == bHome && It.Value.Pos == Pos && !Used.Contains(It.Key)) Out.AddUnique(It.Key);
  for (const auto& It : Players)  // completa se o elenco não tiver a posição
    if (Out.Num() < Count && It.Value.bHome == bHome && !Used.Contains(It.Key)) Out.AddUnique(It.Key);
  return Out;
}

void ASAStage::Act(const FString& Id, const TCHAR* Clip) { if (ASAFigure* F = Figure(Id)) F->Act(Clip); }

void ASAStage::Focus(const FString& Id) {
  if (ASAFigure* F = Figure(Id)) {
    Highlight.Remove(F);
    Highlight.Add(F);
    while (Highlight.Num() > 3) Highlight.RemoveAt(0);
  }
}

void ASAStage::BallTo(const FVector& Where, float Seconds, float Arc) {
  if (!Ball) return;
  Carrier = nullptr;
  BallFrom = Ball->GetRelativeLocation();
  BallGoal = Where;
  BallT = 0;
  BallDur = FMath::Max(0.05f, Seconds / FMath::Sqrt(Rate));
  BallArc = Arc;
}

void ASAStage::ClearMlbScorers() {
  for (const FMlbScorer& Pending : MlbScorers) {
    if (ASAFigure* F = Pending.Figure.Get()) {
      Highlight.Remove(F);
      F->Destroy();
    }
  }
  MlbScorers.Reset();
  MlbScoreStamps.Reset();
}

void ASAStage::UpdateMlbScorers(float DeltaSeconds) {
  for (int32 I = MlbScorers.Num() - 1; I >= 0; --I) {
    FMlbScorer& Pending = MlbScorers[I];
    ASAFigure* F = Pending.Figure.Get();
    if (!F) { MlbScorers.RemoveAtSwap(I); continue; }
    Pending.TimeLeft -= DeltaSeconds;
    if (F->MlbReachedHome()) {
      if (!Pending.bArrived && bTraceMlbScore) {
        UE_LOG(LogTemp, Display, TEXT("SA_MLB_SCORE_ARRIVED id=%s home=%d away=%d"), *Pending.Id, HomeScore, AwayScore);
      }
      Pending.bArrived = true;
      Pending.HomeHold -= DeltaSeconds;
    }
    if ((!Pending.bArrived && Pending.TimeLeft > 0.f) || (Pending.bArrived && Pending.HomeHold > 0.f)) continue;
    if (bTraceMlbScore) UE_LOG(LogTemp, Display, TEXT("SA_MLB_SCORE_RETIRE id=%s reason=%s"), *Pending.Id,
                               Pending.bArrived ? TEXT("arrived") : TEXT("timeout"));
    Highlight.Remove(F);
    F->Destroy();
    MlbScorers.RemoveAtSwap(I);
  }
}

void ASAStage::FormationMlb(bool bHomeBats, const FString& Pitcher) {
  static const struct { const TCHAR* Pos; float X, Y; } Spots[] = {{TEXT("C"), 0, -6}, {TEXT("1B"), 70, 82}, {TEXT("2B"), 36, 135}, {TEXT("SS"), -36, 135}, {TEXT("3B"), -70, 82}, {TEXT("LF"), -160, 250}, {TEXT("CF"), 0, 310}, {TEXT("RF"), 160, 250}};
  ClearFigures();
  const bool bField = !bHomeBats;
  TSet<FString> Used;
  const TArray<FString> Mound = Pitcher.IsEmpty() ? Pick(bField, TEXT("P,SP"), 1, Used) : TArray<FString>{Pitcher};
  for (const FString& Id : Mound) { Used.Add(Id); Spawn(Id, Dia(0, 60.5f)); }
  for (const auto& S : Spots) for (const FString& Id : Pick(bField, S.Pos, 1, Used)) { Used.Add(Id); Spawn(Id, Dia(S.X, S.Y), FString(S.Pos) == TEXT("C")); }
}

void ASAStage::FormationNfl(float LosX, bool bHome) {
  struct FSlot { const TCHAR* Pos; float X, Y; };
  static const FSlot Off[] = {{TEXT("QB"), -5, 0}, {TEXT("RB,FB"), -7, -2}, {TEXT("OL,C"), -1, 0}, {TEXT("OL,G"), -1, -2}, {TEXT("OL,G"), -1, 2}, {TEXT("OL,T"), -1, -4}, {TEXT("OL,T"), -1, 4}, {TEXT("TE"), -1, 6}, {TEXT("WR"), -1, -20}, {TEXT("WR"), -1, 20}, {TEXT("WR"), -2, 13}};
  static const FSlot Def[] = {{TEXT("DL,DT,DE"), 1, -1.5f}, {TEXT("DL,DT,DE"), 1, 1.5f}, {TEXT("DL,DE"), 1, -5}, {TEXT("DL,DE"), 1, 5}, {TEXT("LB"), 5, 0}, {TEXT("LB"), 5, -6}, {TEXT("LB"), 5, 6}, {TEXT("DB,CB"), 4, -20}, {TEXT("DB,CB"), 4, 20}, {TEXT("DB,S"), 12, -8}, {TEXT("DB,S"), 12, 8}};
  Los = LosX;
  bHomeOffense = bHome;
  bNflDeadBall = bNflKickPresentation = false;
  bNflCameraAtLine = true;
  NflCameraReceiver.Reset();
  SpatialCaption.Reset();
  TSet<FString> Used;
  const bool bTrace = TraceNflDirection();
  int32 OffCount = 0, DefCount = 0, Errors = 0;
  auto Place = [&](const FSlot& S, bool bSide) {
    for (const FString& Id : Pick(bSide, S.Pos, 1, Used)) {
      Used.Add(Id);
      const FVector Ready = Yd(NflFieldX(LosX + S.X, bHome), 26.665f + S.Y);
      if (ASAFigure* F = Spawn(Id, Ready)) {
        // A snap can immediately follow in the same engine tick; do not leave it at the old formation.
        F->Place(Ready);
        F->NflReady(FString(S.Pos) == TEXT("QB") ? TEXT("qb_cadence") : TEXT("mv_athletic_ready"),
                    F->GetActorLocation() + FVector(bSide ? 100.f : -100.f,0,0));
        if (bTrace) {
          const bool bOff = bSide == bHome;
          (bOff ? OffCount : DefCount)++;
          const float ExpectedForward = (bOff == bHome) ? 1.f : -1.f;
          const double Offset = F->GetActorLocation().X - Yd(NflFieldX(LosX, bHome), 26.665f).X;
          if (Offset * ExpectedForward >= 0.0 || F->GetActorForwardVector().X * ExpectedForward < .99) ++Errors;
        }
      }
    }
  };
  for (const FSlot& S : Off) Place(S, bHome);
  for (const FSlot& S : Def) Place(S, !bHome);
  TArray<FString> Ids;
  Figures.GetKeys(Ids);
  for (const FString& Id : Ids) if (!Used.Contains(Id)) Retire(Id);
  BallTo(Yd(NflFieldX(LosX, bHome), 26.665f, 20), 0.2f);
  if (bTrace) UE_LOG(LogTemp, Display, TEXT("SA_NFL_SET home=%d line=%.2f off=%d def=%d errors=%d"), bHome, BallGoal.X / 91.44f + 60.f, OffCount, DefCount, Errors);
}

void ASAStage::FormationNhl() {
  static const struct { const TCHAR* Pos; float X, Y; } Spots[] = {{TEXT("G"), 87, 0}, {TEXT("C"), 4, 0}, {TEXT("LW"), 8, -18}, {TEXT("RW"), 8, 18}, {TEXT("D,LD"), 24, -12}, {TEXT("D,RD"), 24, 12}};
  ClearFigures();
  TSet<FString> Used;
  for (bool bHome : {true, false})
    for (const auto& S : Spots) for (const FString& Id : Pick(bHome, S.Pos, 1, Used)) { Used.Add(Id); Spawn(Id, Rink(bHome ? 100 - S.X : 100 + S.X, 42.5f + S.Y)); }
  BallTo(Rink(100, 42.5f, 8), 0.2f);
}

// O time inteiro acompanha o disco (ilustrativo).
void ASAStage::ShiftNhl() {
  const FVector Puck = Carrier ? Carrier->GetActorLocation() : BallGoal;
  const float PuckX = Puck.X / 30.48f + 100.f, PuckY = Puck.Y / 30.48f + 42.5f;
  for (const auto& It : Figures) {
    ASAFigure* F = It.Value;
    const FSAPlayer* P = Players.Find(It.Key);
    if (!P || F == Carrier) continue;
    if (P->Pos == TEXT("G")) continue; // Goalie tracks the displayed puck during Tick.
    const uint32 H = GetTypeHash(It.Key);
    const float Offset = (P->Pos.Contains(TEXT("D")) ? -28.f : 6.f) * (P->bHome ? 1 : -1);
    const float LaneY = P->Pos.StartsWith(TEXT("L")) ? 18.f : P->Pos.StartsWith(TEXT("R")) ? 67.f : 25.f + static_cast<float>(H % 35);
    F->MoveTo(Rink(FMath::Clamp(PuckX + Offset + static_cast<float>(H % 15) - 7.f, 14.f, 186.f), FMath::Lerp(LaneY, PuckY, 0.25f)), 700);
  }
}

// -- eventos --------------------------------------------------------------------------------------------
void ASAStage::ApplyMlb(const FString& Kind, const TSharedPtr<FJsonObject>& P) {
  if (TraceMlbCamera() && (Kind == TEXT("PITCH") || Kind == TEXT("CONTACT") || Kind == TEXT("FOUL") ||
                           Kind == TEXT("HIT") || Kind == TEXT("OUT") || Kind == TEXT("BALL") || Kind == TEXT("AT_BAT")))
    UE_LOG(LogTemp, Display, TEXT("SA_MLB_CAMERA_MARK kind=%s"), *Kind);
  const FString Batter = Str(P, TEXT("batter")), Pitcher = Str(P, TEXT("pitcher")), By = Str(P, TEXT("by")), Fielder = Str(P, TEXT("fielder")), Runner = Str(P, TEXT("runner"));
  const bool bBottom = Str(P, TEXT("half")) == TEXT("bottom");
  if (P->HasField(TEXT("inning"))) Situation = FString::Printf(TEXT("%dª entrada (%s)"), static_cast<int32>(Num(P, TEXT("inning"))), bBottom ? TEXT("baixa") : TEXT("alta"));
  auto RunTo = [&](const FString& Id, int32 From, int32 To, EMlbRouteOrder Order = EMlbRouteOrder::Advance) {
    if (ASAFigure* F = Figure(Id)) {
      if (F->MlbRunRoute(From, To, Order, Id)) RunnerEventBase.Add(Id, To);
    }
  };
  if (Kind == TEXT("INNING_START")) {
    RunnerEventBase.Reset(); OnBase.Reset(); MlbCurrentBatter.Reset(); SpatialCaption.Reset();
    FormationMlb(bBottom, TEXT("")); BallTo(Dia(0, 60.5f, 120), 0.3f);
    if (bTraceMlbScore) UE_LOG(LogTemp, Display, TEXT("SA_MLB_SCORE_HALF side=%s pending=%d"), bBottom ? TEXT("bottom") : TEXT("top"), MlbScorers.Num());
  }
  else if (Kind == TEXT("AT_BAT")) {
    MlbCurrentBatter = Batter;
    SpatialCaption.Reset();
    if (!Figure(Pitcher)) FormationMlb(bBottom, Pitcher);
    TArray<FString> Ids;
    Figures.GetKeys(Ids);
    for (const FString& Id : Ids)  // sai o rebatedor anterior que não está em base
      if (const FSAPlayer* O = Players.Find(Id)) if (O->bHome == bBottom && !OnBase.Contains(Id)) Retire(Id);
    if (ASAFigure* F = Spawn(Batter, Dia(-4, 0))) { F->Place(Dia(-4, 0)); F->Face(Dia(0, 60.5f)); F->MlbBatterReady(); }
    Focus(Pitcher);
    Focus(Batter);
  } else if (Kind == TEXT("PITCH")) {
      Focus(Pitcher);
      ASAFigure* Thrower = Figure(Pitcher);
      if (Thrower) Thrower->Face(Dia(0, 0));
      const bool bNative = Thrower && Thrower->MlbPitch();
      const int32 PitchNumber = ++PitchTestCount;
      if (ShotTimer > 0.f && PitchShotIndex == PitchNumber && Thrower) {
        MlbShotActor = Thrower;
        bMlbContactShot = false;
        ShotTimer = .14f;
        UE_LOG(LogTemp, Display, TEXT("SA_MLB_PITCH_SHOT index=%d"), PitchNumber);
      }
      // These are the simulated plate crossing coordinates, not player/ball tracking.
      const FSpatialValue PlateX = SpatialValue(P, TEXT("x"), -15., 15.), PlateZ = SpatialValue(P, TEXT("z"), -5., 20.);
      const FSpatialValue Mph = SpatialValue(P, TEXT("mph"), 1., 150.);
      const ESpatialState Plate = SpatialPair(PlateX, PlateZ);
      const bool bPlate = Plate == ESpatialState::Valid;
      const bool bSpeed = Mph.IsValid();
      SpatialCaption = bPlate ? TEXT("Arremesso: cruzamento do simulador. Voo ilustrativo.") : TEXT("");
      if (Ball) Ball->SetRelativeLocation(Dia(0,60.5f,5.9f*30.48f));
      BallTo(bPlate ? Dia(PlateX.Value, 0, PlateZ.Value * 30.48f) : Dia(0,0,110),
             bSpeed ? FMath::Clamp(60.5f / (Mph.Value * 1.46667f), .25f, .8f) : .45f, 20);
      TraceSpatial(TEXT("PITCH"), Plate, Mph.State, BallGoal, BallArc, !SpatialCaption.IsEmpty());
      if (bTestMlbPitch) UE_LOG(LogTemp, Display, TEXT("SA_MLB_PITCH clip=%s index=%d plate=%d speed=%d"),
        bNative ? TEXT("native_baseball") : Thrower ? TEXT("qb_overhand") : TEXT("no_actor"), PitchNumber, bPlate, bSpeed);
    } else if (Kind == TEXT("BALL") || Kind == TEXT("STRIKE")) {
      if (Kind == TEXT("STRIKE")) {
        const FString StrikeKind = Str(P, TEXT("kind"));
        ASAFigure* Hitter = StrikeKind == TEXT("swinging") ? Figure(Batter) : nullptr;
        const bool bNative = Hitter && Hitter->MlbSwing();
        if (bTestMlbPitch) UE_LOG(LogTemp, Display, TEXT("SA_MLB_STRIKE kind=%s swing=%s"), *StrikeKind,
          bNative ? TEXT("native_baseball") : Hitter ? TEXT("bb_swing") : TEXT("none"));
      }
      for (const auto& It : Figures) {
        const auto* Q = Players.Find(It.Key);
        if (Q && Q->Pos == TEXT("C") && Q->bHome != bBottom) { It.Value->Act(TEXT("ps_catch_basket")); break; }
      }
    }
  else if (Kind == TEXT("CONTACT")) {
    ASAFigure* Hitter = Figure(Batter);
    const bool bNativeSwing = Hitter && Hitter->MlbSwing();
    const int32 ContactIndex = ++ContactTestCount;
    if (ShotTimer > 0.f && ContactShotIndex == ContactIndex && Hitter) {
      MlbShotActor = Hitter;
      bMlbContactShot = true;
      ShotTimer = .12f;
      UE_LOG(LogTemp, Display, TEXT("SA_MLB_CONTACT_SHOT index=%d"), ContactIndex);
    }
    const FSpatialValue S = SpatialValue(P, TEXT("spray"), -120., 120.);
    const FSpatialValue D = SpatialValue(P, TEXT("dist"), 0., 900.), Apex = SpatialValue(P, TEXT("apex"), 0., 600.);
    const ESpatialState Horizontal = SpatialPair(S, D);
    const float Spray = FMath::DegreesToRadians(Horizontal == ESpatialState::Valid ? S.Value : 0.f);
    const float La = SpatialValue(P, TEXT("la"), -90., 90.).Or(0.f), Ev = SpatialValue(P, TEXT("ev"), 0., 150.).Or(80.f);
    const float FallbackDist = La < 8 ? Ev * 1.3f : FMath::Clamp(Ev * Ev * FMath::Abs(FMath::Sin(FMath::DegreesToRadians(2 * La))) / 30.f, 40.f, 380.f);
    const bool bDist = Horizontal == ESpatialState::Valid, bApex = Apex.IsValid();
    const float Dist = bDist ? D.Value : FallbackDist;
    // Initial spray plus radial flight distance is a projection, not the true curved endpoint.
    SpatialCaption = Horizontal == ESpatialState::Valid || bApex
      ? TEXT("Rebatida: medidas do simulador. Trajetória ilustrativa.") : TEXT("");
    BallTo(Dia(Dist * FMath::Sin(Spray), Dist * FMath::Cos(Spray), 20), FMath::Clamp(Dist / 150.f, .5f, 2.2f),
           bApex ? FMath::Max(0.f, Apex.Value * 30.48f - 20.f) : La > 8 ? Dist * 8.f : 30.f);
    TraceSpatial(TEXT("CONTACT"), Horizontal, Apex.State, BallGoal, BallArc, !SpatialCaption.IsEmpty());
      if (bTestMlbPitch) UE_LOG(LogTemp, Display, TEXT("SA_MLB_CONTACT clip=%s index=%d dist=%d apex=%d"),
        bNativeSwing ? TEXT("native_baseball") : Hitter ? TEXT("bb_swing") : TEXT("no_actor"), ContactIndex, bDist, bApex);
  } else if (Kind == TEXT("OUT")) {
    if (ASAFigure* F = Figure(Fielder)) { F->MoveTo(FVector(BallGoal.X, BallGoal.Y, 0), 2000); F->Act(TEXT("bb_field_ground")); Focus(Fielder); }
    const FString OutKind = Str(P, TEXT("kind"));
    if (!Runner.IsEmpty()) { OnBase.Remove(Runner); RunnerEventBase.Remove(Runner); Retire(Runner); }
    if (OutKind == TEXT("fieldersChoice") && Runner != Batter && Figure(Batter)) { OnBase.Add(Batter); RunTo(Batter,0,1); }
    else if (OutKind != TEXT("caughtStealing")) { OnBase.Remove(Batter); RunnerEventBase.Remove(Batter); Retire(Batter); }
  } else if (Kind == TEXT("HOME_RUN")) {
    BallTo(Dia(0, static_cast<float>(Num(P, TEXT("dist"), 400)), 300), 2.5f, 2500);
    Focus(By);
  } else if (Kind == TEXT("HIT") || Kind == TEXT("WALK")) {
    const FString Id = Kind == TEXT("HIT") ? By : Batter;
    OnBase.Add(Id);
    if (Figure(Id) || Spawn(Id, Dia(-4, 0))) { RunTo(Id,0,FMath::Clamp(static_cast<int32>(Num(P,TEXT("bases"),1)),1,3)); Focus(Id); }
  } else if (Kind == TEXT("RUNNER_DECISION")) {
    const FString Decision = Str(P,TEXT("decision"));
    const double RawFrom = Num(P, TEXT("base"), -1);
    if (RawFrom >= 1 && RawFrom <= 3 && RawFrom == FMath::FloorToDouble(RawFrom)) {
      const int32 From = static_cast<int32>(RawFrom);
      if (Decision == TEXT("RETURN")) RunTo(Runner, From, From, EMlbRouteOrder::Return);
      else if (Decision == TEXT("HOLD")) RunTo(Runner, From, From, EMlbRouteOrder::Hold);
      else if (Decision == TEXT("ADVANCE") || Decision == TEXT("TAG_UP")) {
        const double RawTo = Num(P, TEXT("to"), -1);
        if (RawTo > From && RawTo <= 4 && RawTo == FMath::FloorToDouble(RawTo)) RunTo(Runner, From, static_cast<int32>(RawTo));
      }
      // STEAL is a plan. STOLEN_BASE (or OUT) confirms the result.
    }
  } else if (Kind == TEXT("STOLEN_BASE")) {
    const int32 To = static_cast<int32>(Num(P,TEXT("base"),2));
    RunTo(Runner,RunnerEventBase.Contains(Runner) ? RunnerEventBase[Runner] : To-1,To);
  } else if (Kind == TEXT("RUN_SCORES")) {
    ASAFigure* F = Figure(Runner);
    const bool bCurrentBatter = Runner == MlbCurrentBatter;
    const int32* EventBase = RunnerEventBase.Find(Runner);
    if (F && (OnBase.Contains(Runner) || EventBase || bCurrentBatter)) {
      const int32 From = EventBase ? *EventBase : bCurrentBatter ? 0 : 3;
      F->MlbRunRoute(From, 4, EMlbRouteOrder::Advance, Runner);
      Focus(Runner);
      if (Carrier == F) Carrier = nullptr;
      Figures.Remove(Runner); // Keep finishing animation independent of the next defensive lineup.
      MlbScorers.Add({Runner, F});
      if (bTraceMlbScore) UE_LOG(LogTemp, Display, TEXT("SA_MLB_SCORE_QUEUE id=%s home=%d away=%d"), *Runner, HomeScore, AwayScore);
    }
    OnBase.Remove(Runner);
    RunnerEventBase.Remove(Runner);
  }
  else if (Kind == TEXT("STRIKEOUT")) { OnBase.Remove(Batter); Retire(Batter); }
  else if (Kind == TEXT("PITCHING_CHANGE")) {
    FString Old;
    for (const auto& It : Figures) if (It.Value->GetActorLocation().Equals(Dia(0, 60.5f), 150)) Old = It.Key;
    Retire(Old);
    Spawn(Pitcher, Dia(0, 60.5f));
    Focus(Pitcher);
  } else if (Kind == TEXT("INNING_END")) { OnBase.Reset(); RunnerEventBase.Reset(); }
}

static FVector NhlCarryPoint(const ASAFigure& F) {
  return F.GetActorLocation() + F.GetActorForwardVector() * 40 + FVector(0, 0, 8);
}

void ASAStage::TraceNhlPuck(const TCHAR* Step, const FString& PuckOwner) const {
  if (!bTraceNhlPuck) return;
  const FVector At = Ball ? Ball->GetRelativeLocation() : FVector::ZeroVector;
  UE_LOG(LogTemp, Display, TEXT("SA_NHL_PUCK step=%s owner=%s held=%d x=%.1f y=%.1f goalX=%.1f goalY=%.1f"),
    Step, PuckOwner.IsEmpty() ? TEXT("none") : *PuckOwner, Carrier != nullptr, At.X, At.Y, BallGoal.X, BallGoal.Y);
}

void ASAStage::ResetNhlPuckFlow() {
  NhlPuckPhase = ENhlPuckPhase::Neutral;
  bNhlDeflect = false;
  bNhlCover = false;
  NhlPickup.Reset();
  NhlPickupId.Reset();
}

void ASAStage::StartNhlPuckPickup() {
  ASAFigure* F = NhlPickup.Get();
  if (!F) return;
  BallTo(NhlCarryPoint(*F), .23f);
  NhlPuckPhase = ENhlPuckPhase::Pickup;
  TraceNhlPuck(TEXT("pickup"), NhlPickupId);
}

void ASAStage::TickNhlPuckFlow() {
  if (NhlPuckPhase == ENhlPuckPhase::SaveContact && BallT >= 1.f) {
    if (bNhlDeflect) {
      bNhlDeflect = false;
      BallTo(NhlDeflectTarget, .48f, 8.f);
      NhlPuckPhase = ENhlPuckPhase::Loose;
      TraceNhlPuck(TEXT("loose"));
    } else {
      NhlPuckPhase = bNhlCover ? ENhlPuckPhase::Covered : ENhlPuckPhase::Saved;
      TraceNhlPuck(bNhlCover ? TEXT("covered") : TEXT("saved_unknown"));
    }
  }
  if (NhlPuckPhase == ENhlPuckPhase::Loose && NhlPickup.IsValid() && BallT * BallDur >= .14f) StartNhlPuckPickup();
  if (NhlPuckPhase == ENhlPuckPhase::Pickup) {
    ASAFigure* F = NhlPickup.Get();
    if (!F) {
      ResetNhlPuckFlow();
      NhlPuckPhase = ENhlPuckPhase::Loose;
      TraceNhlPuck(TEXT("claim_lost"));
    } else if (BallT >= 1.f) {
      Carrier = F;
      NhlPuckPhase = ENhlPuckPhase::Held;
      TraceNhlPuck(TEXT("held"), NhlPickupId);
      NhlPickup.Reset();
      NhlPickupId.Reset();
    } else {
      BallGoal = NhlCarryPoint(*F);
    }
  }
}

void ASAStage::ApplyNhl(const FString& Kind, const TSharedPtr<FJsonObject>& P) {
  if (TraceNhlCamera() && (Kind == TEXT("SAVE") || Kind == TEXT("REBOUND") || Kind == TEXT("PERIOD_END")))
    UE_LOG(LogTemp, Display, TEXT("SA_NHL_CAMERA_MARK label=%s"), *Kind);
  const FString By = Str(P, TEXT("by")), To = Str(P, TEXT("to")), On = Str(P, TEXT("on"));
  if (P->HasField(TEXT("period"))) Situation = FString::Printf(TEXT("%dº período  %s"), static_cast<int32>(Num(P, TEXT("period"))), *ClockText(Num(P, TEXT("clock"))));
  auto Ensure = [this](const FString& Id) -> ASAFigure* {  // quem aparece num evento está no gelo
    ASAFigure* F = Figure(Id);
    return F ? F : Spawn(Id, Rink(100, 4));
  };
  auto Hold = [&](const FString& Id) {
    if (Id.IsEmpty() || !Players.Contains(Id)) return false;
    ASAFigure* F = Ensure(Id);
    if (!F) return false;
    if (F == Carrier || NhlPickup.Get() == F) return true;
    NhlPickup = F;
    NhlPickupId = Id;
    Focus(Id);
    if ((NhlPuckPhase == ENhlPuckPhase::SaveContact && bNhlDeflect) ||
        (NhlPuckPhase == ENhlPuckPhase::Loose && BallT * BallDur < .14f)) {
      TraceNhlPuck(TEXT("claim_wait"), Id);
    } else StartNhlPuckPickup();
    return true;
  };
  auto NetOf = [this](const FString& Id, float Y) { const FSAPlayer* Q = Players.Find(Id); return Rink((!Q || Q->bHome) ? 189 : 11, Y, 10); };

  if ((bTraceNhlCrease || TraceNhlCamera()) && Bridge->IsReplayFile() && Kind == TEXT("SA_TEST_PUCK")) {
    // Controlled fixture only; never treated as a tracking field from a real stream.
    ResetNhlPuckFlow();
    BallTo(Rink(FMath::Clamp(static_cast<float>(Num(P, TEXT("x"), 100)), 0.f, 200.f),
                FMath::Clamp(static_cast<float>(Num(P, TEXT("y"), 42.5)), 0.f, 85.f), 8), .18f);
    bNhlPlayStopped = false;
    if (bTraceNhlCrease) UE_LOG(LogTemp, Display, TEXT("SA_NHL_CREASE_SAMPLE %s"), *Str(P, TEXT("label")));
    if (TraceNhlCamera()) UE_LOG(LogTemp, Display, TEXT("SA_NHL_CAMERA_MARK label=%s"), *Str(P, TEXT("label")));
    return;
  }
  if (Kind == TEXT("PERIOD_START")) { ResetNhlPuckFlow(); FormationNhl(); }
  else if (Kind == TEXT("FACEOFF")) { ResetNhlPuckFlow(); BallTo(Rink(100, 42.5f, 8), 0.3f); Hold(Str(P, TEXT("winner"))); Focus(Str(P, TEXT("loser"))); }
  else if (Kind == TEXT("PASS")) { ResetNhlPuckFlow(); Act(Str(P, TEXT("from")), TEXT("hk_snap")); if (ASAFigure* F = Ensure(To)) { BallTo(F->GetActorLocation() + FVector(60, 0, 8), 0.35f); Focus(To); } }
  else if (Kind == TEXT("REBOUND")) { if (!Hold(By)) TraceNhlPuck(TEXT("unclaimed_rebound")); }
  else if (Kind == TEXT("RECEPTION") || Kind == TEXT("TAKEAWAY") || Kind == TEXT("INTERCEPTION") || Kind == TEXT("BREAKAWAY") ||
           (Kind == TEXT("TURNOVER") && Str(P, TEXT("cause")) == TEXT("loose"))) Hold(By);
  else if (Kind == TEXT("SHOT")) {
    ResetNhlPuckFlow();
    const FString Type = Str(P, TEXT("shotType"));
    if (ASAFigure* F = Ensure(By)) { F->Face(NetOf(By, 42.5f)); F->Act(Type == TEXT("slap") ? TEXT("hk_slap") : Type == TEXT("backhand") ? TEXT("hk_backhand") : Type == TEXT("snap") ? TEXT("hk_snap") : TEXT("hk_wrist")); }
    Focus(By);
    BallTo(NetOf(By, 42.5f), 0.4f);
    NhlPuckPhase = ENhlPuckPhase::Shot;
    TraceNhlPuck(TEXT("shot"));
  }
  else if (Kind == TEXT("MISS")) { ResetNhlPuckFlow(); BallTo(NetOf(By, 52.f), .35f); }
  else if (Kind == TEXT("SAVE")) {
    ResetNhlPuckFlow();
    const FString Id = Str(P, TEXT("goalie")), Save = Str(P, TEXT("save"));
    bool bCover = false, bRebound = false;
    const bool bHasRebound = P->TryGetBoolField(TEXT("rebound"), bRebound);
    P->TryGetBoolField(TEXT("cover"), bCover);
    const FSAPlayer* G = Players.Find(Id);
    ASAFigure* F = G && G->Pos == TEXT("G") ? Ensure(Id) : nullptr;
    const float Inward = G ? (G->bHome ? 1.f : -1.f) : (Str(P, TEXT("team")) == TEXT("away") ? 1.f : -1.f);
    const FVector Net = Rink(Inward > 0 ? SANhl::HomeGoalX : SANhl::AwayGoalX, SANhl::CenterY);
    const FVector Incoming = Ball ? Ball->GetRelativeLocation() : Net;
    const FVector GoaliePos = F ? F->GetActorLocation() : Net + FVector(Inward * 75, 0, 0);
    if (F) {
      F->Act(Save == TEXT("GLOVE") ? TEXT("gk_glove") : Save == TEXT("BLOCKER") ? TEXT("gk_blocker") :
             (Save == TEXT("PAD") || Save == TEXT("PAD_SAVE")) ? TEXT("gk_pad_save") : TEXT("gk_butterfly"));
      if (bTraceNhlCrease) UE_LOG(LogTemp, Display, TEXT("SA_NHL_CREASE_SAVE goalie=%s kind=%s"), *Id, *Save);
      Focus(Id);
    }
    const FVector Contact = GoaliePos + FVector(Inward * 27, 0, 38);
    BallTo(Contact, .18f);
    NhlPuckPhase = ENhlPuckPhase::SaveContact;
    bNhlDeflect = bHasRebound && bRebound && !bCover;
    bNhlCover = bCover || (bHasRebound && !bRebound);
    if (bNhlDeflect) {
      // Illustrative deflection into the ice, with no owner inferred from the goalie or shooter.
      const float Side = FMath::Clamp(static_cast<float>(Incoming.Y - GoaliePos.Y) * .45f, -210.f, 210.f);
      NhlDeflectTarget = FVector(Contact.X + Inward * 360, Contact.Y + Side, 8);
    }
    TraceNhlPuck(bNhlDeflect ? TEXT("save_rebound") : TEXT("save_contact"));
    if (bNhlCover) {
      bNhlPlayStopped = true;
      for (const auto& It : Figures) It.Value->NhlStop();
      return;
    }
  }
  else if (Kind == TEXT("GOAL")) { ResetNhlPuckFlow(); Ensure(By); Act(By, TEXT("gs_arms_up")); Focus(By); BallTo(NetOf(By, 42.5f), 0.3f); }
  else if (Kind == TEXT("HIT")) { ASAFigure* A = Ensure(By); ASAFigure* B = Ensure(On); if (A && B) { A->MoveTo(B->GetActorLocation(), 1300); A->Act(TEXT("hk_check")); B->Fall(); Focus(By); } }
  else if (Kind == TEXT("PENALTY")) { if (ASAFigure* F = Ensure(On)) { F->MoveTo(Rink(100, -4), 600); Focus(On); } }
  else if (Kind == TEXT("LINE_CHANGE")) {
    const TArray<TSharedPtr<FJsonValue>>* Out = nullptr;
    const TArray<TSharedPtr<FJsonValue>>* In = nullptr;
    if (P->TryGetArrayField(TEXT("out"), Out)) for (const auto& V : *Out) Retire(V->AsString());
    if (P->TryGetArrayField(TEXT("in"), In)) for (const auto& V : *In) Ensure(V->AsString());
  } else if (Kind == TEXT("GOALIE_PULLED")) {
    const bool bHome = Str(P, TEXT("team")) == TEXT("home");
    TArray<FString> Ids;
    Figures.GetKeys(Ids);
    for (const FString& Id : Ids) if (const FSAPlayer* Q = Players.Find(Id)) if (Q->Pos == TEXT("G") && Q->bHome == bHome) Retire(Id);
  }
  if (Kind == TEXT("ICING") || Kind == TEXT("GOAL") || Kind == TEXT("PERIOD_END")) {
    ResetNhlPuckFlow();
    Carrier = nullptr;
    bNhlPlayStopped = true;
    for (const auto& It : Figures) It.Value->NhlStop();
  } else {
    bNhlPlayStopped = false;
    ShiftNhl();
  }
}

void ASAStage::ApplyNfl(const FString& Kind, const TSharedPtr<FJsonObject>& P) {
  if (TraceNflCamera()) {
    if (Kind == TEXT("SA_TEST_CAMERA_NEXT") && Bridge->IsReplayFile()) {
      AdvanceCamera();
      UE_LOG(LogTemp, Display, TEXT("SA_NFL_CAMERA_MARK kind=MANUAL_MODE"));
      return;
    }
    if (Kind == TEXT("PLAY_START") || Kind == TEXT("SNAP") || Kind == TEXT("HANDOFF") || Kind == TEXT("TACKLE") ||
        Kind == TEXT("PASS_ATTEMPT") || Kind == TEXT("PASS_COMPLETE") || Kind == TEXT("WHISTLE") || Kind == TEXT("PLAY_END"))
      UE_LOG(LogTemp, Display, TEXT("SA_NFL_CAMERA_MARK kind=%s"), *Kind);
  }
  const FString By = Str(P, TEXT("by")), CarrierId = Str(P, TEXT("carrier"));
  const FSpatialValue EventX = SpatialValue(P, TEXT("x"), 0., 120.);
  const float X = EventX.Value;  // read only on the validated coordinate path
  const auto Field = [this](float U, float Y, float Z = 0.f) { return Yd(NflFieldX(U, bHomeOffense), Y, Z); };
  const bool bTrace = TraceNflDirection();
  const auto TraceX = [bTrace](const TCHAR* Step, const FVector& Where) {
    if (bTrace) UE_LOG(LogTemp, Display, TEXT("SA_NFL_%s %.2f"), Step, Where.X / 91.44f + 60.f);
  };
  const bool bTraceSpot = FParse::Param(FCommandLine::Get(), TEXT("SATestNflSpot"));
  const auto TraceDead = [&](const TCHAR* Step, const TCHAR* Source, const FVector& Previous) {
    if (!bTraceSpot || !Ball) return;
    const FVector Here = Ball->GetRelativeLocation();
    UE_LOG(LogTemp, Display, TEXT("SA_NFL_DEAD %s kind=%s source=%s x=%.2f y=%.2f z=%.2f priorX=%.2f priorY=%.2f priorZ=%.2f held=%d"),
           Step, *Kind, Source, Here.X / 91.44f + 60.f, Here.Y, Here.Z,
           Previous.X / 91.44f + 60.f, Previous.Y, Previous.Z, Carrier != nullptr);
  };
  if (bNflDeadBall && bTraceSpot && Ball) TraceDead(TEXT("hold"), TEXT("locked"), Ball->GetRelativeLocation());
  if (P->HasField(TEXT("quarter"))) {
    Situation = FString::Printf(TEXT("%dº quarto"), static_cast<int32>(Num(P, TEXT("quarter"))));
    if (P->HasField(TEXT("clock"))) Situation += TEXT("  ") + ClockText(Num(P, TEXT("clock")));
    if (P->HasField(TEXT("down"))) Situation += FString::Printf(TEXT("  |  %dª p/ %d na jarda %d (%s)"), static_cast<int32>(Num(P, TEXT("down"))), static_cast<int32>(Num(P, TEXT("distance"))), static_cast<int32>(Num(P, TEXT("ballOn"))), Str(P, TEXT("possession")) == TEXT("home") ? *HomeAbbr : *AwayAbbr);
  }
  auto Ensure = [this](const FString& Id, const FVector& Where) -> ASAFigure* { ASAFigure* F = Figure(Id); return F ? F : Spawn(Id, Where); };

  const bool bSpecial = Kind == TEXT("PUNT") || Kind == TEXT("FIELD_GOAL");
  const bool bStart = Kind == TEXT("PLAY_START");
  if (bStart || bSpecial) {
    // Special teams events carry their own pre-play state and have no PLAY_START in the stream.
    const FString Side = Str(P, TEXT("possession"));
    SpatialCaption.Reset();
    const FSpatialValue BallOn = SpatialValue(P, TEXT("ballOn"), 0., 100.);
    if ((Side == TEXT("home") || Side == TEXT("away")) && BallOn.IsValid()) {
      Highlight.Reset();
      FormationNfl(10.f + BallOn.Value, Side == TEXT("home"));
    }
    if (bStart) return;
    bNflKickPresentation = true;
    bNflCameraAtLine = false;
  }
  if (bNflDeadBall && !bSpecial) return;
  if (Kind == TEXT("HANDOFF") || Kind == TEXT("PASS_ATTEMPT") || Kind == TEXT("TACKLE") || Kind == TEXT("SACK") ||
      Kind == TEXT("SCRAMBLE") || Kind == TEXT("FUMBLE") || Kind == TEXT("INTERCEPTION")) bNflCameraAtLine = false;
  if (Kind == TEXT("SNAP")) {
    for (const auto& It : Figures) {  // linha empurra, recebedores correm rota, defesa recua
      const FSAPlayer* Q = Players.Find(It.Key);
      if (!Q) continue;
      const bool bOff = Q->bHome == bHomeOffense;
      float Advance = 1.f;
      if (bOff && (Q->Pos == TEXT("WR") || Q->Pos == TEXT("TE"))) Advance = 6.f + static_cast<float>(GetTypeHash(It.Key) % 12);
      else if (bOff && Q->Pos == TEXT("QB")) Advance = -2.f;
      else if (!bOff && (Q->Pos == TEXT("DB") || Q->Pos == TEXT("CB") || Q->Pos == TEXT("S"))) Advance = 7.f;
      else if (!bOff) Advance = -1.5f;
      const bool bLine = bOff && (Q->Pos == TEXT("OL") || Q->Pos == TEXT("C") || Q->Pos == TEXT("G") || Q->Pos == TEXT("T"));
        const bool bSecondary = !bOff && (Q->Pos == TEXT("DB") || Q->Pos == TEXT("CB") || Q->Pos == TEXT("S"));
        const bool bQuarterback = bOff && Q->Pos == TEXT("QB");
        It.Value->NflSnap(bLine ? TEXT("ag_lock_hands") : bQuarterback ? TEXT("qb_shotgun_snap") : TEXT(""), bSecondary || bQuarterback);
        const FVector From = It.Value->GetActorLocation();
        const FVector To = From + FVector(Advance * (bHomeOffense ? 91.44f : -91.44f), 0, 0);
        It.Value->MoveTo(To, 650);
        if (bTrace && bQuarterback) UE_LOG(LogTemp, Display, TEXT("SA_NFL_SNAP_QB_DX %.2f"), (To.X - From.X) / 91.44f);
    }
  } else if (Kind == TEXT("HANDOFF")) { const FString To = Str(P, TEXT("to")); Act(Str(P, TEXT("from")), TEXT("qb_handoff")); Carrier = Ensure(To, Field(Los - 5, 26.665f)); Focus(To); }
  else if (Kind == TEXT("PASS_ATTEMPT")) {
    const FString Passer = Str(P, TEXT("passer")), Target = Str(P, TEXT("target"));
    const float Air = static_cast<float>(Num(P, TEXT("airYards")));
    FVector Spot = Field(Los + Air, 26.665f);
    NflCameraReceiver.Reset();
    if (ASAFigure* F = Ensure(Target, Spot)) {
      Spot.Y = F->GetActorLocation().Y; F->MoveTo(Spot, 900);
      bool bThrowAway = false;
      P->TryGetBoolField(TEXT("throwAway"), bThrowAway);
      const FSAPlayer* Receiver = Players.Find(Target);
      if (!bThrowAway && Receiver && Receiver->bHome == bHomeOffense && FMath::IsFinite(Air) && FMath::Abs(Air) <= 100.f) {
        // Use the visual pass destination already used by the ball animator, not a new tracking point.
        NflCameraReceiver = F;
        NflCameraDestination = Spot;
      }
    }
    Act(Passer, TEXT("qb_overhand"));
    Focus(Passer);
    Focus(Target);
    BallTo(Spot + FVector(0, 0, 150), 0.6f + FMath::Max(0.f, Air) / 40.f, 100.f + FMath::Max(0.f, Air) * 20.f);
    TraceX(TEXT("PASS_X"), BallGoal);
  } else if (Kind == TEXT("PASS_COMPLETE")) { const FString R = Str(P, TEXT("receiver")); Carrier = EventX.IsValid() ? Ensure(R, Field(X, 26.665f)) : Figure(R); Act(R, TEXT("ps_catch_hands")); Focus(R); }
  else if (Kind == TEXT("INTERCEPTION") || Kind == TEXT("FUMBLE_RECOVERY")) {
    NflCameraReceiver.Reset();
    Carrier = EventX.IsValid() ? Ensure(By, Field(X, 26.665f)) : Figure(By);
    if (Carrier && EventX.IsValid()) {
      FVector Contact = Field(X, 26.665f);
      Contact.Y = Carrier->GetActorLocation().Y;  // no lateral tracking in the event
      Carrier->MoveTo(Contact, 950);
      if (Kind == TEXT("INTERCEPTION")) TraceX(TEXT("INTERCEPTION_X"), Contact);
    }
    if (Kind == TEXT("INTERCEPTION")) Act(By, TEXT("ps_interception"));
    Focus(By);
  }
  else if (Kind == TEXT("PASS_BREAKUP")) { Act(By, TEXT("ps_swat")); Focus(By); }
  else if (Kind == TEXT("FUMBLE") && Ball) {
    if (EventX.IsValid()) BallTo(Field(X, 24, 20), .5f, 150);
    else BallTo(Ball->GetRelativeLocation(), .18f, 45.f);  // release in place if the event has no usable coordinate
  }
  else if (Kind == TEXT("TACKLE") || Kind == TEXT("SACK")) {
    const FString Victim = Kind == TEXT("SACK") ? Str(P, TEXT("qb")) : CarrierId;
    float Y = 26.665f;
    ASAFigure* V = EventX.IsValid() ? Ensure(Victim, Field(X, Y)) : Figure(Victim);
    if (V) {
      Y = V->GetActorLocation().Y / 91.44f + 26.665f;
      if (EventX.IsValid()) V->MoveTo(Field(X, Y), 900);
      V->Fall(); Carrier = V;
    }
    ASAFigure* T = EventX.IsValid() ? Ensure(By, Field(X + 3, Y)) : Figure(By);
    if (T) { if (EventX.IsValid()) T->MoveTo(Field(X + .8f, Y), 1100); T->Act(TEXT("ag_wrap_tackle")); }
    Focus(Victim);
    Focus(By);
  } else if (Kind == TEXT("TOUCHDOWN")) { if (ASAFigure* F = Figure(By)) { F->MoveTo(Field(Str(P, TEXT("side")) == TEXT("def") ? 5 : 115, 26.665f), 1100); F->Act(TEXT("gs_arms_up")); Carrier = F; Focus(By); } }
  else if (Kind == TEXT("PUNT")) { BallTo(Field(FMath::Min(115.f, Los + 45), 26.665f, 20), 2.5f, 1800); TraceX(TEXT("PUNT_X"), BallGoal); }
  else if (Kind == TEXT("FIELD_GOAL")) { BallTo(Field(120, 26.665f, 500), 2.f, 900); TraceX(TEXT("FG_X"), BallGoal); }
  else if (Kind == TEXT("WHISTLE") || Kind == TEXT("PLAY_END")) {
    for (const auto& It : Figures) It.Value->NflWhistle();
    const bool bWhistle = Kind == TEXT("WHISTLE");
    // Kick events get a PLAY_END at the same engine time; keep their existing visual arc.
    if (!bWhistle && bNflKickPresentation) return;
    bNflDeadBall = true;
    Carrier = nullptr;
    if (!Ball) return;
    const FVector Before = Ball->GetRelativeLocation();
    FVector Spot = Before;
    const FSpatialValue Stop = bWhistle ? SpatialValue(P, TEXT("spotX"), 0., 120.) : FSpatialValue{};
    SpatialCaption = Stop.IsValid() ? TEXT("Bola parada: jarda do simulador. Posição lateral ilustrativa.") : TEXT("");
    if (Stop.IsValid()) {
      // The engine supplies a down result on the drive axis, not XY tracking or the next snap.
      Spot.X = Field(Stop.Value, 26.665f).X;
      Spot.Z = 20.f;
      TraceX(TEXT("WHISTLE_X"), Spot);
    }
    // End both carrier follow and any in-flight arc; missing/invalid spots do not move the ball.
    BallFrom = BallGoal = Spot;
    BallT = 1.f;
    BallArc = 0.f;
    Ball->SetRelativeLocation(Spot);
    TraceDead(TEXT("lock"), Stop.IsValid() ? TEXT("engine") : SpatialType(Stop.State), Before);
    TraceSpatial(TEXT("NFL_STOP"), Stop.State, ESpatialState::Missing, Spot, 0.f, !SpatialCaption.IsEmpty());
  }
}

void ASAStage::Apply(const TSharedPtr<FJsonObject>& Msg) {
  const FString Kind = Str(Msg, TEXT("kind"));
  if (Kind == TEXT("SA_TEST_HUD_NEXT") && Bridge->IsReplayFile() && FParse::Param(FCommandLine::Get(), TEXT("SATestHudLayout"))) {
    if (APlayerController* PC = GetWorld()->GetFirstPlayerController())
      if (ASAHud* HUD = Cast<ASAHud>(PC->GetHUD())) HUD->CycleLayout();
    return;
  }
  TSharedPtr<FJsonObject> P = Obj(Msg, TEXT("payload"));
  if (!P) P = MakeShared<FJsonObject>();
  if (const auto Score = Obj(Msg, TEXT("score"))) { HomeScore = static_cast<int32>(Num(Score, TEXT("home"))); AwayScore = static_cast<int32>(Num(Score, TEXT("away"))); }
  // Duplicate scoring snapshots still carry the score; do not replay the runner or ticker.
  if (Sport == TEXT("mlb") && Kind == TEXT("RUN_SCORES")) {
    const FString Runner = Str(P, TEXT("runner"));
    const FString Stamp = FString::Printf(TEXT("%s:%d:%d:%d:%d"), *Runner, static_cast<int32>(Num(P, TEXT("inning"))),
                                         Str(P, TEXT("half")) == TEXT("bottom"), HomeScore, AwayScore);
    if (MlbScoreStamps.Contains(Stamp)) {
      if (bTraceMlbScore) UE_LOG(LogTemp, Display, TEXT("SA_MLB_SCORE_DUP id=%s"), *Runner);
      return;
    }
    MlbScoreStamps.Add(Stamp);
  }
  if (Sport == TEXT("mlb")) ApplyMlb(Kind, P);
  else if (Sport == TEXT("nhl")) ApplyNhl(Kind, P);
  else if (Sport == TEXT("nfl")) ApplyNfl(Kind, P);

  // narração curta: só o que o evento traz
  static const TMap<FString, FString> Names = {
    {TEXT("INNING_START"), TEXT("Começa a meia entrada")}, {TEXT("INNING_END"), TEXT("Fim da meia entrada")}, {TEXT("STRIKE"), TEXT("Strike")}, {TEXT("BALL"), TEXT("Bola")}, {TEXT("FOUL"), TEXT("Foul")}, {TEXT("CONTACT"), TEXT("Rebateu")}, {TEXT("HIT"), TEXT("Rebatida")}, {TEXT("OUT"), TEXT("Eliminado")}, {TEXT("HOME_RUN"), TEXT("HOME RUN")}, {TEXT("WALK"), TEXT("Walk")}, {TEXT("STRIKEOUT"), TEXT("Strikeout")}, {TEXT("RUN_SCORES"), TEXT("Corrida anotada")}, {TEXT("STOLEN_BASE"), TEXT("Base roubada")}, {TEXT("PITCHING_CHANGE"), TEXT("Troca de arremessador")}, {TEXT("ERROR"), TEXT("Erro da defesa")},
    {TEXT("PERIOD_START"), TEXT("Começa o período")}, {TEXT("PERIOD_END"), TEXT("Fim do período")}, {TEXT("FACEOFF"), TEXT("Faceoff")}, {TEXT("SHOT"), TEXT("Chute")}, {TEXT("SAVE"), TEXT("Defesa")}, {TEXT("GOAL"), TEXT("GOL")}, {TEXT("MISS"), TEXT("Para fora")}, {TEXT("BLOCK"), TEXT("Bloqueio")}, {TEXT("PENALTY"), TEXT("Falta")}, {TEXT("POWER_PLAY"), TEXT("Power play")}, {TEXT("TAKEAWAY"), TEXT("Roubada de disco")}, {TEXT("BREAKAWAY"), TEXT("Contra-ataque")}, {TEXT("ICING"), TEXT("Icing")}, {TEXT("SHOOTOUT"), TEXT("Shootout")}, {TEXT("GOALIE_PULLED"), TEXT("Goleiro sacado")},
    {TEXT("PASS_COMPLETE"), TEXT("Passe completo")}, {TEXT("INCOMPLETE"), TEXT("Passe incompleto")}, {TEXT("HANDOFF"), TEXT("Corrida")}, {TEXT("TACKLE"), TEXT("Tackle")}, {TEXT("SACK"), TEXT("SACK")}, {TEXT("TOUCHDOWN"), TEXT("TOUCHDOWN")}, {TEXT("INTERCEPTION"), TEXT("Interceptação")}, {TEXT("FUMBLE"), TEXT("Fumble")}, {TEXT("QUARTER_END"), TEXT("Fim do quarto")}};
  FString Text = Str(P, TEXT("text"));
  if (Text.IsEmpty()) {
    const FString* N = Names.Find(Kind);
    if (!N) return;
    Text = *N;
    for (const TCHAR* Key : {TEXT("by"), TEXT("receiver"), TEXT("on"), TEXT("goalie"), TEXT("batter"), TEXT("carrier"), TEXT("winner"), TEXT("runner"), TEXT("to")}) {
      if (const FSAPlayer* Q = Players.Find(Str(P, Key))) { Text += TEXT(" — ") + Q->Name; break; }
    }
  }
  Ticker.Add(Text);
  while (Ticker.Num() > 6) Ticker.RemoveAt(0);
}

// -- por quadro -----------------------------------------------------------------------------------------
void ASAStage::TogglePlaybackPause() {
  bPaused = !bPaused;
  Bridge->SetPaused(bPaused);
  if (bTracePacing) UE_LOG(LogTemp, Display, TEXT("SA_PACE_%s active=%.4f"), bPaused ? TEXT("PAUSE") : TEXT("RESUME"), PaceActive);
}

void ASAStage::ChangePlaybackRate(float Factor) {
  Rate = FMath::Clamp(Rate * Factor, .25f, 16.f);
  Bridge->SetRate(Rate);
  if (bTracePacing) UE_LOG(LogTemp, Display, TEXT("SA_PACE_RATE rate=%.2f"), Rate);
}

void ASAStage::Tick(float DeltaSeconds) {
  Super::Tick(DeltaSeconds);
  if (APlayerController* PC = GetWorld()->GetFirstPlayerController()) {
    if (PC->WasInputKeyJustPressed(EKeys::SpaceBar)) TogglePlaybackPause();
    if (PC->WasInputKeyJustPressed(EKeys::Up) || PC->WasInputKeyJustPressed(EKeys::Add)) ChangePlaybackRate(2.f);
    if (PC->WasInputKeyJustPressed(EKeys::Down) || PC->WasInputKeyJustPressed(EKeys::Subtract)) ChangePlaybackRate(.5f);
  }
  if (bTracePacing) {
    PaceWall += DeltaSeconds;
    static const bool bTestControls = FParse::Param(FCommandLine::Get(), TEXT("SATestPaceControls"));
    if (bTestControls && PaceControlPhase == 0 && PaceWall >= .34) {
      TogglePlaybackPause();
      ++PaceControlPhase;
    } else if (bTestControls && PaceControlPhase == 1 && PaceWall >= 1.30) {
      ChangePlaybackRate(2.f);
      TogglePlaybackPause();
      ++PaceControlPhase;
    }
    if (!bPaused) PaceActive += DeltaSeconds;
  }
  Bridge->Tick(DeltaSeconds);
  if (!MlbScorers.IsEmpty()) UpdateMlbScorers(DeltaSeconds);

  // Opt-in test: wall-clock intervals between consecutive stage ticks, not GPU timings.
  // Skip initialization and stop before the screenshot. No per-frame work when disabled.
  if (bFrameProbe && Ball && !Sport.IsEmpty()) {
    const double Now = FPlatformTime::Seconds();
    if (ProbeStart == 0.0) ProbeStart = Now;
    const double Elapsed = Now - ProbeStart;
    if (Elapsed >= 10.0) {
      bFrameProbe = false;
      ProbeFramesMs.Sort();
      const int32 N = ProbeFramesMs.Num();
      if (N > 0) {
        const float Median = (ProbeFramesMs[N / 2] + ProbeFramesMs[(N - 1) / 2]) * .5f;
        const int32 P95 = FMath::Clamp(FMath::CeilToInt(N * .95f) - 1, 0, N - 1);
        UE_LOG(LogTemp, Display, TEXT("SA_FRAME_PROBE %s samples=%d median_ms=%.3f p95_ms=%.3f"), *Sport, N, Median, ProbeFramesMs[P95]);
      }
    } else if (ProbePrevious >= ProbeStart + 3.0 && ProbeFramesMs.Num() < 4096) {
      ProbeFramesMs.Add(static_cast<float>((Now - ProbePrevious) * 1000.0));
    }
    ProbePrevious = Now;
  }


  // Presentation time is separate from bridge and match clocks. Rate changes apply to
  // the remaining hold, not only to the next event. Never accrue time while paused.
  if (!bPaused) PresentationHold = FMath::Max(0.f, PresentationHold - DeltaSeconds * FMath::Sqrt(Rate));
  if (!bPaused && !Sport.IsEmpty() && PresentationHold <= 0.f && QueueRead < Queue.Num()) {
    const TSharedPtr<FJsonObject> Next = MoveTemp(Queue[QueueRead++]);
    const int32 Pending = Queue.Num() - QueueRead;
    const int32 PreviousHome = HomeScore, PreviousAway = AwayScore;
    Apply(Next);
    // Ramp smoothly under pressure without collapsing into near-instant consecutive frames.
    // Important beats stay readable, and each frame presents at most one event.
    const FString Kind = Str(Next, TEXT("kind"));
    const bool bKeyBeat = HomeScore != PreviousHome || AwayScore != PreviousAway ||
      Kind == TEXT("WHISTLE") || Kind == TEXT("QUARTER_END") ||
      Kind == TEXT("PERIOD_END") || Kind == TEXT("INNING_END");
    PresentationHold = FMath::Lerp(.40f, .18f, FMath::SmoothStep(8.f, 40.f, static_cast<float>(Pending)));
    if (bKeyBeat) PresentationHold = FMath::Max(PresentationHold, .28f);
    if (Pending == 0) { Queue.Reset(); QueueRead = 0; }
    else if (QueueRead >= 128 && QueueRead >= Pending) {
      Queue.RemoveAt(0, QueueRead, EAllowShrinking::No);
      QueueRead = 0;
    }
    if (bTracePacing) UE_LOG(LogTemp, Display, TEXT("SA_PACE_EVENT seq=%lld kind=%s home=%d away=%d active=%.4f"),
      static_cast<int64>(Num(Next, TEXT("seq"))), *Kind, HomeScore, AwayScore, PaceActive);
  }
  if (!bPaused && Complete && QueueRead == Queue.Num() && PresentationHold <= 0.f && FinalText.IsEmpty()) {
    const auto Score = Obj(Obj(Complete, TEXT("result")), TEXT("score"));
    HomeScore = static_cast<int32>(Num(Score, TEXT("home")));
    AwayScore = static_cast<int32>(Num(Score, TEXT("away")));
    if (bTracePacing) UE_LOG(LogTemp, Display, TEXT("SA_PACE_FINAL home=%d away=%d active=%.4f"), HomeScore, AwayScore, PaceActive);
    FinalText = FString::Printf(TEXT("FIM  %s %d x %d %s"), *AwayAbbr, AwayScore, HomeScore, *HomeAbbr);
  }

  for (const auto& It : Figures) It.Value->SetCarrying(Sport == TEXT("nfl") && It.Value == Carrier);

  if (Ball) {
    if (Sport == TEXT("nhl") && !bPaused) TickNhlPuckFlow();
    if (Carrier) Ball->SetRelativeLocation(Carrier->GetActorLocation() + Carrier->GetActorForwardVector() * 40 + FVector(0, 0, Sport == TEXT("nhl") ? 8 : 150));
    else {
      BallT = FMath::Min(1.f, BallT + (bPaused ? 0.f : DeltaSeconds / BallDur));
      Ball->SetRelativeLocation(FMath::Lerp(BallFrom, BallGoal, BallT) + FVector(0, 0, BallArc * 4 * BallT * (1 - BallT)));
    }
  }

  if (Sport == TEXT("nhl") && Ball && !bPaused) {
    const FVector Puck = Ball->GetRelativeLocation();
    if (ASAFigure* G = NhlHomeGoalie.Get()) G->NhlTrackPuck(Puck, DeltaSeconds, !bNhlPlayStopped, bTraceNhlCrease);
    if (ASAFigure* G = NhlAwayGoalie.Get()) G->NhlTrackPuck(Puck, DeltaSeconds, !bNhlPlayStopped, bTraceNhlCrease);
  }

  if (APlayerController* PC = GetWorld()->GetFirstPlayerController()) {
    if (PC->GetViewTarget() != Camera) PC->SetViewTarget(Camera);
    if (PC->WasInputKeyJustPressed(EKeys::C)) AdvanceCamera();
    if (PC->WasInputKeyJustPressed(EKeys::H))
      if (ASAHud* HUD = Cast<ASAHud>(PC->GetHUD())) HUD->CycleLayout();
    if (PC->WasInputKeyJustPressed(EKeys::Escape)) {
      if (FinalText.IsEmpty()) Bridge->Cancel();
      UKismetSystemLibrary::QuitGame(this, PC, EQuitPreference::Quit, false);
    }
  }

  if (Camera && Ball) {
    const FVector B = Ball->GetRelativeLocation();
    FVector Eye, Aim;
    float Fov = 70.f;
    static const bool bLegacyMlbCam = FParse::Param(FCommandLine::Get(), TEXT("SALegacyMlbCamera"));
    static const bool bLegacyNflCam = FParse::Param(FCommandLine::Get(), TEXT("SALegacyNflCamera"));
    static const bool bLegacyNhlCam = FParse::Param(FCommandLine::Get(), TEXT("SALegacyNhlCamera"));
    bool bMlbTracking = Sport == TEXT("mlb") && CameraMode == 1 && !bLegacyMlbCam;
    bool bNhlTracking = Sport == TEXT("nhl") && CameraMode != 2 && !bLegacyNhlCam;
    bool bNflBroadcast = Sport == TEXT("nfl") && CameraMode != 2 && !bLegacyNflCam;
    const ASAFigure* NflSubject = Sport == TEXT("nfl") ? NflCameraReceiver.Get() : nullptr;
    const FVector NflLine = Sport == TEXT("nfl") ? Yd(NflFieldX(Los, bHomeOffense), 26.665f, 25.f) : FVector::ZeroVector;
    const float Dt = FMath::Clamp(DeltaSeconds, 0.f, .05f);
    // Follow the rendered ball, not an invented tracking coordinate.
    const FVector Focus = BallT < 1.f ? FMath::Lerp(B, BallGoal, 0.22f) : B;
    if (Sport == TEXT("mlb")) {
      const float Depth = FMath::Clamp(static_cast<float>(Focus.X), 0.f, 9500.f);
      const float Side = FMath::Clamp(static_cast<float>(Focus.Y), -3200.f, 3200.f);
      if (CameraMode == 2) { Eye = Dia(0, 185, 18500); Aim = Dia(0, 185); Fov = 76.f; }
      else if (bMlbTracking) {
        // Framing uses the rendered ball only. Sideways travel also opens the shot, notably on fouls.
        const float LiveDepth = FMath::Clamp(static_cast<float>(B.X), 0.f, 11000.f);
        const float LiveSide = FMath::Clamp(static_cast<float>(B.Y), -6100.f, 6100.f);
        const float Demand = FMath::Max(LiveDepth, FMath::Abs(LiveSide) * .95f);
        const float Blend = FMath::SmoothStep(1400.f, 4700.f, Demand);
        const float Dolly = FMath::Clamp((LiveDepth - 1550.f) * .51f, 0.f, 3950.f);
        const FVector CloseEye = Dia(0, -70, 1300);
        const FVector CloseAim = Dia(0, 55, 115);
        const FVector OpenEye = Dia(0, -90, 3500) + FVector(Dolly, LiveSide * .32f, Dolly * .68f);
        const FVector OpenAim = Dia(0, 100, 95) + FVector(Dolly, LiveSide * .80f, FMath::Clamp((B.Z-125.0)*.36,0.0,1700.0));
        Eye = FMath::Lerp(CloseEye, OpenEye, Blend);
        Aim = FMath::Lerp(CloseAim, OpenAim, Blend);
        Fov = FMath::Lerp(68.f, 79.f, Blend);
      } else if (CameraMode == 1 && Depth < 2400.f) {
        Eye = Dia(0, -70, 1300); Aim = Dia(0, 55, 115); Fov = 68.f;
      } else {
        const float Follow = FMath::Clamp((Depth - 1600.f) * 0.45f, 0.f, 3000.f);
        Eye = Dia(0, -90, 3500) + FVector(Follow, Side * 0.38f, Follow * 0.65f);
        Aim = Dia(0, 100, 85) + FVector(Follow, Side * 0.75f, 0);
        Fov = 79.f;
      }
    } else if (bNflBroadcast) {
      // Keep the line as a visual anchor; include both ball and the rendered receiver lane on a pass.
      const bool bAlt = CameraMode == 1;
      const double Direction = bHomeOffense ? 1. : -1.;
      const FVector Live = bNflCameraAtLine ? NflLine : B;
      double MinX = FMath::Min(NflLine.X, Live.X), MaxX = FMath::Max(NflLine.X, Live.X);
      double MinY = FMath::Min(0., Live.Y), MaxY = FMath::Max(0., Live.Y);
      if (NflSubject) {
        const FVector Runner = NflSubject->GetActorLocation();
        const FVector Dest = NflCameraDestination;
        MinX = FMath::Min3(MinX, Runner.X, Dest.X); MaxX = FMath::Max3(MaxX, Runner.X, Dest.X);
        MinY = FMath::Min3(MinY, Runner.Y, Dest.Y); MaxY = FMath::Max3(MaxY, Runner.Y, Dest.Y);
      }
      const double Span = FMath::Clamp(MaxX-MinX, 0., 9000.);
      const double Wide = FMath::SmoothStep(950., 5600., Span);
      const double X = (MinX+MaxX)*.5 + Direction * FMath::Lerp(360., 0., Wide);
      const double Y = FMath::Clamp((MinY+MaxY)*.5,-1250.,1250.);
      const double Loft = FMath::Clamp((Live.Z-150.)*.30,0.,750.);
      Eye = FVector(X - (bAlt ? Direction*640. : 0.), (bAlt ? -3550. : -3900.) - 920.*Wide + .18*Y,
                    (bAlt ? 3160. : 3330.) + 2050.*Wide);
      Aim = FVector(X,Y,85.+Loft);
      Fov = 75.f + 10.f*static_cast<float>(Wide);
    } else if (bNhlTracking) {
      // Filter the actual scene puck, never the next animated destination or a player prediction.
      const FVector Puck(FMath::Clamp(B.X,-3048.0,3048.0), FMath::Clamp(B.Y,-1295.4,1295.4), 0);
      const float Edge = FMath::SmoothStep(790.f,1200.f,static_cast<float>(FMath::Abs(Puck.Y)));
      const bool bSettled = NhlPuckPhase == ENhlPuckPhase::Covered || NhlPuckPhase == ENhlPuckPhase::Saved;
      if (LastCameraMode != CameraMode || LastCameraSport != Sport) NhlCameraAnchor = Puck;
      else {
        const FVector Delta = Puck - NhlCameraAnchor;
        const double DeadZone = FMath::Lerp(45.,175.,static_cast<double>(Edge)) + (bSettled ? 35. : 0.);
        if (Delta.Size() > DeadZone) {
          const FVector Overshoot = Delta - Delta.GetSafeNormal()*DeadZone;
          NhlCameraAnchor += (Overshoot * (1.0-FMath::Exp(-(bSettled ? 3.2 : 5.4)*Dt))).GetClampedToMaxSize(5750.f*Dt);
        }
      }
      const float End = FMath::SmoothStep(2180.f,2790.f,static_cast<float>(FMath::Abs(NhlCameraAnchor.X)));
      const float SideSign = NhlCameraAnchor.X < 0. ? -1.f : 1.f;
      const bool bOblique = CameraMode == 1;
      const float Open = FMath::Max(.64f*Edge,End);
      const double GoalX = Rink(SideSign < 0.f ? SANhl::HomeGoalX : SANhl::AwayGoalX, SANhl::CenterY).X;
      const double EyeX = bOblique ? FMath::Lerp(NhlCameraAnchor.X-1450.,NhlCameraAnchor.X-SideSign*930.,End)
                                  : NhlCameraAnchor.X - End * SideSign * 510.;
      Eye = FVector(EyeX, (bOblique ? -2310. : -2700.) - 250. * Open, (bOblique ? 1830. : 2100.) + 630. * Open);
      Aim = FVector(FMath::Lerp(NhlCameraAnchor.X, GoalX, .20f*End), NhlCameraAnchor.Y * (.61+.23*Open), 65.);
      Fov = (bOblique ? 68.f : 72.f) + 8.f * Open;
    } else {
      const bool bIce = Sport == TEXT("nhl");
      const float Follow = FMath::Clamp(static_cast<float>(Focus.X), bIce ? -2450.f : -4700.f, bIce ? 2450.f : 4700.f);
      const float Side = FMath::Clamp(static_cast<float>(Focus.Y), bIce ? -1250.f : -2400.f, bIce ? 1250.f : 2400.f);
      if (CameraMode == 1) {
        // Oblique elevated replay angle; stay above the near boards and athletes.
        Eye = FVector(Follow - (bIce ? 1450.f : 2350.f), bIce ? -2200.f : -3100.f, bIce ? 1700.f : 2300.f);
        Aim = FVector(Follow, Side * 0.65f, 65.f); Fov = 68.f;
      } else if (CameraMode == 2) {
        Eye = FVector(0, -100, bIce ? 5600 : 9900); Aim = FVector::ZeroVector; Fov = 75.f;
      } else {
        Eye = FVector(Follow, bIce ? -2700 : -3600, bIce ? 2100 : 3200);
        Aim = FVector(Follow, Side * 0.65f, 55.f); Fov = bIce ? 72.f : 78.f;
      }
    }
    // Explicit screenshot-only equipment inspection; normal cameras unchanged.
    if (ShotTimer > 0.f && Sport == TEXT("nfl") && FParse::Param(FCommandLine::Get(), TEXT("SATestHelmet")) && Figures.Num() > 0) {
      TArray<FString> Ids; Figures.GetKeys(Ids); Ids.Sort();
      if (ASAFigure* Subject = Figure(Ids[0])) {
        bNflBroadcast = false;
        Aim = Subject->GetActorLocation() + FVector(0,0,168);
        Eye = Aim + Subject->GetActorForwardVector()*180.f + Subject->GetActorRightVector()*(CameraMode == 1 ? 35.f : 190.f) + FVector(0,0,20);
      }
    }
    if (ShotTimer > 0.f && Sport == TEXT("nhl") && FParse::Param(FCommandLine::Get(), TEXT("SATestGoalie"))) {
      TArray<FString> Ids; Figures.GetKeys(Ids); Ids.Sort();
      for (const FString& Id : Ids) {
        const auto* P = Players.Find(Id);
        if (!P || P->Pos != TEXT("G")) continue;
        if (ASAFigure* Subject = Figure(Id)) {
          bNhlTracking = false;
          Aim = Subject->GetActorLocation() + FVector(0,0,110);
          Eye = Aim + Subject->GetActorForwardVector()*420.f + Subject->GetActorRightVector()*(CameraMode == 1 ? 140.f : -230.f) + FVector(0,0,120);
          Camera->SetActorLocationAndRotation(Eye, (Aim-Eye).Rotation());
          break;
        }
      }
    }
    if (ShotTimer > 0.f && Sport == TEXT("mlb") && FParse::Param(FCommandLine::Get(), TEXT("SATestCatcher"))) {
      TArray<FString> Ids; Figures.GetKeys(Ids); Ids.Sort();
      for (const FString& Id : Ids) {
        const auto* P = Players.Find(Id);
        if (!P || P->Pos != TEXT("C")) continue;
        if (ASAFigure* Subject = Figure(Id)) {
          if (!Subject->GetActorLocation().Equals(Dia(0,-6),150)) continue;
          bMlbTracking = false;
          Aim = Subject->GetActorLocation() + FVector(0,0,145);
          Eye = Aim + Subject->GetActorForwardVector()*(CameraMode == 1 ? 580.f : 300.f) + Subject->GetActorRightVector()*(CameraMode == 1 ? 160.f : 540.f) + FVector(0,0,170);
          Camera->SetActorLocationAndRotation(Eye, (Aim-Eye).Rotation());
          break;
        }
      }
    }
    const ASAFigure* MlbSubject = MlbShotActor.Get();
    if (MlbSubject) {
      bMlbTracking = false;
      Aim = FMath::Lerp(MlbSubject->GetActorLocation() + FVector(0,0,125), B, .36);
      Eye = Aim + (bMlbContactShot ? FVector(-180,850,275) : FVector(180,760,250));
      Fov = 72.f;
    }
    // Cut on explicit camera selection instead of flying through the venue.
    const bool bCut = MlbSubject || LastCameraMode != CameraMode || LastCameraSport != Sport;
    const FVector Previous = Camera->GetActorLocation();
    const FQuat PreviousView = Camera->GetActorQuat();
    UCameraComponent* Lens = Camera->GetCameraComponent();
    const float PreviousFov = Lens->FieldOfView;
    // Bound a hitch to one short step. Explicit camera selection and inspection retain cuts.
    const bool bSmooth = bMlbTracking || bNhlTracking || bNflBroadcast;
    FVector At = bCut ? Eye : bSmooth
      ? Previous + ((Eye - Previous) * (1.f - FMath::Exp(-4.7f*Dt))).GetClampedToMaxSize((bNhlTracking ? 4600.f : bNflBroadcast ? 6300.f : 5200.f)*Dt)
      : FMath::VInterpTo(Previous, Eye, DeltaSeconds, 3.5f);
    const FRotator Look = (Aim - At).Rotation();
    FRotator View = bCut ? Look : FMath::RInterpTo(Camera->GetActorRotation(), Look, DeltaSeconds, 5.f);
    float NextFov = bCut ? Fov : FMath::FInterpTo(PreviousFov, Fov, DeltaSeconds, 3.f);
    if (bSmooth && !bCut) {
      const FQuat Desired = Look.Quaternion();
      const double Angle = PreviousView.AngularDistance(Desired);
      const double Fraction = FMath::Min(1.0 - FMath::Exp(-6.8 * Dt), FMath::DegreesToRadians((bNhlTracking ? 62.0 : bNflBroadcast ? 70.0 : 85.0) * Dt) / FMath::Max(Angle, 1.e-6));
      View = FQuat::Slerp(PreviousView, Desired, Fraction).Rotator();
      const float ZoomStep = (bNhlTracking ? 14.f : bNflBroadcast ? 25.f : 24.f)*Dt;
      NextFov = PreviousFov + FMath::Clamp((Fov - PreviousFov) * (1.f - FMath::Exp(-4.f*Dt)), -ZoomStep, ZoomStep);
    }
    Camera->SetActorLocationAndRotation(At, View);
    Lens->SetFieldOfView(NextFov);
    const bool bTraceMlb = Sport == TEXT("mlb") && TraceMlbCamera(), bTraceNhl = Sport == TEXT("nhl") && TraceNhlCamera();
    const bool bTraceNfl = Sport == TEXT("nfl") && TraceNflCamera();
    if (bTraceMlb || bTraceNhl || bTraceNfl) {
      int32 W = 1280, H = 720;
      if (const APlayerController* Controller = GetWorld()->GetFirstPlayerController()) Controller->GetViewportSize(W, H);
      const double HX = FMath::Tan(FMath::DegreesToRadians(NextFov*.5));
      const double HY = HX * (W > 0 && H > 0 ? static_cast<double>(H)/W : 9.0/16.0);
      const auto InFrame = [&](const FVector& Point) {
        const FVector Local = View.UnrotateVector(Point - At);
        return Local.X > 1.0 && FMath::Abs(Local.Y) < Local.X*HX && FMath::Abs(Local.Z) < Local.X*HY;
      };
      if (bTraceMlb) UE_LOG(LogTemp, Display, TEXT("SA_MLB_CAMERA_FRAME mode=%d cut=%d dt=%.5f d=%.3f turn=%.3f zoom=%.3f z=%.2f fov=%.2f yaw=%.2f ball=%d plate=%d"),
             CameraMode, bCut, DeltaSeconds, FVector::Distance(At, Previous),
             FMath::RadiansToDegrees(PreviousView.AngularDistance(View.Quaternion())), FMath::Abs(NextFov-PreviousFov),
             At.Z, NextFov, View.Yaw, InFrame(B), InFrame(Dia(0,0)));
      if (bTraceNhl) UE_LOG(LogTemp, Display, TEXT("SA_NHL_CAMERA_FRAME mode=%d cut=%d dt=%.5f d=%.3f turn=%.3f zoom=%.3f px=%.2f py=%.2f eyeZ=%.2f yaw=%.2f puck=%d net=%d phase=%d"),
             CameraMode, bCut, DeltaSeconds, FVector::Distance(At, Previous),
             FMath::RadiansToDegrees(PreviousView.AngularDistance(View.Quaternion())), FMath::Abs(NextFov-PreviousFov), B.X, B.Y, At.Z,
             View.Yaw, InFrame(B), InFrame(Rink(B.X < 0. ? SANhl::HomeGoalX : SANhl::AwayGoalX, SANhl::CenterY, 65.f)), static_cast<int32>(NhlPuckPhase));
      if (bTraceNfl) UE_LOG(LogTemp, Display, TEXT("SA_NFL_CAMERA_FRAME mode=%d cut=%d dt=%.5f d=%.3f turn=%.3f zoom=%.3f line=%d ball=%d receiver=%d landing=%d home=%d lineX=%.2f targetX=%.2f"),
             CameraMode, bCut, DeltaSeconds, FVector::Distance(At, Previous), FMath::RadiansToDegrees(PreviousView.AngularDistance(View.Quaternion())),
             FMath::Abs(NextFov-PreviousFov), InFrame(NflLine), InFrame(B), NflSubject && InFrame(NflSubject->GetActorLocation() + FVector(0,0,100)),
             NflSubject && InFrame(NflCameraDestination), bHomeOffense, NflLine.X, NflSubject ? NflCameraDestination.X : NflLine.X);
    }
    if (bCut && ShotTimer > 0.f) UE_LOG(LogTemp, Display, TEXT("SA_CAMERA %s mode=%d fov=%.0f"), *Sport, CameraMode, Fov);
    LastCameraMode = CameraMode;
    LastCameraSport = Sport;
  }

  if (ShotTimer > 0) {
    ShotTimer -= DeltaSeconds;
    if (ShotTimer <= 0) {
      FString File = TEXT("sa_shot");
      FParse::Value(FCommandLine::Get(), TEXT("-SAShotName="), File);
      FScreenshotRequest::RequestScreenshot(File, true, false);
      FTimerHandle Handle;
      GetWorld()->GetTimerManager().SetTimer(Handle, [this]() { UKismetSystemLibrary::QuitGame(this, nullptr, EQuitPreference::Quit, false); }, 2.f, false);
    }
  }
}
