import parser from '@typescript-eslint/parser'

export default [{
  files: ['src/**/*.{ts,tsx}', 'scripts/**/*.mjs'],
  languageOptions: {parser, parserOptions: {ecmaFeatures:{jsx:true}}},
  rules: {
    'no-debugger':'error', 'no-dupe-keys':'error', 'no-duplicate-case':'error',
    'no-duplicate-imports':'error', 'no-cond-assign':'error', 'no-unreachable':'error',
    'no-self-assign':'error', 'no-unsafe-finally':'error', 'no-fallthrough':'error',
    'no-constant-binary-expression':'error', 'no-async-promise-executor':'error'
  }
}]
