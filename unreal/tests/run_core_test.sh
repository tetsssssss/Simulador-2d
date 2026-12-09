#!/usr/bin/env bash
# Compila (g++ -std=c++17 -Wall -Wextra) e roda o teste nativo do MatchBridgeCore para cada fixture gravada.
set -euo pipefail
cd "$(dirname "$0")"; mkdir -p /tmp/mbcore && g++ -std=c++17 -O1 -Wall -Wextra -Werror -o /tmp/mbcore/core_test core_test.cpp
for sport in mlb nhl nfl; do
  echo "== $sport"
  python3 - "$sport" <<'PY' | /tmp/mbcore/core_test
import json, sys, random
seqs = [json.loads(l)['seq'] for l in open(f'../fixtures/{sys.argv[1]}.matchbridge.jsonl') if '"type":"SportEvent"' in l]
rnd = random.Random(7); arr = seqs[:]
for i in range(0, len(arr) - 1, 5): arr[i], arr[i + 1] = arr[i + 1], arr[i]      # pares trocados
arr = arr + seqs[: len(seqs) // 3]                                                  # um terço repetido no fim
print(len(seqs)); print(' '.join(map(str, arr)))
PY
done
