export default {
  extends: ['stylelint-config-standard'],
  ignoreFiles: ['dist/**', 'node_modules/**'],
  rules: {
    // Allow existing BEM-style modifier classes (e.g., .order-field--day)
    'selector-class-pattern': null,
    // Component stylesheets intentionally override base/shared rules by cascade order
    'no-descending-specificity': null,
    // Keep legacy min-width/max-width media queries compatible across older browsers
    'media-feature-range-notation': null,
    // Surface deprecated CSS as warnings so existing code isn't blocked while flagging tech debt
    'property-no-deprecated': [
      true,
      {
        severity: 'warning',
      },
    ],
    'declaration-property-value-keyword-no-deprecated': [
      true,
      {
        severity: 'warning',
      },
    ],
  },
};
