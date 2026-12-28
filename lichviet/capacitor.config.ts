import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'vn.lichviet.amduong',
  appName: 'Lịch Việt',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#F9F6F0',
    allowMixedContent: true,
  },
};

export default config;
