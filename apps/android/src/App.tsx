import { App as CoreApp, setPlatform } from '@anystream/core';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { androidPlatform } from './platform';

// Register the device layer first, then render the shared app with the mobile interface.
setPlatform(androidPlatform);

export const App = () => (
  <SafeAreaProvider style={{ flex: 1, backgroundColor: '#0B0E14' }}>
    <CoreApp />
  </SafeAreaProvider>
);
export default App;
