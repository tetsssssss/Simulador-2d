// MatchBridgeCore — lógica PURA do espectador (C++17, sem dependências do Unreal): caixa de entrada ordenada, recuperação por checkpoint e versão.
// Espelha core/matchbridge/session.js (createInbox) e schema.js (versionCompatible). É compilada e testada fora do Unreal: unreal/tests/run_core_test.sh.
#pragma once
#include <cstdint>
#include <map>
#include <vector>
#include <string>

namespace MatchBridge {

constexpr int kMaxQueue = 512;

// "2.0.0" vs "2.3.1": compatível quando o major é igual (menor/patch maior no emissor é tolerado).
inline bool VersionCompatible(const std::string& remote, const std::string& local = "2.0.0") {
  auto parse = [](const std::string& s, int out[3]) {
    int idx = 0; long cur = -1; for (size_t i = 0; i <= s.size(); ++i) {
      if (i == s.size() || s[i] == '.') { if (cur < 0 || idx > 2) return false; out[idx++] = static_cast<int>(cur); cur = -1; }
      else if (s[i] >= '0' && s[i] <= '9') cur = (cur < 0 ? 0 : cur) * 10 + (s[i] - '0'); else return false;
    } return idx == 3;
  };
  int a[3], b[3]; return parse(remote, a) && parse(local, b) && a[0] == b[0];
}

struct PushResult { std::vector<int64_t> Released; bool Duplicate = false; bool Gap = false; bool Overflow = false; };

class Inbox {
 public:
  explicit Inbox(int MaxQueue = kMaxQueue, int64_t StartSeq = 0) : MaxQueue_(MaxQueue), Last_(StartSeq) {}
  int64_t Last() const { return Last_; }
  bool HasGap() const { return !Pending_.empty(); }
  int64_t Accepted() const { return Accepted_; }
  int64_t Duplicates() const { return Duplicates_; }
  int64_t Overflows() const { return Overflows_; }

  // Libera só a sequência contígua, cada seq uma única vez.
  PushResult Push(int64_t Seq) {
    PushResult Out;
    if (Seq <= Last_ || Pending_.count(Seq)) { ++Duplicates_; Out.Duplicate = true; return Out; }
    if (Seq > Last_ + 1) {
      if (static_cast<int>(Pending_.size()) >= MaxQueue_) { ++Overflows_; Out.Overflow = true; Out.Gap = true; return Out; }
      Pending_[Seq] = true; Out.Gap = true; return Out;
    }
    int64_t Cur = Seq;
    for (;;) { Last_ = Cur; Out.Released.push_back(Cur); ++Accepted_; auto It = Pending_.find(Last_ + 1); if (It == Pending_.end()) break; Cur = It->first; Pending_.erase(It); }
    Out.Gap = !Pending_.empty(); return Out;
  }

  // Um StateSnapshot com cursor c restabelece o ponto de leitura; devolve os eventos pendentes que ficaram contíguos depois dele.
  std::vector<int64_t> RecoverTo(int64_t Cursor) {
    std::vector<int64_t> Out; if (Cursor <= Last_) return Out;
    Last_ = Cursor; for (auto It = Pending_.begin(); It != Pending_.end();) It = (It->first <= Cursor) ? Pending_.erase(It) : std::next(It);
    for (auto It = Pending_.find(Last_ + 1); It != Pending_.end(); It = Pending_.find(Last_ + 1)) { Last_ = It->first; Out.push_back(Last_); Pending_.erase(It); }
    return Out;
  }

 private:
  int MaxQueue_; int64_t Last_; std::map<int64_t, bool> Pending_; int64_t Accepted_ = 0, Duplicates_ = 0, Overflows_ = 0;
};

}  // namespace MatchBridge
