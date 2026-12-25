const fs = require('node:fs');
const path = require('node:path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const NAME = 'data_extraction_rules';
const EVERYTHING = ['root', 'file', 'database', 'sharedpref', 'external',
  'device_root', 'device_file', 'device_database', 'device_sharedpref']
  .map((domain) => `    <exclude domain="${domain}" path="." />`)
  .join('\n');
const RULES = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
${EVERYTHING}
  </cloud-backup>
  <device-transfer>
${EVERYTHING}
  </device-transfer>
</data-extraction-rules>
`;

/**
 * "Your videos stay on this phone." From Android 12, `allowBackup: false` stops backups to Google
 * but not copying the app to a new phone, so this leaves everything out of both.
 */
module.exports = function keepOffOtherPhones(config) {
  const withRules = withDangerousMod(config, [
    'android',
    (mod) => {
      const folder = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(path.join(folder, `${NAME}.xml`), RULES);
      return mod;
    },
  ]);
  return withAndroidManifest(withRules, (mod) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    app.$['android:dataExtractionRules'] = `@xml/${NAME}`;
    return mod;
  });
};
