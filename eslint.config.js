import eslint from '@eslint/js'
import hooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

export default [
  { ignores: ['dist/**', 'coverage/**', 'test-results/**', 'playwright-report/**', '.agents/skills/**'] },
  eslint.configs.recommended,
  { files: ['public/sw.js'], languageOptions: { globals: { URL: 'readonly', Response: 'readonly' } } },
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.tsx'],
    plugins: { 'react-hooks': hooks },
    rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'error' },
  },
]
