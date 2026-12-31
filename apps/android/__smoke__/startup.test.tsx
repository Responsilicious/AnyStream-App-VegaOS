import React from 'react';
import renderer, { act } from 'react-test-renderer';

jest.mock('react-native-video', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: View };
});
jest.mock('react-native-google-cast', () => ({
  __esModule: true,
  default: { getSessionManager: () => ({ getCurrentCastSession: async () => null }) },
  CastButton: () => null,
  CastState: { NO_DEVICES_AVAILABLE: 'noDevicesAvailable', CONNECTED: 'connected' },
  useCastState: () => 'noDevicesAvailable',
}));
jest.mock('react-native-mmkv', () => {
  const m = new Map();
  const s = { getString: (k: string) => m.get(k), set: (k: string, v: any) => m.set(k, v), remove: (k: string) => m.delete(k), delete: (k: string) => m.delete(k), getAllKeys: () => [...m.keys()], contains: (k: string) => m.has(k) };
  return { createMMKV: () => s, MMKV: function () { return s; } };
});
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { fetch: async () => ({ type: 'wifi', details: { ipAddress: '192.168.1.5', subnet: '255.255.255.0' } }) } }));
jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  return { SafeAreaProvider: ({ children }: any) => children, useSafeAreaInsets: () => ({ top: 24, bottom: 16, left: 0, right: 0 }) };
});

test('app starts to the first screen without errors', async () => {
  const errors: string[] = [];
  jest.spyOn(console, 'error').mockImplementation((...a: any[]) => { errors.push(a.map(String).join(' ').slice(0, 300)); });
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  (global as any).fetch = async () => { throw new Error('offline'); };
  const App = require('../src/App').default;
  let tree: any;
  await act(async () => { tree = renderer.create(<App />); });
  await act(async () => { await new Promise(r => setTimeout(r, 200)); });
  const text = JSON.stringify(tree.toJSON());
  expect(text.length).toBeGreaterThan(200);
  expect(errors.filter(e => !/act\(/.test(e))).toEqual([]);
  await act(async () => tree.unmount());
});
