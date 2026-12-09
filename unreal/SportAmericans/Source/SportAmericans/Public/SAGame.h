#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "SAGame.generated.h"

class UStaticMesh;
class UStaticMeshComponent;
class USkeletalMeshComponent;
class UAnimSequence;
class UMaterialInterface;
class ACameraActor;
class UMatchBridgeClient;
class FJsonObject;
enum class EMlbRouteOrder : uint8 { Advance, Hold, Return };

// Atleta importado do Blender (Content/Athletes). Corre até um alvo e toca clipes; o movimento é ILUSTRATIVO.
UCLASS()
class ASAFigure : public AActor {
  GENERATED_BODY()
 public:
  ASAFigure();
  void Dress(const FString& InSport, const FString& Position, const FLinearColor& Shirt, const FLinearColor& Trim, const FString& Jersey);
  void MoveTo(const FVector& Where, float Speed = 600.f) { MlbRoute.Reset(); MlbLastBase = INDEX_NONE; Target = Where; MaxSpeed = Speed; }
  void Place(const FVector& Where) { MlbRoute.Reset(); MlbLastBase = INDEX_NONE; Target = Where; SetActorLocation(Where); }
  void Act(const TCHAR* Clip);                              // toca uma vez e volta à locomoção
  void Fall() { Act(TEXT("ag_wrap_victim")); }
  void SetStance(const TCHAR* Clip) { Stance = Clip; }      // pose parada
  void NflReady(const TCHAR* Clip, const FVector& Aim);
  void NflSnap(const TCHAR* Action, bool bBackpedal);
  void NflWhistle();
  void NhlStop();
  void NhlSetCrease(bool bHome);
  void NhlTrackPuck(const FVector& Puck, float DeltaSeconds, bool bSlide, bool bTrace);
  bool MlbPitch();
  bool MlbSwing();
  void MlbBatterReady();
  bool MlbReachedHome() const { return MlbLastBase == 4 && MlbRoute.IsEmpty(); }
  bool MlbRunRoute(int32 From, int32 To, EMlbRouteOrder Order, const FString& Id);
  void SetCarrying(bool bValue) { bCarrying = bValue; }
  void Face(const FVector& Where) { SetActorRotation(FRotator(0, (Where - GetActorLocation()).Rotation().Yaw, 0)); }
  virtual void Tick(float DeltaSeconds) override;
  FString Label;

 private:
  UPROPERTY() TObjectPtr<UAnimSequence> MlbPitchClip;
  bool bMlbPitchLoaded = false;
  UPROPERTY() TObjectPtr<UAnimSequence> MlbSwingClip;
  bool bMlbSwingLoaded = false, bTraceSwing = false;
  UAnimSequence* Clip(const FString& Name) const;
  void Play(const FString& Name, bool bLoop);
  UPROPERTY() TObjectPtr<USkeletalMeshComponent> Mesh;
  FString Sport, Stance, Current;
  FVector Target = FVector::ZeroVector;
  TArray<int32> MlbRoute;
  int32 MlbLastBase = INDEX_NONE;
  FString MlbTraceRunner;
  float MaxSpeed = 600.f, Busy = 0.f;
  bool bCarrying = false;
  bool bNflBackpedal = false, bNflReady = false;
  bool bNhlGoalie = false, bNhlMoving = false;
  FVector NhlGoalCenter = FVector::ZeroVector;
  float NhlGoalInward = 1.f, NhlGoalYaw = 0.f, NhlTraceTime = 0.f;
  FRotator NflReadyFacing = FRotator::ZeroRotator;
};

struct FSAPlayer { FString Name, Jersey, Pos; bool bHome = true; };

// Monta o estádio, consome as mensagens e encena os eventos. Não calcula placar: copia o que vem nos eventos.
UCLASS()
class ASAStage : public AActor {
  GENERATED_BODY()
 public:
  ASAStage();
  virtual void BeginPlay() override;
  virtual void Tick(float DeltaSeconds) override;
  virtual void EndPlay(const EEndPlayReason::Type Reason) override;

  // lido pelo HUD
  FString HomeAbbr = TEXT("CASA"), AwayAbbr = TEXT("FORA"), Situation, Status = TEXT("Conectando..."), FinalText, ErrorText;
  FString HomeName, AwayName, SpatialCaption;
  int32 GetCameraMode() const { return CameraMode; }
  int32 HomeScore = 0, AwayScore = 0;
  TArray<FString> Ticker;
  float Rate = 1.f;
  bool bPaused = false;
  UPROPERTY() TArray<TObjectPtr<ASAFigure>> Highlight;

 private:
  void TogglePlaybackPause();
  void ChangePlaybackRate(float Factor);
  bool bTracePacing = false;
  int32 PaceControlPhase = 0;
  double PaceWall = 0., PaceActive = 0.;
  void OnBridge(const FString& Type, const TSharedPtr<FJsonObject>& Msg);
  void Setup(const TSharedPtr<FJsonObject>& Init);
  void Apply(const TSharedPtr<FJsonObject>& Msg);
  void ApplyMlb(const FString& Kind, const TSharedPtr<FJsonObject>& P);
  void ApplyNhl(const FString& Kind, const TSharedPtr<FJsonObject>& P);
  void ApplyNfl(const FString& Kind, const TSharedPtr<FJsonObject>& P);
  void BuildField();
  void BuildNflExterior();
  void BuildNhlShell(bool bImported);
  void BuildMlbBackdrop();
  void UpdateMlbScorers(float DeltaSeconds);
  void ClearMlbScorers();
  void FormationMlb(bool bHomeBats, const FString& Pitcher);
  void FormationNfl(float LosX, bool bHome);
  void FormationNhl();
  TWeakObjectPtr<ASAFigure> NhlHomeGoalie, NhlAwayGoalie;
  bool bNhlPlayStopped = false, bTraceNhlCrease = false;
  void ShiftNhl();
  void ResetNhlPuckFlow();
  void StartNhlPuckPickup();
  void TickNhlPuckFlow();
  void TraceNhlPuck(const TCHAR* Step, const FString& PuckOwner = FString()) const;
  enum class ENhlPuckPhase : uint8 { Neutral, Shot, SaveContact, Loose, Pickup, Held, Saved, Covered };
  ENhlPuckPhase NhlPuckPhase = ENhlPuckPhase::Neutral;
  FVector NhlDeflectTarget = FVector::ZeroVector;
  TWeakObjectPtr<ASAFigure> NhlPickup;
  FString NhlPickupId;
  bool bNhlDeflect = false, bNhlCover = false, bTraceNhlPuck = false;

  UStaticMeshComponent* Shape(UStaticMesh* Mesh, const FVector& Location, const FVector& Scale, const FLinearColor& Color, const FRotator& Rotation = FRotator::ZeroRotator);
  void Line(const FVector& A, const FVector& B, float Width, const FLinearColor& Color);
  ASAFigure* Figure(const FString& Id);
  ASAFigure* Spawn(const FString& Id, const FVector& Where, bool bFieldCatcher = false);
  void Retire(const FString& Id);
  void ClearFigures();
  TArray<FString> Pick(bool bHome, const TCHAR* Positions, int32 Count, const TSet<FString>& Used) const;
  void Focus(const FString& Id);
  void Act(const FString& Id, const TCHAR* Clip);
  void BallTo(const FVector& Where, float Seconds, float Arc = 0.f);

  UPROPERTY() TObjectPtr<UMatchBridgeClient> Bridge;
  UPROPERTY() TObjectPtr<UStaticMesh> Cube;
  UPROPERTY() TObjectPtr<UStaticMesh> Cylinder;
  UPROPERTY() TObjectPtr<UStaticMesh> Sphere;
  UPROPERTY() TObjectPtr<UMaterialInterface> Material;
  UPROPERTY() TObjectPtr<UStaticMeshComponent> Ball;
  UPROPERTY() TObjectPtr<ACameraActor> Camera;
  UPROPERTY() TMap<FString, TObjectPtr<ASAFigure>> Figures;
  UPROPERTY() TObjectPtr<ASAFigure> Carrier;

  FString Sport;
  TMap<FString, FSAPlayer> Players;
  TArray<TSharedPtr<FJsonObject>> Queue;
  int32 QueueRead = 0;
  float PresentationHold = 0.f;
  TSharedPtr<FJsonObject> Complete;
  TMap<FString,int32> RunnerEventBase;
  struct FMlbScorer { FString Id; TWeakObjectPtr<ASAFigure> Figure; float TimeLeft = 20.f; float HomeHold = .22f; bool bArrived = false; };
  TArray<FMlbScorer> MlbScorers;
  TSet<FString> MlbScoreStamps;
  FString MlbCurrentBatter;
  bool bTraceMlbScore = false;
  TSet<FString> OnBase;  // MLB: corredores nas bases
  FLinearColor HomeColor, AwayColor;
  FLinearColor HomeShirt, AwayShirt, HomeTrim, AwayTrim;
  FVector BallFrom, BallGoal;
  float BallT = 1.f, BallDur = 1.f, BallArc = 0.f, ShotTimer = 0.f;
  int32 CameraMode = 0, LastCameraMode = INDEX_NONE;
  int32 PitchShotIndex = 0, PitchTestCount = 0, ContactShotIndex = 0, ContactTestCount = 0;
  bool bTestMlbPitch = false;
  TWeakObjectPtr<ASAFigure> MlbShotActor;
  bool bMlbContactShot = false;
  FString LastCameraSport;
  void AdvanceCamera() { CameraMode = (CameraMode + 1) % 3; }
  FVector NhlCameraAnchor = FVector::ZeroVector;
  TWeakObjectPtr<ASAFigure> NflCameraReceiver;
  FVector NflCameraDestination = FVector::ZeroVector;
  bool bNflCameraAtLine = true;
  bool bFrameProbe = false;
  double ProbeStart = 0.0, ProbePrevious = 0.0;
  TArray<float> ProbeFramesMs;
  float Los = 35.f;
  bool bHomeOffense = true;
  bool bNflDeadBall = false, bNflKickPresentation = false;
};

UCLASS()
class ASAHud : public AHUD {
  GENERATED_BODY()
 public:
  virtual void DrawHUD() override;
  void CycleLayout();
 private:
  uint8 LayoutPreference = 0;  // 0: auto, 1: compacto, 2: completo
  uint32 LastLayoutProbe = 0;
  TWeakObjectPtr<ASAStage> Stage;
};

UCLASS()
class ASAGameMode : public AGameModeBase {
  GENERATED_BODY()
 public:
  ASAGameMode();
  virtual void BeginPlay() override;
};
