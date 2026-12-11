import { StyleSheet, Text, View } from 'react-native';

export type IconName =
  | 'home'
  | 'movies'
  | 'series'
  | 'search'
  | 'more'
  | 'back'
  | 'play'
  | 'pause'
  | 'close'
  | 'check'
  | 'star'
  | 'starOutline'
  | 'sliders'
  | 'sort'
  | 'chevronDown'
  | 'chevronRight'
  | 'server'
  | 'captions'
  | 'replay10'
  | 'forward10'
  | 'restart'
  | 'eye';

/**
 * Line icons drawn with views, because the device has no icon font and the TV glyphs are sized in TV pixels.
 * Every icon fits a `size` × `size` box and takes `color`.
 */
export function Icon({ name, size = 24, color }: { name: IconName; size?: number; color: string }) {
  const s = size;
  const line = Math.max(2, Math.round(s / 12));
  const box = { width: s, height: s, alignItems: 'center' as const, justifyContent: 'center' as const };
  switch (name) {
    case 'play':
      return (
        <View style={box}>
          <View
            style={{
              width: 0,
              height: 0,
              marginLeft: s * 0.12,
              borderTopWidth: s * 0.38,
              borderBottomWidth: s * 0.38,
              borderLeftWidth: s * 0.62,
              borderTopColor: 'transparent',
              borderBottomColor: 'transparent',
              borderLeftColor: color,
            }}
          />
        </View>
      );
    case 'pause':
      return (
        <View style={[box, { flexDirection: 'row' }]}>
          <View style={{ width: s * 0.22, height: s * 0.7, backgroundColor: color, borderRadius: 1, marginRight: s * 0.16 }} />
          <View style={{ width: s * 0.22, height: s * 0.7, backgroundColor: color, borderRadius: 1 }} />
        </View>
      );
    case 'back':
    case 'chevronRight':
    case 'chevronDown': {
      const rotate = name === 'back' ? '-135deg' : name === 'chevronRight' ? '45deg' : '135deg';
      const shift = name === 'back' ? { marginLeft: s * 0.2 } : name === 'chevronRight' ? { marginRight: s * 0.2 } : { marginTop: -s * 0.2 };
      return (
        <View style={box}>
          <View
            style={[
              { width: s * 0.45, height: s * 0.45, borderTopWidth: line, borderRightWidth: line, borderColor: color, transform: [{ rotate }] },
              shift,
            ]}
          />
        </View>
      );
    }
    case 'close':
      return (
        <View style={box}>
          <View style={[styles.abs, { width: s * 0.8, height: line, backgroundColor: color, transform: [{ rotate: '45deg' }] }]} />
          <View style={[styles.abs, { width: s * 0.8, height: line, backgroundColor: color, transform: [{ rotate: '-45deg' }] }]} />
        </View>
      );
    case 'check':
      return (
        <View style={box}>
          <View
            style={{
              width: s * 0.35,
              height: s * 0.65,
              marginTop: -s * 0.12,
              borderBottomWidth: line + 1,
              borderRightWidth: line + 1,
              borderColor: color,
              transform: [{ rotate: '45deg' }],
            }}
          />
        </View>
      );
    case 'search':
      return (
        <View style={box}>
          <View
            style={{
              width: s * 0.58,
              height: s * 0.58,
              borderRadius: s,
              borderWidth: line,
              borderColor: color,
              marginLeft: -s * 0.12,
              marginTop: -s * 0.12,
            }}
          />
          <View
            style={[
              styles.abs,
              { width: s * 0.32, height: line, backgroundColor: color, right: s * 0.08, bottom: s * 0.2, transform: [{ rotate: '45deg' }] },
            ]}
          />
        </View>
      );
    case 'home':
      return (
        <View style={box}>
          <View
            style={{
              width: s * 0.5,
              height: s * 0.5,
              marginTop: s * 0.22,
              borderLeftWidth: line,
              borderTopWidth: line,
              borderColor: color,
              transform: [{ rotate: '45deg' }],
              position: 'absolute',
              top: s * 0.02,
            }}
          />
          <View
            style={{
              position: 'absolute',
              bottom: s * 0.12,
              width: s * 0.56,
              height: s * 0.42,
              borderLeftWidth: line,
              borderRightWidth: line,
              borderBottomWidth: line,
              borderColor: color,
            }}
          />
        </View>
      );
    case 'movies':
      return (
        <View style={box}>
          <View style={{ width: s * 0.8, height: s * 0.62, borderWidth: line, borderColor: color, borderRadius: 3 }} />
          <View style={[styles.abs, { width: 0, height: 0, borderTopWidth: s * 0.14, borderBottomWidth: s * 0.14, borderLeftWidth: s * 0.22, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: color, marginLeft: s * 0.05 }]} />
        </View>
      );
    case 'series':
      return (
        <View style={box}>
          <View style={{ width: s * 0.82, height: s * 0.56, borderWidth: line, borderColor: color, borderRadius: 3, marginTop: -s * 0.08 }} />
          <View style={{ width: s * 0.4, height: line, backgroundColor: color, marginTop: s * 0.08 }} />
        </View>
      );
    case 'more':
      return (
        <View style={[box, { flexDirection: 'row' }]}>
          {[0, 1, 2].map(i => (
            <View key={i} style={{ width: s * 0.16, height: s * 0.16, borderRadius: s, backgroundColor: color, marginHorizontal: s * 0.05 }} />
          ))}
        </View>
      );
    case 'sliders':
      return (
        <View style={box}>
          {[0.15, 0.6, 0.35].map((at, i) => (
            <View key={i} style={{ width: s * 0.8, height: s * 0.26, justifyContent: 'center' }}>
              <View style={{ height: line, backgroundColor: color }} />
              <View style={[styles.abs, { left: s * 0.8 * at, width: s * 0.18, height: s * 0.18, borderRadius: s, backgroundColor: color }]} />
            </View>
          ))}
        </View>
      );
    case 'sort':
      return (
        <View style={[box, { alignItems: 'flex-start', paddingLeft: s * 0.1 }]}>
          {[0.8, 0.55, 0.3].map((w, i) => (
            <View key={i} style={{ width: s * w, height: line, backgroundColor: color, marginVertical: s * 0.07 }} />
          ))}
        </View>
      );
    case 'star':
    case 'starOutline':
      return (
        <View style={box}>
          <Text style={{ color, fontSize: s * 0.9, lineHeight: s, includeFontPadding: false }}>{name === 'star' ? '★' : '☆'}</Text>
        </View>
      );
    case 'server':
      return (
        <View style={box}>
          {[0, 1].map(i => (
            <View
              key={i}
              style={{ width: s * 0.78, height: s * 0.3, borderWidth: line, borderColor: color, borderRadius: 3, marginVertical: s * 0.03, justifyContent: 'center' }}>
              <View style={{ width: s * 0.08, height: s * 0.08, borderRadius: s, backgroundColor: color, marginLeft: s * 0.1 }} />
            </View>
          ))}
        </View>
      );
    case 'captions':
      return (
        <View style={box}>
          <View style={{ width: s * 0.86, height: s * 0.64, borderWidth: line, borderColor: color, borderRadius: 4, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color, fontSize: s * 0.32, fontWeight: '800', includeFontPadding: false }}>CC</Text>
          </View>
        </View>
      );
    case 'replay10':
    case 'forward10':
      return (
        <View style={box}>
          <View
            style={{
              width: s * 0.84,
              height: s * 0.84,
              borderRadius: s,
              borderWidth: line,
              borderColor: color,
              borderTopColor: name === 'replay10' ? 'transparent' : color,
              borderRightColor: name === 'forward10' ? 'transparent' : color,
              alignItems: 'center',
              justifyContent: 'center',
              transform: [{ rotate: name === 'replay10' ? '-45deg' : '45deg' }],
            }}>
            <Text style={{ color, fontSize: s * 0.3, fontWeight: '800', includeFontPadding: false, transform: [{ rotate: name === 'replay10' ? '45deg' : '-45deg' }] }}>
              10
            </Text>
          </View>
        </View>
      );
    case 'restart':
      return (
        <View style={box}>
          <View style={{ width: s * 0.7, height: s * 0.7, borderRadius: s, borderWidth: line, borderColor: color, borderTopColor: 'transparent', transform: [{ rotate: '-30deg' }] }} />
        </View>
      );
    case 'eye':
      return (
        <View style={box}>
          <View style={{ width: s * 0.86, height: s * 0.5, borderRadius: s, borderWidth: line, borderColor: color, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: s * 0.2, height: s * 0.2, borderRadius: s, backgroundColor: color }} />
          </View>
        </View>
      );
    default:
      return <View style={box} />;
  }
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
});
