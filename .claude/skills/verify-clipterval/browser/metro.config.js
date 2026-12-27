const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');
const config = getDefaultConfig(__dirname);
const mocks = { 'expo-sqlite':'sqlite','expo-sqlite/kv-store':'kv', 'react-native-vision-camera':'camera', 'expo-brightness':'brightness','expo-file-system':'files','expo-media-library':'media','expo-battery':'battery','expo-updates':'updates','expo-secure-store':'secure','expo-web-browser':'webbrowser' };
const old = config.resolver.resolveRequest;
config.resolver.resolveRequest = (ctx, name, platform) => {
  if (ctx.originModulePath.includes('/src/') && !ctx.originModulePath.includes('node_modules') || ctx.originModulePath.includes('/pretend/')) {
    if (mocks[name]) return { type:'sourceFile', filePath: path.join(__dirname,'pretend',mocks[name]+'.js') };
    if (name.endsWith('modules/video-tools')) return { type:'sourceFile', filePath: path.join(__dirname,'pretend','videotools.js') };
  }
  return (old ?? ctx.resolveRequest)(ctx, name, platform);
};
module.exports = config;
