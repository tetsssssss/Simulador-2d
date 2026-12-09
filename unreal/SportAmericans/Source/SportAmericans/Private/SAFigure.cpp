#include "SAGame.h"
#include "SAMlbDiamond.h"
#include "SANhlRink.h"
#include "Animation/AnimSequence.h"
#include "Components/SkeletalMeshComponent.h"
#include "Components/TextRenderComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Math/RotationMatrix.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Engine/SkeletalMesh.h"
#include "Materials/MaterialInstanceDynamic.h"

// Caminhos gerados por unreal/tools/import_athletes.py
static FString AssetPath(const TCHAR* Folder, const TCHAR* Model, const FString& Name) {
  return FString::Printf(TEXT("/Game/Athletes/%s/%s/SkeletalMeshes/%s.%s"), Folder, Model, *Name, *Name);
}

static bool ValidJersey(const FString& Jersey) {
  if (Jersey.Len() < 1 || Jersey.Len() > 2) return false;
  for (const TCHAR C : Jersey) if (C < TEXT('0') || C > TEXT('9')) return false;
  return true;
}

ASAFigure::ASAFigure() {
  PrimaryActorTick.bCanEverTick = true;
  RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
  Mesh = CreateDefaultSubobject<USkeletalMeshComponent>(TEXT("Mesh"));
  Mesh->SetupAttachment(RootComponent);
  Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
  Mesh->VisibilityBasedAnimTickOption = EVisibilityBasedAnimTickOption::OnlyTickPoseWhenRendered;
}

void ASAFigure::Dress(const FString& InSport, const FString& Position, const FLinearColor& Shirt, const FLinearColor& Trim, const FString& Jersey) {
  Sport = InSport;
  bNhlGoalie = Sport == TEXT("nhl") && Position == TEXT("G");
  const FString Path = Sport == TEXT("nfl") ? AssetPath(TEXT("Football"), TEXT("athlete_football_hd"), TEXT("athlete_football_hd"))
                     : Sport == TEXT("nhl") ? AssetPath(TEXT("Hockey"), TEXT("athlete_hockey_hd"), TEXT("athlete_hockey_hd"))
                     : AssetPath(TEXT("Baseball"), TEXT("athlete_baseball"), TEXT("asu_athlete"));
  USkeletalMesh* Asset = LoadObject<USkeletalMesh>(nullptr, *Path);
  if (!Asset) { UE_LOG(LogTemp, Error, TEXT("Atleta ausente: %s (rode IMPORT_UNREAL.bat)"), *Path); return; }
  Mesh->SetSkeletalMesh(Asset);

  // pinta as zonas do uniforme; pele, botas e detalhes ficam como vieram do modelo
  const TArray<FName> Slots = Mesh->GetMaterialSlotNames();
  for (int32 I = 0; I < Slots.Num(); ++I) {
    const FString Slot = Slots[I].ToString();
    const bool bShirt = Slot.Contains(TEXT("jersey")) || Slot.Contains(TEXT("helmet"));
    if (!bShirt && !Slot.Contains(TEXT("pants")) && !Slot.Contains(TEXT("trim"))) continue;
    if (UMaterialInstanceDynamic* M = Mesh->CreateAndSetMaterialInstanceDynamic(I)) M->SetVectorParameterValue(TEXT("BaseColorFactor"), bShirt ? Shirt : Trim);
  }
  if (Sport == TEXT("nfl")) {
    // Original cosmetic pieces on the existing helmet, not a replacement for the skinned shell.
    const FReferenceSkeleton& Ref = Asset->GetRefSkeleton();
    const FName Head(TEXT("head"));
    const int32 Index = Ref.FindBoneIndex(Head);
    UStaticMesh* Sphere = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    UMaterialInterface* Basic = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
    if (Index != INDEX_NONE && Sphere && Basic) {
      FTransform HeadRef = Ref.GetRefBonePose()[Index];
      for (int32 Parent = Ref.GetParentIndex(Index); Parent != INDEX_NONE; Parent = Ref.GetParentIndex(Parent))
        HeadRef *= Ref.GetRefBonePose()[Parent];
      int32 Count = 0;
      auto Detail = [&](const FVector& Center, const FVector& Scale, const FLinearColor& Tint) {
        auto* C = NewObject<UStaticMeshComponent>(this);
        C->SetStaticMesh(Sphere);
        C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        C->SetupAttachment(Mesh, Head);
        C->SetRelativeTransform(FTransform(FQuat::Identity, Center, Scale).GetRelativeTransform(HeadRef));
        C->SetMaterial(0, Basic);
        C->RegisterComponent();
        if (auto* M = C->CreateAndSetMaterialInstanceDynamic(0)) M->SetVectorParameterValue(TEXT("Color"), Tint);
        if (C->GetAttachParent() == Mesh && C->GetAttachSocketName() == Head) ++Count;
      };
      const FLinearColor Rubber(.035f, .045f, .055f);
      const FLinearColor Metal(.42f, .46f, .50f);
      // Dimensions in cm, +X forward: shell peaks at 184, face cage at X=14.5.
      Detail(FVector(12.7f, 0, 172.4f), FVector(.035f,.125f,.024f), Rubber); // brow bumper
      Detail(FVector(12.0f, 0, 158.8f), FVector(.04f,.075f,.028f), Rubber); // chin cup
      for (float Side : {-1.f, 1.f}) {
        Detail(FVector(5.6f, Side*10.9f, 167.0f), FVector(.06f,.032f,.06f), Rubber); // cage mount
        Detail(FVector(6.0f, Side*12.0f, 167.0f), FVector(.022f,.018f,.022f), Metal); // mount screw
      }
      if (FParse::Param(FCommandLine::Get(), TEXT("SATestHelmet")))
        UE_LOG(LogTemp, Display, TEXT("SA_HELMET_TEST %s details=%d bone=%s"), Count == 6 ? TEXT("passed") : TEXT("failed"), Count, *Head.ToString());
    }
  }
  if (Sport == TEXT("nhl")) {
    int32 Count = 0;
    if (Position == TEXT("G")) {
      const FReferenceSkeleton& Ref = Asset->GetRefSkeleton();
      UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
      UStaticMesh* Sphere = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
      UMaterialInterface* Basic = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
      auto Pad = [&](const TCHAR* Bone, UStaticMesh* Shape, const FVector& Center, const FVector& Scale, const FLinearColor& Tint) {
        const int32 Index = Ref.FindBoneIndex(FName(Bone));
        if (Index == INDEX_NONE || !Shape || !Basic) return;
        FTransform Rest = Ref.GetRefBonePose()[Index];
        for (int32 Parent = Ref.GetParentIndex(Index); Parent != INDEX_NONE; Parent = Ref.GetParentIndex(Parent))
          Rest *= Ref.GetRefBonePose()[Parent];
        if (FParse::Param(FCommandLine::Get(), TEXT("SATestGoalie"))) UE_LOG(LogTemp, Display, TEXT("SA_PAD_BONE %s ref=%s"), Bone, *Rest.GetLocation().ToString());
        auto* C = NewObject<UStaticMeshComponent>(this);
        C->SetStaticMesh(Shape); C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        C->SetupAttachment(Mesh, FName(Bone));
        const FVector Fitted(Center.X + Rest.GetLocation().X, Rest.GetLocation().Y, Center.Z);
        C->SetRelativeTransform(FTransform(FQuat::Identity, Fitted, Scale).GetRelativeTransform(Rest));
        C->SetMaterial(0, Basic); C->RegisterComponent();
        if (auto* M = C->CreateAndSetMaterialInstanceDynamic(0)) M->SetVectorParameterValue(TEXT("Color"), Tint);
        if (C->GetAttachParent() == Mesh && C->GetAttachSocketName() == FName(Bone)) ++Count;
      };
      const FLinearColor White(.82f,.85f,.87f);
      for (float Side : {-1.f,1.f}) {
        const TCHAR* Bone = Side < 0 ? TEXT("shin_F") : TEXT("shin_B");
        Pad(Bone, Cube, FVector(7.f,Side*11.5f,27.f), FVector(.15f,.21f,.42f), White);
        for (float Z : {15.f,30.f,42.f})
          Pad(Bone, Cube, FVector(15.f,Side*11.5f,Z), FVector(.02f,.22f,.035f), Shirt);
      }
      Pad(TEXT("fore_F"), Cube, FVector(5.f,-23.f,80.f), FVector(.09f,.20f,.26f), White);
      Pad(TEXT("fore_B"), Sphere, FVector(5.f,23.f,80.f), FVector(.16f,.27f,.26f), White);
    }
    if (FParse::Param(FCommandLine::Get(), TEXT("SATestGoalie")))
      UE_LOG(LogTemp, Display, TEXT("SA_GOALIE_TEST %s role=%s parts=%d"), Count == (Position == TEXT("G") ? 10 : 0) ? TEXT("passed") : TEXT("failed"), *Position, Count);
  }
  if (Sport == TEXT("mlb")) {
    int32 Count = 0;
    if (Position == TEXT("C")) {
      const FReferenceSkeleton& Ref = Asset->GetRefSkeleton();
      UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
      UStaticMesh* Sphere = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
      UMaterialInterface* Basic = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
      const FLinearColor Pad(.07f,.09f,.12f), Edge(.24f,.27f,.30f), Metal(.55f,.58f,.61f), Leather(.38f,.18f,.065f);
      auto Fit = [&](const TCHAR* Bone, UStaticMesh* Shape, FVector Center, FVector Scale, const FLinearColor& Tint, bool bLimb = false) {
        const int32 Index = Ref.FindBoneIndex(FName(Bone));
        if (Index == INDEX_NONE || !Shape || !Basic) return;
        FTransform Rest = Ref.GetRefBonePose()[Index];
        for (int32 Parent = Ref.GetParentIndex(Index); Parent != INDEX_NONE; Parent = Ref.GetParentIndex(Parent))
          Rest *= Ref.GetRefBonePose()[Parent];
        if (bLimb) { Center.X += Rest.GetLocation().X; Center.Y = Rest.GetLocation().Y; }
        if (FParse::Param(FCommandLine::Get(), TEXT("SATestCatcher"))) UE_LOG(LogTemp, Display, TEXT("SA_CATCHER_BONE %s ref=%s"), Bone, *Rest.GetLocation().ToString());
        auto* C = NewObject<UStaticMeshComponent>(this);
        C->SetStaticMesh(Shape); C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        C->SetupAttachment(Mesh, FName(Bone));
        C->SetRelativeTransform(FTransform(FQuat::Identity, Center, Scale).GetRelativeTransform(Rest));
        C->SetMaterial(0, Basic); C->RegisterComponent();
        if (auto* M = C->CreateAndSetMaterialInstanceDynamic(0)) M->SetVectorParameterValue(TEXT("Color"), Tint);
        if (C->GetAttachParent() == Mesh && C->GetAttachSocketName() == FName(Bone)) ++Count;
      };
      // Component-space reference coordinates, centimeter geometry; follow the animated bones.
      Fit(TEXT("spine"), Sphere, FVector(15,0,121), FVector(.17,.43,.49), Pad);
      for (float Z : {110.f,121.f,132.f})
        Fit(TEXT("spine"), Cube, FVector(23,0,Z), FVector(.025,.30,.025), Edge);
      for (const TCHAR* Bone : {TEXT("shin_F"),TEXT("shin_B")}) {
        Fit(Bone, Sphere, FVector(6,0,27), FVector(.15,.18,.35), Pad, true);
        Fit(Bone, Sphere, FVector(7,0,45), FVector(.17,.20,.18), Edge, true);
      }
      for (float Z : {160.f,167.f,174.f})
        Fit(TEXT("head"), Cube, FVector(13,0,Z), FVector(.025,.21,.018), Metal);
      for (float Side : {-1.f,1.f})
        Fit(TEXT("head"), Cube, FVector(12,Side*10,167), FVector(.025,.018,.16), Metal);
      Fit(TEXT("fore_B"), Sphere, FVector(0,0,83), FVector(.18,.16,.20), Leather, true);
    }
    if (FParse::Param(FCommandLine::Get(), TEXT("SATestCatcher")))
      UE_LOG(LogTemp, Display, TEXT("SA_CATCHER_TEST %s role=%s parts=%d"), Count == (Position == TEXT("C") ? 14 : 0) ? TEXT("passed") : TEXT("failed"), *Position, Count);
  }
  if (Sport == TEXT("nfl") || Sport == TEXT("nhl") || Sport == TEXT("mlb")) {
    const bool bHockey = Sport == TEXT("nhl");
    const bool bBaseball = Sport == TEXT("mlb");
    if (FParse::Param(FCommandLine::Get(), TEXT("SATestJersey"))) {
      const bool bTest = ValidJersey(TEXT("0")) && ValidJersey(TEXT("00")) && ValidJersey(TEXT("99")) &&
                         !ValidJersey(TEXT("")) && !ValidJersey(TEXT("123")) && !ValidJersey(TEXT("1a")) && !ValidJersey(TEXT("-1"));
      UE_LOG(LogTemp, Display, TEXT("SA_JERSEY_TEST %s"), bTest ? TEXT("passed") : TEXT("failed"));
    }
    const FReferenceSkeleton& Ref = Asset->GetRefSkeleton();
    const FName Spine(TEXT("spine"));
    const int32 BoneIndex = Ref.FindBoneIndex(Spine);
    if (ValidJersey(Jersey) && BoneIndex != INDEX_NONE) {
      // Authored mesh: +X forward, spine starts at 92 cm and shoulders at 148 cm.
      // Map the reference torso surface into spine-local space, then follow the bone.
      FTransform SpineRef = Ref.GetRefBonePose()[BoneIndex];
      for (int32 Parent = Ref.GetParentIndex(BoneIndex); Parent != INDEX_NONE; Parent = Ref.GetParentIndex(Parent))
        SpineRef *= Ref.GetRefBonePose()[Parent];
      const float Luma = Shirt.R * .2126f + Shirt.G * .7152f + Shirt.B * .0722f;
      // Hockey and baseball use dorsal numbers; keep the chest clear.
      for (float Side : {-1.f, 1.f}) {
        if ((bHockey || bBaseball) && Side > 0.f) continue;
        auto* Number = NewObject<UTextRenderComponent>(this);
        Number->SetupAttachment(Mesh, Spine);
        const FTransform MeshSpace(FRotationMatrix::MakeFromXZ(FVector(Side, 0, 0), FVector::UpVector).ToQuat(),
                                   FVector(Side * (bBaseball ? 15.5f : bHockey ? 16.5f : 16.3f), 0, bBaseball ? 126.f : bHockey ? 124.f : 127.f));
        Number->SetRelativeTransform(MeshSpace.GetRelativeTransform(SpineRef));
        Number->SetHorizontalAlignment(EHTA_Center);
        Number->SetVerticalAlignment(EVRTA_TextCenter);
        Number->SetWorldSize(bBaseball ? 28.f : bHockey ? 31.f : 25.f);
        Number->SetText(FText::FromString(Jersey));
        Number->SetTextRenderColor(Luma < .42f ? FColor(250,250,245) : FColor(15,20,30));
        Number->SetCastShadow(false);
        Number->RegisterComponent();
      }
      if (FParse::Param(FCommandLine::Get(), TEXT("SATestJersey")))
        UE_LOG(LogTemp, Display, TEXT("SA_%s_JERSEY number=%s bone=%s panels=%d ref=%s"), bBaseball ? TEXT("MLB") : bHockey ? TEXT("NHL") : TEXT("NFL"), *Jersey, *Spine.ToString(), (bHockey || bBaseball) ? 1 : 2, *SpineRef.GetLocation().ToString());
    }
  }
  if (Position == TEXT("G")) Stance = TEXT("gk_ready");
  else if (Sport == TEXT("mlb") && Position == TEXT("C")) Stance = TEXT("bb_catcher_crouch");
  else Stance = Sport == TEXT("nfl") ? TEXT("mv_athletic_ready") : TEXT("mv_idle");
  Play(Stance, true);
}

UAnimSequence* ASAFigure::Clip(const FString& Name) const {
  // o modelo de beisebol não tem os clipes bb_*: vêm do de futebol (esqueletos compatíveis)
  const bool bFootball = Sport == TEXT("nfl") || (Sport == TEXT("mlb") && Name.StartsWith(TEXT("bb_")));
  const TCHAR* Folder = bFootball ? TEXT("Football") : Sport == TEXT("nhl") ? TEXT("Hockey") : TEXT("Baseball");
  const TCHAR* Model = bFootball ? TEXT("athlete_football_hd") : Sport == TEXT("nhl") ? TEXT("athlete_hockey_hd") : TEXT("athlete_baseball");
  return LoadObject<UAnimSequence>(nullptr, *AssetPath(Folder, Model, Model + Name));
}

void ASAFigure::Play(const FString& Name, bool bLoop) {
  if (bLoop && Name == Current) return;
  if (UAnimSequence* Sequence = Clip(Name)) {
    Mesh->PlayAnimation(Sequence, bLoop);
    Current = Name;
  }
}

void ASAFigure::Act(const TCHAR* Name) {
  if (UAnimSequence* Sequence = Clip(Name)) {
    Mesh->PlayAnimation(Sequence, false);
    Current = Name;
    Busy = FMath::Clamp(Sequence->GetPlayLength(), 0.4f, 1.6f);
  }
}

bool ASAFigure::MlbPitch() {
  if (!bMlbPitchLoaded) {
    bMlbPitchLoaded = true;
    MlbPitchClip = LoadObject<UAnimSequence>(nullptr, TEXT("/Game/Spectator/MLB/SA_MLB_Pitch.SA_MLB_Pitch"), nullptr, LOAD_NoWarn);
  }
  const USkeletalMesh* NativeMesh = Mesh->GetSkeletalMeshAsset();
  if (!MlbPitchClip || !NativeMesh || MlbPitchClip->GetSkeleton() != NativeMesh->GetSkeleton()) {
    Act(TEXT("qb_overhand"));
    return false;
  }
  Mesh->PlayAnimation(MlbPitchClip, false);
  // PITCH arrives at release, not at the start of the wind-up. Keep ball/event timing intact.
  const float Release = FMath::Min(.62f, MlbPitchClip->GetPlayLength() * .75f);
  Mesh->SetPosition(Release, false);
  Current = TEXT("SA_MLB_Pitch");
  Busy = FMath::Clamp(MlbPitchClip->GetPlayLength() - Release, .25f, 1.6f);
  return true;
}

void ASAFigure::MlbBatterReady() {
  Stance = TEXT("mv_athletic_ready");
  bTraceSwing = FParse::Param(FCommandLine::Get(), TEXT("SATestMlbAnim"));
  Play(Stance, true);
}

bool ASAFigure::MlbSwing() {
  if (!bMlbSwingLoaded) {
    bMlbSwingLoaded = true;
    MlbSwingClip = LoadObject<UAnimSequence>(nullptr, TEXT("/Game/Spectator/MLB/SA_MLB_Swing.SA_MLB_Swing"), nullptr, LOAD_NoWarn);
  }
  const USkeletalMesh* NativeMesh = Mesh->GetSkeletalMeshAsset();
  if (!MlbSwingClip || !NativeMesh || MlbSwingClip->GetSkeleton() != NativeMesh->GetSkeleton()) {
    Act(TEXT("bb_swing"));
    return false;
  }
  Mesh->PlayAnimation(MlbSwingClip, false);
  // CONTACT or a recorded miss is the swing outcome, not the start of preparation.
  const float Contact = MlbSwingClip->GetPlayLength() * .49f;
  Mesh->SetPosition(Contact, false);
  Current = TEXT("SA_MLB_Swing");
  Busy = FMath::Clamp(MlbSwingClip->GetPlayLength() - Contact, .25f, 1.6f);
  return true;
}

void ASAFigure::NflReady(const TCHAR* Name, const FVector& Aim) {
  bNflBackpedal = false; Busy = 0; bCarrying = false;
  Stance = Name; Face(Aim); NflReadyFacing = GetActorRotation(); bNflReady = true; Play(Stance, true);
  if (FParse::Param(FCommandLine::Get(), TEXT("SATestNflAnim")))
    UE_LOG(LogTemp, Display, TEXT("SA_NFL_READY %s clip=%s"), Current == Name ? TEXT("passed") : TEXT("failed"), Name);
}

void ASAFigure::NflSnap(const TCHAR* Action, bool bBackpedal) {
  bNflBackpedal = bBackpedal; bNflReady = false; Busy = 0;
  Stance = TEXT("mv_athletic_ready");
  if (Action && *Action) Act(Action);
  if (FParse::Param(FCommandLine::Get(), TEXT("SATestNflAnim")))
    UE_LOG(LogTemp, Display, TEXT("SA_NFL_SNAP %s action=%s backpedal=%d"), (!Action || !*Action || Current == Action) ? TEXT("passed") : TEXT("failed"), Action ? Action : TEXT(""), bBackpedal);
}

void ASAFigure::NflWhistle() {
  // End translation immediately; let an already-started tackle/catch finish.
  Target = GetActorLocation(); bNflReady = false; bNflBackpedal = false; bCarrying = false;
  Stance = TEXT("mv_idle");
  if (Busy <= 0) Play(Stance, true);
  if (FParse::Param(FCommandLine::Get(), TEXT("SATestNflAnim")))
    UE_LOG(LogTemp, Display, TEXT("SA_NFL_WHISTLE passed stopped=1"));
}

void ASAFigure::NhlSetCrease(bool bHome) {
  if (!bNhlGoalie) return;
  NhlGoalCenter = Rink(bHome ? SANhl::HomeGoalX : SANhl::AwayGoalX, SANhl::CenterY);
  NhlGoalInward = bHome ? 1.f : -1.f;
  NhlGoalYaw = 0.f;
  Place(NhlGoalCenter + FVector(NhlGoalInward * SANhl::GoalieDepthMin * SANhl::Foot, 0, 0));
  SetActorRotation(FRotator(0, bHome ? 0.f : 180.f, 0));
}

void ASAFigure::NhlTrackPuck(const FVector& Puck, float DeltaSeconds, bool bSlide, bool bTrace) {
  if (!bNhlGoalie) return;
  const FVector Here = GetActorLocation();
  const FVector Delta = Puck - Here;
  const float Forward = static_cast<float>(Delta.X) * NhlGoalInward;
  const float Lateral = static_cast<float>(Delta.Y) * NhlGoalInward;
  // Keep the torso facing the ice even if the displayed puck goes behind the net.
  const float DesiredYaw = FMath::Clamp(FMath::RadiansToDegrees(FMath::Atan2(Lateral, FMath::Max(25.f, Forward))),
                                         -SANhl::GoalieYaw, SANhl::GoalieYaw);
  NhlGoalYaw = FMath::FInterpTo(NhlGoalYaw, DesiredYaw, DeltaSeconds, 9.f);
  SetActorRotation(FRotator(0, (NhlGoalInward > 0 ? 0.f : 180.f) + NhlGoalYaw, 0));
  if (bSlide) {
    const FVector Offset = Puck - NhlGoalCenter;
    const float Across = FMath::Clamp(static_cast<float>(Offset.Y) * .16f, -SANhl::GoalieSide * SANhl::Foot, SANhl::GoalieSide * SANhl::Foot);
    const float Threat = FMath::Clamp(static_cast<float>(Offset.X) * NhlGoalInward / (40.f * SANhl::Foot), 0.f, 1.f);
    const float Depth = FMath::Lerp(SANhl::GoalieDepthMin, SANhl::GoalieDepthMax, Threat) * SANhl::Foot;
    Target = NhlGoalCenter + FVector(NhlGoalInward * Depth, Across, 0);
    MaxSpeed = 500;
  }
  if (bTrace && (NhlTraceTime += DeltaSeconds) >= .18f) {
    NhlTraceTime = 0.f;
    const FVector Pos = Here - NhlGoalCenter;
    UE_LOG(LogTemp, Display, TEXT("SA_NHL_CREASE side=%s depth=%.2f across=%.2f yaw=%.2f target=%.2f puckForward=%.2f"),
      NhlGoalInward > 0 ? TEXT("home") : TEXT("away"), Pos.X * NhlGoalInward / SANhl::Foot, Pos.Y / SANhl::Foot,
      NhlGoalYaw, DesiredYaw, Forward / SANhl::Foot);
  }
}

void ASAFigure::NhlStop() {
  if (Sport != TEXT("nhl")) return;
  Target = GetActorLocation();
  if (!bNhlGoalie && bNhlMoving && Busy <= 0) Act(TEXT("mv_decelerate"));
  bNhlMoving = false;
  if (FParse::Param(FCommandLine::Get(), TEXT("SATestNhlAnim")))
    UE_LOG(LogTemp, Display, TEXT("SA_NHL_STOP passed goalie=%d"), bNhlGoalie);
}

bool ASAFigure::MlbRunRoute(int32 From, int32 To, EMlbRouteOrder Order, const FString& Id) {
  if (From < 0 || From > 4 || To < 0 || To > 4) return false;
  if (MlbLastBase == INDEX_NONE) MlbLastBase = From;
  if (MlbTraceRunner.IsEmpty() && FParse::Param(FCommandLine::Get(), TEXT("SATestMlbRoute"))) MlbTraceRunner = Id;
  const int32 Planned = MlbRoute.IsEmpty() ? MlbLastBase : MlbRoute.Last();
  bool bAccepted = true;
  if (Order == EMlbRouteOrder::Advance) {
    // Events can arrive while a previous leg is still running. Extend from the tail, not From.
    if (To <= Planned) bAccepted = false;
    else for (int32 B = Planned + 1; B <= To; ++B) MlbRoute.Add(B);
  } else if (const int32 Pending = MlbRoute.Find(To); Pending != INDEX_NONE) {
    MlbRoute.SetNum(Pending + 1);
  } else {
    // Redirect along bases already passed. Return to the last base before going any farther back.
    MlbRoute.Reset();
    if (To <= MlbLastBase) {
      if (!GetActorLocation().Equals(BasePos(MlbLastBase), 12.f)) MlbRoute.Add(MlbLastBase);
      for (int32 B = MlbLastBase - 1; B >= To; --B) MlbRoute.Add(B);
    } else {
      for (int32 B = MlbLastBase + 1; B <= To; ++B) MlbRoute.Add(B);
    }
  }
  if (!MlbTraceRunner.IsEmpty()) {
    FString Pending;
    for (const int32 B : MlbRoute) Pending += FString::Printf(TEXT("%s%d"), Pending.IsEmpty() ? TEXT("") : TEXT(","), B);
    UE_LOG(LogTemp, Display, TEXT("SA_MLB_ROUTE id=%s order=%s from=%d to=%d accepted=%d pending=%s"),
      *MlbTraceRunner, Order == EMlbRouteOrder::Advance ? TEXT("advance") : Order == EMlbRouteOrder::Hold ? TEXT("hold") : TEXT("return"),
      From, To, bAccepted, *Pending);
  }
  if (!MlbRoute.IsEmpty()) {
    Target = BasePos(MlbRoute[0]);
    MaxSpeed = 850.f;
  } else if (Order != EMlbRouteOrder::Advance) {
    Target = BasePos(MlbLastBase);
  }
  if (bAccepted) Stance = TEXT("mv_idle");
  return bAccepted;
}

void ASAFigure::Tick(float DeltaSeconds) {
  Super::Tick(DeltaSeconds);
  FVector Here = GetActorLocation();
  if (!MlbRoute.IsEmpty() && FVector::Dist2D(Here, Target) < 12.f) {
    Here = Target;
    SetActorLocation(Here);
    MlbLastBase = MlbRoute[0];
    MlbRoute.RemoveAt(0);
    if (!MlbTraceRunner.IsEmpty()) {
      UE_LOG(LogTemp, Display, TEXT("SA_MLB_TOUCH id=%s base=%d"), *MlbTraceRunner, MlbLastBase);
    }
    if (!MlbRoute.IsEmpty()) Target = BasePos(MlbRoute[0]);
  }
  FVector Delta = Target - Here;
  Delta.Z = 0;
  const float Distance = Delta.Size();
  float Speed = 0;
  const float Turn = Distance > 8 ? FMath::Abs(FMath::FindDeltaAngleDegrees(GetActorRotation().Yaw, Delta.Rotation().Yaw)) : 0.f;
  if (bCarrying) bNflBackpedal = false;
  if (Distance > 8) {
    Speed = FMath::Min(MaxSpeed, Distance * 4.f);
    SetActorLocation(Here + Delta.GetSafeNormal() * FMath::Min(Distance, Speed * DeltaSeconds));
    if (Busy <= 0 && !bNhlGoalie) SetActorRotation(FMath::RInterpTo(GetActorRotation(), (bNflBackpedal ? -Delta : Delta).Rotation(), DeltaSeconds, 10.f));
  }
  if (Busy > 0) { Busy -= DeltaSeconds; return; }
  if (Sport == TEXT("nhl")) {
    const bool bMoving = Speed >= 60;
    const TCHAR* Name = bNhlGoalie ? (bMoving ? TEXT("gk_slide") : TEXT("gk_ready")) : !bMoving ? TEXT("mv_idle") : Turn > 45.f ? TEXT("hk_crossover") : Speed > 300 ? TEXT("hk_skate") : TEXT("hk_glide");
    if (!bNhlGoalie && !bMoving && bNhlMoving) { Act(TEXT("mv_decelerate")); bNhlMoving = false; return; }
    bNhlMoving = bMoving;
    const bool bChanged = Current != Name; Play(Name, true);
    if (bChanged && FParse::Param(FCommandLine::Get(), TEXT("SATestNhlAnim")))
      UE_LOG(LogTemp, Display, TEXT("SA_NHL_MOTION %s goalie=%d clip=%s"), Current == Name ? TEXT("passed") : TEXT("failed"), bNhlGoalie, Name);
    return;
  }
  if (Speed < 60) {
    if (bNflReady) SetActorRotation(FMath::RInterpTo(GetActorRotation(), NflReadyFacing, DeltaSeconds, 10.f));
    const bool bSwingRecovery = bTraceSwing && Current == TEXT("SA_MLB_Swing");
    Play(Stance, true);
    if (bSwingRecovery && Current == Stance) UE_LOG(LogTemp, Display, TEXT("SA_MLB_SWING_RECOVERY %s"), *Stance);
  }
  else if (Sport == TEXT("nfl") && bNflBackpedal) {
    const bool bChanged = Current != TEXT("mv_backpedal");
    Play(TEXT("mv_backpedal"), true);
    if (bChanged && FParse::Param(FCommandLine::Get(), TEXT("SATestNflAnim"))) UE_LOG(LogTemp, Display, TEXT("SA_NFL_BACKPEDAL %s"), Current == TEXT("mv_backpedal") ? TEXT("passed") : TEXT("failed"));
  }
  else if (Speed < 250) Play(TEXT("mv_jog"), true);
  else Play(bCarrying ? TEXT("mv_run_ball") : TEXT("mv_run"), true);
}
