import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useAuth } from '@/lib/auth';
import { errMsg } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { colors, radius, space } from '@/lib/theme';
import type { ReportReason, ReportTarget } from '@/lib/types';

import { toast } from './feedback';
import { Button, Icon, Input, T, ToggleRow } from './ui';

const REASONS: { id: ReportReason; label: string; urgent?: boolean }[] = [
  { id: 'underage', label: 'Looks under 18', urgent: true },
  { id: 'non_consensual', label: 'Shared without consent / revenge content', urgent: true },
  { id: 'harassment', label: 'Harassment or threats' },
  { id: 'scam', label: 'Scam, money request or fake profile' },
  { id: 'impersonation', label: 'Pretending to be someone else' },
  { id: 'illegal', label: 'Illegal content or activity' },
  { id: 'spam', label: 'Spam or advertising' },
  { id: 'other', label: 'Something else' },
];

export function ReportSheet({
  visible,
  onClose,
  targetType,
  targetId,
  targetUserId,
}: {
  visible: boolean;
  onClose: () => void;
  targetType: ReportTarget;
  targetId: string;
  targetUserId?: string | null;
}) {
  const { userId } = useAuth();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!reason || !userId) return;
    setBusy(true);
    try {
      const { error } = await supabase.from('vl_reports').insert({
        reporter_id: userId,
        target_type: targetType,
        target_id: targetId,
        target_user_id: targetUserId ?? null,
        reason,
        details: details.trim(),
      });
      if (error) throw error;
      if (alsoBlock && targetUserId && targetUserId !== userId) {
        await supabase.from('vl_blocks').insert({ blocker_id: userId, blocked_id: targetUserId });
      }
      toast('Report sent. Our team will review it.', 'ok');
      setReason(null);
      setDetails('');
      onClose();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.grab} />
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <T variant="h2">Report</T>
            <T variant="muted">Reports are confidential. The person is not told who reported them.</T>
            <View style={{ gap: 8, marginTop: space.md }}>
              {REASONS.map((r) => (
                <Pressable
                  key={r.id}
                  onPress={() => setReason(r.id)}
                  style={[styles.reason, reason === r.id && { borderColor: colors.accent, backgroundColor: colors.accentSoft }]}
                >
                  <Icon
                    name={reason === r.id ? 'radio-button-on' : 'radio-button-off'}
                    size={18}
                    color={reason === r.id ? colors.accent : colors.faint}
                  />
                  <T style={{ flex: 1 }}>{r.label}</T>
                  {r.urgent ? <Icon name="alert-circle" size={16} color={colors.danger} /> : null}
                </Pressable>
              ))}
            </View>
            {reason === 'underage' || reason === 'non_consensual' ? (
              <T variant="small" color={colors.danger} style={{ marginTop: 8 }}>
                This content is hidden right away while we review it.
              </T>
            ) : null}
            <View style={{ marginTop: space.md, gap: space.md }}>
              <Input
                placeholder="Anything else we should know? (optional)"
                value={details}
                onChangeText={setDetails}
                multiline
                maxLength={1000}
              />
              {targetUserId && targetUserId !== userId ? (
                <ToggleRow icon="ban" title="Also block this person" value={alsoBlock} onChange={setAlsoBlock} />
              ) : null}
              <Button title="Send report" kind="primary" onPress={submit} loading={busy} disabled={!reason} />
              <Button title="Cancel" kind="ghost" onPress={onClose} />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: space.xl,
    paddingBottom: space.xxl,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    maxHeight: '92%',
  },
  grab: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: space.md },
  reason: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
