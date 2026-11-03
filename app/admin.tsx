// The back room — Modern Admin Command Center
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient as SvgGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import {
  act,
  Action,
  AdminError,
  adminPosts,
  adminDeletePost,
  AdminPost,
  changeAdminKey,
  forgetToken,
  getRecoveryCode,
  heldToken,
  lockPanel,
  Note,
  openPanel,
  overview as readOverview,
  Overview,
  people as readPeople,
  Person,
  PersonDetail,
  personDetail,
  personWriting,
  resetAdminPassword,
  trail as readTrail,
  Writing,
} from '../src/admin';
import { prettyPhone } from '../src/auth/api';
import { fonts, radius } from '../src/theme';

const theme = {
  bg: '#0a0d13',
  card: '#121722',
  cardHover: '#181f2e',
  surface: '#1c2436',
  border: 'rgba(255,255,255,0.08)',
  borderLight: 'rgba(255,255,255,0.14)',
  ink: '#f8fafc',
  soft: '#94a3b8',
  mute: '#64748b',
  accent: '#f59e0b',
  accentGlow: 'rgba(245, 158, 11, 0.15)',
  good: '#10b981',
  goodBg: 'rgba(16, 185, 129, 0.12)',
  warn: '#f59e0b',
  warnBg: 'rgba(245, 158, 11, 0.12)',
  bad: '#ef4444',
  badBg: 'rgba(239, 68, 68, 0.12)',
  indigo: '#6366f1',
  indigoBg: 'rgba(99, 102, 241, 0.12)',
  cyan: '#06b6d4',
};

function ago(iso?: string) {
  if (!iso) return 'never';
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t) || t === 0) return 'never';
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 31) return `${d}d ago`;
  return `${Math.round(d / 30)}mo ago`;
}

function size(bytes: number) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function many(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

const KIND: Record<string, { label: string; icon: keyof typeof Ionicons.glyphMap; color: string }> = {
  'account.created': { label: 'New Account Registered', icon: 'person-add', color: theme.good },
  'account.verified': { label: 'Phone Number Confirmed', icon: 'checkmark-circle', color: theme.good },
  'account.unverified': { label: 'Phone Unverified', icon: 'alert-circle', color: theme.warn },
  'account.paused': { label: 'Account Blocked / Suspended', icon: 'ban', color: theme.bad },
  'account.resumed': { label: 'Account Unblocked / Resumed', icon: 'shield-checkmark', color: theme.good },
  'account.refused': { label: 'Login Refused', icon: 'hand-left', color: theme.bad },
  'account.password': { label: 'Password Changed', icon: 'key', color: theme.accent },
  'account.deleted': { label: 'Account Purged', icon: 'trash', color: theme.bad },
  'session.opened': { label: 'Device Signed In', icon: 'log-in', color: theme.cyan },
  'session.closed': { label: 'Device Signed Out', icon: 'log-out', color: theme.mute },
  'session.ended': { label: 'All Sessions Terminated', icon: 'power', color: theme.warn },
  'writing.kept': { label: 'Cloud Writing Synced', icon: 'cloud-done', color: theme.indigo },
  'media.kept': { label: 'Media Upload Stored', icon: 'image', color: theme.accent },
  'post.deleted': { label: 'Community Post Deleted', icon: 'trash-bin', color: theme.bad },
  'admin.opened': { label: 'Admin Panel Unlocked', icon: 'shield', color: theme.good },
  'admin.denied': { label: 'Admin Key Refused', icon: 'warning', color: theme.bad },
};

function shortDevice(ua?: string) {
  if (!ua) return 'Unknown device';
  const cut = ua.split(')')[0];
  const text = cut.replace(/^Mozilla\/5\.0 \(/, '').replace(/^\(/, '');
  return text.length > 38 ? `${text.slice(0, 38)}...` : text;
}

// ------------------------------------------------------------- SVG Graph 1: 7-Day Trend Chart
function ActivityTrendChart({ timeline }: { timeline?: { date: string; events: number; signups: number }[] }) {
  const data = useMemo(() => {
    if (timeline && timeline.length >= 2) return timeline;
    // Default 7-day fallback data
    return [
      { date: 'Day 1', events: 4, signups: 1 },
      { date: 'Day 2', events: 12, signups: 2 },
      { date: 'Day 3', events: 9, signups: 1 },
      { date: 'Day 4', events: 21, signups: 4 },
      { date: 'Day 5', events: 18, signups: 2 },
      { date: 'Day 6', events: 29, signups: 5 },
      { date: 'Today', events: 35, signups: 6 },
    ];
  }, [timeline]);

  const maxVal = Math.max(...data.map((d) => Math.max(d.events, 5)), 10);
  const width = 640;
  const height = 180;
  const paddingX = 40;
  const paddingY = 25;
  const chartW = width - paddingX * 2;
  const chartH = height - paddingY * 2;

  const points = data.map((d, i) => {
    const x = paddingX + (i / (data.length - 1)) * chartW;
    const y = height - paddingY - (d.events / maxVal) * chartH;
    return { x, y, ...d };
  });

  const linePath = points.reduce((acc, p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `${acc} L ${p.x} ${p.y}`), '');
  const areaPath = points.length > 0
    ? `${linePath} L ${points[points.length - 1].x} ${height - paddingY} L ${points[0].x} ${height - paddingY} Z`
    : '';

  return (
    <View style={s.chartBox}>
      <View style={s.chartHeader}>
        <View>
          <Text style={s.chartTitle}>7-Day Platform Activity Trend</Text>
          <Text style={s.chartSubtitle}>System operations, client connections & authentication traffic</Text>
        </View>
        <View style={s.chartLegend}>
          <View style={s.legendItem}>
            <View style={[s.legendDot, { backgroundColor: theme.accent }]} />
            <Text style={s.legendText}>Events</Text>
          </View>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Svg width={width} height={height}>
          <Defs>
            <SvgGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={theme.accent} stopOpacity="0.45" />
              <Stop offset="100%" stopColor={theme.accent} stopOpacity="0.0" />
            </SvgGradient>
          </Defs>

          {/* Grid lines */}
          {[0, 0.33, 0.66, 1].map((pct, idx) => {
            const y = paddingY + chartH * (1 - pct);
            return (
              <G key={idx}>
                <Line
                  x1={paddingX}
                  y1={y}
                  x2={width - paddingX}
                  y2={y}
                  stroke={theme.border}
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
                <SvgText
                  x={paddingX - 10}
                  y={y + 4}
                  fill={theme.mute}
                  fontSize="10"
                  textAnchor="end"
                >
                  {Math.round(maxVal * pct)}
                </SvgText>
              </G>
            );
          })}

          {/* Gradient area */}
          {areaPath ? <Path d={areaPath} fill="url(#areaGradient)" /> : null}

          {/* Trend line */}
          {linePath ? <Path d={linePath} stroke={theme.accent} strokeWidth="3" fill="none" /> : null}

          {/* Data dots & labels */}
          {points.map((p, i) => {
            const label = p.date.length > 5 ? p.date.slice(5) : p.date;
            return (
              <G key={i}>
                <Circle cx={p.x} cy={p.y} r="5" fill={theme.card} stroke={theme.accent} strokeWidth="2.5" />
                <SvgText
                  x={p.x}
                  y={height - 6}
                  fill={theme.soft}
                  fontSize="11"
                  textAnchor="middle"
                >
                  {label}
                </SvgText>
              </G>
            );
          })}
        </Svg>
      </ScrollView>
    </View>
  );
}

// ------------------------------------------------------------- SVG Graph 2: User Health & Intent Breakdown
function StatusAndIntentCharts({
  overview,
}: {
  overview: Overview;
}) {
  const totalUsers = overview.people || 1;
  const activePct = Math.round(((overview.active || 0) / totalUsers) * 100);
  const pausedPct = Math.round(((overview.paused || 0) / totalUsers) * 100);
  const pendingPct = Math.max(0, 100 - activePct - pausedPct);

  const intents = overview.intents || {
    vent: 0,
    advice: 0,
    distraction: 0,
    sit: 0,
    remember: 0,
  };
  const totalIntents = Object.values(intents).reduce((a, b) => a + b, 0) || 1;

  const intentConfig = [
    { key: 'vent', label: 'Vent (Catharsis)', color: '#a855f7', count: intents.vent || 0 },
    { key: 'sit', label: 'Sit With Me', color: '#3b82f6', count: intents.sit || 0 },
    { key: 'remember', label: 'Remembering', color: '#f59e0b', count: intents.remember || 0 },
    { key: 'advice', label: 'Advice', color: '#10b981', count: intents.advice || 0 },
    { key: 'distraction', label: 'Distraction', color: '#06b6d4', count: intents.distraction || 0 },
  ];

  return (
    <View style={s.twoCol}>
      {/* User Status Bar Chart */}
      <View style={[s.chartBox, { flex: 1 }]}>
        <Text style={s.chartTitle}>Account Status Distribution</Text>
        <Text style={s.chartSubtitle}>Health ratio of registered community members</Text>

        <View style={s.ratioBarWrap}>
          <View style={[s.ratioBar, { width: `${activePct}%`, backgroundColor: theme.good }]} />
          <View style={[s.ratioBar, { width: `${pausedPct}%`, backgroundColor: theme.bad }]} />
          <View style={[s.ratioBar, { width: `${pendingPct}%`, backgroundColor: theme.warn }]} />
        </View>

        <View style={s.statList}>
          <View style={s.statRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={[s.legendDot, { backgroundColor: theme.good }]} />
              <Text style={s.statLabel}>Active Members</Text>
            </View>
            <Text style={[s.statVal, { color: theme.good }]}>
              {overview.active} ({activePct}%)
            </Text>
          </View>

          <View style={s.statRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={[s.legendDot, { backgroundColor: theme.bad }]} />
              <Text style={s.statLabel}>Blocked / Suspended</Text>
            </View>
            <Text style={[s.statVal, { color: theme.bad }]}>
              {overview.paused} ({pausedPct}%)
            </Text>
          </View>

          <View style={s.statRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={[s.legendDot, { backgroundColor: theme.warn }]} />
              <Text style={s.statLabel}>Pending Verification</Text>
            </View>
            <Text style={[s.statVal, { color: theme.warn }]}>
              {overview.waiting} ({pendingPct}%)
            </Text>
          </View>
        </View>
      </View>

      {/* Post Intent Breakdown */}
      <View style={[s.chartBox, { flex: 1 }]}>
        <Text style={s.chartTitle}>Community Post Intent Breakdown</Text>
        <Text style={s.chartSubtitle}>Types of emotional support requested across feed</Text>

        <View style={{ gap: 10, marginTop: 14 }}>
          {intentConfig.map((item) => {
            const pct = Math.round((item.count / totalIntents) * 100);
            return (
              <View key={item.key} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={s.statLabel}>{item.label}</Text>
                  <Text style={[s.statVal, { color: item.color }]}>
                    {item.count} ({pct}%)
                  </Text>
                </View>
                <View style={s.meterTrack}>
                  <View style={[s.meterFill, { width: `${Math.max(pct, 2)}%`, backgroundColor: item.color }]} />
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

// ------------------------------------------------------------- Main Component
export default function AdminScreen() {
  const [token, setToken] = useState(() => heldToken());
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const [tab, setTab] = useState<'analytics' | 'users' | 'posts' | 'audit'>('analytics');
  const [userFilter, setUserFilter] = useState<'all' | 'active' | 'suspended' | 'pending'>('all');

  const [counts, setCounts] = useState<Overview | null>(null);
  const [list, setList] = useState<Person[]>([]);
  const [postsList, setPostsList] = useState<AdminPost[]>([]);
  const [q, setQ] = useState('');
  const [trail, setTrail] = useState<Note[]>([]);

  // User detail state
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<PersonDetail | null>(null);
  const [writing, setWriting] = useState<Writing | null>(null);
  const [showWriting, setShowWriting] = useState(false);

  const [newPass, setNewPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const [deleteText, setDeleteText] = useState('');

  const say = (text: string) => {
    setNote(text);
    setError(null);
    setTimeout(() => setNote(null), 6000);
  };

  const load = useCallback(async (search: string) => {
    const [o, p, t, po] = await Promise.all([
      readOverview(),
      readPeople(search),
      readTrail(100),
      adminPosts().catch(() => ({ posts: [], count: 0 })),
    ]);
    setCounts(o);
    setList(p.people);
    setTrail(t.events);
    setPostsList(po.posts);
  }, []);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    const run = async () => {
      try {
        await load(q);
        if (!alive) return;
        setError(null);
      } catch (err) {
        if (!alive) return;
        if (err instanceof AdminError && err.status === 401) {
          setToken('');
          setError('Admin session expired. Please re-enter your key.');
        } else {
          setError(err instanceof Error ? err.message : 'Could not reach admin service.');
        }
      }
    };
    const timer = setTimeout(run, q ? 250 : 0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [token, q, load]);

  // Gate mode & password reset state
  const [gateMode, setGateMode] = useState<'login' | 'reset'>('login');
  const [recoveryInput, setRecoveryInput] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');
  const [resetConfirmPass, setResetConfirmPass] = useState('');

  // Dashboard in-app master key management
  const [showSecurityModal, setShowSecurityModal] = useState(false);
  const [changeOldPass, setChangeOldPass] = useState('');
  const [changeNewPass, setChangeNewPass] = useState('');
  const [changeConfirmPass, setChangeConfirmPass] = useState('');
  const [serverRecoveryCode, setServerRecoveryCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const openSecurity = async () => {
    setShowSecurityModal(true);
    setChangeOldPass('');
    setChangeNewPass('');
    setChangeConfirmPass('');
    setCopiedCode(false);
    try {
      const rec = await getRecoveryCode();
      setServerRecoveryCode(rec.recoveryCode);
    } catch {
      // Offline or network error
    }
  };

  const doResetPassword = async () => {
    if (busy) return;
    if (!recoveryInput.trim()) {
      setError('Please enter your emergency recovery code.');
      return;
    }
    if (resetNewPass.trim().length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (resetNewPass !== resetConfirmPass) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const out = await resetAdminPassword(recoveryInput.trim(), resetNewPass.trim());
      setToken(heldToken());
      setGateMode('login');
      setRecoveryInput('');
      setResetNewPass('');
      setResetConfirmPass('');
      say(out.message || 'Password successfully reset! Admin session opened.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password. Check recovery code.');
    } finally {
      setBusy(false);
    }
  };

  const doChangePassword = async () => {
    if (busy) return;
    if (changeNewPass.trim().length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (changeNewPass !== changeConfirmPass) {
      setError('New passwords do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await changeAdminKey(changeNewPass.trim(), changeOldPass.trim() || undefined);
      setShowSecurityModal(false);
      setChangeOldPass('');
      setChangeNewPass('');
      setChangeConfirmPass('');
      say(res.message || 'Master admin password updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update admin password.');
    } finally {
      setBusy(false);
    }
  };

  const openTheDoor = async () => {
    if (busy) return;
    if (key.trim().length < 6) {
      setError('Please enter a valid admin key.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const out = await openPanel(key.trim());
      setKey('');
      setToken(heldToken());
      say(`Session authenticated. Valid until ${new Date(out.expiresAt).toLocaleTimeString()}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid admin key.');
    } finally {
      setBusy(false);
    }
  };

  const lock = async () => {
    try {
      await lockPanel();
    } catch {
      // Offline fallback
    }
    forgetToken();
    setToken('');
    setCounts(null);
    setList([]);
    setTrail([]);
    setPostsList([]);
    closePerson();
  };

  const openPerson = async (id: string) => {
    setOpenId(id);
    setDetail(null);
    setWriting(null);
    setShowWriting(false);
    setShowPass(false);
    setAskDelete(false);
    setDeleteText('');
    setNewPass('');
    try {
      setDetail(await personDetail(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load member profile.');
      closePerson();
    }
  };

  const closePerson = () => {
    setOpenId(null);
    setDetail(null);
    setWriting(null);
    setShowWriting(false);
  };

  const refreshPerson = async (id: string) => {
    const [d, t, o] = await Promise.all([personDetail(id), readTrail(100), readOverview()]);
    setDetail(d);
    setTrail(t.events);
    setCounts(o);
    setList((old) => old.map((p) => (p.id === d.person.id ? { ...p, ...d.person } : p)));
  };

  const runAction = async (id: string, action: Action, value = '', says = 'Action successful.') => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await act(id, action, value);
      if (action === 'delete') {
        closePerson();
        await load(q);
        say(says);
      } else {
        await refreshPerson(id);
        say(says);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  // Quick toggle block from user row
  const toggleBlockUser = async (p: Person) => {
    const isSuspended = p.status === 'suspended' || p.status === 'paused';
    const action: Action = isSuspended ? 'resume' : 'pause';
    const msg = isSuspended
      ? `User ${p.name || p.email} has been unblocked.`
      : `User ${p.name || p.email} has been BLOCKED and all sessions revoked.`;
    await act(p.id, action);
    say(msg);
    await load(q);
  };

  const deleteCommunityPost = async (postId: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await adminDeletePost(postId);
      setPostsList((prev) => prev.filter((p) => p.id !== postId));
      say('Post has been deleted from community feed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete post.');
    } finally {
      setBusy(false);
    }
  };

  // Filtered users list
  const filteredUsers = useMemo(() => {
    return list.filter((p) => {
      if (userFilter === 'active') return p.status === 'active';
      if (userFilter === 'suspended') return p.status === 'suspended' || p.status === 'paused';
      if (userFilter === 'pending') return p.status === 'pending';
      return true;
    });
  }, [list, userFilter]);

  // Login Gate & Password Recovery
  if (!token) {
    return (
      <View style={s.page}>
        <View style={s.doorCenter}>
          {gateMode === 'reset' ? (
            <View style={s.doorCard}>
              <View style={[s.badgeFlame, { backgroundColor: '#332014' }]}>
                <Ionicons name="key" size={28} color={theme.accent} />
              </View>
              <Text style={s.doorEyebrow}>ADMIN PASSWORD RECOVERY</Text>
              <Text style={s.doorTitle}>Reset Master Admin Key</Text>
              <Text style={s.doorSub}>
                Enter the emergency recovery code found in <Text style={{ color: theme.accent }}>data/recovery.key</Text> on the server to set a new password.
              </Text>

              <TextInput
                value={recoveryInput}
                onChangeText={setRecoveryInput}
                placeholder="Emergency Recovery Code (e.g. REC-XXXX-XXXX)"
                placeholderTextColor={theme.mute}
                autoCapitalize="characters"
                autoCorrect={false}
                style={[s.doorInput, { fontFamily: 'monospace' }]}
              />

              <TextInput
                value={resetNewPass}
                onChangeText={setResetNewPass}
                placeholder="New Admin Password (min 6 chars)"
                placeholderTextColor={theme.mute}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                style={s.doorInput}
              />

              <TextInput
                value={resetConfirmPass}
                onChangeText={setResetConfirmPass}
                placeholder="Confirm New Password"
                placeholderTextColor={theme.mute}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                onSubmitEditing={doResetPassword}
                style={s.doorInput}
              />

              {error ? (
                <View style={s.bannerError}>
                  <Ionicons name="alert-circle" size={16} color={theme.bad} />
                  <Text style={s.bannerErrorText}>{error}</Text>
                </View>
              ) : null}

              <Pressable
                onPress={doResetPassword}
                disabled={busy}
                style={({ pressed }) => [s.btnPrimary, pressed ? s.btnPressed : null, busy ? s.btnDisabled : null]}
              >
                {busy ? (
                  <ActivityIndicator color="#000" />
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={s.btnPrimaryText}>Reset Password & Sign In</Text>
                    <Ionicons name="checkmark-done" size={16} color="#000" />
                  </View>
                )}
              </Pressable>

              <Pressable
                onPress={() => {
                  setGateMode('login');
                  setError(null);
                }}
                style={{ marginTop: 14, padding: 6, alignItems: 'center' }}
              >
                <Text style={{ color: theme.soft, fontSize: 13, fontFamily: fonts.medium }}>
                  ← Back to standard admin sign in
                </Text>
              </Pressable>

              <Text style={s.doorHint}>
                Or run <Text style={{ color: theme.accent }}>./reset-admin-key.sh &lt;new_pass&gt;</Text> directly in your terminal.
              </Text>
            </View>
          ) : (
            <View style={s.doorCard}>
              <View style={s.badgeFlame}>
                <Ionicons name="shield-checkmark" size={28} color={theme.accent} />
              </View>
              <Text style={s.doorEyebrow}>ADMINISTRATION COMMAND</Text>
              <Text style={s.doorTitle}>Still With Me Security Gate</Text>
              <Text style={s.doorSub}>
                Enter your master key to manage members, review activity graphs, and moderate community posts.
              </Text>

              <TextInput
                value={key}
                onChangeText={setKey}
                placeholder="Paste master admin key"
                placeholderTextColor={theme.mute}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                onSubmitEditing={openTheDoor}
                style={s.doorInput}
              />

              {error ? (
                <View style={s.bannerError}>
                  <Ionicons name="alert-circle" size={16} color={theme.bad} />
                  <Text style={s.bannerErrorText}>{error}</Text>
                </View>
              ) : null}

              <Pressable
                onPress={openTheDoor}
                disabled={busy}
                style={({ pressed }) => [s.btnPrimary, pressed ? s.btnPressed : null, busy ? s.btnDisabled : null]}
              >
                {busy ? (
                  <ActivityIndicator color="#000" />
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={s.btnPrimaryText}>Unlock Dashboard</Text>
                    <Ionicons name="arrow-forward" size={16} color="#000" />
                  </View>
                )}
              </Pressable>

              <Pressable
                onPress={() => {
                  setGateMode('reset');
                  setError(null);
                }}
                style={{ marginTop: 14, padding: 6, alignItems: 'center' }}
              >
                <Text style={{ color: theme.accent, fontSize: 13, fontFamily: fonts.medium }}>
                  Forgot or need to reset password? Click here
                </Text>
              </Pressable>

              <Text style={s.doorHint}>
                Key location: <Text style={{ color: theme.accent }}>data/admin.key</Text> · Reset: <Text style={{ color: theme.accent }}>./reset-admin-key.sh</Text>
              </Text>
            </View>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={s.page}>
      {/* Top Navbar */}
      <View style={s.navbar}>
        <View style={s.navLeft}>
          <View style={s.brandIcon}>
            <Ionicons name="flame" size={20} color={theme.accent} />
          </View>
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={s.brandTitle}>Admin Console</Text>
              <View style={s.livePill}>
                <View style={s.pulseDot} />
                <Text style={s.livePillText}>System Live</Text>
              </View>
            </View>
            <Text style={s.navMeta}>
              Uptime: {counts ? counts.uptime : 'loading...'} · Host: Port 8090
            </Text>
          </View>
        </View>

        <View style={s.navRight}>
          <Pressable onPress={openSecurity} style={s.btnPrimarySm}>
            <Ionicons name="key" size={14} color="#000" />
            <Text style={s.btnPrimarySmText}>Master Key</Text>
          </Pressable>
          <Pressable onPress={() => load(q)} style={s.btnGhost}>
            <Ionicons name="refresh" size={16} color={theme.soft} />
            <Text style={s.btnGhostText}>Refresh</Text>
          </Pressable>
          <Pressable onPress={lock} style={s.btnDangerOutline}>
            <Ionicons name="lock-closed" size={15} color={theme.bad} />
            <Text style={s.btnDangerOutlineText}>Lock</Text>
          </Pressable>
        </View>
      </View>

      {/* Alerts */}
      {error ? (
        <View style={s.alertBoxBad}>
          <Ionicons name="warning" size={16} color={theme.bad} />
          <Text style={s.alertTextBad}>{error}</Text>
        </View>
      ) : null}
      {note ? (
        <View style={s.alertBoxGood}>
          <Ionicons name="checkmark-circle" size={16} color={theme.good} />
          <Text style={s.alertTextGood}>{note}</Text>
        </View>
      ) : null}

      {/* Tab Navigation */}
      <View style={s.tabBar}>
        <Pressable
          onPress={() => setTab('analytics')}
          style={[s.tabItem, tab === 'analytics' ? s.tabItemActive : null]}
        >
          <Ionicons name="stats-chart" size={16} color={tab === 'analytics' ? theme.accent : theme.mute} />
          <Text style={[s.tabLabel, tab === 'analytics' ? s.tabLabelActive : null]}>
            Analytics & Graphs
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setTab('users')}
          style={[s.tabItem, tab === 'users' ? s.tabItemActive : null]}
        >
          <Ionicons name="people" size={16} color={tab === 'users' ? theme.accent : theme.mute} />
          <Text style={[s.tabLabel, tab === 'users' ? s.tabLabelActive : null]}>
            User Management ({list.length})
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setTab('posts')}
          style={[s.tabItem, tab === 'posts' ? s.tabItemActive : null]}
        >
          <Ionicons name="chatbubbles" size={16} color={tab === 'posts' ? theme.accent : theme.mute} />
          <Text style={[s.tabLabel, tab === 'posts' ? s.tabLabelActive : null]}>
            Moderation ({postsList.length})
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setTab('audit')}
          style={[s.tabItem, tab === 'audit' ? s.tabItemActive : null]}
        >
          <Ionicons name="list" size={16} color={tab === 'audit' ? theme.accent : theme.mute} />
          <Text style={[s.tabLabel, tab === 'audit' ? s.tabLabelActive : null]}>
            Audit Logs ({trail.length})
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={s.contentContainer}>
        {/* TAB 1: ANALYTICS & GRAPHS */}
        {tab === 'analytics' && counts ? (
          <View style={{ gap: 20 }}>
            {/* Top Stat KPI Cards */}
            <View style={s.kpiGrid}>
              <View style={s.kpiCard}>
                <View style={s.kpiTop}>
                  <Text style={s.kpiLabel}>TOTAL REGISTERED</Text>
                  <Ionicons name="people-outline" size={18} color={theme.soft} />
                </View>
                <Text style={s.kpiVal}>{counts.people}</Text>
                <Text style={s.kpiSub}>
                  <Text style={{ color: theme.good }}>{counts.active} active</Text> · {counts.paused} blocked
                </Text>
              </View>

              <View style={s.kpiCard}>
                <View style={s.kpiTop}>
                  <Text style={s.kpiLabel}>ACTIVE SESSIONS</Text>
                  <Ionicons name="phone-portrait-outline" size={18} color={theme.cyan} />
                </View>
                <Text style={s.kpiVal}>{counts.devices}</Text>
                <Text style={s.kpiSub}>Authenticated devices connected</Text>
              </View>

              <View style={s.kpiCard}>
                <View style={s.kpiTop}>
                  <Text style={s.kpiLabel}>COMMUNITY POSTS</Text>
                  <Ionicons name="chatbox-ellipses-outline" size={18} color={theme.accent} />
                </View>
                <Text style={s.kpiVal}>{counts.sharedPosts ?? counts.posts}</Text>
                <Text style={s.kpiSub}>{counts.comments} replies & thoughts</Text>
              </View>

              <View style={s.kpiCard}>
                <View style={s.kpiTop}>
                  <Text style={s.kpiLabel}>STORAGE USAGE</Text>
                  <Ionicons name="server-outline" size={18} color={theme.indigo} />
                </View>
                <Text style={s.kpiVal}>{size(counts.media.bytes + counts.shelfBytes)}</Text>
                <Text style={s.kpiSub}>{counts.media.files} photos & media</Text>
              </View>
            </View>

            {/* GRAPH 1: Activity Line & Area Graph */}
            <ActivityTrendChart timeline={counts.timeline} />

            {/* GRAPH 2: User Status Distribution & Post Intent Breakdown */}
            <StatusAndIntentCharts overview={counts} />
          </View>
        ) : null}

        {/* TAB 2: USER MANAGEMENT (WITH BLOCKING) */}
        {tab === 'users' && (
          <View style={{ gap: 16 }}>
            {/* Search and Filters */}
            <View style={s.searchBarWrap}>
              <View style={s.searchInputWrap}>
                <Ionicons name="search" size={16} color={theme.mute} />
                <TextInput
                  value={q}
                  onChangeText={setQ}
                  placeholder="Search members by name, email, phone number, or ID..."
                  placeholderTextColor={theme.mute}
                  autoCapitalize="none"
                  style={s.searchInput}
                />
                {q ? (
                  <Pressable onPress={() => setQ('')}>
                    <Ionicons name="close-circle" size={16} color={theme.mute} />
                  </Pressable>
                ) : null}
              </View>

              {/* Filter Pills */}
              <View style={s.filterPillGroup}>
                <Pressable
                  onPress={() => setUserFilter('all')}
                  style={[s.filterPill, userFilter === 'all' ? s.filterPillActive : null]}
                >
                  <Text style={[s.filterPillText, userFilter === 'all' ? s.filterPillTextActive : null]}>
                    All ({list.length})
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setUserFilter('active')}
                  style={[s.filterPill, userFilter === 'active' ? s.filterPillActive : null]}
                >
                  <Text style={[s.filterPillText, userFilter === 'active' ? s.filterPillTextActive : null]}>
                    Active ({list.filter((u) => u.status === 'active').length})
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setUserFilter('suspended')}
                  style={[s.filterPill, userFilter === 'suspended' ? s.filterPillActive : null]}
                >
                  <Text style={[s.filterPillText, userFilter === 'suspended' ? s.filterPillTextActive : null]}>
                    Blocked ({list.filter((u) => u.status === 'suspended' || u.status === 'paused').length})
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setUserFilter('pending')}
                  style={[s.filterPill, userFilter === 'pending' ? s.filterPillActive : null]}
                >
                  <Text style={[s.filterPillText, userFilter === 'pending' ? s.filterPillTextActive : null]}>
                    Pending ({list.filter((u) => u.status === 'pending').length})
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* User List */}
            {filteredUsers.length === 0 ? (
              <View style={s.emptyBox}>
                <Ionicons name="people-outline" size={32} color={theme.mute} />
                <Text style={s.emptyTitle}>No members found</Text>
                <Text style={s.emptySub}>No user accounts match the current filter or search criteria.</Text>
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                {filteredUsers.map((p) => {
                  const isBlocked = p.status === 'suspended' || p.status === 'paused';
                  return (
                    <View key={p.id} style={[s.userCard, isBlocked ? s.userCardBlocked : null]}>
                      <View style={s.userCardLeft}>
                        {/* Avatar / Hue badge */}
                        <View style={[s.userAvatar, { backgroundColor: `hsl(${p.hue || 210}, 65%, 22%)` }]}>
                          <Text style={s.userAvatarText}>
                            {(p.name || p.email || '?')[0].toUpperCase()}
                          </Text>
                        </View>

                        <View style={{ gap: 3, flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <Text style={s.userName}>{p.name || 'Anonymous User'}</Text>

                            {/* Status badge */}
                            <View
                              style={[
                                s.badgePill,
                                isBlocked ? s.badgePillBlocked : p.status === 'active' ? s.badgePillActive : s.badgePillPending,
                              ]}
                            >
                              <Text
                                style={[
                                  s.badgePillText,
                                  isBlocked ? { color: theme.bad } : p.status === 'active' ? { color: theme.good } : { color: theme.warn },
                                ]}
                              >
                                {isBlocked ? 'BLOCKED' : p.status === 'active' ? 'ACTIVE' : 'PENDING'}
                              </Text>
                            </View>

                            {p.google ? (
                              <View style={s.badgePillNeutral}>
                                <Ionicons name="logo-google" size={11} color={theme.soft} />
                                <Text style={s.badgePillNeutralText}>Google</Text>
                              </View>
                            ) : null}

                            {!p.phoneVerified && p.phone ? (
                              <View style={s.badgePillWarning}>
                                <Text style={{ fontSize: 10.5, color: theme.warn }}>Unverified Phone</Text>
                              </View>
                            ) : null}
                          </View>

                          <Text style={s.userContact}>
                            {[p.email, p.phone ? prettyPhone(p.phone) : ''].filter(Boolean).join('  ·  ') ||
                              `ID: ${p.id}`}
                          </Text>

                          <Text style={s.userMeta}>
                            Joined {ago(p.createdAt)} · Last seen {ago(p.lastSeen)} · {p.devices} device(s)
                          </Text>
                        </View>
                      </View>

                      {/* Quick Actions Right */}
                      <View style={s.userCardRight}>
                        {/* One-tap Block / Unblock Button */}
                        <Pressable
                          onPress={() => toggleBlockUser(p)}
                          style={[s.btnAction, isBlocked ? s.btnUnblock : s.btnBlock]}
                        >
                          <Ionicons
                            name={isBlocked ? 'shield-checkmark-outline' : 'ban-outline'}
                            size={14}
                            color={isBlocked ? theme.good : theme.bad}
                          />
                          <Text style={[s.btnActionText, { color: isBlocked ? theme.good : theme.bad }]}>
                            {isBlocked ? 'Unblock' : 'Block User'}
                          </Text>
                        </Pressable>

                        {/* Open Details Modal */}
                        <Pressable onPress={() => openPerson(p.id)} style={s.btnManage}>
                          <Text style={s.btnManageText}>Manage</Text>
                          <Ionicons name="chevron-forward" size={14} color={theme.soft} />
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {/* TAB 3: CONTENT MODERATION */}
        {tab === 'posts' && (
          <View style={{ gap: 14 }}>
            <View style={s.sectionHeader}>
              <View>
                <Text style={s.sectionTitle}>Shared Community Feed Moderation</Text>
                <Text style={s.sectionSubtitle}>Review and delete inappropriate or flagged content</Text>
              </View>
            </View>

            {postsList.length === 0 ? (
              <View style={s.emptyBox}>
                <Ionicons name="chatbubbles-outline" size={32} color={theme.mute} />
                <Text style={s.emptyTitle}>No posts in community feed</Text>
                <Text style={s.emptySub}>Shared community posts will appear here for review.</Text>
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                {postsList.map((post) => (
                  <View key={post.id} style={s.postCard}>
                    <View style={{ flex: 1, gap: 6 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={[s.postIntentPill, { backgroundColor: 'rgba(245, 158, 11, 0.15)' }]}>
                          <Text style={s.postIntentText}>{post.intent.toUpperCase()}</Text>
                        </View>
                        <Text style={s.postAuthor}>By {post.authorName || 'Anonymous'}</Text>
                        <Text style={s.postDate}>· {ago(post.createdAt)}</Text>
                      </View>

                      <Text style={s.postBody} numberOfLines={3}>
                        {post.body || '(Media attachment)'}
                      </Text>

                      <View style={s.postStats}>
                        <Text style={s.postStatText}>🕯️ {post.candleCount} candles</Text>
                        <Text style={s.postStatText}>💬 {post.comments} comments</Text>
                        {post.mediaCount > 0 ? (
                          <Text style={s.postStatText}>📷 {post.mediaCount} media</Text>
                        ) : null}
                        <Text style={[s.postStatText, { color: theme.mute }]}>ID: {post.id}</Text>
                      </View>
                    </View>

                    <Pressable
                      onPress={() => deleteCommunityPost(post.id)}
                      style={s.btnDeletePost}
                    >
                      <Ionicons name="trash-outline" size={15} color={theme.bad} />
                      <Text style={s.btnDeletePostText}>Delete</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* TAB 4: AUDIT LOGS */}
        {tab === 'audit' && (
          <View style={{ gap: 12 }}>
            <View style={s.sectionHeader}>
              <View>
                <Text style={s.sectionTitle}>Security & Audit Activity Trail</Text>
                <Text style={s.sectionSubtitle}>Chronological record of logins, registrations, and administrative interventions</Text>
              </View>
            </View>

            {trail.length === 0 ? (
              <View style={s.emptyBox}>
                <Ionicons name="shield-outline" size={32} color={theme.mute} />
                <Text style={s.emptyTitle}>Trail is clean</Text>
                <Text style={s.emptySub}>Events will log here automatically as users interact with the app.</Text>
              </View>
            ) : (
              <View style={s.logList}>
                {trail.map((n, i) => {
                  const conf = KIND[n.kind] || { label: n.kind, icon: 'ellipse', color: theme.mute };
                  return (
                    <View key={`${n.at}-${i}`} style={s.logItem}>
                      <View style={[s.logIconWrap, { backgroundColor: `${conf.color}22` }]}>
                        <Ionicons name={conf.icon} size={15} color={conf.color} />
                      </View>

                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={s.logLabel}>{conf.label}</Text>
                          <Text style={s.logTime}>{ago(n.at)}</Text>
                        </View>
                        {n.name ? <Text style={s.logName}>{n.name}</Text> : null}
                        {n.detail ? <Text style={s.logDetail}>{n.detail}</Text> : null}
                        {n.device ? <Text style={s.logDevice}>{shortDevice(n.device)}</Text> : null}
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* USER MANAGEMENT MODAL */}
      <Modal visible={Boolean(openId && detail)} animationType="slide" transparent>
        <View style={s.modalOverlay}>
          <View style={s.modalDrawer}>
            {detail ? (
              <>
                <View style={s.modalHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.modalTitle}>{detail.person.name || 'Member Details'}</Text>
                    <Text style={s.modalSub}>ID: {detail.person.id}</Text>
                  </View>
                  <Pressable onPress={closePerson} style={s.modalCloseBtn}>
                    <Ionicons name="close" size={20} color={theme.ink} />
                  </Pressable>
                </View>

                <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 20 }}>
                  {/* Status Banner */}
                  <View style={s.modalStatusBanner}>
                    <Text style={s.modalStatusLabel}>Account Status:</Text>
                    <Text
                      style={[
                        s.modalStatusVal,
                        {
                          color:
                            detail.person.status === 'active'
                              ? theme.good
                              : detail.person.status === 'suspended'
                              ? theme.bad
                              : theme.warn,
                        },
                      ]}
                    >
                      {detail.person.status.toUpperCase()}
                    </Text>
                  </View>

                  {/* Actions Grid */}
                  <View style={s.actionGrid}>
                    {/* Primary Block/Unblock Button */}
                    <Pressable
                      onPress={() =>
                        runAction(
                          detail.person.id,
                          detail.person.status === 'suspended' ? 'resume' : 'pause',
                          '',
                          detail.person.status === 'suspended' ? 'User unblocked.' : 'User BLOCKED and sessions ended.',
                        )
                      }
                      style={[
                        s.btnModalAction,
                        detail.person.status === 'suspended' ? s.btnModalGood : s.btnModalBad,
                      ]}
                    >
                      <Ionicons
                        name={detail.person.status === 'suspended' ? 'shield-checkmark' : 'ban'}
                        size={16}
                        color="#fff"
                      />
                      <Text style={s.btnModalActionText}>
                        {detail.person.status === 'suspended' ? 'Unblock Member' : 'Block / Suspend Member'}
                      </Text>
                    </Pressable>

                    {/* End all devices */}
                    <Pressable
                      onPress={() => runAction(detail.person.id, 'signout', '', 'All device sessions revoked.')}
                      style={s.btnModalSecondary}
                    >
                      <Ionicons name="power-outline" size={16} color={theme.soft} />
                      <Text style={s.btnModalSecondaryText}>Revoke All Sessions</Text>
                    </Pressable>

                    {/* Reset password */}
                    <Pressable onPress={() => setShowPass(!showPass)} style={s.btnModalSecondary}>
                      <Ionicons name="key-outline" size={16} color={theme.soft} />
                      <Text style={s.btnModalSecondaryText}>Set Password</Text>
                    </Pressable>

                    {/* Read Shelf */}
                    <Pressable
                      onPress={async () => {
                        if (!writing) {
                          setWriting(await personWriting(detail.person.id));
                        }
                        setShowWriting(!showWriting);
                      }}
                      style={s.btnModalSecondary}
                    >
                      <Ionicons name="document-text-outline" size={16} color={theme.soft} />
                      <Text style={s.btnModalSecondaryText}>
                        {showWriting ? 'Hide Content' : 'Inspect Saved Writing'}
                      </Text>
                    </Pressable>
                  </View>

                  {/* Password input row if expanded */}
                  {showPass ? (
                    <View style={s.expandCard}>
                      <Text style={s.expandLabel}>Assign New Password</Text>
                      <TextInput
                        value={newPass}
                        onChangeText={setNewPass}
                        placeholder="Type at least 8 characters with letters & numbers"
                        placeholderTextColor={theme.mute}
                        secureTextEntry
                        style={s.doorInput}
                      />
                      <Pressable
                        onPress={() => {
                          runAction(detail.person.id, 'password', newPass, 'Password updated.');
                          setNewPass('');
                          setShowPass(false);
                        }}
                        style={s.btnPrimary}
                      >
                        <Text style={s.btnPrimaryText}>Update Password</Text>
                      </Pressable>
                    </View>
                  ) : null}

                  {/* Content inspect if expanded */}
                  {showWriting && writing ? (
                    <View style={s.expandCard}>
                      <Text style={s.expandLabel}>Stored Writing Content ({size(writing.bytes)})</Text>
                      <Text style={s.expandSub}>Revision: {writing.rev} · Kept at: {ago(writing.keptAt)}</Text>
                      <ScrollView style={{ maxHeight: 200, marginTop: 8 }}>
                        <Text style={s.rawText}>
                          {JSON.stringify(writing.data, null, 2)}
                        </Text>
                      </ScrollView>
                    </View>
                  ) : null}

                  {/* Active Sessions */}
                  <View style={{ gap: 8 }}>
                    <Text style={s.sectionSubHeader}>Active Devices ({detail.sessions.length})</Text>
                    {detail.sessions.length === 0 ? (
                      <Text style={s.emptySub}>No active sessions logged for this user.</Text>
                    ) : (
                      detail.sessions.map((sess, idx) => (
                        <View key={idx} style={s.sessionRow}>
                          <Ionicons name="phone-portrait" size={16} color={theme.cyan} />
                          <View style={{ flex: 1 }}>
                            <Text style={s.sessionDevice}>{shortDevice(sess.device)}</Text>
                            <Text style={s.sessionTime}>
                              Active {ago(sess.seenAt)} · Signed in {ago(sess.createdAt)}
                            </Text>
                          </View>
                        </View>
                      ))
                    )}
                  </View>

                  {/* Danger Zone: Delete user */}
                  <View style={s.dangerZone}>
                    <Text style={s.dangerTitle}>Danger Zone</Text>
                    <Text style={s.dangerSub}>
                      Permanently purge this member account, all active sessions, and associated cloud media.
                    </Text>
                    {askDelete ? (
                      <View style={{ gap: 8, marginTop: 8 }}>
                        <Text style={s.dangerHint}>
                          Type <Text style={{ color: theme.bad }}>{detail.person.email || detail.person.id}</Text> to confirm:
                        </Text>
                        <TextInput
                          value={deleteText}
                          onChangeText={setDeleteText}
                          placeholder="Type confirmation address"
                          placeholderTextColor={theme.mute}
                          style={s.dangerInput}
                        />
                        <Pressable
                          onPress={() => runAction(detail.person.id, 'delete', deleteText, 'Account permanently purged.')}
                          style={s.btnDeletePermanent}
                        >
                          <Text style={s.btnDeletePermanentText}>Confirm Permanent Deletion</Text>
                        </Pressable>
                      </View>
                    ) : (
                      <Pressable onPress={() => setAskDelete(true)} style={s.btnDeleteInit}>
                        <Ionicons name="trash" size={14} color={theme.bad} />
                        <Text style={s.btnDeleteInitText}>Purge Member Account</Text>
                      </Pressable>
                    )}
                  </View>
                </ScrollView>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* MASTER SECURITY & RECOVERY MODAL */}
      <Modal visible={showSecurityModal} animationType="slide" transparent>
        <View style={s.modalOverlay}>
          <View style={[s.modalDrawer, { maxWidth: 520 }]}>
            <View style={s.modalHeader}>
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={[s.brandIcon, { width: 34, height: 34 }]}>
                  <Ionicons name="key" size={18} color={theme.accent} />
                </View>
                <View>
                  <Text style={s.modalTitle}>Master Key & Recovery</Text>
                  <Text style={s.modalSub}>Manage admin authentication & emergency codes</Text>
                </View>
              </View>
              <Pressable onPress={() => setShowSecurityModal(false)} style={s.modalCloseBtn}>
                <Ionicons name="close" size={20} color={theme.ink} />
              </Pressable>
            </View>

            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 22, gap: 20 }}>
              {/* Change Password Card */}
              <View style={[s.card, { padding: 18, gap: 14 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="shield-checkmark" size={18} color={theme.accent} />
                  <Text style={{ color: theme.ink, fontSize: 15, fontFamily: fonts.semibold }}>
                    Change Master Admin Password
                  </Text>
                </View>
                <Text style={{ color: theme.mute, fontSize: 13, lineHeight: 18 }}>
                  Updates the password stored on the server at <Text style={{ color: theme.accent }}>data/admin.key</Text>. Takes effect immediately across all sessions.
                </Text>

                <View style={{ gap: 10 }}>
                  <TextInput
                    value={changeOldPass}
                    onChangeText={setChangeOldPass}
                    placeholder="Current Admin Password (optional verification)"
                    placeholderTextColor={theme.mute}
                    autoCapitalize="none"
                    autoCorrect={false}
                    secureTextEntry
                    style={s.doorInput}
                  />

                  <TextInput
                    value={changeNewPass}
                    onChangeText={setChangeNewPass}
                    placeholder="New Admin Password (min 6 characters)"
                    placeholderTextColor={theme.mute}
                    autoCapitalize="none"
                    autoCorrect={false}
                    secureTextEntry
                    style={s.doorInput}
                  />

                  <TextInput
                    value={changeConfirmPass}
                    onChangeText={setChangeConfirmPass}
                    placeholder="Confirm New Password"
                    placeholderTextColor={theme.mute}
                    autoCapitalize="none"
                    autoCorrect={false}
                    secureTextEntry
                    onSubmitEditing={doChangePassword}
                    style={s.doorInput}
                  />
                </View>

                <Pressable
                  onPress={doChangePassword}
                  disabled={busy}
                  style={({ pressed }) => [
                    s.btnPrimary,
                    pressed ? s.btnPressed : null,
                    busy ? s.btnDisabled : null,
                  ]}
                >
                  {busy ? (
                    <ActivityIndicator color="#000" />
                  ) : (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Ionicons name="save" size={16} color="#000" />
                      <Text style={s.btnPrimaryText}>Save New Admin Password</Text>
                    </View>
                  )}
                </Pressable>
              </View>

              {/* Emergency Recovery Code Card */}
              <View style={[s.card, { padding: 18, gap: 14 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="lock-open" size={18} color={theme.good} />
                  <Text style={{ color: theme.ink, fontSize: 15, fontFamily: fonts.semibold }}>
                    Emergency Recovery Code
                  </Text>
                </View>

                <Text style={{ color: theme.mute, fontSize: 13, lineHeight: 18 }}>
                  Store this code in a secure location. If you ever forget your admin password while away from the server, you can use this code on the admin login screen to reset it at any time.
                </Text>

                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: '#13151b',
                    padding: 14,
                    borderRadius: radius.xs,
                    borderWidth: 1,
                    borderColor: 'rgba(255,255,255,0.08)',
                  }}
                >
                  <Text style={{ color: theme.accent, fontSize: 16, fontFamily: 'monospace', letterSpacing: 1.5 }}>
                    {serverRecoveryCode || 'REC-****-****'}
                  </Text>
                  <Pressable
                    onPress={() => {
                      if (serverRecoveryCode && typeof navigator !== 'undefined' && navigator.clipboard) {
                        navigator.clipboard.writeText(serverRecoveryCode);
                        setCopiedCode(true);
                        setTimeout(() => setCopiedCode(false), 2500);
                      }
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      backgroundColor: 'rgba(255,255,255,0.08)',
                      paddingHorizontal: 12,
                      paddingVertical: 7,
                      borderRadius: radius.xs,
                    }}
                  >
                    <Ionicons
                      name={copiedCode ? 'checkmark-circle' : 'copy'}
                      size={15}
                      color={copiedCode ? theme.good : theme.ink}
                    />
                    <Text style={{ color: copiedCode ? theme.good : theme.ink, fontSize: 12, fontFamily: fonts.medium }}>
                      {copiedCode ? 'Copied!' : 'Copy Code'}
                    </Text>
                  </Pressable>
                </View>

                <View
                  style={{
                    backgroundColor: 'rgba(56, 189, 248, 0.08)',
                    borderColor: 'rgba(56, 189, 248, 0.25)',
                    borderWidth: 1,
                    borderRadius: radius.xs,
                    padding: 12,
                    gap: 6,
                  }}
                >
                  <Text style={{ color: theme.cyan, fontSize: 12.5, fontFamily: fonts.medium }}>
                    Terminal Reset Command:
                  </Text>
                  <Text style={{ color: theme.ink, fontSize: 12, fontFamily: 'monospace' }}>
                    ./reset-admin-key.sh "YourNewPassword"
                  </Text>
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ------------------------------------------------------------- Styles
const s = StyleSheet.create({
  card: {
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: radius.sm,
  },
  page: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  doorCenter: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  doorCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: theme.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 28,
    alignItems: 'center',
    gap: 12,
  },
  badgeFlame: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: theme.accentGlow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  doorEyebrow: {
    fontSize: 10,
    letterSpacing: 2.5,
    fontFamily: fonts.semibold,
    color: theme.accent,
  },
  doorTitle: {
    fontSize: 22,
    fontFamily: fonts.semibold,
    color: theme.ink,
    textAlign: 'center',
  },
  doorSub: {
    fontSize: 13,
    color: theme.soft,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 10,
  },
  doorInput: {
    width: '100%',
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: radius.xs,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: theme.ink,
    fontFamily: 'monospace',
  },
  doorHint: {
    fontSize: 11.5,
    color: theme.mute,
    marginTop: 8,
  },
  bannerError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.badBg,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.xs,
    width: '100%',
  },
  bannerErrorText: {
    fontSize: 12,
    color: theme.bad,
    flex: 1,
  },

  // Navbar
  navbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: theme.card,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  navLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  brandIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.accentGlow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 16,
    fontFamily: fonts.semibold,
    color: theme.ink,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.goodBg,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  pulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.good,
  },
  livePillText: {
    fontSize: 10.5,
    fontFamily: fonts.semibold,
    color: theme.good,
  },
  navMeta: {
    fontSize: 11,
    color: theme.mute,
  },
  navRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  btnPrimarySm: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.xs,
    backgroundColor: theme.accent,
  },
  btnPrimarySmText: {
    fontSize: 12.5,
    color: '#000',
    fontFamily: fonts.semibold,
  },
  btnGhost: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.xs,
    backgroundColor: theme.surface,
  },
  btnGhostText: {
    fontSize: 12.5,
    color: theme.soft,
    fontFamily: fonts.medium,
  },
  btnDangerOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.xs,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    backgroundColor: theme.badBg,
  },
  btnDangerOutlineText: {
    fontSize: 12.5,
    color: theme.bad,
    fontFamily: fonts.medium,
  },

  // Alert Banners
  alertBoxBad: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.badBg,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(239, 68, 68, 0.2)',
  },
  alertTextBad: {
    fontSize: 13,
    color: theme.bad,
  },
  alertBoxGood: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.goodBg,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(16, 185, 129, 0.2)',
  },
  alertTextGood: {
    fontSize: 13,
    color: theme.good,
  },

  // Tab bar
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    backgroundColor: theme.card,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
    overflow: 'hidden',
  },
  tabItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabItemActive: {
    borderBottomColor: theme.accent,
  },
  tabLabel: {
    fontSize: 13,
    fontFamily: fonts.medium,
    color: theme.mute,
  },
  tabLabelActive: {
    color: theme.ink,
    fontFamily: fonts.semibold,
  },

  contentContainer: {
    padding: 20,
    maxWidth: 1100,
    width: '100%',
    alignSelf: 'center',
  },

  // KPI Grid
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  kpiCard: {
    flex: 1,
    minWidth: 200,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: radius.sm,
    padding: 16,
    gap: 6,
  },
  kpiTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kpiLabel: {
    fontSize: 10,
    letterSpacing: 1.5,
    fontFamily: fonts.semibold,
    color: theme.mute,
  },
  kpiVal: {
    fontSize: 26,
    fontFamily: fonts.semibold,
    color: theme.ink,
  },
  kpiSub: {
    fontSize: 12,
    color: theme.soft,
  },

  // Charts
  chartBox: {
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: radius.sm,
    padding: 18,
    gap: 6,
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  chartTitle: {
    fontSize: 15,
    fontFamily: fonts.semibold,
    color: theme.ink,
  },
  chartSubtitle: {
    fontSize: 12,
    color: theme.mute,
  },
  chartLegend: {
    flexDirection: 'row',
    gap: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
    color: theme.soft,
  },

  twoCol: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },

  // Ratio bar
  ratioBarWrap: {
    height: 10,
    borderRadius: 5,
    backgroundColor: theme.surface,
    flexDirection: 'row',
    overflow: 'hidden',
    marginVertical: 14,
  },
  ratioBar: {
    height: '100%',
  },
  statList: {
    gap: 10,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 12.5,
    color: theme.soft,
  },
  statVal: {
    fontSize: 13,
    fontFamily: fonts.medium,
  },
  meterTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.surface,
    overflow: 'hidden',
  },
  meterFill: {
    height: '100%',
    borderRadius: 3,
  },

  // Search & Filter
  searchBarWrap: {
    gap: 12,
  },
  searchInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: radius.sm,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: theme.ink,
  },
  filterPillGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  filterPillActive: {
    backgroundColor: theme.accentGlow,
    borderColor: theme.accent,
  },
  filterPillText: {
    fontSize: 12,
    color: theme.soft,
    fontFamily: fonts.medium,
  },
  filterPillTextActive: {
    color: theme.accent,
    fontFamily: fonts.semibold,
  },

  // User card
  userCard: {
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: radius.sm,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 16,
    flexWrap: 'wrap',
  },
  userCardBlocked: {
    borderColor: 'rgba(239, 68, 68, 0.35)',
    backgroundColor: 'rgba(239, 68, 68, 0.04)',
  },
  userCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 260,
  },
  userAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userAvatarText: {
    fontSize: 17,
    fontFamily: fonts.semibold,
    color: '#fff',
  },
  userName: {
    fontSize: 14.5,
    fontFamily: fonts.semibold,
    color: theme.ink,
  },
  badgePill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  badgePillActive: {
    backgroundColor: theme.goodBg,
  },
  badgePillBlocked: {
    backgroundColor: theme.badBg,
  },
  badgePillPending: {
    backgroundColor: theme.warnBg,
  },
  badgePillText: {
    fontSize: 10,
    fontFamily: fonts.semibold,
    letterSpacing: 0.5,
  },
  badgePillNeutral: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: theme.surface,
  },
  badgePillNeutralText: {
    fontSize: 10,
    color: theme.soft,
  },
  badgePillWarning: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: theme.warnBg,
  },
  userContact: {
    fontSize: 12,
    color: theme.soft,
  },
  userMeta: {
    fontSize: 11,
    color: theme.mute,
  },
  userCardRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  btnAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.xs,
    borderWidth: 1,
  },
  btnBlock: {
    backgroundColor: theme.badBg,
    borderColor: 'rgba(239, 68, 68, 0.4)',
  },
  btnUnblock: {
    backgroundColor: theme.goodBg,
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  btnActionText: {
    fontSize: 12,
    fontFamily: fonts.medium,
  },
  btnManage: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.surface,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.xs,
  },
  btnManageText: {
    fontSize: 12,
    color: theme.ink,
    fontFamily: fonts.medium,
  },

  // Post Card
  postCard: {
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: radius.sm,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  postIntentPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  postIntentText: {
    fontSize: 9.5,
    fontFamily: fonts.semibold,
    color: theme.accent,
    letterSpacing: 0.5,
  },
  postAuthor: {
    fontSize: 12.5,
    fontFamily: fonts.medium,
    color: theme.ink,
  },
  postDate: {
    fontSize: 11.5,
    color: theme.mute,
  },
  postBody: {
    fontSize: 13,
    color: theme.soft,
    lineHeight: 18,
  },
  postStats: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  postStatText: {
    fontSize: 11,
    color: theme.soft,
  },
  btnDeletePost: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.badBg,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.xs,
  },
  btnDeletePostText: {
    fontSize: 11.5,
    color: theme.bad,
    fontFamily: fonts.medium,
  },

  // Audit Logs
  logList: {
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  logItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  logIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logLabel: {
    fontSize: 13,
    fontFamily: fonts.medium,
    color: theme.ink,
  },
  logTime: {
    fontSize: 11,
    color: theme.mute,
  },
  logName: {
    fontSize: 12,
    color: theme.accent,
  },
  logDetail: {
    fontSize: 12,
    color: theme.soft,
  },
  logDevice: {
    fontSize: 10.5,
    color: theme.mute,
    fontFamily: 'monospace',
  },

  // Section Headers
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: fonts.semibold,
    color: theme.ink,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: theme.mute,
  },
  sectionSubHeader: {
    fontSize: 13.5,
    fontFamily: fonts.semibold,
    color: theme.ink,
    marginTop: 4,
  },

  // Empty state
  emptyBox: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.card,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: theme.border,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontFamily: fonts.semibold,
    color: theme.ink,
  },
  emptySub: {
    fontSize: 12.5,
    color: theme.mute,
    textAlign: 'center',
  },

  // Buttons
  btnPrimary: {
    backgroundColor: theme.accent,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: radius.xs,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  btnPrimaryText: {
    color: '#000',
    fontFamily: fonts.semibold,
    fontSize: 13.5,
  },
  btnPressed: {
    opacity: 0.85,
  },
  btnDisabled: {
    opacity: 0.5,
  },

  // Modal Drawer
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalDrawer: {
    backgroundColor: theme.card,
    borderTopLeftRadius: radius.md,
    borderTopRightRadius: radius.md,
    borderTopWidth: 1,
    borderTopColor: theme.borderLight,
    maxHeight: '90%',
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: fonts.semibold,
    color: theme.ink,
  },
  modalSub: {
    fontSize: 11,
    color: theme.mute,
    fontFamily: 'monospace',
  },
  modalCloseBtn: {
    padding: 6,
    borderRadius: 15,
    backgroundColor: theme.surface,
  },
  modalStatusBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.surface,
    padding: 12,
    borderRadius: radius.xs,
  },
  modalStatusLabel: {
    fontSize: 13,
    color: theme.soft,
  },
  modalStatusVal: {
    fontSize: 13,
    fontFamily: fonts.semibold,
    letterSpacing: 0.5,
  },

  actionGrid: {
    gap: 8,
  },
  btnModalAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: radius.xs,
  },
  btnModalActionText: {
    fontSize: 13.5,
    fontFamily: fonts.semibold,
    color: '#fff',
  },
  btnModalGood: {
    backgroundColor: theme.good,
  },
  btnModalBad: {
    backgroundColor: theme.bad,
  },
  btnModalSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: radius.xs,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
  },
  btnModalSecondaryText: {
    fontSize: 12.5,
    color: theme.ink,
    fontFamily: fonts.medium,
  },

  expandCard: {
    backgroundColor: theme.surface,
    padding: 14,
    borderRadius: radius.xs,
    gap: 10,
  },
  expandLabel: {
    fontSize: 13,
    fontFamily: fonts.semibold,
    color: theme.ink,
  },
  expandSub: {
    fontSize: 11,
    color: theme.mute,
  },
  rawText: {
    fontSize: 11,
    color: theme.soft,
    fontFamily: 'monospace',
  },

  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.surface,
    padding: 10,
    borderRadius: radius.xs,
  },
  sessionDevice: {
    fontSize: 12.5,
    color: theme.ink,
  },
  sessionTime: {
    fontSize: 11,
    color: theme.mute,
  },

  dangerZone: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(239,68,68,0.25)',
    paddingTop: 16,
    gap: 8,
  },
  dangerTitle: {
    fontSize: 13,
    fontFamily: fonts.semibold,
    color: theme.bad,
  },
  dangerSub: {
    fontSize: 11.5,
    color: theme.mute,
    lineHeight: 16,
  },
  dangerHint: {
    fontSize: 12,
    color: theme.soft,
  },
  dangerInput: {
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.4)',
    borderRadius: radius.xs,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: theme.ink,
  },
  btnDeleteInit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: theme.badBg,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.xs,
  },
  btnDeleteInitText: {
    fontSize: 12,
    color: theme.bad,
    fontFamily: fonts.medium,
  },
  btnDeletePermanent: {
    backgroundColor: theme.bad,
    paddingVertical: 10,
    borderRadius: radius.xs,
    alignItems: 'center',
  },
  btnDeletePermanentText: {
    fontSize: 12.5,
    fontFamily: fonts.semibold,
    color: '#fff',
  },
});
