# Etapa 17 - athlete palette contrast

Read and validate existing primary/secondary six-digit colors; primary black is the bridge unknown sentinel. Preserve team colors for field identity. Separate shirt/trim only on the spectator, preserve distinctly contrasting away primary, otherwise prefer supplied secondary when contrasting, else neutral light/dark. Retain alternate original away primary in pants/trim. No skeleton, asset, animation or authoritative team data changes. These are illustrative uniforms, not licensed kits.

Win64 build passed. 18/18 bridge tests. Deterministic -SATestPalette checks: missing, black sentinel, malformed hex, valid white, dark/light clashes, distinct pair unchanged, missing secondary fallback. Native NFL/NHL/MLB captures at camera 1, all fixture teams had black primary sentinel and supplied white secondary; all showed dark-blue vs white jerseys and away red accents. Logged luma 0.061/1.000 and test passed in each. No FPS or cooked build test.
