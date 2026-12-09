# Etapa 15 - MLB modular grandstands

Original Blender bay: 15 x 8.18 x 4.16 m, 5268 triangles, five materials, eight seating rows with aisle and railings. 28 bays behind home, outside both foul lines and beyond outfield bullpens. Simple eight-row fallback via -SAFallbackStands. No changes to authoritative game state or PlayCanvas.

Blender 5.2.2 exported GLB; UE imported bounds 1500 x 818 x 416 cm. Win64 editor build passed and 18/18 bridge tests passed. Native 1280x720 replay cameras 0 and 2 plus camera 0 fallback successfully showed seating without covering field. Home-plate bays are behind the camera in these views. No cooked build or FPS measurement.
