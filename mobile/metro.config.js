const { getDefaultConfig } = require("expo/metro-config")
const { join } = require("path")

const config = getDefaultConfig(__dirname)
config.watchFolders = [join(__dirname, "../app")]
config.resolver.nodeModulesPaths = [join(__dirname, "node_modules")]
config.resolver.sourceExts.push("mjs")
module.exports = config
