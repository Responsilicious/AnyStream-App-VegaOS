import { Text, View } from 'react-native';

export type IconName = 'home' | 'movies' | 'series' | 'search' | 'more' | 'back' | 'play' | 'check' | 'close' | 'chevron' | 'heart' | 'server' | 'plus' | 'pause' | 'captions' | 'replay10' | 'forward10';

/**
 * Line icons drawn with views, because the shared core takes no native SVG module. Each fits a size × size
 * box and takes one colour.
 */
export function Icon({ name, color, size = 22, filled }: { name: IconName; color: string; size?: number; filled?: boolean }) {
  const s = size;
  const w = Math.max(1.5, Math.round(s / 11));
  switch (name) {
    case 'home':
      return (
        <View style={{ width: s, height: s, alignItems: 'center', justifyContent: 'flex-end' }}>
          <View
            style={{
              position: 'absolute',
              top: s * 0.12,
              width: s * 0.56,
              height: s * 0.56,
              borderLeftWidth: w,
              borderTopWidth: w,
              borderColor: color,
              transform: [{ rotate: '45deg' }],
            }}
          />
          <View style={{ width: s * 0.66, height: s * 0.46, borderWidth: w, borderTopWidth: 0, borderColor: color, marginBottom: s * 0.06 }} />
        </View>
      );
    case 'movies':
      return (
        <View style={{ width: s, height: s, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: s * 0.82, height: s * 0.66, borderWidth: w, borderColor: color, borderRadius: s * 0.08, justifyContent: 'center' }}>
            <View style={{ height: w, backgroundColor: color, marginTop: -s * 0.12 }} />
          </View>
        </View>
      );
    case 'series':
      return (
        <View style={{ width: s, height: s, alignItems: 'center', justifyContent: 'flex-end' }}>
          <View style={{ width: s * 0.86, height: s * 0.6, borderWidth: w, borderColor: color, borderRadius: s * 0.1, marginBottom: s * 0.1 }} />
          <View style={{ position: 'absolute', top: s * 0.06, flexDirection: 'row' }}>
            <View style={{ width: w, height: s * 0.26, backgroundColor: color, transform: [{ rotate: '-35deg' }], marginRight: s * 0.12 }} />
            <View style={{ width: w, height: s * 0.26, backgroundColor: color, transform: [{ rotate: '35deg' }] }} />
          </View>
        </View>
      );
    case 'search':
      return (
        <View style={{ width: s, height: s }}>
          <View style={{ position: 'absolute', left: s * 0.08, top: s * 0.08, width: s * 0.62, height: s * 0.62, borderRadius: s, borderWidth: w, borderColor: color }} />
          <View
            style={{
              position: 'absolute',
              left: s * 0.6,
              top: s * 0.68,
              width: s * 0.34,
              height: w,
              backgroundColor: color,
              transform: [{ rotate: '45deg' }],
            }}
          />
        </View>
      );
    case 'more':
      return (
        <View style={{ width: s, height: s, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: s * 0.1 }}>
          {[0, 1, 2].map(i => (
            <View key={i} style={{ width: s * 0.17, height: s * 0.17, borderRadius: s, backgroundColor: color }} />
          ))}
        </View>
      );
    case 'back':
    case 'chevron':
      return (
        <View style={{ width: s, height: s, alignItems: 'center', justifyContent: 'center' }}>
          <View
            style={{
              width: s * 0.46,
              height: s * 0.46,
              borderLeftWidth: w + 0.5,
              borderBottomWidth: w + 0.5,
              borderColor: color,
              transform: [{ rotate: name === 'back' ? '45deg' : '-135deg' }],
              marginLeft: name === 'back' ? s * 0.2 : -s * 0.2,
            }}
          />
        </View>
      );
    case 'play':
      return (
        <View style={{ width: s, height: s, alignItems: 'center', justifyContent: 'center' }}>
          <View
            style={{
              width: 0,
              height: 0,
              marginLeft: s * 0.12,
              borderTopWidth: s * 0.36,
              borderBottomWidth: s * 0.36,
              borderLeftWidth: s * 0.62,
              borderTopColor: 'transparent',
              borderBottomColor: 'transparent',
              borderLeftColor: color,
            }}
          />
        </View>
      );
    case 'check':
      return (
        <View style={{ width: s, height: s, alignItems: 'center', justifyContent: 'center' }}>
          <View
            style={{
              width: s * 0.3,
              height: s * 0.6,
              borderRightWidth: w + 0.5,
              borderBottomWidth: w + 0.5,
              borderColor: color,
              transform: [{ rotate: '45deg' }],
              marginTop: -s * 0.12,
            }}
          />
        </View>
      );
    case 'close':
      return (
        <View style={{ width: s, height: s, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ position: 'absolute', width: s * 0.8, height: w + 0.5, backgroundColor: color, transform: [{ rotate: '45deg' }] }} />
          <View style={{ position: 'absolute', width: s * 0.8, height: w + 0.5, backgroundColor: color, transform: [{ rotate: '-45deg' }] }} />
        </View>
      );
    case 'heart':
      return (
        <Text style={{ color, fontSize: s * 0.9, lineHeight: s, width: s, textAlign: 'center' }} allowFontScaling={false}>
          {filled ? '♥' : '♡'}
        </Text>
      );
    case 'server':
      return (
        <View style={{ width: s, height: s, alignItems: 'center', justifyContent: 'center' }}>
          {[0, 1].map(i => (
            <View
              key={i}
              style={{
                width: s * 0.78,
                height: s * 0.32,
                borderWidth: w,
                borderColor: color,
                borderRadius: s * 0.08,
                marginTop: i ? s * 0.06 : 0,
                justifyContent: 'center',
                paddingLeft: s * 0.1,
              }}>
              <View style={{ width: w + 1, height: w + 1, borderRadius: w, backgroundColor: color }} />
            </View>
          ))}
        </View>
      );
    case 'plus':
      return (
        <View style={{ width: s, height: s, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ position: 'absolute', width: s * 0.7, height: w + 0.5, backgroundColor: color }} />
          <View style={{ position: 'absolute', width: w + 0.5, height: s * 0.7, backgroundColor: color }} />
        </View>
      );
    case 'pause':
      return (
        <View style={{ width: s, height: s, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: s * 0.22, height: s * 0.7, backgroundColor: color, borderRadius: 1, marginRight: s * 0.16 }} />
          <View style={{ width: s * 0.22, height: s * 0.7, backgroundColor: color, borderRadius: 1 }} />
        </View>
      );
    case 'captions':
      return (
        <View style={{ width: s, height: s, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: s * 0.86, height: s * 0.64, borderWidth: w, borderColor: color, borderRadius: 4, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color, fontSize: s * 0.3, fontWeight: '800', includeFontPadding: false }} allowFontScaling={false}>
              CC
            </Text>
          </View>
        </View>
      );
    case 'replay10':
    case 'forward10': {
      const back = name === 'replay10';
      return (
        <View style={{ width: s, height: s, alignItems: 'center', justifyContent: 'center' }}>
          <View
            style={{
              width: s * 0.84,
              height: s * 0.84,
              borderRadius: s,
              borderWidth: w + 0.5,
              borderColor: color,
              borderTopColor: back ? 'transparent' : color,
              borderRightColor: back ? color : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
              transform: [{ rotate: back ? '-45deg' : '45deg' }],
            }}>
            <Text
              style={{ color, fontSize: s * 0.3, fontWeight: '800', includeFontPadding: false, transform: [{ rotate: back ? '45deg' : '-45deg' }] }}
              allowFontScaling={false}>
              10
            </Text>
          </View>
        </View>
      );
    }
    default:
      return <View style={{ width: s, height: s }} />;
  }
}
