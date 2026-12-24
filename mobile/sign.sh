#!/bin/sh
set -eu
keys=${SKYRA_KEYS:-$HOME/.config/skyra}
java -jar "$1/apksigner.jar" sign --ks "$keys/phone.jks" --ks-key-alias skyra --ks-pass "file:$keys/phone.pass" --out "$2" "$1/skyra-arm64-v8a.apk"
java -jar "$1/apksigner.jar" verify --print-certs "$2"
