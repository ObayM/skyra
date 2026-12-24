set -u
adb reverse tcp:8787 tcp:8787
adb install -r "$APK"
python3 lab/phone/drive.py
