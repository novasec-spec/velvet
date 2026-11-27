// Android/iOS implementation using react-native-webrtc (needs a dev/APK build, not Expo Go).
import { mediaDevices, RTCIceCandidate, RTCPeerConnection, RTCSessionDescription } from 'react-native-webrtc';

export type Peer = any;
export type Stream = any;

export function iceServers() {
  const servers: any[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  const turn = process.env.EXPO_PUBLIC_TURN_URL;
  if (turn) {
    servers.push({
      urls: (turn as string).split(',').map((s: string) => s.trim()),
      username: process.env.EXPO_PUBLIC_TURN_USERNAME,
      credential: process.env.EXPO_PUBLIC_TURN_CREDENTIAL,
    });
  }
  return servers;
}

export function createPeer(): Peer {
  return new RTCPeerConnection({ iceServers: iceServers() });
}

export async function getLocalStream(): Promise<Stream> {
  return mediaDevices.getUserMedia({
    audio: true,
    video: { facingMode: 'user', frameRate: 30, width: 1280, height: 720 },
  });
}

export function addStreamToPeer(pc: Peer, stream: Stream) {
  stream.getTracks().forEach((t: any) => pc.addTrack(t, stream));
}

export function onRemoteStream(pc: Peer, cb: (s: Stream) => void) {
  pc.addEventListener('track', (ev: any) => {
    if (ev.streams?.[0]) cb(ev.streams[0]);
  });
}

export function onIceCandidate(pc: Peer, cb: (c: any) => void) {
  pc.addEventListener('icecandidate', (ev: any) => {
    if (ev.candidate) cb(ev.candidate.toJSON ? ev.candidate.toJSON() : ev.candidate);
  });
}

export function onConnectionState(pc: Peer, cb: (s: string) => void) {
  pc.addEventListener('connectionstatechange', () => cb(pc.connectionState));
}

export async function makeOffer(pc: Peer) {
  const offer = await pc.createOffer({});
  await pc.setLocalDescription(offer);
  return { type: offer.type, sdp: offer.sdp };
}

export async function acceptOffer(pc: Peer, offer: { type: string; sdp?: string }) {
  await pc.setRemoteDescription(new RTCSessionDescription(offer as any));
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  return { type: answer.type, sdp: answer.sdp };
}

export async function acceptAnswer(pc: Peer, answer: { type: string; sdp?: string }) {
  await pc.setRemoteDescription(new RTCSessionDescription(answer as any));
}

export async function addCandidate(pc: Peer, c: any) {
  await pc.addIceCandidate(new RTCIceCandidate(c));
}

export function hasRemoteDescription(pc: Peer) {
  return !!pc.remoteDescription;
}

export function setTrackEnabled(stream: Stream, kind: 'audio' | 'video', enabled: boolean) {
  stream.getTracks().forEach((t: any) => {
    if (t.kind === kind) t.enabled = enabled;
  });
}

export function switchCamera(stream: Stream) {
  const track = stream?.getVideoTracks?.()[0];
  if (track?._switchCamera) {
    track._switchCamera();
    return true;
  }
  return false;
}

export function stopStream(stream?: Stream | null) {
  stream?.getTracks().forEach((t: any) => t.stop());
  stream?.release?.();
}

export function closePeer(pc?: Peer | null) {
  try {
    pc?.close();
  } catch {
    // already closed
  }
}
