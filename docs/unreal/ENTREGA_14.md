# Etapa 14 - MLB outfield wall and bullpens

- Existing 18 wall segments retained; gold caps and clay warning track follow the existing polygon.
- Three labels use rounded actual midpoint distances in feet, not real ballpark data.
- Two decorative bullpen areas outside the wall, each with two practice lanes, mounds, plates and bench.
- Replay positions, base coordinates, foul lines, PlayCanvas and saves unchanged.

Validation: SportAmericansEditor Win64 Development compiled; 18/18 MatchBridge and relay tests passed. Native MLB replay captured at 1280x720 in cameras 0 and 2, with SA_MLB_WALL panels=18 labels=3 bullpens=2 track=18 and existing diamond/mark logs. Camera 0 shows all three wall labels and both bullpen silhouettes, though lettering is small in the broadcast view; camera 2 crops the deep outfield. Camera framing and lighting remain upcoming milestones. No packaged executable or FPS benchmark.
