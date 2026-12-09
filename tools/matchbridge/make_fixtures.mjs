// Regrava as partidas oficiais gravadas (motores reais, sementes fixas) em unreal/fixtures/*.jsonl — uma mensagem por linha: MatchInit, SportEvent*, StateSnapshot*, MatchComplete.
// Uso: node tools/matchbridge/make_fixtures.mjs   (o teste tests/matchbridge.test.mjs compara com uma gravação nova: deriva = falha)
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { recordMlb, recordNhl, recordNfl } from './headless.mjs';
import { SCHEMA_VERSION } from '../../core/matchbridge/schema.js';
const dir = fileURLToPath(new URL('../../unreal/fixtures/', import.meta.url)); mkdirSync(dir, { recursive: true });
const SEEDS = { mlb: 'fx-mlb-1', nhl: 'fx-nhl-1', nfl: 'fx-nfl-1' };
export const FIXTURE_SEEDS = SEEDS;
const rec = { mlb: () => recordMlb({ seed: SEEDS.mlb }), nhl: () => recordNhl({ seed: SEEDS.nhl }), nfl: () => recordNfl({ seed: SEEDS.nfl }) };
export const lines = r => [r.init, ...r.events, ...r.snapshots, r.done].map(m => JSON.stringify(m)).join('\n') + '\n';
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const manifest = { schema: SCHEMA_VERSION, note: 'Gravado dos motores reais com semente fixa. Não é telemetria externa nem partida jogada no Unreal.', fixtures: {} };
  for (const sport of Object.keys(rec)) {
    const r = await rec[sport](); writeFileSync(`${dir}${sport}.matchbridge.jsonl`, lines(r));
    manifest.fixtures[sport] = { seed: SEEDS[sport], matchId: r.matchId, sessionId: r.sessionId, events: r.events.length, snapshots: r.snapshots.length, digest: r.done.digest, result: r.done.result };
    console.log(sport, manifest.fixtures[sport].events, 'eventos', r.done.digest);
  }
  writeFileSync(`${dir}manifest.json`, JSON.stringify(manifest, null, 2) + '\n');
}
