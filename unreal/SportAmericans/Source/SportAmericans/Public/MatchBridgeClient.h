// ESQUELETO NÃO COMPILADO — escrito sem o Unreal Editor/UBT disponíveis. A lógica de ordem/recuperação está em MatchBridgeCore.h (esta SIM compilada e testada com g++).
// Papel: falar com o relay (ws://127.0.0.1:<porta>/ws?role=viewer&session=<id>&token=<token>), enviar ViewerReady, receber MatchInit/SportEvent/StateSnapshot/MatchComplete,
// entregar os eventos em ordem (uma vez cada) ao Blueprint e responder ViewerExit. NUNCA calcula placar, resultado ou regra: só apresenta o que o gerente enviou.
#pragma once
#include "CoreMinimal.h"
#include "UObject/Object.h"
#include "IWebSocket.h"
#include "MatchBridgeCore.h"
#include "MatchBridgeClient.generated.h"

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FMBInit, const FString&, MatchInitJson);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_ThreeParams(FMBEvent, int32, Seq, const FString&, Kind, const FString&, EventJson);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FMBSnapshot, const FString&, SnapshotJson);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_TwoParams(FMBComplete, int32, EventCount, const FString&, ResultJson);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FMBError, const FString&, Message);

UCLASS(BlueprintType)
class SPORTAMERICANS_API UMatchBridgeClient : public UObject {
  GENERATED_BODY()
 public:
  // Lê -MatchSession= e -MatchRelay= da linha de comando e ASU_MATCH_TOKEN do ambiente (o relay define os três ao lançar o espectador). Retorna false se faltar algo.
  UFUNCTION(BlueprintCallable, Category = "MatchBridge") bool ConnectFromCommandLine();
  UFUNCTION(BlueprintCallable, Category = "MatchBridge") void SendCommand(const FString& Command, float Rate = 1.f);   // pause|resume|setRate|requestSnapshot|requestReplay|cancel — só apresentação
  UFUNCTION(BlueprintCallable, Category = "MatchBridge") void Exit(const FString& Reason);                            // completed|cancelled|error|closed

  UPROPERTY(BlueprintAssignable) FMBInit OnInit;
  UPROPERTY(BlueprintAssignable) FMBEvent OnEvent;
  UPROPERTY(BlueprintAssignable) FMBSnapshot OnSnapshot;
  UPROPERTY(BlueprintAssignable) FMBComplete OnComplete;
  UPROPERTY(BlueprintAssignable) FMBError OnError;

 private:
  void HandleMessage(const FString& Text);
  void SendJson(const TSharedRef<class FJsonObject>& Obj);
  TSharedPtr<IWebSocket> Socket; FString SessionId; MatchBridge::Inbox Inbox;
  TMap<int32, TPair<FString, FString>> Buffered;   // seq -> (kind, json) à espera do buraco fechar
  int32 CmdCounter = 0;
};
