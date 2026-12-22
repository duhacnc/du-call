import { registerPlugin, Capacitor } from '@capacitor/core';

interface ShipBridgePlugin {
  getPending(): Promise<{ text?: string; kind?: string }>;
  isReaderEnabled(): Promise<{ enabled: boolean }>;
  openAccessibilitySettings(): Promise<void>;
  startReading(): Promise<void>;
  recognizeImage(o: { base64: string }): Promise<{ text: string }>;
  addListener(
    event: 'pendingText',
    cb: (d: { text: string; kind: string }) => void,
  ): Promise<{ remove: () => void }>;
}

export const isNativeApp = (): boolean => {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
};

export const ShipBridge = registerPlugin<ShipBridgePlugin>('ShipBridge');
