// Web implementation (browser WebRTC). The Android build uses rtc.native.ts.

export type Peer = RTCPeerConnection;
export type Stream = MediaStream;

export function iceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ];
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
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('This browser does not support video calls.');
  }
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
    video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
  });
}

export function addStreamToPeer(pc: Peer, stream: Stream) {
  stream.getTracks().forEach((t) => pc.addTrack(t, stream));
}

export function onRemoteStream(pc: Peer, cb: (s: Stream) => void) {
  pc.ontrack = (ev) => {
    if (ev.streams[0]) cb(ev.streams[0]);
  };
}

export function onIceCandidate(pc: Peer, cb: (c: RTCIceCandidateInit) => void) {
  pc.onicecandidate = (ev) => {
    if (ev.candidate) cb(ev.candidate.toJSON());
  };
}

export function onConnectionState(pc: Peer, cb: (s: string) => void) {
  pc.onconnectionstatechange = () => cb(pc.connectionState);
}

export async function makeOffer(pc: Peer) {
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  return { type: offer.type, sdp: offer.sdp };
}

export async function acceptOffer(pc: Peer, offer: { type: string; sdp?: string }) {
  await pc.setRemoteDescription(offer as RTCSessionDescriptionInit);
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  return { type: answer.type, sdp: answer.sdp };
}

export async function acceptAnswer(pc: Peer, answer: { type: string; sdp?: string }) {
  await pc.setRemoteDescription(answer as RTCSessionDescriptionInit);
}

export async function addCandidate(pc: Peer, c: RTCIceCandidateInit) {
  await pc.addIceCandidate(c);
}

export function hasRemoteDescription(pc: Peer) {
  return !!pc.remoteDescription;
}

export function setTrackEnabled(stream: Stream, kind: 'audio' | 'video', enabled: boolean) {
  stream.getTracks().forEach((t) => {
    if (t.kind === kind) t.enabled = enabled;
  });
}

export function switchCamera(_stream: Stream) {
  // Browsers expose one camera at a time here; flipping is an Android feature.
  return false;
}

export function stopStream(stream?: Stream | null) {
  stream?.getTracks().forEach((t) => t.stop());
}

export function closePeer(pc?: Peer | null) {
  try {
    pc?.close();
  } catch {
    // already closed
  }
}
