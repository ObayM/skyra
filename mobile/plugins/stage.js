const { withDangerousMod } = require("expo/config-plugins")
const { cpSync, rmSync } = require("fs")
const { join } = require("path")

module.exports = config =>
  withDangerousMod(config, [
    "android",
    mod => {
      const assets = join(mod.modRequest.platformProjectRoot, "app/src/main/assets/stage")
      rmSync(assets, { recursive: true, force: true })
      cpSync(join(mod.modRequest.projectRoot, "stage/dist"), assets, { recursive: true })
      return mod
    },
  ])
