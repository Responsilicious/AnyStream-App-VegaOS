import type { ColorValue } from 'react-native';
import { Text, View } from 'react-native';
import { Icon as LineIcon, type IconName as LineIconName } from '../touch/Icon';

/**
 * The mobile icon set: the shared line icons (drawn with views, as the core takes no native SVG module) plus the
 * ones the mobile screens and the player add. Each fits a size × size box in one colour.
 */
export type IconName =
  | LineIconName
  | 'settings'
  | 'lock'
  | 'unlock'
  | 'cast'
  | 'pip'
  | 'aspect'
  | 'speed'
  | 'next'
  | 'sort'
  | 'filter'
  | 'sun'
  | 'volume'
  | 'moreVert'
  | 'info'
  | 'share'
  | 'grid'
  | 'timer'
  | 'rotate';

const LINE: ReadonlySet<string> = new Set([
  'home', 'movies', 'series', 'search', 'more', 'back', 'play', 'check', 'close', 'chevron', 'heart', 'server', 'plus', 'pause', 'captions', 'replay10', 'forward10',
]);

export function Icon({ name, color, size = 24, filled }: { name: IconName; color: ColorValue; size?: number; filled?: boolean }) {
  const col = color as string;
  if (LINE.has(name)) {
    return <LineIcon name={name as LineIconName} color={col} size={size} filled={filled} />;
  }
  const s = size;
  const w = Math.max(1.5, Math.round(s / 12));
  const box = { width: s, height: s, alignItems: 'center' as const, justifyContent: 'center' as const };
  switch (name) {
    case 'settings':
      return (
        <View style={box}>
          {[0, 45, 90, 135].map(r => (
            <View key={r} style={{ position: 'absolute', width: s * 0.84, height: s * 0.2, borderRadius: s * 0.04, backgroundColor: col, transform: [{ rotate: `${r}deg` }] }} />
          ))}
          <View style={{ width: s * 0.6, height: s * 0.6, borderRadius: s, backgroundColor: col }} />
          <View style={{ position: 'absolute', width: s * 0.26, height: s * 0.26, borderRadius: s, backgroundColor: '#000', opacity: 0.55 }} />
        </View>
      );
    case 'lock':
    case 'unlock':
      return (
        <View style={[box, { justifyContent: 'flex-end' }]}>
          <View
            style={{
              width: s * 0.44,
              height: s * 0.4,
              borderWidth: w,
              borderBottomWidth: 0,
              borderColor: col,
              borderTopLeftRadius: s,
              borderTopRightRadius: s,
              marginBottom: -w,
              marginLeft: name === 'unlock' ? s * 0.3 : 0,
            }}
          />
          <View style={{ width: s * 0.66, height: s * 0.46, borderRadius: s * 0.08, backgroundColor: col, marginBottom: s * 0.06 }} />
        </View>
      );
    case 'cast':
      return (
        <View style={box}>
          <View style={{ width: s * 0.84, height: s * 0.64, borderWidth: w, borderColor: col, borderRadius: s * 0.08, borderLeftColor: 'transparent', borderBottomColor: 'transparent' }} />
          <View style={{ position: 'absolute', left: s * 0.08, bottom: s * 0.18, width: s * 0.36, height: s * 0.36, borderTopWidth: w, borderRightWidth: w, borderColor: col, borderTopRightRadius: s * 0.36 }} />
          <View style={{ position: 'absolute', left: s * 0.08, bottom: s * 0.18, width: s * 0.12, height: s * 0.12, borderTopRightRadius: s * 0.12, backgroundColor: col }} />
        </View>
      );
    case 'pip':
      return (
        <View style={box}>
          <View style={{ width: s * 0.86, height: s * 0.66, borderWidth: w, borderColor: col, borderRadius: s * 0.08 }} />
          <View style={{ position: 'absolute', right: s * 0.16, bottom: s * 0.24, width: s * 0.36, height: s * 0.24, borderRadius: s * 0.04, backgroundColor: col }} />
        </View>
      );
    case 'aspect':
      return (
        <View style={box}>
          <View style={{ width: s * 0.86, height: s * 0.62, borderWidth: w, borderColor: col, borderRadius: s * 0.08 }} />
          <View style={{ position: 'absolute', width: s * 0.4, height: s * 0.26, borderWidth: w, borderColor: col, borderStyle: 'dashed' }} />
        </View>
      );
    case 'speed':
      return (
        <View style={box}>
          <View style={{ width: s * 0.82, height: s * 0.41, borderWidth: w, borderBottomWidth: 0, borderColor: col, borderTopLeftRadius: s, borderTopRightRadius: s, marginTop: -s * 0.1 }} />
          <View style={{ position: 'absolute', width: w + 1, height: s * 0.36, backgroundColor: col, transform: [{ rotate: '40deg' }], top: s * 0.26 }} />
        </View>
      );
    case 'next':
      return (
        <View style={[box, { flexDirection: 'row' }]}>
          <View style={{ width: 0, height: 0, borderTopWidth: s * 0.3, borderBottomWidth: s * 0.3, borderLeftWidth: s * 0.44, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: col }} />
          <View style={{ width: w + 1, height: s * 0.6, backgroundColor: col }} />
        </View>
      );
    case 'sort':
      return (
        <View style={[box, { alignItems: 'flex-start', paddingLeft: s * 0.12, gap: s * 0.14 }]}>
          <View style={{ width: s * 0.76, height: w, backgroundColor: col }} />
          <View style={{ width: s * 0.5, height: w, backgroundColor: col }} />
          <View style={{ width: s * 0.26, height: w, backgroundColor: col }} />
        </View>
      );
    case 'filter':
      return (
        <View style={[box, { gap: s * 0.14 }]}>
          <View style={{ width: s * 0.8, height: w, backgroundColor: col }} />
          <View style={{ width: s * 0.5, height: w, backgroundColor: col }} />
          <View style={{ width: s * 0.2, height: w, backgroundColor: col }} />
        </View>
      );
    case 'sun':
      return (
        <View style={box}>
          {[0, 45, 90, 135].map(r => (
            <View key={r} style={{ position: 'absolute', width: s * 0.9, height: w, backgroundColor: col, transform: [{ rotate: `${r}deg` }] }} />
          ))}
          <View style={{ width: s * 0.5, height: s * 0.5, borderRadius: s, backgroundColor: col }} />
        </View>
      );
    case 'volume':
      return (
        <View style={[box, { flexDirection: 'row', justifyContent: 'flex-start', paddingLeft: s * 0.1 }]}>
          <View style={{ width: s * 0.2, height: s * 0.3, backgroundColor: col }} />
          <View style={{ width: 0, height: 0, borderTopWidth: s * 0.28, borderBottomWidth: s * 0.28, borderRightWidth: s * 0.26, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderRightColor: col, marginLeft: -s * 0.04 }} />
          <View style={{ width: s * 0.24, height: s * 0.48, marginLeft: s * 0.04, borderRightWidth: w, borderColor: col, borderTopRightRadius: s, borderBottomRightRadius: s }} />
        </View>
      );
    case 'moreVert':
      return (
        <View style={[box, { gap: s * 0.12 }]}>
          {[0, 1, 2].map(i => (
            <View key={i} style={{ width: s * 0.16, height: s * 0.16, borderRadius: s, backgroundColor: col }} />
          ))}
        </View>
      );
    case 'info':
      return (
        <View style={[box, { borderWidth: w, borderColor: col, borderRadius: s }]}>
          <Text style={{ color: col, fontSize: s * 0.58, fontWeight: '700', lineHeight: s * 0.7 }}>i</Text>
        </View>
      );
    case 'share':
      return (
        <View style={box}>
          <View style={{ width: s * 0.66, height: s * 0.5, borderWidth: w, borderTopWidth: 0, borderColor: col, marginTop: s * 0.3, borderBottomLeftRadius: s * 0.06, borderBottomRightRadius: s * 0.06 }} />
          <View style={{ position: 'absolute', top: s * 0.08, width: w + 0.5, height: s * 0.56, backgroundColor: col }} />
          <View style={{ position: 'absolute', top: s * 0.1, width: s * 0.28, height: s * 0.28, borderLeftWidth: w, borderTopWidth: w, borderColor: col, transform: [{ rotate: '45deg' }] }} />
        </View>
      );
    case 'grid':
      return (
        <View style={[box, { flexDirection: 'row', flexWrap: 'wrap', gap: s * 0.12, padding: s * 0.12 }]}>
          {[0, 1, 2, 3].map(i => (
            <View key={i} style={{ width: s * 0.32, height: s * 0.32, borderRadius: s * 0.06, borderWidth: w, borderColor: col }} />
          ))}
        </View>
      );
    case 'timer':
      return (
        <View style={box}>
          <View style={{ width: s * 0.78, height: s * 0.78, borderRadius: s, borderWidth: w, borderColor: col, marginTop: s * 0.1 }} />
          <View style={{ position: 'absolute', top: s * 0.34, width: w, height: s * 0.24, backgroundColor: col }} />
          <View style={{ position: 'absolute', top: 0, width: s * 0.3, height: w, backgroundColor: col }} />
        </View>
      );
    case 'rotate':
      return (
        <View style={box}>
          <View style={{ width: s * 0.74, height: s * 0.74, borderRadius: s, borderWidth: w, borderColor: col, borderTopColor: 'transparent', transform: [{ rotate: '45deg' }] }} />
          <View style={{ position: 'absolute', top: s * 0.12, right: s * 0.12, width: 0, height: 0, borderLeftWidth: s * 0.14, borderRightWidth: s * 0.14, borderBottomWidth: s * 0.2, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: col, transform: [{ rotate: '135deg' }] }} />
        </View>
      );
    default:
      return <View style={box} />;
  }
}
