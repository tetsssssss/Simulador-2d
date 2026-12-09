import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

const [fixture, ...logs] = process.argv.slice(2);
const read = path => readFileSync(path, 'utf8').trim().split(/\r?\n/).map(line => JSON.parse(line));
if (!logs.length) {
  const source = read(new URL('../fixtures/nfl.matchbridge.jsonl', import.meta.url));
  const firstPlay = source.slice(1, 8);
  let home = 0, away = 0;
  const burst = Array.from({length: 49}, (_, i) => {
    const original = firstPlay[i % firstPlay.length];
    // Deliberately synthetic scores: exercise both score lanes independently of event kind.
    if (i % 9 === 3) home += 7;
    if (i % 9 === 6) away += 3;
    return {...original, seq: i + 1, t: i < 42 ? 0 : .25, score: {home, away}};
  });
  const complete = {...source.at(-1), lastSeq: burst.length,
    result: {...source.at(-1).result, score: {home, away}, winner: 'home'}};
  writeFileSync(fixture, [source[0], ...burst, complete].map(event => JSON.stringify(event)).join('\n') + '\n');
} else {
  const expected = read(fixture).slice(1, -1);
  const runs = logs.map((path, lane) => {
    const lines = readFileSync(path, 'utf8');
    const applied = [...lines.matchAll(/SA_PACE_EVENT seq=(\d+) kind=(\w+) home=(\d+) away=(\d+) active=([\d.]+)/g)];
    assert.deepEqual(applied.map(([, id, kind, h, a]) => [+id, kind, +h, +a]),
      expected.map(({seq, kind, score}) => [seq, kind, score.home, score.away]), 'authoritative event order and score');
    const times = applied.map(row => +row[5]);
    const final = [...lines.matchAll(/SA_PACE_FINAL home=(\d+) away=(\d+) active=([\d.]+)/g)];
    assert.equal(final.length, 1, 'exactly one visible finish');
    assert.deepEqual(final[0].slice(1, 3).map(Number), Object.values(expected.at(-1).score));
    assert.ok(+final[0][3] - times.at(-1) >= .049, 'finish may not cover the last event immediately');
    const gaps = times.slice(1).map((time, i) => time - times[i]);
    assert.ok(Math.min(...gaps) >= (lane === 0 ? .169 : .079), 'burst must not collapse into consecutive frames');
    const pause = lines.indexOf('SA_PACE_PAUSE');
    const resume = lines.indexOf('SA_PACE_RESUME');
    if (lane === 2) {
      assert.ok(pause > 0 && resume > pause, 'controls exercised');
      assert.equal(lines.slice(pause, resume).includes('SA_PACE_EVENT'), false, 'no applies during pause');
      assert.equal(lines.slice(pause, resume).includes('SA_PACE_FINAL'), false, 'no finish during pause');
      assert.match(lines, /SA_PACE_RATE rate=2\.00/);
      const before = applied.filter(e => e.index < pause).at(-1);
      const after = applied.find(e => e.index > resume);
      assert.ok(before && after && +after[5] - +before[5] >= .119, 'pause does not run down pending time');
    }
    console.log(`${path}: ${applied.length} events; shortest gap ${Math.min(...gaps).toFixed(3)}s; final at ${final[0][3]}s active`);
    return +final[0][3];
  });
  if (runs.length > 1) assert.ok(runs[1] < runs[0] * .75, '4x still materially accelerates the burst');
}
