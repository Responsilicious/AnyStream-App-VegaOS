import { useWindowDimensions } from 'react-native';
import { usePosture } from '../platform';
import { layoutFor, type LayoutInfo } from './adaptive';

export * from './adaptive';

export function useLayout(): LayoutInfo {
  const { width, height } = useWindowDimensions();
  const posture = usePosture();
  return layoutFor(width, height, posture);
}
