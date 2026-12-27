"""Exporta el Iron Man Mark VII del .blend a GLB conservando su armature.

Uso: abrir Iron-Man+Reshade.blend en Blender 4.x y ejecutar este archivo
con Scripting > Run Script. El GLB se guarda junto al .blend.
"""
from pathlib import Path
import bpy

TARGET_TOKEN = "iron_man_mark_7"


def ensure_gltf_exporter():
    if hasattr(bpy.ops.export_scene, "gltf"):
        return
    try:
        bpy.ops.preferences.addon_enable(module="io_scene_gltf2")
    except Exception as exc:
        raise RuntimeError(
            "No está habilitado el exportador glTF 2.0 de Blender. "
            "Activa la extensión glTF 2.0 y vuelve a ejecutar."
        ) from exc
    if not hasattr(bpy.ops.export_scene, "gltf"):
        raise RuntimeError("Blender no expone bpy.ops.export_scene.gltf.")


def armature_for_mesh(mesh_obj):
    # Preferir el armature explícito del modificador: es el enlace real del skin.
    for modifier in mesh_obj.modifiers:
        if modifier.type == "ARMATURE" and modifier.object and modifier.object.type == "ARMATURE":
            return modifier.object

    # Respaldo: elegir el armature con mayor coincidencia de grupos de vértices.
    group_names = {group.name for group in mesh_obj.vertex_groups}
    ranked = []
    for rig in (obj for obj in bpy.data.objects if obj.type == "ARMATURE"):
        overlap = len(group_names.intersection({bone.name for bone in rig.data.bones}))
        if overlap:
            ranked.append((overlap, rig))
    return max(ranked, key=lambda item: item[0])[1] if ranked else None


def main():
    ensure_gltf_exporter()
    meshes = [
        obj for obj in bpy.data.objects
        if obj.type == "MESH" and TARGET_TOKEN in obj.name.lower()
    ]
    if not meshes:
        meshes = [
            obj for obj in bpy.data.objects
            if obj.type == "MESH" and "iron" in obj.name.lower() and "man" in obj.name.lower()
        ]
    if not meshes:
        raise RuntimeError("No encontré la malla Iron Man Mark VII en este .blend.")

    # Elegir la malla principal por cantidad de vértices.
    main_mesh = max(meshes, key=lambda obj: len(obj.data.vertices))
    rig = armature_for_mesh(main_mesh)
    if rig is None:
        raise RuntimeError(
            "Encontré la malla, pero no un armature enlazado ni grupos de pesos "
            "que coincidan. No exportaré una malla estática fingiendo que está riggeada."
        )

    # Exportar también otras piezas que estén vinculadas al mismo armature.
    rigged_meshes = []
    for obj in (item for item in bpy.data.objects if item.type == "MESH"):
        bound = any(
            mod.type == "ARMATURE" and mod.object == rig
            for mod in obj.modifiers
        )
        if obj == main_mesh or bound:
            rigged_meshes.append(obj)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in rigged_meshes:
        obj.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig

    blend_path = Path(bpy.data.filepath) if bpy.data.filepath else None
    output = blend_path.with_name("iron-man-rigged.glb") if blend_path else Path.home() / "iron-man-rigged.glb"

    print("[Iron Man] Malla principal:", main_mesh.name)
    print("[Iron Man] Armature:", rig.name)
    print("[Iron Man] Huesos:", len(rig.data.bones))
    print("[Iron Man] Piezas exportadas:", len(rigged_meshes))
    print("[Iron Man] GLB:", output)

    bpy.ops.export_scene.gltf(
        filepath=str(output),
        export_format="GLB",
        use_selection=True,
        export_skins=True,
        export_animations=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
    )

    if not output.exists() or output.stat().st_size < 1024:
        raise RuntimeError("La exportación terminó, pero el GLB no se creó correctamente.")
    print("[Iron Man] Exportación correcta:", output.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
