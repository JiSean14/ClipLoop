/**
 * One set of code, two test apps that install side by side:
 * the full app, and the bare trial app for measuring recording. Both IDs are temporary.
 */
const TRIAL = {
  name: 'Clipterval trial',
  scheme: 'clipterval-trial',
  id: 'com.clipterval.trial',
  screens: 'src/trial-app',
};
const FULL = {
  name: 'Clipterval',
  scheme: 'clipterval',
  id: 'com.clipterval.preview',
  screens: 'src/app',
};

module.exports = ({ config }) => {
  const app = process.env.APP_VARIANT === 'trial' ? TRIAL : FULL;
  return {
    ...config,
    name: app.name,
    scheme: app.scheme,
    android: { ...config.android, package: app.id },
    plugins: [['expo-router', { root: app.screens }], ...config.plugins],
  };
};
