// Expo config plugin: inject release signing into android/app/build.gradle using the
// keystore in mobile/credentials/ (keystore.properties + capreview-release.keystore).
//
// `expo prebuild --clean` regenerates android/, so the signing block is re-applied on
// every prebuild. If credentials/keystore.properties is missing (e.g. fresh clone),
// the release build gracefully falls back to the Android debug keystore.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// CAPReview release signing (injected by plugins/withAndroidSigning.js)';

const LOAD_BLOCK = `${MARKER}
def capreviewKeystoreProperties = new Properties()
def capreviewKeystorePropertiesFile = rootProject.file("../credentials/keystore.properties")
if (capreviewKeystorePropertiesFile.exists()) {
    capreviewKeystoreProperties.load(new FileInputStream(capreviewKeystorePropertiesFile))
}
`;

const RELEASE_SIGNING = `        if (capreviewKeystorePropertiesFile.exists()) {
            release {
                storeFile new File(capreviewKeystorePropertiesFile.getParentFile(), capreviewKeystoreProperties['CAPREVIEW_UPLOAD_STORE_FILE'])
                storePassword capreviewKeystoreProperties['CAPREVIEW_UPLOAD_STORE_PASSWORD']
                keyAlias capreviewKeystoreProperties['CAPREVIEW_UPLOAD_KEY_ALIAS']
                keyPassword capreviewKeystoreProperties['CAPREVIEW_UPLOAD_KEY_PASSWORD']
            }
        }
`;

module.exports = function withAndroidSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      throw new Error('withAndroidSigning: expected a Groovy android/app/build.gradle');
    }
    let contents = cfg.modResults.contents;

    if (!contents.includes(MARKER)) {
      // 1. Load keystore properties right after the android { block opens.
      const androidOpen = 'android {\n';
      const anchor = contents.indexOf(androidOpen);
      if (anchor < 0) throw new Error('withAndroidSigning: android { block not found');
      contents = contents.slice(0, anchor) + LOAD_BLOCK + '\n' + contents.slice(anchor);

      // 2. Add the release signing config inside signingConfigs { ... }.
      const signingAnchor = '    signingConfigs {\n';
      const signingIdx = contents.indexOf(signingAnchor);
      if (signingIdx < 0) throw new Error('withAndroidSigning: signingConfigs not found');
      const insertAt = signingIdx + signingAnchor.length;
      contents = contents.slice(0, insertAt) + RELEASE_SIGNING + contents.slice(insertAt);
    }

    // 3. Release builds use the release key when available (idempotent).
    contents = contents.replace(
      /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
      '$1signingConfig capreviewKeystorePropertiesFile.exists() ? signingConfigs.release : signingConfigs.debug',
    );

    cfg.modResults.contents = contents;
    return cfg;
  });
};
