import { useMemo, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ChevronRight, DoorOpen, Lock, RotateCw, ShieldCheck, Send } from 'lucide-react-native';
import QRCode from 'react-native-qrcode-svg';
import { formatMatchDate, formatMatchTime } from '@kickoff/shared';
import { ticketGateLabel, type MatchPass } from '@/lib/queries/tickets';
import { AppText, Pill } from '@/components/ui';
import { colors, radii } from '@/lib/theme';

const THUMB = 44;
const PADDING = 4;

export function MatchdayPassCard({
  pass,
  accent,
  accentDeep,
  accentSoft,
  accentText,
  locale,
  timezone,
  onOpen,
  labels,
}: {
  pass: MatchPass;
  accent: string;
  accentDeep: string;
  accentSoft: string;
  accentText: string;
  locale: string;
  timezone: string;
  onOpen: () => void;
  labels: {
    reveal: string;
    hide: string;
    transfer: string;
    open: string;
    checkedIn: string;
    valid: string;
    seat: string;
    row: string;
    zone: string;
    gate: string;
    gateUnassigned: string;
  };
}) {
  const [revealed, setRevealed] = useState(false);
  const [trackWidth, setTrackWidth] = useState(0);
  const [translateX] = useState(() => new Animated.Value(0));

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 4,
        onPanResponderMove: (_, gesture) => {
          const width = Math.max(0, trackWidth - THUMB - PADDING * 2);
          translateX.setValue(Math.max(0, Math.min(width, gesture.dx)));
        },
        onPanResponderRelease: (_, gesture) => {
          const width = Math.max(0, trackWidth - THUMB - PADDING * 2);
          if (width > 0 && gesture.dx > width * 0.55) {
            Animated.timing(translateX, {
              toValue: width,
              duration: 180,
              useNativeDriver: true,
            }).start(() => setRevealed(true));
          } else {
            Animated.spring(translateX, {
              toValue: 0,
              useNativeDriver: true,
              bounciness: 4,
            }).start();
          }
        },
      }),
    [translateX, trackWidth],
  );

  const checkedIn = pass.ticketStatus === 'CHECKED_IN';

  return (
    <View style={styles.card}>
      <LinearGradient
        colors={[accent, accentDeep]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}>
        <View style={styles.headerRow}>
          <View style={styles.headerTitle}>
            <ShieldCheck size={16} color="#FFFFFF" />
            <AppText variant="label" color="#FFFFFF">
              MATCHDAY PASS
            </AppText>
          </View>
          <Pill label={checkedIn ? labels.checkedIn : labels.valid} tone={checkedIn ? 'muted' : 'green'} />
        </View>
        <AppText variant="h2" color="#FFFFFF" numberOfLines={1}>
          vs {pass.opponent}
        </AppText>
        <AppText variant="small" color="rgba(255,255,255,0.78)" numberOfLines={1}>
          {pass.competition} · {formatMatchDate(pass.kickOffAt, { locale, timezone })}
        </AppText>
        <AppText variant="small" color="rgba(255,255,255,0.78)" numberOfLines={1}>
          {formatMatchTime(pass.kickOffAt, { locale, timezone })} · {pass.venueName}
        </AppText>
      </LinearGradient>

      <View style={styles.body}>
        <View style={[styles.seatStrip, { backgroundColor: accentSoft }]}>
          <View style={styles.seatBlocks}>
            <View style={styles.seatBlock}>
              <AppText variant="caption" color={accentText}>
                {labels.seat.toUpperCase()}
              </AppText>
              <AppText variant="h3" color={accentText}>
                {pass.seat.seatLabel ?? '—'}
              </AppText>
            </View>
            <View style={styles.seatBlock}>
              <AppText variant="caption" color={accentText}>
                {labels.row.toUpperCase()}
              </AppText>
              <AppText variant="h3" color={accentText}>
                {pass.seat.rowLabel ?? '—'}
              </AppText>
            </View>
            <View style={styles.seatBlock}>
              <AppText variant="caption" color={accentText}>
                {labels.zone.toUpperCase()}
              </AppText>
              <AppText variant="small" color={accentText} numberOfLines={1}>
                {pass.zoneName ?? '—'}
              </AppText>
            </View>
          </View>

          <View style={styles.gateRow}>
            <DoorOpen size={14} color={accentText} />
            <AppText variant="caption" color={accentText}>
              {labels.gate.toUpperCase()}
            </AppText>
            <AppText variant="small" color={accentText} numberOfLines={1} style={styles.gateValue}>
              {ticketGateLabel(pass.gates) || labels.gateUnassigned}
            </AppText>
          </View>
        </View>

        {revealed ? (
          <View style={styles.qrWrap}>
            <View style={checkedIn && styles.dimmed}>
              {pass.qrToken ? (
                <QRCode value={pass.qrToken} size={172} color={colors.ink} backgroundColor="#FFFFFF" />
              ) : (
                <AppText variant="small" color={colors.muted}>
                  No entry code
                </AppText>
              )}
            </View>
            <Pressable
              onPress={() => {
                setRevealed(false);
                translateX.setValue(0);
              }}
              style={styles.hideRow}>
              <RotateCw size={13} color={colors.muted} />
              <AppText variant="caption" color={colors.muted}>
                {labels.hide}
              </AppText>
            </Pressable>
          </View>
        ) : (
          <View
            style={styles.track}
            onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}>
            <View style={[styles.trackTrail, { width: THUMB + PADDING * 2, backgroundColor: accentSoft }]} />
            <View style={styles.trackTextWrap} pointerEvents="none">
              <AppText variant="small" color={colors.muted}>
                {labels.reveal}
              </AppText>
            </View>
            <Animated.View
              {...panResponder.panHandlers}
              style={[styles.thumb, { backgroundColor: accent, transform: [{ translateX }] }]}>
              <ChevronRight size={18} color="#FFFFFF" />
              <ChevronRight size={18} color="rgba(255,255,255,0.55)" style={styles.thumbSecond} />
            </Animated.View>
          </View>
        )}

        <View style={styles.footer}>
          <Pressable onPress={onOpen} style={styles.openRow}>
            <AppText variant="small" color={accentText}>
              {labels.open}
            </AppText>
            <ChevronRight size={14} color={accentText} />
          </Pressable>
          <View style={styles.comingSoon}>
            <Send size={12} color={colors.muted} />
            <AppText variant="caption" color={colors.muted}>
              {labels.transfer} · Coming soon
            </AppText>
            <Lock size={10} color={colors.muted} />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.xl,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  header: { padding: 16, gap: 3 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  headerTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  body: { padding: 14, gap: 12 },
  seatStrip: {
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  seatBlocks: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  seatBlock: { flex: 1, gap: 2 },
  gateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.08)',
    paddingTop: 8,
  },
  gateValue: { flexShrink: 1 },
  track: {
    height: 52,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.line,
    padding: PADDING,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  trackTrail: { position: 'absolute', left: PADDING, top: PADDING, bottom: PADDING, borderRadius: radii.pill },
  trackTextWrap: { alignItems: 'center', paddingLeft: THUMB },
  thumb: {
    position: 'absolute',
    left: PADDING,
    top: PADDING,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  thumbSecond: { marginLeft: -12 },
  qrWrap: { alignItems: 'center', gap: 8, paddingVertical: 4 },
  dimmed: { opacity: 0.35 },
  hideRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 10,
    gap: 8,
  },
  openRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  comingSoon: { flexDirection: 'row', alignItems: 'center', gap: 4, opacity: 0.7 },
});
