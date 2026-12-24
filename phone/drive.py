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
    top = int(re.search(r'class="android.webkit.WebView"[^>]*?bounds="\[\d+,(\d+)\]', adb("shell", "cat", "/sdcard/ui.xml"))[1])
    box = json.loads(js("(() => { const box = document.querySelector('.beat[data-now] input').getBoundingClientRect(); return JSON.stringify([(box.x + box.width / 2) * devicePixelRatio, (box.y + box.height / 2) * devicePixelRatio]) })()"))
    adb("shell", "input", "tap", str(round(box[0])), str(round(top + box[1]))); time.sleep(1.5); shot("26b-typing")
    adb("shell", "input", "text", "8"); time.sleep(1); shot("26c-typed"); print("PAGE height", js("innerHeight"), flush=True)
    steps.append(("the typed answer", js("document.querySelector('.beat[data-now] input').value") in ("8", "٨")))
    step("26d-checked", "^Check$", "^تحقق$")
    adb("shell", "input", "keyevent", "BACK"); time.sleep(1); shot("26e-back")
    adb("shell", "input", "keyevent", "BACK"); time.sleep(1)
    tap("^Today$", "^اليوم$"); time.sleep(1); shot("27-today")
    back = lambda name: (adb("shell", "input", "keyevent", "BACK"), time.sleep(1), shot(name))
    step("30-settings", "^Settings$", "^الإعدادات$")
    step("31-a-day", "^Reviews a day", "^المراجعات يوميًا")
    step("32-ten", "^10$")
    swipe(w // 2, h * 3 // 4, w // 2, h // 5, 400); time.sleep(1); shot("33-settings-end")
    back("34-today")
    seen("today after settings", "^Cards$", "^البطاقات$")
    step("40-cards", "^Cards$", "^البطاقات$")
    step("41-deck", "Calculus")
    step("42-card", "^Differentiate")
    swipe(w // 4, h // 2, w * 7 // 8, h // 2); time.sleep(1); shot("43-stays")
    seen("the card after a swipe", "^Edit card$", "^تعديل البطاقة$")
    step("44-edit", "^Edit card$", "^تعديل البطاقة$")
    step("45-field", r"^Differentiate \$")
    adb("shell", "input", "text", "now"); time.sleep(1); shot("46-typed")
    adb("shell", "input", "keyevent", "BACK"); time.sleep(1)
    step("47-preview", "^Preview$", "^معاينة$")
    back("48-form")
    back("49-ask")
    step("50-kept", "^Keep editing$", "^متابعة التعديل$", "^KEEP EDITING$")
    step("51-saved", "^Save card$", "^حفظ البطاقة$")
    seen("the card after saving", "^Edit card$", "^تعديل البطاقة$")
    back("52-deck")
    seen("the changed card in the list", "now")
    step("53-search", "^Search cards$", "^البحث في البطاقات$")
    adb("shell", "input", "text", "tangent"); time.sleep(1.5); shot("54-found")
    seen("the card found by its answer", "tell you about")
    adb("shell", "input", "keyevent", "BACK"); time.sleep(0.8)
    back("55-decks")
    seen("the decks after back", "^Stats$", "^الإحصائيات$")
    step("56-stats", "^Stats$", "^الإحصائيات$")
    back("57-decks")
    step("58-add", "^Add card$", "^إضافة بطاقة$")
    adb("shell", "input", "text", "two"); time.sleep(0.8); shot("59-writing")
    adb("shell", "input", "keyevent", "BACK"); time.sleep(0.8)
    back("60-ask")
    step("61-discarded", "^Discard$", "^تجاهل$", "^DISCARD$")
    seen("the decks after discarding", "^Stats$", "^الإحصائيات$")
    step("70-sky", "^Sky$", "^السماء$"); time.sleep(1.5); shot("70-sky")
    name = find("^Calculus$")
    for dx, dy in [(0, -60), (-60, -60), (60, -60), (0, -110), (-120, -80), (120, -80), (-60, -130), (60, -130)]:
        if not name: break
        adb("shell", "input", "tap", str(name[0] + dx), str(name[1] + dy)); time.sleep(0.8)
        if find("^Open lesson$", "^فتح الدرس$", wait=2): break
    shot("71-star"); seen("a star opens", "^Open lesson$", "^فتح الدرس$")
    back("72-star-closed")
    adb("shell", f"input tap {w // 2} {h // 2}; input tap {w // 2} {h // 2}"); time.sleep(1.2); shot("73-zoomed")
    swipe(w // 2, h // 2, w // 4, h // 3, 250); time.sleep(1.2); shot("74-moved")
    step("75-whole-sky", "^Whole sky$", "^السماء كاملة$")
    adb("shell", "input", "keyevent", "BACK"); time.sleep(1)
    step("80-settings", "^Settings$", "^الإعدادات$")
    step("81-reminder", "^Daily reminder$", "^تذكير يومي$")
    step("82-time", "^OK$", "^حسنًا$", "^موافق$")
    shot("83-permission"); tap("^Allow$", "^السماح$", wait=6); time.sleep(1); shot("84-reminder-on")
    print("ALARMS", re.findall(r"dev\.obayy\.skyra\.day\.\w+", adb("shell", "dumpsys", "alarm")), flush=True)
    swipe(w // 2, h * 3 // 4, w // 2, h // 5, 400); time.sleep(1); shot("85-updates")
    adb("shell", "input", "keyevent", "BACK"); time.sleep(1); shot("86-today")
    adb("root"); time.sleep(4); adb("reverse", "tcp:8787", "tcp:8787")
    print("REMIND", adb("shell", "am", "broadcast", "-a", "dev.obayy.skyra.day.REMIND", "-n", f"{PKG}/.day.DayReceiver"), flush=True)
    adb("shell", "input", "keyevent", "HOME"); time.sleep(1)
    adb("shell", "cmd", "statusbar", "expand-notifications"); time.sleep(1.5); shot("87-notification")
    print("NOTIFICATION", re.findall(r"android.title=.*", adb("shell", "dumpsys", "notification", "--noredact"))[:5], flush=True)
finally:
    open(f"{OUT}/logcat.txt", "w").write(adb("logcat", "-d", "-v", "brief", "ReactNativeJS:V", "ReactNative:V", "AndroidRuntime:E", "chromium:V", "*:S"))
for name, ok in steps: print("ok " if ok else "BAD", name)
print(adb("shell", "dumpsys", "gfxinfo", PKG).split("Total frames")[-1][:400])
sys.exit(0 if all(ok for _, ok in steps) else 1)
