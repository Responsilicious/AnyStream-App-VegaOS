import { useWindowDimensions } from 'react-native';
import { windowClassFor, type WindowClass } from './theme';

export interface WindowInfo {
  cls: WindowClass;
  width: number;
  height: number;
  landscape: boolean;
}

/** The window's size class, updated on rotation, folding and split screen. */
export function useWindowClass(): WindowInfo {
  const { width, height } = useWindowDimensions();
  return { cls: windowClassFor(width), width, height, landscape: width > height };
}
