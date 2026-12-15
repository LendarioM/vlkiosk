const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// garante que arquivos de áudio entrem no pacote como asset
for (const ext of ['mp3', 'wav', 'm4a', 'aac']) {
  if (!config.resolver.assetExts.includes(ext)) {
    config.resolver.assetExts.push(ext);
  }
}

module.exports = config;
