// Field-position strip for the match HUD. Pure function of the engine's game state (no clock/state of its own).
// ballOn: 0..100 yards from the offense's own goal line; distance: yards to the first down.
export function stripData(g) {
  const ball = Math.max(0, Math.min(100, g.ballOn));
  const fd = Math.min(100, ball + g.distance);
  return { ball, fd, goalToGo: ball + g.distance >= 100, redZone: ball >= 80, toGo: g.distance, yardsToEndzone: 100 - ball };
}
export function stripHtml(g, offAbbr, defAbbr) {
  if (g.over) return '';
  const d = stripData(g);
  const label = d.goalToGo ? `Goal to go · ${d.yardsToEndzone} jd` : `1º down na ${d.fd === 50 ? '50' : d.fd < 50 ? `${offAbbr} ${d.fd}` : `${defAbbr} ${100 - d.fd}`}`;
  return `<span class="fs-end fs-own">${offAbbr}</span><div class="fs-track${d.redZone ? ' red' : ''}"><i class="fs-rz"></i><i class="fs-gain" style="left:${d.ball}%;width:${Math.max(0, d.fd - d.ball)}%"></i><i class="fs-fd" style="left:${d.fd}%" title="linha do 1º down"></i><i class="fs-ball" style="left:${d.ball}%" title="bola"></i></div><span class="fs-end fs-opp">${defAbbr}</span><span class="fs-lab">${label}${d.redZone && !d.goalToGo ? ' · <b>Red zone</b>' : d.redZone ? ' · <b>Red zone</b>' : ''}</span>`;
}
