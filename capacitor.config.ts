import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.studysphere.app',
  appName: 'StudySphere',
  webDir: 'dist',
  plugins: {
    SplashScreen: { launchShowDuration: 1500, backgroundColor: '#4f46e5', showSpinner: false },
    StatusBar: { style: 'DARK', overlaysWebView: false },
    Keyboard: { resize: 'body', resizeOnFullScreen: true },
  },
};

export default config;
