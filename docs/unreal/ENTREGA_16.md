# Etapa 16 - MLB daylight

MLB-only key at -68 deg, warm-neutral 3.30 lux and shadowless 0.75 fill, source angle 2.5 deg. Ball surface brighter ivory; geometry and replay unchanged. Use -SALegacyMlbLight for baseline.

Win64 build and 18/18 bridge tests passed. Native 1280x720 cameras 0/1 and legacy camera 0 at same replay rate and capture time, matching displayed play. Mean Rec.709 luma (8-bit): grass rectangle x475 y285 55x30, 88.2 to 104.3; former pitcher shadow rectangle x654 y440 15x10, 50.8 to 94.3; dirt x490 y365 40x18, 101.8 to 115.2. Shadows visibly shorter; no tracked-ball contrast measurement because ball is tiny/occluded in these stills. No FPS or cooked build test.
