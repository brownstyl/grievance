// The back room.
//
// This address is not linked from anywhere in the app. It opens with one long
// key, kept on the machine that runs the service, and shows what a person
// looking after the place needs: who is here, what they left behind, what has
// happened lately, and the few things that can be done about it.
//
// It is deliberately plain: no moods, no photographs, no warmth. The room
// people grieve in is upstairs; this is the room with the light on and the
// door unlocked by a key.
import { useCallback, useEffect, useRef, useState } from 'react';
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

import {
  act,
  Action,
  AdminError,
  forgetToken,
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
  trail as readTrail,
  Writing,
} from '../src/admin';
import { prettyPhone } from '../src/auth/api';
import { fonts, radius, space } from '../src/theme';

/**
 * The panel brings its own colours. It is a working room, and it should look
 * the same at two in the morning whatever the app upstairs is set to.
 */
const panel = {
  bg: '#12100e',
  card: '#1b1815',
  cardUp: '#221e1a',
  line: '#302a24',
  ink: '#f3ece2',
  soft: '#c0b5a8',
  mute: '#8a7f74',
  key: '#e0b57f',
  good: '#8fbd9a',
  warn: '#dfae6b',
  bad: '#d88477',
};

function ago(iso?: string) {
  if (!iso) return 'never';
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t) || t === 0) return 'never';
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24);
  if (d < 31) return `${d} day${d === 1 ? '' : 's'} ago`;
  return `${Math.round(d / 30)} months ago`;
}

function size(bytes: number) {
  if (!bytes) return '0 bytes';
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** One of something is not "1 posts": the count and the word agree. */
function many(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

const KIND: Record<string, string> = {
  'account.created': 'A new account',
  'account.verified': 'Number confirmed',
  'account.unverified': 'Number unconfirmed',
  'account.paused': 'Account paused',
  'account.resumed': 'Account opened again',
  'account.refused': 'Turned away at the door',
  'account.password': 'Password changed',
  'account.deleted': 'Account deleted',
  'session.opened': 'Signed in',
  'session.closed': 'Signed out',
  'session.ended': 'Devices ended',
  'writing.kept': 'Writing kept',
  'media.kept': 'Photo or video kept',
  'admin.opened': 'Panel opened',
  'admin.denied': 'Key refused',
};

function kindOf(note: Note) {
  return KIND[note.kind] ?? note.kind;
}

/** A user agent is a sentence about a browser; only the first clause is useful. */
function shortDevice(ua?: string) {
  if (!ua) return 'a device that did not say';
  const cut = ua.split(')')[0];
  const text = cut.replace(/^Mozilla\/5\.0 \(/, '').replace(/^\(/, '');
  return text.length > 46 ? `${text.slice(0, 46)}...` : text;
}

function statusLabel(status: string) {
  if (status === 'active') return 'Active';
  if (status === 'pending') return 'Waiting';
  if (status === 'suspended' || status === 'paused') return 'Paused';
  return status || 'Unknown';
}

function statusTone(status: string) {
  if (status === 'active') return panel.good;
  if (status === 'pending') return panel.warn;
  return panel.bad;
}

export default function AdminScreen() {
  const [token, setToken] = useState(() => heldToken());
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const [counts, setCounts] = useState<Overview | null>(null);
  const [list, setList] = useState<Person[]>([]);
  const [q, setQ] = useState('');
  const [trail, setTrail] = useState<Note[]>([]);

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
  };

  const load = useCallback(async (search: string) => {
    const [o, p, t] = await Promise.all([
      readOverview(),
      readPeople(search),
      readTrail(80),
    ]);
    setCounts(o);
    setList(p.people);
    setTrail(t.events);
  }, []);

  // The panel reloads when it is first opened, and again whenever the search
  // grows or shrinks. A kept token that the service has forgotten is dropped
  // by the wire itself, so the key door comes back rather than an empty room.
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
          setError('That key has expired. Open the panel again.');
        } else {
          setError(err instanceof Error ? err.message : 'The panel could not load.');
        }
      }
    };
    const timer = setTimeout(run, q ? 260 : 0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [token, q, load]);

  const openTheDoor = async () => {
    if (busy) return;
    if (key.trim().length < 12) {
      setError('The key is longer than that.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const out = await openPanel(key.trim());
      setKey('');
      setToken(heldToken());
      say(`The panel is open until ${new Date(out.expiresAt).toLocaleString()}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That key did not work.');
    } finally {
      setBusy(false);
    }
  };

  const lock = async () => {
    try {
      await lockPanel();
    } catch {
      // Locking is local first: the token is gone even if the service is asleep.
    }
    forgetToken();
    setToken('');
    setCounts(null);
    setList([]);
    setTrail([]);
    closePerson();
    setNote(null);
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
      // A person who was deleted from another tab is not a person any more.
      // Closing the card is better than an empty frame with a spinner in it.
      setError(err instanceof Error ? err.message : 'That person could not be opened.');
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
    const [d, t] = await Promise.all([personDetail(id), readTrail(80)]);
    setDetail(d);
    setTrail(t.events);
    setList((old) =>
      old.map((p) => (p.id === d.person.id ? { ...p, ...d.person } : p)),
    );
  };

  const runAction = async (id: string, action: Action, value = '', says = 'Done.') => {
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
      setError(err instanceof Error ? err.message : 'That could not be done.');
    } finally {
      setBusy(false);
    }
  };

  const readWriting = async (id: string) => {
    if (showWriting) {
      setShowWriting(false);
      return;
    }
    if (!writing) {
      try {
        setWriting(await personWriting(id));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Their writing could not be read.');
        return;
      }
    }
    setShowWriting(true);
  };

  if (!token) {
    return (
      <View style={s.page}>
        <ScrollView contentContainerStyle={s.doorWrap}>
          <View style={s.doorCard}>
            <Text style={s.eyebrow}>THE BACK ROOM</Text>
            <Text style={s.doorTitle}>One key, and the room opens.</Text>
            <Text style={s.body}>
              The key is not a password and does not belong to anyone. It is written in
              server/data/admin.key on the machine that runs the service, or set as
              SWM_ADMIN_KEY if it was kept outside the folder. It stays open for twelve
              hours, then asks again.
            </Text>

            <TextInput
              value={key}
              onChangeText={setKey}
              placeholder="Paste the key"
              placeholderTextColor={panel.mute}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              onSubmitEditing={openTheDoor}
              style={s.input}
              accessibilityLabel="The panel key"
            />

            {error ? <Text style={s.bad}>{error}</Text> : null}

            <Pressable
              onPress={openTheDoor}
              accessibilityRole="button"
              accessibilityLabel="Open the panel"
              style={[s.primary, busy && s.dim]}
            >
              {busy ? (
                <ActivityIndicator color={panel.bg} />
              ) : (
                <Text style={s.primaryText}>Open the panel</Text>
              )}
            </Pressable>

            <Text style={s.fine}>
              Nothing here reads anyone's password. Only the digest of one is kept, and the
              panel cannot turn it back into letters.
            </Text>
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={s.page}>
      <ScrollView contentContainerStyle={s.wrap}>
        <View style={s.head}>
          <View style={{ flex: 1 }}>
            <Text style={s.eyebrow}>THE BACK ROOM</Text>
            <Text style={s.title}>Everyone here, at a glance.</Text>
            <Text style={s.fine}>
              Opened {counts ? counts.uptime : 'a moment'} ago. Last refreshed just now.
            </Text>
          </View>
          <Pressable
            onPress={lock}
            accessibilityRole="button"
            accessibilityLabel="Lock the panel"
            style={s.ghost}
          >
            <Text style={s.ghostText}>Lock the panel</Text>
          </Pressable>
        </View>

        {error ? <Text style={s.bad}>{error}</Text> : null}
        {note ? <Text style={s.good}>{note}</Text> : null}

        {counts ? (
          <View style={s.tiles}>
            <Tile label="People" value={String(counts.people)} />
            <Tile label="Active" value={String(counts.active)} tone={panel.good} />
            <Tile label="Never confirmed" value={String(counts.waiting)} tone={panel.warn} />
            <Tile label="Paused" value={String(counts.paused)} tone={panel.bad} />
            <Tile label="Devices signed in" value={String(counts.devices)} />
            <Tile label="Shelves with writing" value={String(counts.shelves)} />
            <Tile label="Posts" value={String(counts.posts)} />
            <Tile label="Comments" value={String(counts.comments)} />
            <Tile label="Photos" value={String(counts.photos)} />
            <Tile label="Videos" value={String(counts.videos)} />
            <Tile
              label={`Files on disk (${counts.media.files})`}
              value={size(counts.media.bytes)}
            />
            <Tile label="Circles" value={String(counts.circles)} />
            <Tile label="Events kept" value={String(counts.events)} />
          </View>
        ) : (
          <View style={s.loading}>
            <ActivityIndicator color={panel.key} />
            <Text style={s.fine}>Reading the room.</Text>
          </View>
        )}

        <View style={s.section}>
          <Text style={s.sectionTitle}>People</Text>
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Find someone by name, address or number"
            placeholderTextColor={panel.mute}
            autoCapitalize="none"
            autoCorrect={false}
            style={s.input}
            accessibilityLabel="Find someone"
          />

          {list.length === 0 ? (
            <Text style={s.fine}>Nobody matches that. Clear the line to see everyone.</Text>
          ) : (
            <View style={{ gap: 8 }}>
              {list.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => openPerson(p.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${p.name || p.email || p.id}`}
                  style={({ pressed }) => [s.row, pressed ? s.rowHover : null]}
                >
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Text style={s.name}>{p.name || 'No name yet'}</Text>
                      <View style={[s.chip, { borderColor: statusTone(p.status) }]}>
                        <Text style={[s.chipText, { color: statusTone(p.status) }]}>
                          {statusLabel(p.status)}
                        </Text>
                      </View>
                      {!p.phoneVerified && p.phone ? (
                        <View style={[s.chip, { borderColor: panel.warn }]}>
                          <Text style={[s.chipText, { color: panel.warn }]}>Number not confirmed</Text>
                        </View>
                      ) : null}
                      {p.google ? (
                        <View style={[s.chip, { borderColor: panel.line }]}>
                          <Text style={[s.chipText, { color: panel.soft }]}>Google</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={s.meta}>
                      {[p.email, p.phone ? prettyPhone(p.phone) : ''].filter(Boolean).join('  /  ') ||
                        'No address on file'}
                    </Text>
                    <Text style={s.meta}>
                      {p.shelf.exists
                        ? `${many(p.shelf.posts, 'post')}, ${many(p.shelf.comments, 'comment')}, ${many(p.shelf.photos, 'photo')}, ${many(p.shelf.videos, 'video')}, ${size(p.shelf.bytes)}`
                        : 'Nothing written yet'}
                      {`   ·   ${p.devices} device${p.devices === 1 ? '' : 's'}   ·   seen ${ago(p.lastSeen)}`}
                    </Text>
                  </View>
                  <Text style={s.open}>Open</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>What has happened</Text>
          <Text style={s.fine}>
            Newest first. Sign ups, sign ins, writing kept, photos kept, and everything the
            panel does.
          </Text>
          {trail.length === 0 ? (
            <Text style={s.fine}>Nothing yet. The trail starts with the first sign up.</Text>
          ) : (
            <View style={{ gap: 6 }}>
              {trail.map((n, i) => (
                <View key={`${n.at}-${n.kind}-${i}`} style={s.noteRow}>
                  <Text style={s.noteWhen}>{ago(n.at)}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.noteKind}>
                      {kindOf(n)}
                      {n.name ? <Text style={s.noteName}>{`   ${n.name}`}</Text> : null}
                    </Text>
                    {n.detail ? <Text style={s.meta}>{n.detail}</Text> : null}
                    {n.device && n.kind.startsWith('session') ? (
                      <Text style={s.meta}>{shortDevice(n.device)}</Text>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={s.foot}>
          <Text style={s.fine}>
            Anything done here is written into the same trail as everything else. Nothing can
            be quietly changed.
          </Text>
        </View>
      </ScrollView>

      <Modal
        visible={Boolean(openId)}
        transparent
        animationType="fade"
        onRequestClose={closePerson}
      >
        <View style={s.veil}>
          <View style={s.card}>
            {detail ? (
              <ScrollView contentContainerStyle={s.cardBody}>
                <View style={s.cardHead}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={s.cardName}>{detail.person.name || 'No name yet'}</Text>
                    <Text style={s.meta}>
                      {[detail.person.email, detail.person.phone ? prettyPhone(detail.person.phone) : '']
                        .filter(Boolean)
                        .join('  /  ') || 'No address on file'}
                    </Text>
                    <Text style={s.meta}>
                      Made {ago(detail.person.createdAt)}   ·   last seen {ago(detail.person.lastSeen)}
                    </Text>
                  </View>
                  <Pressable
                    onPress={closePerson}
                    accessibilityRole="button"
                    accessibilityLabel="Close this person"
                    style={s.ghost}
                  >
                    <Text style={s.ghostText}>Close</Text>
                  </Pressable>
                </View>

                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <View style={[s.chip, { borderColor: statusTone(detail.person.status) }]}>
                    <Text style={[s.chipText, { color: statusTone(detail.person.status) }]}>
                      {statusLabel(detail.person.status)}
                    </Text>
                  </View>
                  <View style={[s.chip, { borderColor: panel.line }]}>
                    <Text style={[s.chipText, { color: panel.soft }]}>
                      {detail.person.phoneVerified ? 'Number confirmed' : 'Number not confirmed'}
                    </Text>
                  </View>
                  <View style={[s.chip, { borderColor: panel.line }]}>
                    <Text style={[s.chipText, { color: panel.soft }]}>
                      {detail.person.hasPassword ? 'Has a password' : 'No password'}
                    </Text>
                  </View>
                  {detail.person.google ? (
                    <View style={[s.chip, { borderColor: panel.line }]}>
                      <Text style={[s.chipText, { color: panel.soft }]}>Google</Text>
                    </View>
                  ) : null}
                </View>

                <View style={s.tiles}>
                  <Tile label="Posts" value={String(detail.person.shelf.posts)} small />
                  <Tile label="Comments" value={String(detail.person.shelf.comments)} small />
                  <Tile label="Photos" value={String(detail.person.shelf.photos)} small />
                  <Tile label="Videos" value={String(detail.person.shelf.videos)} small />
                  <Tile label="Shelf size" value={size(detail.person.shelf.bytes)} small />
                  <Tile label="Devices" value={String(detail.sessions.length)} small />
                </View>

                <Text style={s.blockTitle}>What can be done</Text>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Btn
                    label={detail.person.phoneVerified ? 'Mark number unconfirmed' : 'Confirm the number'}
                    onPress={() =>
                      runAction(
                        detail.person.id,
                        detail.person.phoneVerified ? 'unverify' : 'verify',
                        '',
                        detail.person.phoneVerified
                          ? 'The number is marked unconfirmed.'
                          : 'The number is confirmed, and the account is opened.',
                      )
                    }
                  />
                  <Btn
                    label={
                      detail.person.status === 'suspended' || detail.person.status === 'paused'
                        ? 'Open the account again'
                        : 'Pause the account'
                    }
                    tone={
                      detail.person.status === 'suspended' || detail.person.status === 'paused'
                        ? 'plain'
                        : 'danger'
                    }
                    onPress={() =>
                      runAction(
                        detail.person.id,
                        detail.person.status === 'suspended' || detail.person.status === 'paused'
                          ? 'resume'
                          : 'pause',
                        '',
                        detail.person.status === 'suspended' || detail.person.status === 'paused'
                          ? 'The account can sign in again.'
                          : 'The account is paused. Its devices stopped working.',
                      )
                    }
                  />
                  <Btn
                    label="Sign every device out"
                    onPress={() =>
                      runAction(
                        detail.person.id,
                        'signout',
                        '',
                        'Every device for this account is signed out.',
                      )
                    }
                  />
                  <Btn
                    label={showPass ? 'Keep the password as it is' : 'Set a new password'}
                    onPress={() => setShowPass((v) => !v)}
                  />
                  <Btn
                    label={showWriting ? 'Hide their writing' : 'Read their writing'}
                    onPress={() => readWriting(detail.person.id)}
                  />
                  <Btn label="Delete this account" tone="danger" onPress={() => setAskDelete(true)} />
                </View>

                {showPass ? (
                  <View style={s.actionBox}>
                    <Text style={s.blockTitle}>A new password</Text>
                    <Text style={s.fine}>
                      Only for someone locked out who asked for help. Every device they had open
                      is signed out when this is set, and they sign in with the new one.
                    </Text>
                    <TextInput
                      value={newPass}
                      onChangeText={setNewPass}
                      placeholder="At least eight characters"
                      placeholderTextColor={panel.mute}
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={s.input}
                      accessibilityLabel="A new password for this person"
                    />
                    <Btn
                      label="Set it"
                      tone="key"
                      onPress={() => {
                        runAction(
                          detail.person.id,
                          'password',
                          newPass,
                          'The password is set and their devices are signed out.',
                        ).then(() => {
                          setNewPass('');
                          setShowPass(false);
                        });
                      }}
                    />
                  </View>
                ) : null}

                {askDelete ? (
                  <View style={[s.actionBox, { borderColor: panel.bad }]}>
                    <Text style={s.blockTitle}>This cannot be undone</Text>
                    <Text style={s.fine}>
                      Their account, their writing and their photos are removed from this
                      machine. Type their whole address to confirm.
                    </Text>
                    <TextInput
                      value={deleteText}
                      onChangeText={setDeleteText}
                      placeholder={detail.person.email || detail.person.id}
                      placeholderTextColor={panel.mute}
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={s.input}
                      accessibilityLabel="Type the address to confirm"
                    />
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                      <Btn
                        label="Delete the account and everything with it"
                        tone="danger"
                        onPress={() =>
                          runAction(
                            detail.person.id,
                            'delete',
                            deleteText,
                            'The account is gone, with its writing and its photos.',
                          )
                        }
                      />
                      <Btn label="Keep it" onPress={() => setAskDelete(false)} />
                    </View>
                  </View>
                ) : null}

                {showWriting && writing ? (
                  <View style={s.actionBox}>
                    <Text style={s.blockTitle}>Their writing</Text>
                    <Text style={s.fine}>
                      Revision {writing.rev}, {size(writing.bytes)}, kept {ago(writing.keptAt)}.
                    </Text>
                    {(writing.data?.posts ?? []).length === 0 ? (
                      <Text style={s.fine}>Nothing has been written on this shelf.</Text>
                    ) : (
                      (writing.data.posts ?? []).map((post) => (
                        <View key={post.id} style={s.post}>
                          <Text style={s.postBody}>
                            {post.hidden ? 'Hidden by them, still kept.' : post.body || 'A post with no words.'}
                          </Text>
                          <Text style={s.meta}>
                            {ago(post.createdAt)}
                            {post.media?.length ? `   ·   ${post.media.length} attached` : ''}
                            {post.comments?.length
                              ? `   ·   ${post.comments.length} comment${post.comments.length === 1 ? '' : 's'}`
                              : ''}
                          </Text>
                          {(post.comments ?? []).map((c) => (
                            <Text key={c.id} style={s.comment}>
                              {c.parentId ? '   ' : ''}
                              {c.body || 'A comment with no words.'}
                            </Text>
                          ))}
                        </View>
                      ))
                    )}
                  </View>
                ) : null}

                <Text style={s.blockTitle}>Devices signed in</Text>
                {detail.sessions.length === 0 ? (
                  <Text style={s.fine}>No device is signed in right now.</Text>
                ) : (
                  detail.sessions.map((d, i) => (
                    <View key={`${d.createdAt}-${i}`} style={s.smallRow}>
                      <Text style={s.meta}>{shortDevice(d.device)}</Text>
                      <Text style={s.meta}>
                        opened {ago(d.createdAt)}   ·   last seen {ago(d.seenAt)}   ·   ends{' '}
                        {new Date(d.expiresAt).toLocaleDateString()}
                      </Text>
                    </View>
                  ))
                )}

                <Text style={s.blockTitle}>Their trail</Text>
                {detail.activity.length === 0 ? (
                  <Text style={s.fine}>Nothing has happened here yet.</Text>
                ) : (
                  detail.activity.map((n, i) => (
                    <View key={`${n.at}-${i}`} style={s.noteRow}>
                      <Text style={s.noteWhen}>{ago(n.at)}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={s.noteKind}>{kindOf(n)}</Text>
                        {n.detail ? <Text style={s.meta}>{n.detail}</Text> : null}
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>
            ) : (
              <View style={s.loading}>
                <ActivityIndicator color={panel.key} />
                <Text style={s.fine}>Opening this person.</Text>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ---------------------------------------------------------------- pieces

function Tile({
  label,
  value,
  tone,
  small,
}: {
  label: string;
  value: string;
  tone?: string;
  small?: boolean;
}) {
  return (
    <View style={[s.tile, small ? s.tileSmall : null]}>
      <Text style={[s.tileValue, small ? s.tileValueSmall : null, tone ? { color: tone } : null]}>
        {value}
      </Text>
      <Text style={s.tileLabel}>{label}</Text>
    </View>
  );
}

function Btn({
  label,
  onPress,
  tone = 'plain',
  disabled,
}: {
  label: string;
  onPress: () => void;
  tone?: 'plain' | 'danger' | 'key';
  disabled?: boolean;
}) {
  const colour =
    tone === 'danger' ? panel.bad : tone === 'key' ? panel.key : panel.soft;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        s.btn,
        { borderColor: colour },
        pressed ? { backgroundColor: panel.cardUp } : null,
        disabled ? s.dim : null,
      ]}
    >
      <Text style={[s.btnText, { color: colour }]}>{label}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------- styles

const s = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: panel.bg,
  },
  doorWrap: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  doorCard: {
    width: '100%',
    maxWidth: 470,
    backgroundColor: panel.card,
    borderWidth: 1,
    borderColor: panel.line,
    borderRadius: radius.lg,
    padding: 26,
    gap: 14,
  },
  doorTitle: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 38,
    color: panel.ink,
  },
  eyebrow: {
    fontFamily: fonts.semibold,
    fontSize: 10,
    letterSpacing: 1.8,
    color: panel.key,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 34,
    color: panel.ink,
    marginTop: 4,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: panel.soft,
  },
  fine: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    color: panel.mute,
  },
  meta: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: panel.mute,
  },
  name: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: panel.ink,
  },
  open: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    letterSpacing: 0.6,
    color: panel.key,
  },
  bad: {
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 19,
    color: panel.bad,
  },
  good: {
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 19,
    color: panel.good,
  },
  input: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: panel.ink,
    backgroundColor: panel.cardUp,
    borderWidth: 1,
    borderColor: panel.line,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  primary: {
    backgroundColor: panel.key,
    borderRadius: radius.sm,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    letterSpacing: 0.4,
    color: '#1a1410',
  },
  ghost: {
    borderWidth: 1,
    borderColor: panel.line,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  ghostText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: panel.soft,
  },
  dim: {
    opacity: 0.5,
  },
  wrap: {
    width: '100%',
    maxWidth: 1040,
    alignSelf: 'center',
    paddingHorizontal: 22,
    paddingTop: 34,
    paddingBottom: 60,
    gap: 18,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  tile: {
    minWidth: 148,
    flexGrow: 1,
    backgroundColor: panel.card,
    borderWidth: 1,
    borderColor: panel.line,
    borderRadius: radius.md,
    padding: 13,
    gap: 3,
  },
  tileSmall: {
    minWidth: 108,
    flexBasis: '30%',
    backgroundColor: panel.cardUp,
  },
  tileValue: {
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 28,
    color: panel.ink,
  },
  tileValueSmall: {
    fontSize: 18,
    lineHeight: 22,
  },
  tileLabel: {
    fontFamily: fonts.body,
    fontSize: 11,
    letterSpacing: 0.4,
    color: panel.mute,
  },
  section: {
    borderTopWidth: 1,
    borderTopColor: panel.line,
    paddingTop: 18,
    gap: 10,
  },
  sectionTitle: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: panel.ink,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: panel.card,
    borderWidth: 1,
    borderColor: panel.line,
    borderRadius: radius.md,
    padding: 13,
  },
  rowHover: {
    backgroundColor: panel.cardUp,
    borderColor: panel.key,
  },
  chip: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  chipText: {
    fontFamily: fonts.medium,
    fontSize: 10,
    letterSpacing: 0.4,
  },
  noteRow: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: panel.line,
  },
  noteWhen: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: panel.mute,
    width: 108,
    paddingTop: 2,
  },
  noteKind: {
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 18,
    color: panel.ink,
  },
  noteName: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: panel.key,
  },
  smallRow: {
    backgroundColor: panel.card,
    borderWidth: 1,
    borderColor: panel.line,
    borderRadius: radius.sm,
    padding: 11,
    gap: 3,
  },
  foot: {
    borderTopWidth: 1,
    borderTopColor: panel.line,
    paddingTop: 16,
  },
  loading: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 48,
  },
  veil: {
    flex: 1,
    backgroundColor: 'rgba(8, 7, 6, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 720,
    maxHeight: '92%',
    backgroundColor: panel.card,
    borderWidth: 1,
    borderColor: panel.line,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  cardBody: {
    padding: 20,
    gap: 14,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  cardName: {
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 30,
    color: panel.ink,
  },
  blockTitle: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: panel.mute,
    marginTop: 4,
  },
  actionBox: {
    backgroundColor: panel.cardUp,
    borderWidth: 1,
    borderColor: panel.line,
    borderRadius: radius.md,
    padding: 14,
    gap: 10,
  },
  post: {
    borderTopWidth: 1,
    borderTopColor: panel.line,
    paddingTop: 10,
    gap: 4,
  },
  postBody: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: panel.ink,
  },
  comment: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    color: panel.soft,
    borderLeftWidth: 2,
    borderLeftColor: panel.line,
    paddingLeft: 9,
  },
  btn: {
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  btnText: {
    fontFamily: fonts.medium,
    fontSize: 12,
  },
});
