import js from '@eslint/js';

const browser = Object.fromEntries([
  'AbortController', 'AbortSignal', 'cancelAnimationFrame', 'console', 'createImageBitmap',
  'document', 'fetch', 'navigator', 'requestAnimationFrame', 'self', 'setTimeout', 'URL',
  'URLSearchParams', 'window', 'Worker',
].map(name => [name, 'readonly']));

export default [{
  files: ['**/*.{js,jsx}'],
  ...js.configs.recommended,
  languageOptions: {
    parserOptions: { ecmaFeatures: { jsx: true } },
    globals: { ...browser, Response: 'readonly' },
  },
}, {
  files: ['**/*.jsx'],
  // ESLint's core scope analysis does not count JSX tags as references.
  rules: { 'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z]' }] },
}];
