import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.smw.stocks',
  appName: 'SMW Stocks',
  webDir: 'public',
  server: {
    url: 'https://stock-management-system-weld-delta.vercel.app',
    cleartext: false
  }
};

export default config;