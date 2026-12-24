set -u
adb reverse tcp:8787 tcp:8787
adb install -r "$APK"
pip install -q --break-system-packages websocket-client
python3 lab/phone/drive.py
