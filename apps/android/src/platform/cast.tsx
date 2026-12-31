import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import GoogleCast, { CastButton as NativeCastButton, CastState, useCastState } from 'react-native-google-cast';
import type { CastControl } from '@anystream/core';

/**
 * Chromecast through react-native-google-cast, with Google's default media receiver: it plays the server's
 * stream URL (direct file or HLS) itself, so nothing runs on a server of ours. The Cast button hides itself
 * when no Cast device is on the network.
 */
export function CastButton({ style, tintColor }: { style?: StyleProp<ViewStyle>; tintColor?: string }) {
  const state = useCastState();
  if (!state || state === CastState.NO_DEVICES_AVAILABLE) {
    return null;
  }
  return (
    <View style={[styles.box, style]}>
      <NativeCastButton style={styles.button} tintColor={tintColor ?? '#FFFFFF'} accessibilityLabel="Cast to a device" />
    </View>
  );
}

export const cast: CastControl = {
  useConnected() {
    return useCastState() === CastState.CONNECTED;
  },
  async load(media) {
    try {
      const session = await GoogleCast.getSessionManager().getCurrentCastSession();
      if (!session) {
        return false;
      }
      await session.client.loadMedia({
        autoplay: true,
        startTime: media.startSeconds,
        mediaInfo: {
          contentUrl: media.url,
          contentType: media.contentType ?? 'video/mp4',
          metadata: {
            type: 'movie',
            title: media.title,
            subtitle: media.subtitle,
            images: media.imageUrl ? [{ url: media.imageUrl }] : [],
          },
        },
      });
      return true;
    } catch (e) {
      console.log(`AnyStream cast: load failed: ${String(e)}`);
      return false;
    }
  },
};

const styles = StyleSheet.create({
  box: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  button: { width: 28, height: 28 },
});
