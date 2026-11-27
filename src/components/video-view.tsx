// Native video surface (react-native-webrtc).
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { RTCView } from 'react-native-webrtc';

export function VideoView({ stream, mirror, style }: { stream: any; mirror?: boolean; muted?: boolean; style?: StyleProp<ViewStyle> }) {
  if (!stream) return <View style={[styles.empty, style]} />;
  return <RTCView streamURL={stream.toURL()} objectFit="cover" mirror={mirror} zOrder={mirror ? 1 : 0} style={[styles.video, style]} />;
}

const styles = StyleSheet.create({
  video: { backgroundColor: '#000' },
  empty: { backgroundColor: '#000' },
});
