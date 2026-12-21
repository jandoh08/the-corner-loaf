const tsJest = require('ts-jest').default.createTransformer();

module.exports = {
  process(sourceText, sourcePath, options) {
    const patched = sourceText.replaceAll(
      'import.meta.env',
      '({ BASE_URL: "/", DEV: false })'
    );
    return tsJest.process(patched, sourcePath, options);
  },
  getCacheKey(sourceText, sourcePath, options) {
    return tsJest.getCacheKey(sourceText, sourcePath, options);
  },
};
