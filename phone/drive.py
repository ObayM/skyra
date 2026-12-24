import json, os, re, subprocess as sp, sys, time
OUT = os.environ["OUT"]
PKG = "dev.obayy.skyra"
def adb(*args, raw=False):
    done = sp.run(["adb", *args], capture_output=True, timeout=60)
    return done.stdout if raw else done.stdout.decode(errors="replace")
def shot(name):
    open(f"{OUT}/{name}.png", "wb").write(adb("exec-out", "screencap", "-p", raw=True))
def nodes():
    adb("shell", "uiautomator", "dump", "/sdcard/ui.xml")
    return re.findall(r'text="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', adb("shell", "cat", "/sdcard/ui.xml"))
def find(*wanted, wait=20):
    end = time.time() + wait
    while time.time() < end:
        for text, label, *box in nodes():
            if any(re.search(want, text) or re.search(want, label) for want in wanted):
                x0, y0, x1, y1 = map(int, box)
                return (x0 + x1) // 2, (y0 + y1) // 2
        time.sleep(0.5)
    print("NOT FOUND", wanted, [n[:2] for n in nodes() if n[0] or n[1]][:40], flush=True)
    return None
def tap(*wanted, wait=20):
    at = find(*wanted, wait=wait)
    if at: adb("shell", "input", "tap", str(at[0]), str(at[1]))
    return at
WATCH = """(() => { const t0 = performance.now(), log = window.log = []; const note = (...what) => log.push([Math.round(performance.now() - t0), ...what]);
for (const name of ['pointerdown','pointermove','pointerup','pointercancel','touchstart','touchmove','touchend','touchcancel','click','gotpointercapture','lostpointercapture'])
  addEventListener(name, e => note(name, Math.round(e.clientX ?? e.touches[0]?.clientX ?? 0), Math.round(e.clientY ?? 0), e.cancelable, e.target.className?.toString().slice(0, 30)), { capture: true, passive: true });
let last = performance.now(); const tick = () => { const now = performance.now(); if (now - last > 120) note('stall', Math.round(now - last)); last = now; requestAnimationFrame(tick) }; tick();
new MutationObserver(all => all.forEach(m => m.attributeName === 'data-flipped' && note('flipped', m.target.dataset.flipped))).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-flipped'] });
const post = window.stage.post; window.stage.post = json => { note('post', json.slice(0, 60)); post(json); note('posted') }; return innerWidth + 'x' + innerHeight + ' ' + devicePixelRatio + ' ' + navigator.userAgent })()"""
page = None
def js(code):
    global page
    try:
        if not page:
            import urllib.request, websocket
            socket = re.search(r"@(webview_devtools_remote_\d+)", adb("shell", "cat", "/proc/net/unix"))[1]
            adb("forward", "tcp:9333", f"localabstract:{socket}")
            target = json.load(urllib.request.urlopen("http://127.0.0.1:9333/json"))[0]
            page = websocket.create_connection(target["webSocketDebuggerUrl"], suppress_origin=True, timeout=30)
        page.send(json.dumps({"id": 1, "method": "Runtime.evaluate", "params": {"expression": code, "returnByValue": True}}))
        while True:
            reply = json.loads(page.recv())
            if reply.get("id") == 1: return reply["result"]["result"].get("value")
    except Exception as error:
        return f"no page: {error!r}"
def log(name): print("PAGE", name, json.dumps(js("log.splice(0)")), flush=True)
def slow_swipe(name, *path):
    move = sp.Popen(["adb", "shell", "input", "swipe", *map(str, path), "3000"])
    time.sleep(2); shot(name); move.wait()
def seen(name, *wanted): steps.append((name, bool(find(*wanted, wait=6))))
def swipe(x0, y0, x1, y1, ms=180): adb("shell", "input", "swipe", *map(str, (x0, y0, x1, y1, ms)))
w, h = map(int, re.search(r"(\d+)x(\d+)", adb("shell", "wm", "size")).groups())
steps = []
def step(name, *wanted, wait=20):
    ok = tap(*wanted, wait=wait)
    time.sleep(1.2)
    shot(name)
    steps.append((name, bool(ok)))
try:
    adb("logcat", "-c")
    adb("shell", "cmd", "uimode", "night", os.environ.get("NIGHT", "yes"))
    adb("shell", "am", "start", "-W", "-n", f"{PKG}/.MainActivity")
    time.sleep(5); shot("01-pair")
    link = open(f"{OUT}/link").read()
    adb("shell", f"am start -a android.intent.action.VIEW -d '{link}' {PKG}")
    time.sleep(1); shot("02-link")
    step("03-signing", "Connect to", "الاتصال بـ")
    steps.append(("today", bool(find("^Start$", "^بدء$", wait=40)))); time.sleep(1); shot("04-today")
    step("05-review", "^Start$", "^بدء$")
    seen("the first question", "tell you about", "What does")
    print("PAGE is", js(WATCH), flush=True)
    step("06-flipped", "Show answer", "عرض الإجابة")
    time.sleep(3); shot("06-flipped-later"); log("flip")
    seen("the first answer", "The slope of the tangent")
    step("07-good", "^Good", "^جيد")
    step("08-flipped", "Show answer", "عرض الإجابة")
    swipe(w * 3 // 4, h // 2, w // 8, h // 2); time.sleep(1.2); shot("09-swiped-again"); log("swipe")
    seen("the next question after a swipe", "Show answer", "عرض الإجابة")
    step("10-undone", "^Undo$", "^تراجع$")
    step("11-again", "^Again", "^مجددًا")
    step("12-flipped", "Show answer", "عرض الإجابة")
    swipe(w // 4, h // 2, w * 7 // 8, h // 2); time.sleep(1.2); shot("13-swiped-good"); log("swipe good")
    adb("shell", "input", "tap", str(w // 2), str(h // 3)); time.sleep(1); shot("13b-tapped"); log("tap")
    seen("the answer after a tap", "^Good", "^جيد")
    slow_swipe("13c-slow-swipe", w // 4, h // 3, w * 3 // 4, h // 3); time.sleep(1); shot("13d-swiped"); log("slow swipe")
    for i in range(8):
        if not tap("Show answer", "عرض الإجابة", wait=6): break
        time.sleep(0.8)
        if i == 0: shot("14-scene")
        tap("^Good", "^جيد"); time.sleep(0.9)
    shot("15-end")
    log("session")
    step("16-home", "^Finish$", "^إنهاء$")
    step("17-lessons", "^Lessons$", "^الدروس$")
    step("18-lesson", "Derivatives as slopes")
    seen("the lesson", "zoom in")
    swipe(w // 2, h // 2, w // 2 + 160, h // 2, 500); time.sleep(0.8); shot("19-scene-dragged"); log("scene drag")
    step("20-exercise", "^Continue$", "^متابعة$")
    step("20b-picked", "At the bottom")
    step("20c-checked", "^Check$", "^تحقق$")
    step("21-picture", "^Continue$", "^متابعة$")
    step("22-end", "^Continue$", "^متابعة$")
    swipe(w // 2, h // 3, w // 2, h * 4 // 5, 300); swipe(w // 2, h // 3, w // 2, h * 4 // 5, 300); time.sleep(1); shot("22b-scrolled-back")
    step("22c-returned", "^Back to the lesson$", "^العودة إلى الدرس$"); log("lesson")
    adb("shell", "input", "keyevent", "BACK"); time.sleep(1); shot("24-back")
    step("25-arabic", "كبلر الثالث")
    step("26-arabic-next", "^Continue$", "^متابعة$")
    print("PAGE", js("(() => { const box = document.querySelector('.beat[data-now] input').getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2].map(Math.round).join() + ' of ' + innerHeight })()"), flush=True)
    step("26b-typing", "your answer", "إجابتك")
    adb("shell", "input", "text", "8"); time.sleep(1); shot("26c-typed"); print("PAGE height", js("innerHeight"), flush=True)
    step("26d-checked", "^Check$", "^تحقق$")
    adb("shell", "input", "keyevent", "BACK"); time.sleep(1); shot("26e-back")
    adb("shell", "input", "keyevent", "BACK"); time.sleep(1)
    tap("^Today$", "^اليوم$"); time.sleep(1); shot("27-today")
finally:
    open(f"{OUT}/logcat.txt", "w").write(adb("logcat", "-d", "-v", "brief", "ReactNativeJS:V", "ReactNative:V", "AndroidRuntime:E", "chromium:V", "*:S"))
for name, ok in steps: print("ok " if ok else "BAD", name)
print(adb("shell", "dumpsys", "gfxinfo", PKG).split("Total frames")[-1][:400])
sys.exit(0 if all(ok for _, ok in steps) else 1)
