import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import turbo from 'eslint-config-turbo/flat';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import typescript from 'typescript-eslint';

export default [
  {
    ignores: ['**/.svelte-kit/**', '**/build/**', '**/test-results/**', '**/src/lib/paraglide/**', '**/project.inlang/**']
  },
  js.configs.recommended,
  ...typescript.configs.recommended,
  ...svelte.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node, Bun: 'readonly' }
    }
  },
  {
    files: ['**/*.svelte'],
    languageOptions: {
      parserOptions: { parser: typescript.parser }
    }
  },
  ...turbo,
  prettier
];
