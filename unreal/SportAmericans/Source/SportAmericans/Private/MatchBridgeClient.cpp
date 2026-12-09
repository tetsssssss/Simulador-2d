#include "MatchBridgeClient.h"
#include "IWebSocket.h"
#include "WebSocketsModule.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"
#include "Modules/ModuleManager.h"
#include "HAL/PlatformMisc.h"

static TSharedPtr<FJsonObject> ParseJson(const FString& Text) {
  TSharedPtr<FJsonObject> Json;
  auto Reader = TJsonReaderFactory<>::Create(Text);
  if (!FJsonSerializer::Deserialize(Reader, Json)) return nullptr;
  return Json;
}

bool UMatchBridgeClient::Start() {
  FString File;
  if (FParse::Value(FCommandLine::Get(), TEXT("-MatchReplayFile="), File)) {
    TArray<FString> Lines;
    if (!FFileHelper::LoadFileToStringArray(Lines, *File)) { OnError(TEXT("não foi possível ler a gravação")); return false; }
    for (const FString& Line : Lines) if (auto J = ParseJson(Line)) ReplayLines.Add(J);
    bReplay = true;
    return ReplayLines.Num() > 0;
  }
  FString Relay;
  const FString Token = FPlatformMisc::GetEnvironmentVariable(TEXT("ASU_MATCH_TOKEN"));
  if (!FParse::Value(FCommandLine::Get(), TEXT("-MatchSession="), SessionId) || !FParse::Value(FCommandLine::Get(), TEXT("-MatchRelay="), Relay) || Token.IsEmpty()) {
    OnError(TEXT("Abra pelo botão \"Partida 3D - Unreal\" do app (faltam sessão, relay ou token)."));
    return false;
  }
  if (!Relay.StartsWith(TEXT("ws://127.0.0.1:"))) { OnError(TEXT("o relay precisa estar em loopback")); return false; }  // nunca conecta fora da máquina
  FModuleManager::LoadModuleChecked<FWebSocketsModule>(TEXT("WebSockets"));
  Socket = FWebSocketsModule::Get().CreateWebSocket(FString::Printf(TEXT("%s?role=viewer&session=%s&token=%s"), *Relay, *SessionId, *Token), TEXT(""));
  Socket->OnConnected().AddWeakLambda(this, [this]() {
    auto O = MakeShared<FJsonObject>();
    O->SetStringField(TEXT("type"), TEXT("ViewerReady"));
    O->SetStringField(TEXT("viewer"), TEXT("SportAmericans-UE"));
    O->SetStringField(TEXT("viewerVersion"), TEXT("0.2"));
    O->SetNumberField(TEXT("cursor"), static_cast<double>(Inbox.Last()));
    Send(O);
  });
  Socket->OnMessage().AddWeakLambda(this, [this](const FString& Text) { HandleText(Text); });
  Socket->OnConnectionError().AddWeakLambda(this, [this](const FString& E) { OnError(TEXT("sem conexão com o relay: ") + E); });
  Socket->Connect();
  return true;
}

void UMatchBridgeClient::Tick(float DeltaSeconds) {
  if (!bReplay || bPaused) return;
  ReplayClock += DeltaSeconds * PlayRate;
  while (ReplayNext < ReplayLines.Num()) {
    const TSharedPtr<FJsonObject> J = ReplayLines[ReplayNext];
    const FString Type = J->GetStringField(TEXT("type"));
    double T = 0;
    if (Type == TEXT("SportEvent") && J->TryGetNumberField(TEXT("t"), T) && T > ReplayClock) break;
    ++ReplayNext;
    OnMessage(Type, J);
  }
}

void UMatchBridgeClient::Send(const TSharedRef<FJsonObject>& Obj) {
  if (!Socket.IsValid() || !Socket->IsConnected()) return;
  Obj->SetStringField(TEXT("schema"), TEXT("2.0.0"));
  Obj->SetStringField(TEXT("sessionId"), SessionId);
  FString Out;
  auto Writer = TJsonWriterFactory<>::Create(&Out);
  FJsonSerializer::Serialize(Obj, Writer);
  Socket->Send(Out);
}

void UMatchBridgeClient::SendCommand(const FString& Command, float Rate) {
  auto O = MakeShared<FJsonObject>();
  O->SetStringField(TEXT("type"), TEXT("ViewerCommand"));
  O->SetStringField(TEXT("cmdId"), FString::Printf(TEXT("c%d"), ++CmdCounter));
  O->SetStringField(TEXT("command"), Command);
  if (Command == TEXT("setRate")) { auto A = MakeShared<FJsonObject>(); A->SetNumberField(TEXT("rate"), Rate); O->SetObjectField(TEXT("args"), A); }
  Send(O);
}

void UMatchBridgeClient::SendExit(const FString& Reason) {
  auto O = MakeShared<FJsonObject>();
  O->SetStringField(TEXT("type"), TEXT("ViewerExit"));
  O->SetStringField(TEXT("reason"), Reason);
  O->SetNumberField(TEXT("lastSeq"), static_cast<double>(Inbox.Last()));
  Send(O);
}

void UMatchBridgeClient::SetPaused(bool bPause) { bPaused = bPause; SendCommand(bPause ? TEXT("pause") : TEXT("resume")); }
void UMatchBridgeClient::SetRate(float Rate) { PlayRate = Rate; SendCommand(TEXT("setRate"), Rate); }
void UMatchBridgeClient::Cancel() { SendCommand(TEXT("cancel")); }
void UMatchBridgeClient::Close() { if (Socket.IsValid()) { Socket->Close(); Socket.Reset(); } }

void UMatchBridgeClient::Deliver(int64 Seq) {
  TSharedPtr<FJsonObject> J;
  if (Buffered.RemoveAndCopyValue(Seq, J)) OnMessage(TEXT("SportEvent"), J);
}

void UMatchBridgeClient::HandleText(const FString& Text) {
  const TSharedPtr<FJsonObject> J = ParseJson(Text);
  if (!J) return;  // o relay já valida o que envia
  FString Schema, Type;
  J->TryGetStringField(TEXT("schema"), Schema);
  J->TryGetStringField(TEXT("type"), Type);
  if (!MatchBridge::VersionCompatible(TCHAR_TO_UTF8(*Schema))) { OnError(TEXT("versão do contrato incompatível")); SendExit(TEXT("error")); return; }
  if (Type == TEXT("SportEvent")) {
    double S = 0;
    J->TryGetNumberField(TEXT("seq"), S);
    const int64 Seq = static_cast<int64>(S);
    const auto Res = Inbox.Push(Seq);
    if (Res.Duplicate) return;
    if (Res.Overflow) { SendCommand(TEXT("requestSnapshot")); return; }  // buraco grande: pede checkpoint
    Buffered.Add(Seq, J);
    for (const auto Released : Res.Released) Deliver(Released);
  } else if (Type == TEXT("StateSnapshot")) {
    FString Reason;
    J->TryGetStringField(TEXT("reason"), Reason);
    OnMessage(Type, J);
    if (Reason == TEXT("recovery")) {
      double C = 0;
      J->TryGetNumberField(TEXT("cursor"), C);
      for (const auto Released : Inbox.RecoverTo(static_cast<int64>(C))) Deliver(Released);
    }
  } else if (Type == TEXT("MatchComplete")) {
    double Last = 0;
    J->TryGetNumberField(TEXT("lastSeq"), Last);
    OnMessage(Type, J);
    SendExit(Inbox.Last() == static_cast<int64>(Last) ? TEXT("completed") : TEXT("error"));
  } else if (Type == TEXT("BridgeError")) {
    FString M;
    J->TryGetStringField(TEXT("message"), M);
    OnError(M);
  } else if (Type == TEXT("ViewerExit")) OnError(TEXT("o gerente foi fechado; nada foi gravado"));
  else if (Type == TEXT("MatchInit")) OnMessage(Type, J);
}
