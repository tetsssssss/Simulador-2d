// ESQUELETO NÃO COMPILADO (veja o cabeçalho). Revise nomes de API na versão do Unreal instalada.
#include "MatchBridgeClient.h"
#include "WebSocketsModule.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "HAL/PlatformMisc.h"

static const TCHAR* kSchema = TEXT("2.0.0");

bool UMatchBridgeClient::ConnectFromCommandLine() {
  FString Relay; const FString Token = FPlatformMisc::GetEnvironmentVariable(TEXT("ASU_MATCH_TOKEN"));
  if (!FParse::Value(FCommandLine::Get(), TEXT("-MatchSession="), SessionId) || !FParse::Value(FCommandLine::Get(), TEXT("-MatchRelay="), Relay) || Token.IsEmpty()) { OnError.Broadcast(TEXT("faltam -MatchSession/-MatchRelay/ASU_MATCH_TOKEN")); return false; }
  if (!Relay.StartsWith(TEXT("ws://127.0.0.1:"))) { OnError.Broadcast(TEXT("relay precisa estar em loopback")); return false; }   // nunca conecta fora da máquina
  Socket = FWebSocketsModule::Get().CreateWebSocket(FString::Printf(TEXT("%s?role=viewer&session=%s&token=%s"), *Relay, *SessionId, *Token));
  Socket->OnConnected().AddLambda([this]() { auto O = MakeShared<FJsonObject>(); O->SetStringField(TEXT("type"), TEXT("ViewerReady")); O->SetStringField(TEXT("viewer"), TEXT("SportAmericans-UE")); O->SetStringField(TEXT("viewerVersion"), TEXT("0.1")); O->SetNumberField(TEXT("cursor"), Inbox.Last()); SendJson(O); });
  Socket->OnMessage().AddUObject(this, &UMatchBridgeClient::HandleMessage);
  Socket->OnConnectionError().AddLambda([this](const FString& E) { OnError.Broadcast(E); });
  Socket->Connect(); return true;
}

void UMatchBridgeClient::SendJson(const TSharedRef<FJsonObject>& Obj) {
  Obj->SetStringField(TEXT("schema"), kSchema); Obj->SetStringField(TEXT("sessionId"), SessionId);
  FString Out; auto W = TJsonWriterFactory<>::Create(&Out); FJsonSerializer::Serialize(Obj, W); if (Socket.IsValid() && Socket->IsConnected()) Socket->Send(Out);
}

void UMatchBridgeClient::SendCommand(const FString& Command, float Rate) {
  auto O = MakeShared<FJsonObject>(); O->SetStringField(TEXT("type"), TEXT("ViewerCommand")); O->SetStringField(TEXT("cmdId"), FString::Printf(TEXT("c%d"), ++CmdCounter)); O->SetStringField(TEXT("command"), Command);
  if (Command == TEXT("setRate")) { auto A = MakeShared<FJsonObject>(); A->SetNumberField(TEXT("rate"), Rate); O->SetObjectField(TEXT("args"), A); } SendJson(O);
}
void UMatchBridgeClient::Exit(const FString& Reason) { auto O = MakeShared<FJsonObject>(); O->SetStringField(TEXT("type"), TEXT("ViewerExit")); O->SetStringField(TEXT("reason"), Reason); O->SetNumberField(TEXT("lastSeq"), Inbox.Last()); SendJson(O); }

void UMatchBridgeClient::HandleMessage(const FString& Text) {
  TSharedPtr<FJsonObject> J; auto R = TJsonReaderFactory<>::Create(Text); if (!FJsonSerializer::Deserialize(R, J) || !J.IsValid()) return;   // inválido: ignora (o relay já valida o que envia)
  FString Schema, Type; J->TryGetStringField(TEXT("schema"), Schema); J->TryGetStringField(TEXT("type"), Type);
  FString Maj, Rest; Schema.Split(TEXT("."), &Maj, &Rest); if (Maj != TEXT("2")) { OnError.Broadcast(TEXT("versão do contrato incompatível")); Exit(TEXT("error")); return; }
  if (Type == TEXT("MatchInit")) OnInit.Broadcast(Text);
  else if (Type == TEXT("StateSnapshot")) { FString Reason; J->TryGetStringField(TEXT("reason"), Reason); if (Reason == TEXT("recovery")) { double C = 0; J->TryGetNumberField(TEXT("cursor"), C); Inbox.RecoverTo(static_cast<int64_t>(C)); } OnSnapshot.Broadcast(Text); }
  else if (Type == TEXT("SportEvent")) {
    double S = 0; FString Kind; J->TryGetNumberField(TEXT("seq"), S); J->TryGetStringField(TEXT("kind"), Kind);
    auto Res = Inbox.Push(static_cast<int64_t>(S)); if (Res.Duplicate) return;
    Buffered.Add(static_cast<int32>(S), TPair<FString, FString>(Kind, Text));
    for (int64_t Seq : Res.Released) { TPair<FString, FString> P; if (Buffered.RemoveAndCopyValue(static_cast<int32>(Seq), P)) OnEvent.Broadcast(static_cast<int32>(Seq), P.Key, P.Value); }
    if (Res.Overflow) { auto O = MakeShared<FJsonObject>(); O->SetStringField(TEXT("type"), TEXT("ViewerCommand")); O->SetStringField(TEXT("cmdId"), TEXT("snap")); O->SetStringField(TEXT("command"), TEXT("requestSnapshot")); SendJson(O); }   // buraco grande: pede checkpoint
  }
  else if (Type == TEXT("MatchComplete")) { double N = 0; J->TryGetNumberField(TEXT("eventCount"), N); const TSharedPtr<FJsonObject>* Res = nullptr; FString ResJson; if (J->TryGetObjectField(TEXT("result"), Res)) { auto W = TJsonWriterFactory<>::Create(&ResJson); FJsonSerializer::Serialize(Res->ToSharedRef(), W); } OnComplete.Broadcast(static_cast<int32>(N), ResJson); Exit(Inbox.Last() == static_cast<int64_t>(N) ? TEXT("completed") : TEXT("error")); }
  else if (Type == TEXT("BridgeError")) { FString M; J->TryGetStringField(TEXT("message"), M); OnError.Broadcast(M); }
}
