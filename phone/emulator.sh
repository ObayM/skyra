set -u
adb reverse tcp:8787 tcp:8787
adb shell settings put global hide_error_dialogs 1
adb install -r "$APK"
pip install -q --break-system-packages websocket-client pillow
python3 lab/phone/drive.py
