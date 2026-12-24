const { getDefaultConfig } = require("expo/metro-config")
const { join } = require("path")

const config = getDefaultConfig(__dirname)
config.watchFolders = [join(__dirname, "../app"), join(__dirname, "../helper/src")]
config.resolver.nodeModulesPaths = [join(__dirname, "node_modules")]
config.resolver.sourceExts.push("mjs")
module.exports = config
