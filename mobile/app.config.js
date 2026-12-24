const { readFileSync } = require("fs")
const { join } = require("path")

const version = readFileSync(join(__dirname, "../CMakeLists.txt"), "utf8").match(/VERSION (\d+\.\d+\.\d+) LANGUAGES/)[1]
const build = Number(process.env.SKYRA_BUILD ?? 1)

module.exports = {
  name: "Skyra",
  slug: "skyra",
  version,
  scheme: "skyra",
  platforms: ["android"],
  orientation: "default",
  userInterfaceStyle: "automatic",
  icon: "./assets/icon.png",
  backgroundColor: "#121212",
  android: {
    package: "dev.obayy.skyra",
    versionCode: build,
    adaptiveIcon: { foregroundImage: "./assets/adaptive.png", backgroundColor: "#121212" },
    permissions: ["CAMERA", "VIBRATE"],
    blockedPermissions: ["android.permission.RECORD_AUDIO", "android.permission.SYSTEM_ALERT_WINDOW", "android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE"],
    allowBackup: false,
  },
  plugins: [
    ["expo-build-properties", { android: { minSdkVersion: 28, enableProguardInReleaseBuilds: true, enableShrinkResourcesInReleaseBuilds: true, useLegacyPackaging: true, usesCleartextTraffic: (process.env.EXPO_PUBLIC_SKYRA_SERVER ?? "").startsWith("http://") } }],
    ["expo-splash-screen", { image: "./assets/splash.png", imageWidth: 96, backgroundColor: "#ffffff", dark: { image: "./assets/splash-dark.png", backgroundColor: "#121212" } }],
    ["expo-camera", { cameraPermission: "Skyra uses the camera to scan the code on your computer.", recordAudioAndroid: false }],
    ["expo-font", { fonts: ["Inter-Regular", "Inter-Medium", "Inter-SemiBold", "IBMPlexSansArabic-Regular", "IBMPlexSansArabic-Medium", "IBMPlexSansArabic-SemiBold"].map(name => `../app/fonts/${name}.ttf`) }],
    "expo-secure-store",
    "expo-sqlite",
    "./plugins/stage",
  ],
}
