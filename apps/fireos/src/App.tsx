import { App as CoreApp, setPlatform } from '@anystream/core';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { fireosPlatform } from './platform';

// Register the device layer first, then render the shared app.
setPlatform(fireosPlatform);

/** The safe-area provider feeds the touch interface's insets (status bar, navigation bar, cutout). */
export const App = () => (
  <SafeAreaProvider style={{ flex: 1, backgroundColor: '#0B101B' }}>
    <CoreApp />
  </SafeAreaProvider>
);
export default App;
