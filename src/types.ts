/**
 * Domain model for Still With Me.
 *
 * The shape here is deliberately backend-agnostic: every record has a stable
 * string id and an ISO timestamp, so this can move from local storage to
 * Postgres (Supabase) without touching screens.
 */

/** What someone needs when they open up. Chosen before writing, not after. */
export type Intent = 'vent' | 'advice' | 'distraction' | 'sit' | 'remember';

export const INTENTS: Record<
  Intent,
  { label: string; short: string; prompt: string; icon: string; blurb: string }
> = {
  vent: {
    label: 'I need to vent',
    short: 'Vent',
    prompt: 'Say it exactly how it feels. Nobody here will ask you to be further along than you are.',
    icon: 'cloudy-outline',
    blurb: 'No fixing, just room',
  },
  advice: {
    label: 'I need advice',
    short: 'Advice',
    prompt: 'What do you want to know from people who have been here longer?',
    icon: 'compass-outline',
    blurb: 'Ask the ones ahead of you',
  },
  distraction: {
    label: 'I need a distraction',
    short: 'Distraction',
    prompt: 'Something light. A show, a recipe, a small thing that helped today.',
    icon: 'sunny-outline',
    blurb: 'Something gentle to hold',
  },
  sit: {
    label: 'Just sit with me',
    short: 'Sit with me',
    prompt: 'You do not have to explain. Tell us what you want us to know, and we will stay.',
    icon: 'hand-left-outline',
    blurb: 'Presence, not answers',
  },
  remember: {
    label: 'Help me remember',
    short: 'Remember',
    prompt: 'Tell us about them. The small thing you never want to lose.',
    icon: 'flame-outline',
    blurb: 'Say their name',
  },
};

export type Author = {
  id: string;
  name: string;
  relation: string;
  anonymous: boolean;
  hue: number;
  /** How many people follow this person, before anything you do. */
  followers: number;
  /** A photo, once the person has chosen one. Stored with them, not on a server. */
  avatar?: string;
  /** A line about them, in their own words. */
  bio?: string;
};

export type Comment = {
  id: string;
  authorId: string;
  body: string;
  createdAt: string;
  /** The comment this one answers. Absent on a comment that starts a thread. */
  parentId?: string;
  /** Hearts. Optional so the older seeded conversations stay valid. */
  loveCount?: number;
  loved?: boolean;
};

/** Where a caption sits on a photo or video. */
export type OverlayPosition = 'top' | 'middle' | 'bottom';

export type MediaKind = 'image' | 'video';

export type MediaItem = {
  id: string;
  kind: MediaKind;
  uri: string;
  width?: number;
  height?: number;
  /** Text burned onto the photo or video by the author. */
  overlay?: string;
  overlayAt?: OverlayPosition;
  /** Duration in seconds, videos only. */
  duration?: number;
};

/**
 * A song attached to a post. Provider is explicit because Spotify needs a
 * server-side token exchange; Apple's preview API does not.
 */
export type MusicTrack = {
  id: string;
  title: string;
  artist: string;
  artworkUrl?: string;
  previewUrl?: string;
  externalUrl?: string;
  provider: 'apple' | 'spotify';
  /** Only true when the track has a playable preview. */
  preview?: boolean;
};

export type Post = {
  id: string;
  authorId: string;
  intent: Intent;
  body: string;
  createdAt: string;
  editedAt?: string;
  candleCount: number;
  candled: boolean;
  saved: boolean;
  comments: Comment[];
  circleId?: string;
  childName?: string;
  media?: MediaItem[];
  music?: MusicTrack;
  hidden: boolean;
};

export type MessageKind = 'text' | 'image' | 'video';

export type Message = {
  id: string;
  authorId: string;
  body: string;
  createdAt: string;
  /** What the bubble carries. Older messages are text by default. */
  kind?: MessageKind;
  /** The phone's own name for a message, so the service can hand it back. */
  clientId?: string;
  /** A photo or video the service is holding, or a local file before upload. */
  mediaUrl?: string;
  mediaWidth?: number;
  mediaHeight?: number;
  /** Emoji to the ids of the people who chose it. */
  reactions?: Record<string, string[]>;
  /** True when this message only exists on this device. */
  local?: boolean;
};

export type CircleVisibility = 'public' | 'private';

export type Circle = {
  id: string;
  name: string;
  blurb: string;
  memberCount: number;
  joined: boolean;
  hue: number;
  moderated: boolean;
  messages: Message[];
  /** Set when a member, rather than us, opened the room. */
  createdBy?: string;
  /** The people whose names you can see inside the room. */
  memberIds?: string[];
  /** The wall the host chose for this room. */
  background?: string;
  /** Public rooms can be found. Private rooms need an invitation. */
  visibility?: CircleVisibility;
  /** People brought in by a member but not yet through the door. */
  invitees?: string[];
};

export type RitualKind = 'birthday' | 'anniversary' | 'due' | 'holiday' | 'custom';

export type Ritual = {
  id: string;
  childName: string;
  title: string;
  kind: RitualKind;
  /** ISO date of the *next* occurrence. */
  date: string;
  recurring: boolean;
  remind: boolean;
  candles: number;
  note?: string;
};

export type AskKind = 'meal' | 'ride' | 'company' | 'errand' | 'practical';

export type VillageAsk = {
  id: string;
  authorId: string;
  kind: AskKind;
  title: string;
  detail: string;
  neededBy: string;
  helpers: number;
  iAmHelping: boolean;
  fulfilled: boolean;
  createdAt: string;
};

export type Memory = {
  id: string;
  title: string;
  body: string;
  date: string;
};

export type Tribute = {
  id: string;
  childName: string;
  relationship: string;
  born: string;
  passed: string;
  epithet: string;
  letter: string;
  candles: number;
  memories: Memory[];
};

export type Me = {
  id: string;
  name: string;
  anonymousName: string;
  relation: string;
  hue: number;
  anonymous: boolean;
  hideCandleCounts: boolean;
  openToMessages: boolean;
  reminders: boolean;
  /** Your picture. You can change it as often as you like, or take it away. */
  avatar?: string;
  /** A line about you, shown on your profile. */
  bio?: string;
};

/** The room the app is lit in. Chosen by the person, not by the system. */
export type Mood = 'light' | 'dark' | 'grieve';

export type ReportReason =
  | 'harassment'
  | 'scam'
  | 'graphic'
  | 'unsafe'
  | 'other';
