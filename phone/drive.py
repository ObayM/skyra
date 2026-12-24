import os, re, subprocess as sp, sys, time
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
    step("06-flipped", "Show answer", "عرض الإجابة")
    seen("the first answer", "The slope of the tangent")
    step("07-good", "^Good,", "^جيد,")
    step("08-flipped", "Show answer", "عرض الإجابة")
    swipe(w * 3 // 4, h // 2, w // 8, h // 2); time.sleep(1.2); shot("09-swiped-again")
    seen("the next question after a swipe", "Show answer", "عرض الإجابة")
    step("10-undone", "^Undo$", "^تراجع$")
    step("11-again", "^Again,", "^مجددًا,")
    step("12-flipped", "Show answer", "عرض الإجابة")
    swipe(w // 4, h // 2, w * 7 // 8, h // 2); time.sleep(1.2); shot("13-swiped-good")
    for i in range(6):
        if not tap("Show answer", "عرض الإجابة", wait=6): break
        time.sleep(0.8)
        if i == 0: shot("14-scene")
        tap("^Good,", "^جيد,"); time.sleep(0.9)
    shot("15-end")
    step("16-home", "^Finish$", "^إنهاء$")
    step("17-lessons", "^Lessons$", "^الدروس$")
    step("18-lesson", "Derivatives as slopes")
    seen("the lesson", "zoom in")
    swipe(w // 2, h // 2, w // 2 + 160, h // 2, 500); time.sleep(0.8); shot("19-scene-dragged")
    for i in range(3): step(f"2{i}-step", "^Continue$", "^متابعة$")
    adb("shell", "input", "keyevent", "BACK"); time.sleep(1); shot("24-back")
    step("25-arabic", "كبلر الثالث")
    step("26-arabic-next", "^Continue$", "^متابعة$")
    adb("shell", "input", "keyevent", "BACK"); time.sleep(1)
    tap("^Today$", "^اليوم$"); time.sleep(1); shot("27-today")
finally:
    open(f"{OUT}/logcat.txt", "w").write(adb("logcat", "-d", "-v", "brief", "ReactNativeJS:V", "ReactNative:V", "AndroidRuntime:E", "chromium:V", "*:S"))
for name, ok in steps: print("ok " if ok else "BAD", name)
print(adb("shell", "dumpsys", "gfxinfo", PKG).split("Total frames")[-1][:400])
sys.exit(0 if all(ok for _, ok in steps) else 1)
