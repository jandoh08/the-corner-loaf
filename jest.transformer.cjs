const { createDefaultPreset } = require('ts-jest');
const defaultTransform = createDefaultPreset({
  tsconfig: {
    module: 'CommonJS',
    moduleResolution: 'node',
    ignoreDeprecations: '6.0',
    esModuleInterop: true,
    verbatimModuleSyntax: false,
  },
}).transform;
const [_pattern, tsJestArgs] = Object.entries(defaultTransform)[0];
const tsJest = require('ts-jest').default.createTransformer(tsJestArgs[1]);
module.exports = {
  process(sourceText, sourcePath, options) {
    const patched = sourceText.replaceAll(
      'import.meta.env',
      "({ BASE_URL: '/', DEV: false })"
    );
    return tsJest.process(patched, sourcePath, options);
  },
  getCacheKey(sourceText, sourcePath, options) {
    const patched = sourceText.replaceAll(
      'import.meta.env',
      "({ BASE_URL: '/', DEV: false })"
    );
    return tsJest.getCacheKey(patched, sourcePath, options);
  },
};
