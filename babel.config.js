module.exports = {
  presets: ['module:metro-react-native-babel-preset'],
  env: {
    test: {
      // react-native uses private methods, which the preset does not compile.
      plugins: [['@babel/plugin-transform-private-methods', { loose: true }]],
    },
  },
};
