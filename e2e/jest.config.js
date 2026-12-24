// Runs the page of the reader in a real Chrome. See e2e/openReader.ts.
module.exports = {
  rootDir: '..',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/e2e/**/*.e2e.ts'],
  testTimeout: 60000,
  transform: { '\\.[jt]sx?$': 'babel-jest' },
};
