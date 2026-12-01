// Local/simulator build speed optimizations.
//
// 1. Simulator Release builds (`expo run:ios --configuration Release` targeting
//    a simulator destination): scope `ONLY_ACTIVE_ARCH=YES` and
//    `DEBUG_INFORMATION_FORMAT=dwarf` via `[sdk=iphonesimulator*]` so Apple
//    Silicon Macs skip the unused x86_64 slice and simulator dSYMs, while
//    device/App Store (`iphoneos*`) builds stay untouched.
// 2. Xcode 26 native LLVM CAS compilation cache (`COMPILATION_CACHE_ENABLE_CACHING`)
//    enabled across app and Pod configs (harmlessly ignored by older Xcode).
// 3. Android Gradle local build cache (`org.gradle.caching=true`).
const {
  withGradleProperties,
  withPodfile,
  withXcodeProject,
} = require("expo/config-plugins");

const PODFILE_MARKER = "# [withFastSimulatorRelease]";
const ONLY_ACTIVE_ARCH_KEY = '"ONLY_ACTIVE_ARCH[sdk=iphonesimulator*]"';
const DEBUG_INFORMATION_FORMAT_KEY =
  '"DEBUG_INFORMATION_FORMAT[sdk=iphonesimulator*]"';

const podfileSnippet = (eol, baseIndent, installerVar) => {
  const inner = `${baseIndent}  `;
  return [
    `${inner}${PODFILE_MARKER}`,
    `${inner}(${installerVar}.pods_project.build_configurations + ${installerVar}.pods_project.targets.flat_map(&:build_configurations)).each do |build_config|`,
    `${inner}  build_config.build_settings['COMPILATION_CACHE_ENABLE_CACHING'] = 'YES'`,
    `${inner}  if build_config.name == 'Release'`,
    `${inner}    build_config.build_settings['ONLY_ACTIVE_ARCH[sdk=iphonesimulator*]'] = 'YES'`,
    `${inner}    build_config.build_settings['DEBUG_INFORMATION_FORMAT[sdk=iphonesimulator*]'] = 'dwarf'`,
    `${inner}  end`,
    `${inner}end`,
  ].join(eol);
};

const withFastSimulatorReleaseXcodeProject = (config) =>
  withXcodeProject(config, (config) => {
    const buildConfigurations =
      config.modResults.pbxXCBuildConfigurationSection();

    for (const entry of Object.values(buildConfigurations)) {
      if (typeof entry !== "object" || entry === null || !entry.buildSettings) {
        continue;
      }

      entry.buildSettings.COMPILATION_CACHE_ENABLE_CACHING = "YES";
      if (entry.name === "Release") {
        entry.buildSettings[ONLY_ACTIVE_ARCH_KEY] = "YES";
        entry.buildSettings[DEBUG_INFORMATION_FORMAT_KEY] = "dwarf";
      }
    }

    return config;
  });

const withFastSimulatorReleasePodfile = (config) =>
  withPodfile(config, (config) => {
    const contents = config.modResults.contents ?? "";

    if (contents.includes(PODFILE_MARKER)) {
      return config;
    }

    // Match the closing `end` at the same indentation level as `post_install`
    // so nested `do ... end` blocks injected by other plugins aren't split.
    const postInstallPattern =
      /^([ \t]*)(post_install do \|(\w+)\|\r?\n)([\s\S]*?)(\r?\n\1end)/m;
    const match = postInstallPattern.exec(contents);

    if (match === null) {
      throw new Error(
        `${PODFILE_MARKER} could not find a post_install block in the Podfile`,
      );
    }

    const eol = contents.includes("\r\n") ? "\r\n" : "\n";
    config.modResults.contents = contents.replace(
      postInstallPattern,
      (_fullMatch, indent, head, installerVar, body, tail) =>
        `${indent}${head}${body}${eol}${podfileSnippet(eol, indent, installerVar)}${tail}`,
    );

    return config;
  });

const withFastSimulatorReleaseGradleProperties = (config) =>
  withGradleProperties(config, (config) => {
    const cachingProperty = config.modResults.find(
      (item) => item.type === "property" && item.key === "org.gradle.caching",
    );

    if (cachingProperty === undefined) {
      config.modResults.push({
        type: "property",
        key: "org.gradle.caching",
        value: "true",
      });
      return config;
    }

    cachingProperty.value = "true";
    return config;
  });

module.exports = (config) => {
  config = withFastSimulatorReleaseXcodeProject(config);
  config = withFastSimulatorReleasePodfile(config);
  config = withFastSimulatorReleaseGradleProperties(config);
  return config;
};
