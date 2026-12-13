/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  transform: {},
  testMatch: [
    '**/tests/**/*.test.js',
    '**/src/__tests__/googleLogin*.test.js',
  ],
  verbose: true,
  testTimeout: 60000,
  forceExit: true,
};
