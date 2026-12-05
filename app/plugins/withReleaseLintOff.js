const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Release builds run Android's "lint vital" check, which tries to resolve an optional Google Pay
 * library that Stripe's SDK references but this app does not use (Google Pay is off). The check
 * fails before compiling, so release builds skip it. Debug builds and code review are unaffected.
 */
module.exports = function withReleaseLintOff(config) {
  return withAppBuildGradle(config, (mod) => {
    if (!mod.modResults.contents.includes('checkReleaseBuilds false')) {
      mod.modResults.contents = mod.modResults.contents.replace(
        /android\s*\{/,
        'android {\n    lint {\n        checkReleaseBuilds false\n    }',
      );
    }
    return mod;
  });
};
