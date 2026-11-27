// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'supabase/functions/*'],
  },
  {
    rules: {
      // Apostrophes/quotes inside <Text> are fine in React Native.
      'react/no-unescaped-entities': 'off',
      // Data loaders kick off fetches from effects; keep this visible but non-blocking.
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
]);
