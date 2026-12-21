"""
SnowPilot Blender Add-on v2.0
Connects Blender (3.6+ / 4.x) to the SnowPilot AI Studio workspace so you can:
  1. Send AI-generated Python (bpy) modeling scripts directly into your open scene
  2. Inspect scene objects & polygon counts
  3. Export selected meshes directly to FBX or GLB tuned for Roblox Studio scale

Install in Blender:
  Edit -> Preferences -> Add-ons -> Install... -> pick snowpilot_blender_addon.py
  Enable "SnowPilot AI Bridge", then press N inside the 3D Viewport -> SnowPilot tab.
"""

bl_info = {
    "name": "SnowPilot AI Bridge",
    "author": "SnowPilot",
    "version": (2, 0, 0),
    "blender": (3, 6, 0),
    "location": "View3D > Sidebar (N) > SnowPilot",
    "description": "Connect Blender to SnowPilot AI for 3D generation and Roblox Studio export",
    "category": "3D View",
}

import json
import os
import threading
import time
import urllib.error
import urllib.request
import bpy

# State shared between polling thread and Blender main thread
_bridge_state = {
    "running": False,
    "status": "Disconnected",
    "last_action": "None yet",
    "thread": None,
}
_command_queue = []
_queue_lock = threading.Lock()


def _http_json(url, method="GET", payload=None, headers=None, timeout=10):
    req_headers = {
        "x-snowpilot": "1",
        "content-type": "application/json",
    }
    if headers:
        req_headers.update(headers)
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw) if raw.strip() else {}


def _execute_command_main_thread(command):
    tool = command.get("tool")
    try:
        if tool == "scene_tree":
            lines = []
            for obj in bpy.context.scene.objects:
                verts = len(obj.data.vertices) if obj.type == "MESH" and obj.data else 0
                faces = len(obj.data.polygons) if obj.type == "MESH" and obj.data else 0
                lines.append(f"{obj.name} [{obj.type}] verts={verts} faces={faces}")
            return True, "\n".join(lines) if lines else "Scene is empty."

        elif tool == "run_python":
            code = command.get("source", "")
            if not code.strip():
                return False, "No Python script provided."
            bpy.ops.ed.undo_push(message="SnowPilot AI Script")
            local_ns = {"bpy": bpy, "context": bpy.context, "data": bpy.data, "result": None}
            exec(code, local_ns, local_ns)
            _bridge_state["last_action"] = "Executed AI script"
            msg = local_ns.get("result")
            return True, str(msg) if msg is not None else "Executed Python script in Blender (Ctrl+Z to undo)."

        elif tool == "export_roblox_fbx":
            out_dir = command.get("export_dir") or os.path.expanduser("~/Desktop")
            os.makedirs(out_dir, exist_ok=True)
            filename = command.get("filename") or "SnowPilot_Export.fbx"
            if not filename.lower().endswith(".fbx"):
                filename += ".fbx"
            out_path = os.path.join(out_dir, filename)
            use_sel = len(bpy.context.selected_objects) > 0
            bpy.ops.export_scene.fbx(
                filepath=out_path,
                use_selection=use_sel,
                apply_scale_options="FBX_SCALE_ALL",
                global_scale=0.01,  # Roblox Studio friendly stud conversion
                path_mode="COPY",
                embed_textures=True,
                bake_space_transform=True,
            )
            _bridge_state["last_action"] = f"Exported {filename}"
            return True, f"Exported FBX to {out_path}"

        elif tool == "export_glb":
            out_dir = command.get("export_dir") or os.path.expanduser("~/Desktop")
            os.makedirs(out_dir, exist_ok=True)
            filename = command.get("filename") or "SnowPilot_Export.glb"
            if not filename.lower().endswith(".glb"):
                filename += ".glb"
            out_path = os.path.join(out_dir, filename)
            use_sel = len(bpy.context.selected_objects) > 0
            bpy.ops.export_scene.gltf(
                filepath=out_path,
                export_format="GLB",
                use_selection=use_sel,
            )
            _bridge_state["last_action"] = f"Exported {filename}"
            return True, f"Exported GLB to {out_path}"

        elif tool == "create_tree":
            bpy.ops.ed.undo_push(message="SnowPilot Stylized Tree")
            bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.35, depth=3.2, location=(0, 0, 1.6))
            trunk = bpy.context.active_object
            trunk.name = "SP_TreeTrunk"
            mat_trunk = bpy.data.materials.new(name="SP_Bark")
            mat_trunk.diffuse_color = (0.28, 0.16, 0.08, 1.0)
            trunk.data.materials.append(mat_trunk)

            mat_leaf = bpy.data.materials.new(name="SP_Foliage")
            mat_leaf.diffuse_color = (0.14, 0.52, 0.24, 1.0)
            for idx, (z, r, h) in enumerate([(3.4, 2.0, 2.4), (4.8, 1.55, 2.1), (6.0, 1.05, 1.8)]):
                bpy.ops.mesh.primitive_cone_add(vertices=9, radius1=r, radius2=0.1, depth=h, location=(0, 0, z))
                cone = bpy.context.active_object
                cone.name = f"SP_TreeLeaves_{idx + 1}"
                cone.data.materials.append(mat_leaf)
            _bridge_state["last_action"] = "Spawned stylized tree"
            return True, "Created stylized low-poly tree ready for Roblox export."

        return False, f"Unknown SnowPilot Blender tool: {tool}"
    except Exception as exc:
        return False, str(exc)


def _process_queue_timer():
    if not _bridge_state["running"]:
        return None
    while True:
        with _queue_lock:
            if not _command_queue:
                break
            base_url, command = _command_queue.pop(0)
        ok, data = _execute_command_main_thread(command)
        try:
            _http_json(
                base_url + "/result",
                method="POST",
                payload={"id": command.get("id"), "ok": ok, "data": data},
                timeout=8,
            )
        except Exception:
            pass
    return 0.25


def _poll_worker(base_url):
    failures = 0
    while _bridge_state["running"]:
        try:
            command = _http_json(base_url + "/poll", method="GET", timeout=10)
            failures = 0
            _bridge_state["status"] = "Connected"
            if isinstance(command, dict) and command.get("id"):
                with _queue_lock:
                    _command_queue.append((base_url, command))
        except Exception:
            failures += 1
            _bridge_state["status"] = f"Waiting ({failures})"
            time.sleep(min(failures * 1.5, 5.0))


class SnowPilotProperties(bpy.types.PropertyGroup):
    server_url: bpy.props.StringProperty(
        name="Bridge URL",
        description="Your SnowPilot Blender bridge endpoint URL",
        default="http://127.0.0.1:34873",
    )
    export_name: bpy.props.StringProperty(
        name="Export Name",
        description="Filename for quick Roblox Studio FBX/GLB export",
        default="SnowPilot_Prop",
    )


class SNOWPILOT_OT_ToggleBridge(bpy.types.Operator):
    bl_idname = "snowpilot.toggle_bridge"
    bl_label = "Connect / Disconnect"
    bl_description = "Start or stop listening for SnowPilot AI commands"

    def execute(self, context):
        props = context.scene.snowpilot_props
        if _bridge_state["running"]:
            _bridge_state["running"] = False
            _bridge_state["status"] = "Disconnected"
            self.report({"INFO"}, "SnowPilot bridge stopped.")
            return {"FINISHED"}

        url = props.server_url.rstrip("/")
        _bridge_state["running"] = True
        _bridge_state["status"] = "Connecting..."
        t = threading.Thread(target=_poll_worker, args=(url,), daemon=True)
        _bridge_state["thread"] = t
        t.start()
        if not bpy.app.timers.is_registered(_process_queue_timer):
            bpy.app.timers.register(_process_queue_timer, first_interval=0.25)
        self.report({"INFO"}, f"SnowPilot listening at {url}")
        return {"FINISHED"}


class SNOWPILOT_OT_ExportRoblox(bpy.types.Operator):
    bl_idname = "snowpilot.export_roblox"
    bl_label = "Export FBX for Roblox"
    bl_description = "Exports selected objects (or entire scene) scaled for Roblox Studio"

    def execute(self, context):
        props = context.scene.snowpilot_props
        ok, msg = _execute_command_main_thread({
            "tool": "export_roblox_fbx",
            "filename": props.export_name or "SnowPilot_Prop",
        })
        self.report({"INFO"} if ok else {"ERROR"}, msg)
        return {"FINISHED"} if ok else {"CANCELLED"}


class SNOWPILOT_PT_Panel(bpy.types.Panel):
    bl_label = "SnowPilot AI"
    bl_idname = "SNOWPILOT_PT_Panel"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "SnowPilot"

    def draw(self, context):
        layout = self.layout
        props = context.scene.snowpilot_props

        box = layout.box()
        box.prop(props, "server_url")
        row = box.row()
        row.label(text="Status: " + _bridge_state["status"])
        btn_text = "Disconnect Bridge" if _bridge_state["running"] else "Connect to SnowPilot"
        box.operator("snowpilot.toggle_bridge", text=btn_text, icon="PLUGIN")

        layout.separator()
        exp = layout.box()
        exp.label(text="Roblox Studio Export", icon="EXPORT")
        exp.prop(props, "export_name")
        exp.operator("snowpilot.export_roblox", icon="MESH_CUBE")
        exp.label(text="Last: " + _bridge_state["last_action"])


_classes = (
    SnowPilotProperties,
    SNOWPILOT_OT_ToggleBridge,
    SNOWPILOT_OT_ExportRoblox,
    SNOWPILOT_PT_Panel,
)


def register():
    for cls in _classes:
        bpy.utils.register_class(cls)
    bpy.types.Scene.snowpilot_props = bpy.props.PointerProperty(type=SnowPilotProperties)


def unregister():
    _bridge_state["running"] = False
    for cls in reversed(_classes):
        bpy.utils.unregister_class(cls)
    if hasattr(bpy.types.Scene, "snowpilot_props"):
        del bpy.types.Scene.snowpilot_props


if __name__ == "__main__":
    register()
