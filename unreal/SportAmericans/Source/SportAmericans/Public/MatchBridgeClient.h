// Fala com o relay local (ws://127.0.0.1:<porta>/ws?role=viewer&...) ou toca uma gravação .jsonl (-MatchReplayFile=).
// Entrega os eventos em ordem, uma vez cada. NUNCA calcula placar, resultado ou regra: só apresenta o que o gerente enviou.
#pragma once
#include "CoreMinimal.h"
#include "UObject/Object.h"
#include "MatchBridgeCore.h"
#include "MatchBridgeClient.generated.h"

class IWebSocket;
class FJsonObject;

UCLASS()
class SPORTAMERICANS_API UMatchBridgeClient : public UObject {
  GENERATED_BODY()
 public:
  // Mensagens aceitas: MatchInit, SportEvent (em ordem), StateSnapshot, MatchComplete.
  TFunction<void(const FString& Type, const TSharedPtr<FJsonObject>& Msg)> OnMessage;
  TFunction<void(const FString& Message)> OnError;

  bool Start();                   // lê a linha de comando; false se não houver sessão nem gravação
  void Tick(float DeltaSeconds);  // só usado no modo gravação
  void SetPaused(bool bPause);
  void SetRate(float Rate);
  void Cancel();
  void Close();
  bool IsReplayFile() const { return bReplay; }

 private:
  void HandleText(const FString& Text);
  void Deliver(int64 Seq);
  void Send(const TSharedRef<FJsonObject>& Obj);
  void SendCommand(const FString& Command, float Rate = 1.f);
  void SendExit(const FString& Reason);

  TSharedPtr<IWebSocket> Socket;
  FString SessionId;
  MatchBridge::Inbox Inbox;
  TMap<int64, TSharedPtr<FJsonObject>> Buffered;  // eventos à espera do buraco fechar
  int32 CmdCounter = 0;

  bool bReplay = false, bPaused = false;
  float PlayRate = 1.f;
  double ReplayClock = 0;
  TArray<TSharedPtr<FJsonObject>> ReplayLines;
  int32 ReplayNext = 0;
};
