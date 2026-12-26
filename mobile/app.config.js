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

/**
 * The full app gets new screens straight from Expo. The fingerprint is worked out from everything
 * native, so an update never reaches an installed app that is missing something it needs.
 */
const updatesFor = (app, { eas }) =>
  app === TRIAL
    ? { updates: { enabled: false } }
    : {
        runtimeVersion: { policy: 'fingerprint' },
        updates: {
          url: `https://u.expo.dev/${eas.projectId}`,
          requestHeaders: { 'expo-channel-name': 'preview' },
        },
      };

module.exports = ({ config }) => {
  const app = process.env.APP_VARIANT === 'trial' ? TRIAL : FULL;
  return {
    ...config,
    ...updatesFor(app, config.extra),
    name: app.name,
    scheme: app.scheme,
    android: { ...config.android, package: app.id },
    plugins: [['expo-router', { root: app.screens }], ...config.plugins],
  };
};
