import test from 'node:test'; import assert from 'node:assert/strict';
import { stripData, stripHtml } from '../src/ui/hudStrip.js';
test('strip segue o estado do motor', () => {
  let d = stripData({ ballOn: 25, distance: 10 }); assert.deepEqual([d.ball, d.fd, d.redZone, d.goalToGo], [25, 35, false, false]);
  d = stripData({ ballOn: 95, distance: 10 }); assert.ok(d.goalToGo && d.redZone && d.fd === 100);
  assert.equal(stripHtml({ over: true, ballOn: 30, distance: 5 }, 'A', 'B'), '');
  assert.match(stripHtml({ ballOn: 50, distance: 10 }, 'KC', 'BUF'), /1º down na BUF 40/);
  assert.match(stripHtml({ ballOn: 85, distance: 5 }, 'KC', 'BUF'), /Red zone/);
});
