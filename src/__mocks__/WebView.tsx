import React from 'react';
import { View } from 'react-native';

export const injectJavaScript = jest.fn();

export const WebView = React.forwardRef((props: object, ref) => {
  React.useImperativeHandle(ref, () => ({ injectJavaScript }));

  return <View testID="webview" {...props} />;
});

export default WebView;
