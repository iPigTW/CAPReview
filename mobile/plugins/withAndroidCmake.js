// Expo config plugin: on Windows, use Android SDK CMake 3.31.6 (which bundles a newer
// Ninja) instead of AGP's default 3.22.1. The Ninja 1.10 shipped with CMake 3.22.1 cannot
// handle the long object-file paths generated for React Native's codegen on Windows
// ("Filename longer than 260 characters" / mkdir failures). Expo's root plugin reads
// `android.cmakeVersion` from android/gradle.properties and applies it to every module;
// AGP downloads CMake 3.31.6 if the SDK doesn't have it yet.
//
// Other platforms (e.g. the Linux EAS Build workers) keep AGP's default CMake, because
// their SDK image doesn't ship 3.31.6 and does not have the long-path limitation.
const { withGradleProperties } = require('expo/config-plugins');

const CMAKE_VERSION = '3.31.6';

module.exports = function withAndroidCmake(config) {
  if (process.platform !== 'win32' && !process.env.CAPREVIEW_FORCE_CMAKE_VERSION) {
    return config;
  }
  return withGradleProperties(config, (cfg) => {
    const props = cfg.modResults;
    const entry = { type: 'property', key: 'android.cmakeVersion', value: CMAKE_VERSION };
    const index = props.findIndex((p) => p.type === 'property' && p.key === 'android.cmakeVersion');
    if (index >= 0) {
      props[index] = entry;
    } else {
      props.push(entry);
    }
    return cfg;
  });
};
