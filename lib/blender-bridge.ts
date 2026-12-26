/**
 * Blender 안에서 도는 파이썬입니다. 앱이 Blender를 열 때 함께 넘기며, 따로 설치하지 않습니다.
 * 이 컴퓨터 안에서만 연결을 받고, 켤 때마다 새로 만든 열쇠를 아는 요청만 처리합니다.
 */
export const BRIDGE = String.raw`# all ai가 만든 파일입니다. Blender를 끄면 연결도 끝납니다.
import base64, contextlib, hmac, io, json, os, queue, secrets, socket, tempfile, threading, traceback
import bpy, gpu

STATE = os.environ["ALL_AI_BLENDER_STATE"]
TOKEN = secrets.token_hex(32)
MAX_REQUEST = 1_000_000
jobs = queue.Queue()
space = {}


def area_3d():
    for window in bpy.context.window_manager.windows:
        for area in window.screen.areas:
            if area.type == "VIEW_3D":
                return window, area
    return None, None


def picture():
    window, area = area_3d()
    if bpy.app.background or not area:
        return None
    region = next(r for r in area.regions if r.type == "WINDOW")
    view = area.spaces.active
    scale = min(1, 1000 / max(region.width, region.height))
    width, height = max(1, int(region.width * scale)), max(1, int(region.height * scale))
    with bpy.context.temp_override(window=window, area=area, region=region):
        screen = gpu.types.GPUOffScreen(width, height)
        try:
            screen.draw_view3d(
                window.scene,
                window.view_layer,
                view,
                region,
                view.region_3d.view_matrix,
                view.region_3d.window_matrix,
                do_color_management=True,
            )
            with screen.bind():
                pixels = gpu.state.active_framebuffer_get().read_color(
                    0, 0, width, height, 4, 0, "FLOAT"
                )
        finally:
            screen.free()
    pixels.dimensions = width * height * 4
    folder = tempfile.mkdtemp(prefix="all-ai-")
    path = os.path.join(folder, "view.png")
    image = bpy.data.images.new("all_ai_view", width, height)
    try:
        image.pixels.foreach_set(pixels)
        image.filepath_raw = path
        image.file_format = "PNG"
        image.save()
        with open(path, "rb") as file:
            return base64.b64encode(file.read()).decode()
    finally:
        bpy.data.images.remove(image)
        if os.path.exists(path):
            os.remove(path)
        os.rmdir(folder)


def look():
    scene = bpy.context.scene
    r = lambda v: [round(x, 3) for x in v]
    objects = [
        {
            "name": o.name,
            "type": o.type,
            "location": r(o.location),
            "rotation": r(o.rotation_euler),
            "dimensions": r(o.dimensions),
            "materials": [s.material.name for s in o.material_slots if s.material],
            "modifiers": [m.type for m in o.modifiers],
            "hidden": o.hide_get(),
        }
        for o in list(scene.objects)[:200]
    ]
    active = bpy.context.view_layer.objects.active
    info = {
        "blender": bpy.app.version_string,
        "file": bpy.data.filepath or None,
        "unsaved": bpy.data.is_dirty,
        "scene": scene.name,
        "mode": bpy.context.mode,
        "active": active.name if active else None,
        "engine": scene.render.engine,
        "frames": [scene.frame_start, scene.frame_current, scene.frame_end],
        "object_count": len(scene.objects),
        "objects": objects,
    }
    try:
        image = picture()
    except Exception as error:
        image, info["picture_error"] = None, str(error)
    return {"ok": True, "text": json.dumps(info, ensure_ascii=False), "image": image}


def run(code, title):
    out = io.StringIO()
    ok = True
    space.setdefault("bpy", bpy)
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        try:
            exec(compile(code, "all_ai", "exec"), space)
            bpy.context.view_layer.update()
        except BaseException:
            ok = False
            traceback.print_exc()
    try:
        # Ctrl+Z 한 번으로 이 작업을 되돌릴 수 있게 합니다.
        window, area = area_3d()
        if window:
            with bpy.context.temp_override(window=window, area=area):
                bpy.ops.ed.undo_push(message=("all ai: " + title)[:60])
    except Exception:
        pass
    return {"ok": ok, "text": out.getvalue()[-20000:]}


def work():
    while True:
        try:
            request, answer = jobs.get_nowait()
        except queue.Empty:
            return 0.1
        try:
            if request["op"] == "ping":
                result = {"ok": True, "text": bpy.app.version_string}
            elif request["op"] == "look":
                result = look()
            elif request["op"] == "run":
                result = run(str(request["code"]), str(request.get("title", "")))
            else:
                result = {"ok": False, "text": "unknown"}
        except Exception:
            result = {"ok": False, "text": traceback.format_exc()[-4000:]}
        answer.put(result)


def serve(connection):
    with connection:
        try:
            connection.settimeout(10)
            data = b""
            while not data.endswith(b"\n"):
                part = connection.recv(65536)
                if not part or len(data) > MAX_REQUEST:
                    return
                data += part
            request = json.loads(data)
            if not hmac.compare_digest(str(request.get("token", "")).encode(), TOKEN.encode()):
                return
            answer = queue.Queue()
            jobs.put((request, answer))
            connection.settimeout(None)
            connection.sendall(json.dumps(answer.get()).encode() + b"\n")
        except (OSError, ValueError, KeyError, AttributeError):
            return


def listen(server):
    while True:
        connection, _ = server.accept()
        threading.Thread(target=serve, args=(connection,), daemon=True).start()


def start():
    server = socket.socket()
    server.bind(("127.0.0.1", 0))
    server.listen(4)
    threading.Thread(target=listen, args=(server,), daemon=True).start()
    # 파일을 새로 열어도 연결이 이어지게 합니다.
    bpy.app.timers.register(work, persistent=True)
    temp = STATE + ".new"
    with open(os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as file:
        json.dump({"port": server.getsockname()[1], "token": TOKEN}, file)
    os.replace(temp, STATE)


start()
`;
