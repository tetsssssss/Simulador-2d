#include "SAGame.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/Font.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

ASAGameMode::ASAGameMode() {
  HUDClass = ASAHud::StaticClass();
  DefaultPawnClass = nullptr;
}

void ASAGameMode::BeginPlay() {
  Super::BeginPlay();
  GetWorld()->SpawnActor<ASAStage>();
}

static bool TraceHudLayout() {
  static const bool bTrace = FParse::Param(FCommandLine::Get(), TEXT("SATestHudLayout"));
  return bTrace;
}

void ASAHud::CycleLayout() {
  LayoutPreference = (LayoutPreference + 1) % 3;
  if (TraceHudLayout()) UE_LOG(LogTemp, Display, TEXT("SA_HUD_TOGGLE pref=%d"), LayoutPreference);
}

void ASAHud::DrawHUD() {
  Super::DrawHUD();
  if (!Canvas) return;
  ASAStage* Current = Stage.Get();
  if (!Current || Current->GetWorld() != GetWorld() || Current->IsActorBeingDestroyed()) {
    TActorIterator<ASAStage> It(GetWorld());
    Current = It ? *It : nullptr;
    Stage = Current;
  }
  if (!Current) return;
  const ASAStage& S = *Current;
  const float W = Canvas->SizeX, H = Canvas->SizeY;
  if (W <= 0 || H <= 0) return;
  const bool bSmall = W < 950.f || H < 620.f;
  const bool bCompact = W < 600.f || H < 440.f || LayoutPreference == 1 || (LayoutPreference == 0 && bSmall);
  const float K = FMath::Min3(W / 760.f, H / 540.f, bCompact ? 1.36f : 1.58f);
  const float Margin = 10.f * K;
  const float Row = (bCompact ? 17.f : 20.f) * K;
  const float FooterY = H - (bCompact ? 54.f : 63.f) * K;
  const float ListW = FMath::Min(W * .42f, (bCompact ? 360.f : 430.f) * K);
  const int32 RowsFit = FMath::Max(0, FMath::FloorToInt((FooterY - H*.65f - 29.f*K) / Row));
  const int32 Count = FMath::Min3(S.Ticker.Num(), bCompact ? 1 : 5, RowsFit);
  const float ListH = (Count ? Count * Row + (bCompact ? 20.f : 24.f)*K : 0.f);
  const float ListY = FooterY - ListH - Margin;
  const FLinearColor Muted(.84f,.89f,.95f), Gold(1.f,.86f,.42f), Ink(.011f,.018f,.037f,.96f);
  const FString Score = FString::Printf(TEXT("%d x %d"), S.AwayScore, S.HomeScore);
  const FString CameraNames[] = { TEXT("Aberta"), TEXT("Acompanhamento"), TEXT("Aérea") };
  const int32 Camera = FMath::Clamp(S.GetCameraMode(), 0, 2);
  const TCHAR* ModeText = bCompact ? TEXT("Compacto") : TEXT("Completo");
  const FString Status = FString::Printf(TEXT("%s | %.2gx%s | Câmera %d/3: %s | Painel: %s%s"),
    *S.Status, S.Rate, S.bPaused ? TEXT(" (pausado)") : TEXT(""), Camera + 1, *CameraNames[Camera],
    ModeText, LayoutPreference == 0 ? TEXT(" (auto)") : TEXT(""));
  const TCHAR* Controls = TEXT("C: câmera  |  H: painel  |  Espaço: pausa  |  Setas: velocidade  |  Esc: sair");
  const FString Caption = S.SpatialCaption.IsEmpty()
    ? TEXT("Placar e lances do simulador. Posições e movimentos ilustrativos.") : S.SpatialCaption;
  bool bTrace = false;
  if (TraceHudLayout()) {
    uint32 Stamp = HashCombine(GetTypeHash(W), GetTypeHash(H));
    Stamp = HashCombine(Stamp, GetTypeHash(Score));
    Stamp = HashCombine(Stamp, GetTypeHash(Status));
    Stamp = HashCombine(Stamp, GetTypeHash(S.AwayName+S.HomeName+S.Situation+Caption));
    Stamp = HashCombine(Stamp, GetTypeHash(int32(LayoutPreference)*100+Count));
    bTrace = Stamp != LastLayoutProbe;
    LastLayoutProbe = Stamp;
    if (bTrace) UE_LOG(LogTemp, Display, TEXT("SA_HUD_LAYOUT w=%d h=%d pref=%d compact=%d count=%d score=%d:%d"),
                       static_cast<int32>(W), static_cast<int32>(H), LayoutPreference, bCompact, Count, S.AwayScore, S.HomeScore);
  }
  UFont* Font = GEngine->GetMediumFont();
  TArray<FBox2D, TInlineAllocator<8>> PlayerLabels;
  auto Text = [&](const FString& T, float X, float Y, float Scale, float Budget, const FLinearColor& Color,
                  bool bCenter = false, float Floor = .84f, bool bBacking = false, const TCHAR* Tag = nullptr) {
    if (T.IsEmpty() || Budget <= 0) return;
    FString Line = T.Len() > 220 ? T.Left(217) + TEXT("...") : T;
    bool bClipped = Line.Len() != T.Len();
    Line.ReplaceInline(TEXT("\n"), TEXT(" "));
    Line.ReplaceInline(TEXT("\r"), TEXT(" "));
    float TW = 0, TH = 0;
    float Size = Scale * K;
    GetTextSize(Line,TW,TH,Font,Size);
    if (TW > Budget) Size *= FMath::Max(Floor,Budget/TW);
    GetTextSize(Line,TW,TH,Font,Size);
    if (TW > Budget) {
      float DotW = 0;
      GetTextSize(TEXT("..."),DotW,TH,Font,Size);
      if (DotW > Budget) return;
      int32 Lo=0, Hi=Line.Len();
      while (Lo < Hi) {
        const int32 Mid = (Lo+Hi+1)/2;
        GetTextSize(Line.Left(Mid)+TEXT("..."),TW,TH,Font,Size);
        if (TW <= Budget) Lo=Mid; else Hi=Mid-1;
      }
      if (Lo && Line[Lo-1] >= 0xd800 && Line[Lo-1] <= 0xdbff) --Lo;
      Line=Line.Left(Lo).TrimEnd()+TEXT("...");
      GetTextSize(Line,TW,TH,Font,Size);
      bClipped=true;
    }
    const float Left=bCenter ? X-TW*.5f : X;
    if (bBacking) {
      const FBox2D Bounds(FVector2D(Left-3*K,Y-K), FVector2D(Left+TW+3*K,Y+TH+K));
      for (const FBox2D& Other : PlayerLabels) if (Bounds.Intersect(Other)) return;
      PlayerLabels.Add(Bounds);
      DrawRect(Ink,Left-3*K,Y-K,TW+6*K,TH+2*K);
    }
    DrawText(Line,Color,Left,Y,Font,Size);
    if (bTrace && Tag) UE_LOG(LogTemp, Display, TEXT("SA_HUD_TEXT tag=%s x=%.2f y=%.2f w=%.2f h=%.2f clip=%d text=%s"),
                              Tag,Left,Y,TW,TH,bClipped,*Line);
  };
  auto Box = [&](const TCHAR* Tag, float X, float Y, float BW, float BH) {
    DrawRect(Ink,X,Y,BW,BH);
    if (bTrace && Tag) UE_LOG(LogTemp, Display, TEXT("SA_HUD_RECT tag=%s x=%.2f y=%.2f w=%.2f h=%.2f"),Tag,X,Y,BW,BH);
  };
  const float ScoreW = FMath::Min(W-2*Margin,(bCompact ? 640.f : 714.f)*K);
  const float ScoreX = (W-ScoreW)*.5f;
  float ScoreTextWidth=0.f, ScoreTextHeight=0.f;
  const float ScoreScale = bCompact ? 1.91f : 2.18f;
  GetTextSize(Score,ScoreTextWidth,ScoreTextHeight,Font,ScoreScale*K);
  const float MiddleW = FMath::Clamp(ScoreTextWidth+28.f*K,128.f*K,FMath::Min(ScoreW*.47f,246.f*K));
  const float TeamW = (ScoreW-MiddleW)*.5f;
  const float AwayX = ScoreX+TeamW*.5f, HomeX = ScoreX+ScoreW-TeamW*.5f;
  const bool bResult = !S.FinalText.IsEmpty();
  const float BoardH = (bCompact ? 67.f : 84.f)*K;
  Box(TEXT("board"),ScoreX,Margin,ScoreW,BoardH);
  DrawRect(Gold,ScoreX,Margin,ScoreW,2*K);
  const float RoleY=Margin+(bCompact?4.f:6.f)*K, NameY=Margin+(bCompact?23.f:31.f)*K;
  Text(FString(TEXT("VISITANTE | "))+S.AwayAbbr,AwayX,RoleY,.77f,TeamW-12*K,Muted,true,.84f,false,TEXT("away_role"));
  Text(FString(TEXT("MANDANTE | "))+S.HomeAbbr,HomeX,RoleY,.77f,TeamW-12*K,Muted,true,.84f,false,TEXT("home_role"));
  Text(TEXT("SIMULAÇÃO"),W*.5f,RoleY,.76f,MiddleW-8*K,Gold,true);
  Text(S.AwayName.IsEmpty()?S.AwayAbbr:S.AwayName,AwayX,NameY,bCompact?1.05f:1.18f,TeamW-16*K,FLinearColor::White,true,.90f,false,TEXT("away_name"));
  Text(S.HomeName.IsEmpty()?S.HomeAbbr:S.HomeName,HomeX,NameY,bCompact?1.05f:1.18f,TeamW-16*K,FLinearColor::White,true,.90f,false,TEXT("home_name"));
  Text(Score,W*.5f,NameY-5*K,ScoreScale,MiddleW-10*K,FLinearColor::White,true,0.f,false,TEXT("score"));
  Text(bResult?S.FinalText:S.Situation,W*.5f,Margin+(bCompact?48.f:63.f)*K,.92f,ScoreW-20*K,bResult?Gold:Muted,true,.83f);

  // Most recent focus keeps its label when two player tags would overlap.
  for (int32 I=S.Highlight.Num()-1; I>=0; --I) {
    const auto& F=S.Highlight[I];
    if (!IsValid(F)) continue;
    const FVector P=Project(F->GetActorLocation()+FVector(0,0,210*F->GetActorScale3D().Z));
    const float Budget=FMath::Min(210*K,2.f*(FMath::Min(P.X,W-P.X)-Margin));
    if (P.Z>0 && P.Y>Margin+BoardH+16*K && P.Y<FooterY-16*K &&
        !(Count && P.Y>ListY && P.X-Budget*.5f<Margin+ListW))
      Text(F->Label,P.X,P.Y-12*K,.90f,Budget,FLinearColor::White,true,.76f,true);
  }
  if (Count) {
    Box(TEXT("ticker"),Margin,ListY,ListW,ListH);
    Text(bCompact?TEXT("LANCE"):TEXT("ÚLTIMOS LANCES"),Margin+9*K,ListY+3*K,.78f,ListW-18*K,Muted);
    for (int32 I=0; I<Count; ++I) {
      const bool bLatest=I==Count-1;
      const FString Line=(bLatest?TEXT("Mais recente: "):TEXT(""))+S.Ticker[S.Ticker.Num()-Count+I];
      Text(Line,Margin+9*K,ListY+(bCompact?18.f:21.f)*K+I*Row,.94f,ListW-18*K,
           bLatest?FLinearColor::White:Muted,false,.84f,false,bLatest?TEXT("latest"):nullptr);
    }
  }
  Box(TEXT("footer"),0,FooterY,W,H-FooterY);
  Text(Status,W*.5f,FooterY+3*K,.98f,W-2*Margin,FLinearColor::White,true,.85f,false,TEXT("status"));
  Text(Controls,W*.5f,FooterY+(bCompact?20.f:23.f)*K,.84f,W-2*Margin,Muted,true,.85f,false,TEXT("controls"));
  Text(Caption,W*.5f,FooterY+(bCompact?36.f:43.f)*K,.82f,W-2*Margin,Muted,true,.84f,false,TEXT("caption"));
  if (!S.ErrorText.IsEmpty()) {
    const float ErrorY=Margin+BoardH+4*K;
    Box(nullptr,ScoreX,ErrorY,ScoreW,25*K);
    Text(FString(TEXT("Aviso: "))+S.ErrorText,W*.5f,ErrorY+4*K,.92f,ScoreW-16*K,FLinearColor::White,true);
  }
}
