/** Smoke tests: start the app and draw every mobile screen at phone, Fold and tablet sizes against a fake
 *  server, failing on any crash or React error. Native modules are mocked; nothing here plays video. */
const path = require('path');
const nm = path.join(__dirname, 'node_modules');
module.exports = {
  preset: 'react-native',
  roots: ['<rootDir>/__smoke__'],
  transformIgnorePatterns: [],
  moduleNameMapper: {
    '^@anystream/core$': path.join(__dirname, '..', '..', 'packages', 'core', 'src', 'index.ts'),
    '^react$': path.join(nm, 'react'),
    '^react/(.*)$': path.join(nm, 'react', '$1'),
    '^react-native$': path.join(nm, 'react-native'),
    '^react-native/(.*)$': path.join(nm, 'react-native', '$1'),
    '^tweetnacl$': path.join(nm, 'tweetnacl'),
  },
  modulePaths: [nm],
  testTimeout: 30000,
};
