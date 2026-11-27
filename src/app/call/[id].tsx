import type { RealtimeChannel } from '@supabase/supabase-js';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { toast } from '@/components/feedback';
import { Avatar, IconButton, T } from '@/components/ui';
import { VideoView } from '@/components/video-view';
import { useMe } from '@/lib/auth';
import { errMsg } from '@/lib/format';
import * as rtc from '@/lib/rtc';
import { supabase } from '@/lib/supabase';
import { colors, space } from '@/lib/theme';
import type { Call, Profile } from '@/lib/types';

type Phase = 'starting' | 'ringing' | 'connecting' | 'live' | 'ended';

function fmt(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function CallScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { uid } = useMe();
  const [phase, setPhase] = useState<Phase>('starting');
  const [other, setOther] = useState<Profile | null>(null);
  const [local, setLocal] = useState<rtc.Stream | null>(null);
  const [remote, setRemote] = useState<rtc.Stream | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [elapsed, setElapsed] = useState(0);

  const pcRef = useRef<rtc.Peer | null>(null);
  const chRef = useRef<RealtimeChannel | null>(null);
  const localRef = useRef<rtc.Stream | null>(null);
  const callRef = useRef<Call | null>(null);
  const pendingIce = useRef<unknown[]>([]);
  const offered = useRef(false);
  const liveAt = useRef<number | null>(null);
  const finished = useRef(false);
  const finishRef = useRef<(reason: 'hangup') => void>(() => {});

  useEffect(() => {
    let cancelled = false;
    let ringTimer: ReturnType<typeof setTimeout> | undefined;

    async function finish(reason: 'hangup' | 'remote' | 'declined' | 'missed' | 'error', updateStatus = true, navigate = true) {
      if (finished.current) return;
      finished.current = true;
      clearTimeout(ringTimer);
      const call = callRef.current;
      const isCaller = call?.caller_id === uid;
      if (updateStatus && call) {
        const status = reason === 'missed' ? 'missed' : 'ended';
        await supabase.from('vl_calls').update({ status }).eq('id', call.id);
      }
      if (reason === 'hangup' || reason === 'error') chRef.current?.send({ type: 'broadcast', event: 'hangup', payload: {} });
      // One call-log line in the chat, written by the caller.
      if (call && isCaller) {
        const body = liveAt.current
          ? `Video call · ${fmt(Math.round((Date.now() - liveAt.current) / 1000))}`
          : reason === 'declined'
            ? 'Call declined'
            : 'Missed video call';
        await supabase.from('vl_messages').insert({ match_id: call.match_id, sender_id: uid, kind: 'call', body });
      }
      rtc.closePeer(pcRef.current);
      rtc.stopStream(localRef.current);
      if (chRef.current) supabase.removeChannel(chRef.current);
      if (!navigate) return;
      setPhase('ended');
      setTimeout(() => (router.canGoBack() ? router.back() : router.replace('/matches')), 900);
    }
    finishRef.current = (reason) => finish(reason);

    async function flushIce() {
      const pc = pcRef.current;
      if (!pc || !rtc.hasRemoteDescription(pc)) return;
      const list = pendingIce.current.splice(0);
      for (const c of list) {
        try {
          await rtc.addCandidate(pc, c as never);
        } catch {
          // stale candidate
        }
      }
    }

    async function sendOffer() {
      const pc = pcRef.current;
      if (!pc || offered.current) return;
      offered.current = true;
      setPhase('connecting');
      const offer = await rtc.makeOffer(pc);
      chRef.current?.send({ type: 'broadcast', event: 'offer', payload: offer });
    }

    (async () => {
      try {
        const { data: c, error } = await supabase.from('vl_calls').select('*').eq('id', id).single();
        if (error || !c) throw error ?? new Error('Call not found');
        const call = c as Call;
        callRef.current = call;
        if (call.status !== 'ringing' && call.status !== 'accepted') {
          toast('This call has ended.', 'info');
          return finish('remote', false);
        }
        const isCaller = call.caller_id === uid;
        const otherId = isCaller ? call.callee_id : call.caller_id;
        supabase.from('vl_profiles').select('*').eq('id', otherId).maybeSingle().then(({ data }) => setOther(data as Profile));

        const stream = await rtc.getLocalStream();
        if (cancelled) return rtc.stopStream(stream);
        localRef.current = stream;
        setLocal(stream);

        const pc = rtc.createPeer();
        pcRef.current = pc;
        rtc.addStreamToPeer(pc, stream);
        rtc.onRemoteStream(pc, (s) => setRemote(s));
        rtc.onIceCandidate(pc, (cand) => chRef.current?.send({ type: 'broadcast', event: 'ice', payload: cand }));
        rtc.onConnectionState(pc, (s) => {
          if (s === 'connected') {
            if (!liveAt.current) liveAt.current = Date.now();
            setPhase('live');
          }
          if (s === 'failed') {
            toast('Connection failed. One of you may be on a strict network.', 'error');
            finish('error');
          }
        });

        const ch = supabase.channel(`vl-call:${id}`, { config: { private: true, broadcast: { self: false } } });
        chRef.current = ch;
        ch.on('broadcast', { event: 'ready' }, () => {
          if (isCaller) sendOffer();
        })
          .on('broadcast', { event: 'caller-here' }, () => {
            if (!isCaller) ch.send({ type: 'broadcast', event: 'ready', payload: {} });
          })
          .on('broadcast', { event: 'offer' }, async ({ payload }) => {
            if (isCaller) return;
            setPhase('connecting');
            const answer = await rtc.acceptOffer(pc, payload);
            ch.send({ type: 'broadcast', event: 'answer', payload: answer });
            flushIce();
          })
          .on('broadcast', { event: 'answer' }, async ({ payload }) => {
            if (!isCaller) return;
            await rtc.acceptAnswer(pc, payload);
            flushIce();
          })
          .on('broadcast', { event: 'ice' }, async ({ payload }) => {
            if (rtc.hasRemoteDescription(pc)) {
              try {
                await rtc.addCandidate(pc, payload);
              } catch {
                // ignore
              }
            } else pendingIce.current.push(payload);
          })
          .on('broadcast', { event: 'hangup' }, () => finish('remote', false))
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'vl_calls', filter: `id=eq.${id}` }, ({ new: n }) => {
            const s = (n as Call).status;
            if (s === 'declined') {
              toast('Call declined', 'info');
              finish('declined', false);
            } else if (s === 'ended' || s === 'missed') finish('remote', false);
          })
          .subscribe((status) => {
            if (status !== 'SUBSCRIBED') {
              if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                toast('Could not join the call.', 'error');
                finish('error');
              }
              return;
            }
            if (isCaller) {
              setPhase('ringing');
              ch.send({ type: 'broadcast', event: 'caller-here', payload: {} });
              ringTimer = setTimeout(() => {
                if (!offered.current) {
                  toast('No answer', 'info');
                  finish('missed');
                }
              }, 45_000);
            } else {
              setPhase('connecting');
              ch.send({ type: 'broadcast', event: 'ready', payload: {} });
            }
          });
      } catch (e) {
        toast(errMsg(e), 'error');
        finish('error');
      }
    })();

    return () => {
      cancelled = true;
      if (!finished.current) finish('hangup', true, false);
    };
  }, [id, uid]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (phase !== 'live') return;
    const t = setInterval(() => setElapsed(liveAt.current ? Math.round((Date.now() - liveAt.current) / 1000) : 0), 1000);
    return () => clearInterval(t);
  }, [phase]);

  function toggleMic() {
    if (!local) return;
    rtc.setTrackEnabled(local, 'audio', !micOn);
    setMicOn(!micOn);
  }
  function toggleCam() {
    if (!local) return;
    rtc.setTrackEnabled(local, 'video', !camOn);
    setCamOn(!camOn);
  }

  const status =
    phase === 'starting' ? 'Starting camera…' : phase === 'ringing' ? 'Ringing…' : phase === 'connecting' ? 'Connecting…' : phase === 'live' ? fmt(elapsed) : 'Call ended';

  return (
    <View style={styles.screen}>
      {remote ? (
        <VideoView stream={remote} style={StyleSheet.absoluteFill} />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.waiting]}>
          <Avatar path={other?.avatar_path} size={120} />
          <T variant="h2" style={{ marginTop: space.lg }}>{other?.display_name ?? ''}</T>
        </View>
      )}

      <SafeAreaView style={StyleSheet.absoluteFill} edges={['top', 'bottom']} pointerEvents="box-none">
        <View style={styles.topBar}>
          <T style={{ color: '#fff', fontWeight: '700' }}>{other?.display_name ?? ''}</T>
          <T variant="small" style={{ color: '#ddd' }}>{status}</T>
        </View>

        {local ? (
          <View style={styles.pip}>
            <VideoView stream={local} mirror muted style={{ flex: 1 }} />
          </View>
        ) : null}

        <View style={styles.controls}>
          <IconButton name={micOn ? 'mic' : 'mic-off'} size={24} bg="rgba(255,255,255,0.16)" color="#fff" onPress={toggleMic} label="Mute" />
          <IconButton name={camOn ? 'videocam' : 'videocam-off'} size={24} bg="rgba(255,255,255,0.16)" color="#fff" onPress={toggleCam} label="Camera" />
          {Platform.OS !== 'web' ? (
            <IconButton name="camera-reverse" size={24} bg="rgba(255,255,255,0.16)" color="#fff" onPress={() => local && rtc.switchCamera(local)} label="Flip camera" />
          ) : null}
          <IconButton name="call" size={26} bg={colors.danger} color="#fff" onPress={() => finishRef.current('hangup')} label="Hang up" />
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  waiting: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  topBar: { alignItems: 'center', paddingTop: space.lg, gap: 2 },
  pip: {
    position: 'absolute',
    right: 16,
    top: 90,
    width: 110,
    height: 160,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: '#111',
  },
  controls: { position: 'absolute', left: 0, right: 0, bottom: 40, flexDirection: 'row', justifyContent: 'center', gap: 18 },
});
