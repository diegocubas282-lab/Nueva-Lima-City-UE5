"""Exportador de Iron Man Mark VII a GLB para Nueva Lima City.

Archivo origen esperado: Iron-Man+Reshade.blend (Blender 4.x).

Uso:
  1. Abrir el .blend en Blender.
  2. Ir a Scripting > Open y abrir este archivo.
  3. Ejecutar Run Script.

Genera iron-man-rigged.glb junto al .blend. No guarda ni sobrescribe el .blend.
El script busca el objeto real Iron_Man_mark_7_Subsurf_ y detecta el armature
por modificadores, grupos de vértices y jerarquía; no depende de que el rig
se llame "iron_man_mark_7".
"""
from pathlib import Path
import bpy

TARGET_MESH_NAMES = (
    "iron_man_mark_7_subsurf_",
    "iron_man_mark_7",
    "iron man",
)
PREFERRED_RIG_NAMES = (
    "armature",                 # armature importado del FBX / AccuRig
    "rigified",                 # rig de deformación Rigify
    "rig_original_rig",
    "rig_retarget_rig",
)
CONTROL_RIG_TOKENS = ("meta_rig", "full_face_rig", "expression_rig", "source_rig")


def ensure_gltf_exporter():
    if hasattr(bpy.ops.export_scene, "gltf"):
        return
    # En Blender 4.x el exportador suele venir como addon oficial.
    try:
        bpy.ops.preferences.addon_enable(module="io_scene_gltf2")
    except Exception as exc:
        raise RuntimeError(
            "No está disponible glTF 2.0. En Blender activa el exportador "
            "glTF 2.0 y ejecuta nuevamente el script."
        ) from exc
    if not hasattr(bpy.ops.export_scene, "gltf"):
        raise RuntimeError("Blender no expone bpy.ops.export_scene.gltf.")


def rig_modifiers(mesh_obj):
    return [
        mod.object for mod in mesh_obj.modifiers
        if mod.type == "ARMATURE" and mod.object is not None
        and mod.object.type == "ARMATURE"
    ]


def group_overlap(mesh_obj, rig):
    mesh_groups = {group.name for group in mesh_obj.vertex_groups}
    bone_names = {bone.name for bone in rig.data.bones}
    return len(mesh_groups.intersection(bone_names))


def target_name_score(obj):
    name = obj.name.lower()
    if name == "iron_man_mark_7_subsurf_":
        return 1000
    if "iron_man_mark_7" in name:
        return 900
    if "iron" in name and "man" in name:
        return 800
    return 0


def find_main_mesh():
    candidates = [obj for obj in bpy.data.objects if obj.type == "MESH"]
    ranked = []
    for obj in candidates:
        name_score = target_name_score(obj)
        if name_score:
            linked = bool(rig_modifiers(obj))
            ranked.append((name_score + (100 if linked else 0) + min(len(obj.data.vertices), 99999) / 100000, obj))
    if not ranked:
        # Último recurso: buscar por las etiquetas del modelo en datos o nombre.
        for obj in candidates:
            searchable = (obj.name + " " + obj.data.name).lower()
            if "iron" in searchable and "man" in searchable:
                ranked.append((target_name_score(obj) + min(len(obj.data.vertices), 99999) / 100000, obj))
    return max(ranked, key=lambda item: item[0])[1] if ranked else None


def choose_armature(main_mesh):
    # Primero, el rig realmente usado por el modificador Armature de la malla.
    linked = rig_modifiers(main_mesh)
    if linked:
        def deform_score(rig):
            names = {bone.name for bone in rig.data.bones}
            cc_base = sum(name.startswith("CC_Base_") for name in names)
            control = any(token in rig.name.lower() for token in ("rigify", "metarig", "meta_rig"))
            return group_overlap(main_mesh, rig) * 100 + cc_base * 10 + len(names) - (5000 if control else 0)
        return max(linked, key=deform_score)

    # Si el modificador falta, elegir el esqueleto con más grupos de pesos comunes.
    ranked = []
    for rig in (obj for obj in bpy.data.objects if obj.type == "ARMATURE"):
        overlap = group_overlap(main_mesh, rig)
        if overlap:
            name = rig.name.lower()
            preferred = next((len(PREFERRED_RIG_NAMES) - i for i, token in enumerate(PREFERRED_RIG_NAMES) if token in name), 0)
            control_penalty = 1000 if any(token in name for token in CONTROL_RIG_TOKENS) else 0
            ranked.append((overlap * 100 + preferred - control_penalty, rig))
    return max(ranked, key=lambda item: item[0])[1] if ranked else None


def is_control_rig(rig):
    name = rig.name.lower()
    if any(token in name for token in CONTROL_RIG_TOKENS):
        return True
    bone_names = {bone.name for bone in rig.data.bones}
    # El rig que deforma esta malla usa el esqueleto AccuRig CC_Base_*.
    # El Rigify de controles usa nombres FK/IK/ORG y no debe sustituirlo.
    return "rigify" in name and not any(bone.startswith("CC_Base_") for bone in bone_names)


def action_fcurves(action):
    try:
        return list(action.fcurves)
    except (AttributeError, TypeError):
        return []


def collect_compatible_actions(rig):
    bone_names = {bone.name for bone in rig.data.bones}
    compatible = []
    for action in bpy.data.actions:
        paths = [curve.data_path for curve in action_fcurves(action)]
        matched = sum(any(('pose.bones["' + bone + '"]') in path for bone in bone_names) for path in paths)
        if matched:
            compatible.append((action, matched))
    return sorted(compatible, key=lambda item: item[0].name.lower())


def place_actions_on_nla(rig, compatible):
    if not compatible:
        print("[Iron Man] AVISO: no hay acciones enlazadas directamente al esqueleto CC_Base_*.")
        return
    animation_data = rig.animation_data_create()
    existing_names = {strip.action.name for track in animation_data.nla_tracks for strip in track.strips if strip.action}
    for action, matched in compatible:
        if action.name in existing_names:
            continue
        track = animation_data.nla_tracks.new()
        track.name = action.name[:63]
        strip = track.strips.new(action.name[:63], int(action.frame_range[0]), action)
        strip.name = action.name[:63]
        strip.action_frame_start = action.frame_range[0]
        strip.action_frame_end = action.frame_range[1]
        strip.blend_type = "REPLACE"
        strip.extrapolation = "NOTHING"
        print("[Iron Man] Clip preparado:", action.name, "| canales:", matched, "| rango:", tuple(action.frame_range))


def collect_character_meshes(main_mesh, rig):
    selected = []
    bone_names = {bone.name for bone in rig.data.bones}
    for obj in (item for item in bpy.data.objects if item.type == "MESH"):
        linked = rig in rig_modifiers(obj)
        overlap = group_overlap(obj, rig)
        # Piezas pesadas por el armature, accesorios vinculados al rig y la malla principal.
        bone_parented = obj.parent == rig and obj.parent_type == "BONE"
        if obj == main_mesh or linked or (overlap >= 4 and overlap / max(1, len(obj.vertex_groups)) >= 0.2) or bone_parented:
            if obj not in selected:
                selected.append(obj)

    if main_mesh not in selected:
        selected.append(main_mesh)

    # Vincular piezas con pesos válidos que no tenían Armature modifier.
    for obj in selected:
        if obj == main_mesh or group_overlap(obj, rig) > 0:
            if rig not in rig_modifiers(obj):
                mod = obj.modifiers.new(name="IronMan_DeformRig", type="ARMATURE")
                mod.object = rig
                mod.use_vertex_groups = True
                mod.use_bone_envelopes = False
    return selected


def main():
    ensure_gltf_exporter()
    main_mesh = find_main_mesh()
    if main_mesh is None:
        names = [obj.name for obj in bpy.data.objects if obj.type == "MESH"][:40]
        raise RuntimeError(
            "No localicé Iron_Man_mark_7_Subsurf_. Mallas disponibles: " + ", ".join(names)
        )

    rig = choose_armature(main_mesh)
    if rig is None:
        rig_names = [obj.name for obj in bpy.data.objects if obj.type == "ARMATURE"]
        raise RuntimeError(
            "Encontré la malla " + main_mesh.name + ", pero no pude enlazar su esqueleto. "
            "Armatures detectados: " + (", ".join(rig_names) or "ninguno")
        )
    if is_control_rig(rig):
        raise RuntimeError(
            "El rig detectado parece ser de control (" + rig.name + "). "
            "No exportaré controles como si fueran huesos deformadores."
        )

    character_meshes = collect_character_meshes(main_mesh, rig)
    compatible_actions = collect_compatible_actions(rig)
    compatible_names = [action.name.lower() for action, _ in compatible_actions]
    has_walking = any("walk" in name for name in compatible_names)
    has_running = any("run" in name for name in compatible_names)
    if not has_walking or not has_running:
        raise RuntimeError(
            "No exportaré un personaje sin locomoción completa. "
            "Se requieren clips de caminar y correr enlazados al rig CC_Base_*. "
            "Clips compatibles detectados: " + (", ".join(compatible_names) or "ninguno")
        )
    place_actions_on_nla(rig, compatible_actions)

    # Selección estricta: solo la armadura deformadora y las piezas del personaje.
    bpy.ops.object.select_all(action="DESELECT")
    for obj in character_meshes:
        obj.hide_set(False)
        obj.select_set(True)
    rig.hide_set(False)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig

    blend_path = Path(bpy.data.filepath) if bpy.data.filepath else None
    output = blend_path.with_name("iron-man-rigged.glb") if blend_path else Path.home() / "iron-man-rigged.glb"

    print("[Iron Man] Malla principal:", main_mesh.name)
    print("[Iron Man] Rig deformador:", rig.name)
    print("[Iron Man] Huesos:", len(rig.data.bones))
    print("[Iron Man] Piezas exportadas:", len(character_meshes))
    print("[Iron Man] Grupos de peso coincidentes:", group_overlap(main_mesh, rig))
    print("[Iron Man] Acciones disponibles:", len(bpy.data.actions))
    print("[Iron Man] Clips compatibles exportados:", [action.name for action, _ in compatible_actions])
    print("[Iron Man] Archivo de salida:", output)

    bpy.ops.export_scene.gltf(
        filepath=str(output),
        export_format="GLB",
        use_selection=True,
        export_skins=True,
        export_animations=True,
        export_nla_strips=True,
        export_force_sampling=True,
        export_def_bones=True,
        export_all_influences=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
    )

    if not output.exists() or output.stat().st_size < 1024:
        raise RuntimeError("La exportación no creó un GLB válido (archivo ausente o demasiado pequeño).")
    print("[Iron Man] Exportación correcta:", output.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
