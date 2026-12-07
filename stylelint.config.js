export default {
  extends: ['stylelint-config-standard'],
  ignoreFiles: ['dist/**', 'node_modules/**'],
  rules: {
    // Allow existing BEM-style modifier classes (e.g., .order-field--day)
    'selector-class-pattern': null,
    // Allow logical token groups separated by blank lines in css/tokens.css
    'custom-property-empty-line-before': null,
    // Component stylesheets intentionally group rules by section rather than specificity order
    'no-descending-specificity': null,
    // Keep min-width/max-width media queries for broad browser compatibility
    'media-feature-range-notation': null,
    // Allow vendor prefixes required to hide number input spinners across engines
    'property-no-vendor-prefix': null,
    // Preserve proper-case font family names in custom properties (e.g., Georgia)
    'value-keyword-case': ['lower', { ignoreProperties: [/^--font-/] }],
  },
};
