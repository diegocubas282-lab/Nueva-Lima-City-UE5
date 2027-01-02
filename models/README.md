# Modelo original de Iron Man

El motor carga automáticamente el modelo exportado desde:

`public/models/iron-man-rigged.glb`

El GLB debe conservar:
- La malla `Iron_Man_mark_7_Subsurf_`.
- El esqueleto deformador `CC_Base_*` (no solo los controles Rigify).
- Las animaciones exportadas como clips glTF, especialmente `Walking` y `Forwards Running`.

Para generarlo desde `Iron-Man+Reshade.blend`, abre el archivo en Blender 4.x y ejecuta:

`scripts/export-iron-man-rig.py`

El script genera `iron-man-rigged.glb` junto al .blend. Copia ese archivo a esta carpeta. No se debe guardar un GLB ficticio ni reemplazar el modelo original por la armadura provisional.

Mientras el GLB no está presente, Nueva Lima City conserva la armadura provisional y el resto del juego sigue funcionando.
