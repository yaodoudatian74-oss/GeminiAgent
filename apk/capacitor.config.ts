import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.noteaicompany.ultimate',
  appName: 'NOTE AI COMPANY',
  webDir: 'www',
  server: { androidScheme: 'https' },
  plugins: {
    // fetch をネイティブHTTP経由にしてCORS制約を回避(Gemini API呼び出し用)
    CapacitorHttp: { enabled: true },
  },
};

export default config;
