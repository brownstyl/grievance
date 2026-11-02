import { dandelionPhoto } from './assets';
import { nextOccurrence } from './time';
import type {
  AskKind,
  Author,
  Circle,
  Me,
  Post,
  Ritual,
  Tribute,
  VillageAsk,
} from './types';

/**
 * Seed world.
 *
 * This exists so the app feels inhabited the first time it opens — a preview
 * for one person should not look like an empty room. Real content will come
 * from real people; nothing here pretends to be live data.
 */

const now = new Date();

const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();

const atHour = (offsetDays: number, hour = 9) => {
  const d = new Date(now);
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

export const authors: Record<string, Author> = {
  me: {
    id: 'me',
    name: 'Rachael',
    relation: 'Mia Rose’s mother',
    anonymous: false,
    hue: 22,
    followers: 48,
  },
  'me-anon': {
    id: 'me-anon',
    name: 'Someone here',
    relation: '',
    anonymous: true,
    hue: 22,
    followers: 48,
  },
  naomi: {
    id: 'naomi',
    name: 'Naomi R.',
    relation: 'June’s mother',
    anonymous: false,
    hue: 344,
    followers: 213,
  },
  anon_ohio: {
    id: 'anon_ohio',
    name: 'A mother in Ohio',
    relation: 'One living, one not',
    anonymous: true,
    hue: 205,
    followers: 402,
  },
  anon_understand: {
    id: 'anon_understand',
    name: 'Someone who understands',
    relation: '',
    anonymous: true,
    hue: 268,
    followers: 96,
  },
  daniel: {
    id: 'daniel',
    name: 'Daniel',
    relation: 'Ezra’s father',
    anonymous: false,
    hue: 158,
    followers: 318,
  },
  priya: {
    id: 'priya',
    name: 'Priya S.',
    relation: 'Aarav’s mother',
    anonymous: false,
    hue: 288,
    followers: 147,
  },
  colleen: {
    id: 'colleen',
    name: 'Colleen',
    relation: 'Sam’s mother',
    anonymous: false,
    hue: 18,
    followers: 89,
  },
  marcus: {
    id: 'marcus',
    name: 'Marcus',
    relation: 'Tobias’s brother',
    anonymous: false,
    hue: 96,
    followers: 61,
  },
};

/**
 * The wider room: named people who follow, are followed, and can be opened.
 * They keep a low profile on purpose. The follower counts stay approximate;
 * these are the faces behind the nearest part of the number.
 */
const person = (
  id: string,
  name: string,
  relation: string,
  hue: number,
  followers: number,
): Author => ({ id, name, relation, anonymous: false, hue, followers });

const people: Author[] = [
  person('elena', 'Elena M.', 'Lucia’s mother', 12, 34),
  person('tom', 'Tom H.', 'Grace’s father', 202, 27),
  person('amara', 'Amara', 'Kai’s mother', 322, 51),
  person('jules', 'Jules', 'Finn’s dad', 174, 19),
  person('hana', 'Hana', 'Yuki’s mother', 48, 44),
  person('devon', 'Devon', 'Rowan’s parent', 262, 23),
  person('irene', 'Irene', 'Patrick’s mother', 8, 66),
  person('kofi', 'Kofi', 'Ama’s father', 132, 31),
  person('marta', 'Marta', 'Milena’s mother', 288, 38),
  person('ollie', 'Ollie', 'Bea’s dad', 96, 15),
  person('ruth', 'Ruth', 'Walter’s mother', 340, 72),
  person('sean', 'Sean', 'Caleb’s father', 210, 29),
  person('tessa', 'Tessa', 'Nell’s mother', 30, 47),
  person('vikram', 'Vikram', 'Anil’s father', 254, 21),
  person('yusuf', 'Yusuf', 'Layla’s father', 160, 55),
  person('zoe', 'Zoe', 'Pearl’s mother', 78, 33),
  person('bethany', 'Bethany', 'Jonah’s mother', 186, 26),
  person('carl', 'Carl', 'Ada’s father', 118, 18),
];

people.forEach((p) => {
  authors[p.id] = p;
});

/** Who follows whom. A representative slice, not the whole crowd. */
export const followGraph: Record<string, string[]> = {
  daniel: [
    'naomi', 'priya', 'colleen', 'marcus', 'elena', 'tom', 'amara',
    'jules', 'hana', 'devon', 'irene', 'kofi',
  ],
  naomi: [
    'daniel', 'colleen', 'priya', 'marta', 'ollie', 'ruth', 'sean',
    'tessa', 'vikram', 'yusuf', 'zoe', 'bethany', 'carl', 'elena',
  ],
  priya: ['naomi', 'colleen', 'amara', 'hana', 'devon', 'vikram'],
  colleen: ['naomi', 'daniel', 'marcus', 'irene', 'ruth'],
  marcus: ['daniel', 'colleen', 'kofi', 'ollie'],
  me: [],
  'me-anon': [],
};

/** The same map, the other direction: who each person keeps in view. */
export const followOut: Record<string, string[]> = {
  daniel: ['naomi', 'marcus', 'colleen'],
  naomi: ['daniel', 'colleen', 'priya'],
  priya: ['naomi', 'daniel'],
  colleen: ['daniel', 'naomi'],
  marcus: ['daniel'],
  me: [],
  'me-anon': [],
};

export const me: Me = {
  id: 'me',
  name: 'Rachael',
  anonymousName: 'Someone here',
  relation: 'Mia Rose’s mother',
  hue: 22,
  anonymous: false,
  hideCandleCounts: false,
  openToMessages: true,
  reminders: true,
};

export const posts: Post[] = [
  {
    id: 'p7',
    authorId: 'daniel',
    intent: 'sit',
    childName: 'Ezra',
    body:
      'One year today.\n\nIf you have a minute, say his name out loud. Ezra. They tell me the sound of it is how he keeps.',
    createdAt: hoursAgo(2),
    candleCount: 214,
    candled: false,
    saved: false,
    hidden: false,
    comments: [
      {
        id: 'cm1',
        authorId: 'priya',
        body: 'Ezra. Said it twice, slowly, on my walk to the car.',
        createdAt: hoursAgo(1),
      },
      {
        id: 'cm2',
        authorId: 'anon_ohio',
        body: 'Ezra. My daughter’s name is Wren. They can be said out loud in the same breath.',
        createdAt: hoursAgo(1),
      },
      {
        id: 'cm3',
        authorId: 'colleen',
        body: 'Ezra. Standing in my kitchen saying it. You are not doing this alone.',
        createdAt: hoursAgo(1),
      },
    ],
  },
  {
    id: 'p1',
    authorId: 'naomi',
    intent: 'remember',
    childName: 'June',
    body:
      'The first time she laughed she scared herself. I have four seconds of it on a phone I’m afraid to touch.\n\nI listen to it in the car, in the driveway, with the engine off. That’s the whole ritual. Four seconds, then I go inside and make dinner.',
    createdAt: hoursAgo(3),
    candleCount: 142,
    candled: true,
    saved: true,
    hidden: false,
    comments: [
      {
        id: 'cm4',
        authorId: 'colleen',
        body:
          'Keep the phone. Back it up three times. I lost mine to a cracked screen and I would give a year of my life to have those seconds back.',
        createdAt: hoursAgo(2),
      },
      {
        id: 'cm5',
        authorId: 'anon_ohio',
        body:
          'Four seconds of her laugh is not a small thing. It’s proof. Thank you for letting us near it.',
        createdAt: hoursAgo(2),
      },
    ],
  },
  {
    id: 'p2',
    authorId: 'anon_ohio',
    intent: 'sit',
    body:
      'I don’t need advice tonight. I just don’t want to be the only person in this house who remembers what today is.\n\nEveryone else went to work. I made two cups of coffee out of habit.',
    createdAt: hoursAgo(6),
    candleCount: 88,
    candled: false,
    saved: false,
    hidden: false,
    music: {
      id: '1775432333',
      title: 'On the Nature of Daylight (Piano Version)',
      artist: 'Max Richter',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/60/38/54/6038546e-bdbb-8a85-1f30-d7261a929ebe/24UMGIM98945.rgb.jpg/400x400bb.jpg',
      previewUrl:
        'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/40/b2/02/40b20201-d01b-c135-b8b9-38452467213c/mzaf_13381600183423002475.plus.aac.p.m4a',
      externalUrl:
        'https://music.apple.com/us/album/on-the-nature-of-daylight-piano-version/1775431937?i=1775432333&uo=4',
      provider: 'apple',
      preview: true,
    },
    comments: [
      {
        id: 'cm6',
        authorId: 'marcus',
        body: 'Sitting here with you. Not going anywhere.',
        createdAt: hoursAgo(4),
      },
    ],
  },
  {
    id: 'p8',
    authorId: 'colleen',
    intent: 'remember',
    childName: 'Sam',
    body:
      'Sam’s bath time was this song. Every night, same three minutes, splashing the dog.\n\nI play it when I need the kitchen to feel like it used to. It is not a sad song. It is a Tuesday song.',
    createdAt: hoursAgo(9),
    candleCount: 57,
    candled: false,
    saved: false,
    hidden: false,
    music: {
      id: '1775432333',
      title: 'On the Nature of Daylight (Piano Version)',
      artist: 'Max Richter',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/60/38/54/6038546e-bdbb-8a85-1f30-d7261a929ebe/24UMGIM98945.rgb.jpg/400x400bb.jpg',
      previewUrl:
        'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/40/b2/02/40b20201-d01b-c135-b8b9-38452467213c/mzaf_13381600183423002475.plus.aac.p.m4a',
      externalUrl:
        'https://music.apple.com/us/album/on-the-nature-of-daylight-piano-version/1775431937?i=1775432333&uo=4',
      provider: 'apple',
      preview: true,
    },
    comments: [
      {
        id: 'cm10',
        authorId: 'anon_ohio',
        body: 'A Tuesday song. I understand that exactly.',
        createdAt: hoursAgo(8),
      },
    ],
  },
  {
    id: 'p3',
    authorId: 'daniel',
    intent: 'vent',
    body:
      'Everyone keeps telling me he’s in a better place. He was eleven. He loved baseball and cinnamon toast.\n\nThere is no better place than my kitchen.',
    createdAt: daysAgo(1),
    candleCount: 176,
    candled: true,
    saved: false,
    hidden: false,
    comments: [
      {
        id: 'cm7',
        authorId: 'priya',
        body:
          'The platitudes are for the comfort of the person saying them. Not for us.',
        createdAt: daysAgo(1),
      },
      {
        id: 'cm8',
        authorId: 'anon_understand',
        body:
          'My son was nine. I hate that sentence too. I started answering “I’d rather he was here,” and people stopped saying it.',
        createdAt: daysAgo(1),
      },
    ],
  },
  {
    id: 'p4',
    authorId: 'priya',
    intent: 'advice',
    body:
      'How do you answer “how many children do you have?” at a school registration desk? I froze, said one, then cried in the parking lot for twenty minutes.',
    createdAt: daysAgo(1),
    candleCount: 61,
    candled: false,
    saved: false,
    hidden: false,
    comments: [
      {
        id: 'cm9',
        authorId: 'colleen',
        body:
          'I say “two.” I don’t explain. You’re allowed to leave it there, and you don’t owe a stranger the whole story at a desk.',
        createdAt: daysAgo(1),
      },
      {
        id: 'cm10',
        authorId: 'naomi',
        body:
          'I have a line I practised until it stopped shaking: “Two. My son is dead.” It got easier with practice. Not before.',
        createdAt: daysAgo(1),
      },
    ],
  },
  {
    id: 'p5',
    authorId: 'colleen',
    intent: 'distraction',
    body:
      'Does anyone else watch the same show over and over because a new plot feels like too much to hold? I’m on my fifth rewatch of the same thing.\n\nDrop yours. I need something gentle.',
    createdAt: daysAgo(2),
    candleCount: 44,
    candled: false,
    saved: false,
    hidden: false,
    comments: [
      {
        id: 'cm11',
        authorId: 'anon_ohio',
        body: 'The Great British Bake Off. Nobody dies. Everybody is polite to each other.',
        createdAt: daysAgo(2),
      },
      {
        id: 'cm12',
        authorId: 'daniel',
        body: 'Bob Ross reruns. The voice, the paint, nothing at stake.',
        createdAt: daysAgo(2),
      },
    ],
  },
  {
    id: 'p6',
    authorId: 'naomi',
    intent: 'vent',
    body:
      'My husband’s mother cleared out his room while I was at work. She meant well. She was trying to help.\n\nI can’t look at her. I can’t explain why without sounding cruel.',
    createdAt: daysAgo(3),
    candleCount: 129,
    candled: false,
    saved: false,
    hidden: false,
    comments: [
      {
        id: 'cm13',
        authorId: 'anon_understand',
        body:
          'You are not cruel. That room was the last place he was. She took the place, not the things.',
        createdAt: daysAgo(3),
      },
    ],
  },
  {
    id: 'p8',
    authorId: 'priya',
    intent: 'advice',
    body:
      'Aarav’s birthday is in two weeks. I want to do something, but every idea feels either too much or not enough.\n\nWhat have you actually done that helped? Candles? Cake? Leaving the house? I want real answers, not the polite ones.',
    createdAt: daysAgo(5),
    candleCount: 73,
    candled: false,
    saved: false,
    hidden: false,
    comments: [
      {
        id: 'cm14',
        authorId: 'colleen',
        body:
          'We make his favourite meal and set a place. The first year I couldn’t do it. The second year I could. Both of those were the right thing.',
        createdAt: daysAgo(5),
      },
    ],
  },
  {
    id: 'p9',
    authorId: 'marcus',
    intent: 'remember',
    childName: 'Tobias',
    body:
      'My brother used to leave the porch light on when I came home late, even after our parents were asleep. He never mentioned it once.\n\nI still flick it on sometimes. Then I turn it off and feel stupid.',
    createdAt: daysAgo(6),
    candleCount: 58,
    candled: true,
    saved: false,
    hidden: false,
    comments: [
      {
        id: 'cm15',
        authorId: 'anon_understand',
        body: 'Not stupid. That’s the kind of thing brothers do for each other forever.',
        createdAt: daysAgo(6),
      },
    ],
  },
  {
    id: 'p10',
    authorId: 'me',
    intent: 'remember',
    childName: 'Mia Rose',
    body:
      'Two years and it still sounds wrong to say “my daughter” in the past tense.\n\nShe called everyone “my friend” before she knew their name. She handed out dandelions like they cost her something.',
    createdAt: daysAgo(8),
    candleCount: 96,
    candled: false,
    saved: false,
    hidden: false,
    media: [
      {
        id: 'md_seed_dandelions',
        kind: 'image',
        uri: dandelionPhoto,
        width: 1536,
        height: 1024,
        overlay: 'They came back this year. She would have taken every one.',
        overlayAt: 'bottom',
      },
    ],
    comments: [
      {
        id: 'cm16',
        authorId: 'naomi',
        body: 'Dandelions. That’s the whole girl in one sentence.',
        createdAt: daysAgo(8),
      },
    ],
  },
];

/**
 * The conversations above were written before hearts and replies existed. Give
 * every comment a small, fixed number of hearts so a thread looks lived in, and
 * let two of them answer each other.
 */
const HEARTS = [6, 2, 11, 1, 4, 9, 3, 1, 7, 2, 5, 8, 1, 3, 2, 4];

posts.forEach((post) => {
  post.comments = post.comments.map((comment, index) => ({
    ...comment,
    loveCount: HEARTS[index % HEARTS.length],
    loved: false,
  }));
});

/** Two replies, so the shape of an answer is visible on the very first screen. */
const REPLIES: Record<string, { id: string; authorId: string; body: string; createdAt: string }[]> = {
  cm1: [
    {
      id: 'cm1-r1',
      authorId: 'daniel',
      body: 'Thank you for saying it out loud. That is all I wanted today.',
      createdAt: hoursAgo(1),
    },
  ],
  cm4: [
    {
      id: 'cm4-r1',
      authorId: 'naomi',
      body: 'Three copies. One at my mother’s house, one at work. I am not losing her voice twice.',
      createdAt: daysAgo(1),
    },
  ],
};

posts.forEach((post) => {
  const extra = post.comments.flatMap((comment) =>
    (REPLIES[comment.id] ?? []).map((reply) => ({
      ...reply,
      parentId: comment.id,
      loveCount: 2,
      loved: false,
    })),
  );
  if (extra.length > 0) post.comments = [...post.comments, ...extra];
});

export const circles: Circle[] = [
  {
    id: 'c1',
    name: 'First year',
    blurb: 'For the ones still counting in weeks.',
    memberCount: 3021,
    joined: true,
    hue: 22,
    moderated: false,
    background: 'linen',
    messages: [
      {
        id: 'm1',
        authorId: 'naomi',
        body: 'Sunday nights are the worst for me. Anyone else?',
        createdAt: daysAgo(2),
      },
      {
        id: 'm2',
        authorId: 'colleen',
        body: 'Sunday nights, Tuesday afternoons, and 3am. A rotating schedule nobody voted for.',
        createdAt: daysAgo(2),
      },
      {
        id: 'm3',
        authorId: 'me',
        body:
          'This is the only place I can say “I’m not okay” without having to follow it with something hopeful.',
        createdAt: daysAgo(1),
      },
      {
        id: 'm4',
        authorId: 'anon_ohio',
        body: 'I’m not okay either. Let’s be that together.',
        createdAt: hoursAgo(20),
      },
    ],
  },
  {
    id: 'c2',
    name: 'Infant & pregnancy loss',
    blurb: 'Stillbirth, miscarriage, and the ones who never came home.',
    memberCount: 2481,
    joined: true,
    hue: 268,
    moderated: true,
    createdBy: 'priya',
    background: 'violet',
    messages: [
      {
        id: 'm5',
        authorId: 'priya',
        body:
          'The hospital gave us a box with a lock of his hair. I still haven’t opened it. Four years.',
        createdAt: daysAgo(3),
      },
      {
        id: 'm6',
        authorId: 'daniel',
        body:
          'We opened ours at year two. I won’t tell you what to do. Whatever you choose will be the right thing.',
        createdAt: daysAgo(2),
      },
    ],
  },
  {
    id: 'c3',
    name: 'The school years',
    blurb: 'Backpacks, socks, lunchboxes none of us can give away.',
    memberCount: 1106,
    joined: false,
    hue: 96,
    moderated: false,
    background: 'sage',
    messages: [],
  },
  {
    id: 'c4',
    name: 'Adult children',
    blurb: 'For parents whose arms still reach for a grown child.',
    memberCount: 764,
    joined: false,
    hue: 205,
    moderated: false,
    background: 'sea',
    messages: [],
  },
  {
    id: 'c5',
    name: 'Fathers',
    blurb: 'The quiet ones. Led by dads who are also doing this.',
    memberCount: 318,
    joined: false,
    hue: 158,
    moderated: true,
    messages: [],
  },
  {
    id: 'c6',
    name: 'Loss to suicide',
    blurb: 'Moderated every hour. Nothing here is too dark to say.',
    memberCount: 289,
    joined: false,
    hue: 344,
    moderated: true,
    background: 'rose',
    messages: [],
  },
  {
    id: 'c7',
    name: 'Siblings & grandparents',
    blurb: 'The grief that gets handed the casseroles and no room to speak.',
    memberCount: 542,
    joined: false,
    hue: 288,
    moderated: false,
    visibility: 'private',
    background: 'slate',
    messages: [],
  },
  {
    id: 'c8',
    name: 'The kitchen table',
    blurb: 'For the four of us, and nobody else.',
    memberCount: 4,
    joined: true,
    hue: 30,
    moderated: false,
    createdBy: 'me',
    visibility: 'private',
    background: 'candle',
    memberIds: ['me', 'naomi', 'colleen', 'daniel'],
    messages: [
      {
        id: 'm8_1',
        authorId: 'naomi',
        body: 'I made the soup tonight. The one from her notebook, with too much thyme.',
        createdAt: daysAgo(2),
      },
      {
        id: 'm8_2',
        authorId: 'daniel',
        body: 'Keep a bowl for me. I will be there Sunday.',
        createdAt: daysAgo(1),
      },
    ],
  },
];

export const rituals: Ritual[] = [
  {
    id: 'r2',
    childName: 'Mia Rose',
    title: 'The day she would have started second grade',
    kind: 'custom',
    date: atHour(5),
    recurring: false,
    remind: true,
    candles: 12,
    note: 'I bought a backpack and put it in the closet. I don’t know why.',
  },
  {
    id: 'r1',
    childName: 'Mia Rose',
    title: 'Mia Rose’s birthday',
    kind: 'birthday',
    date: atHour(12),
    recurring: true,
    remind: true,
    candles: 88,
    note: 'Seven. She would have been seven.',
  },
  {
    id: 'r3',
    childName: 'Mia Rose',
    title: 'The day she died',
    kind: 'anniversary',
    date: atHour(43),
    recurring: true,
    remind: true,
    candles: 212,
  },
  {
    id: 'r4',
    childName: 'Mia Rose',
    title: 'Dandelion Day',
    kind: 'custom',
    date: nextOccurrence(4, 19),
    recurring: true,
    remind: false,
    candles: 31,
    note: 'We hand them out to strangers for her. Nobody has ever said no.',
  },
];

export const asks: VillageAsk[] = [
  {
    id: 'v3',
    authorId: 'colleen',
    kind: 'company',
    title: 'Someone to sit with me on Sunday afternoons',
    detail: 'Not to talk. Just another person in the room with the TV on.',
    neededBy: atHour(3, 14),
    helpers: 1,
    iAmHelping: false,
    fulfilled: false,
    createdAt: daysAgo(1),
  },
  {
    id: 'v1',
    authorId: 'naomi',
    kind: 'meal',
    title: 'Meals for the first week of November',
    detail: 'Two adults and one teenager who eats like three. No onions. No pressure.',
    neededBy: atHour(6, 18),
    helpers: 4,
    iAmHelping: false,
    fulfilled: false,
    createdAt: daysAgo(2),
  },
  {
    id: 'v2',
    authorId: 'daniel',
    kind: 'ride',
    title: 'A ride to the cemetery on the 4th',
    detail:
      'I shouldn’t drive that morning. Twenty minutes each way, and I’ll need the company back.',
    neededBy: atHour(9, 8),
    helpers: 2,
    iAmHelping: false,
    fulfilled: false,
    createdAt: daysAgo(2),
  },
  {
    id: 'v5',
    authorId: 'priya',
    kind: 'practical',
    title: 'Help putting up a shelf in Aarav’s room',
    detail: 'It has been leaning against the wall for a year. I can’t do it alone.',
    neededBy: atHour(14, 11),
    helpers: 0,
    iAmHelping: false,
    fulfilled: false,
    createdAt: daysAgo(3),
  },
  {
    id: 'v4',
    authorId: 'anon_ohio',
    kind: 'errand',
    title: 'Groceries and a phone bill, last Thursday',
    detail: 'Handled by two people from this group. I still don’t know how to thank them.',
    neededBy: daysAgo(2),
    helpers: 3,
    iAmHelping: false,
    fulfilled: true,
    createdAt: daysAgo(6),
  },
];

export const tribute: Tribute = {
  id: 't1',
  childName: 'Mia Rose',
  relationship: 'daughter',
  born: '2019-03-12',
  passed: '2023-08-04',
  epithet: 'She handed out dandelions like they cost her something.',
  letter:
    'Mia,\n\nYou are not a lesson and you are not a reason. You are my girl, and you were here, and that is the whole of it.\n\nI keep your voice in a drawer I don’t open on Tuesdays. I keep your shoes by the door. I keep the smell of your hair in a jar, and yes, I know how that sounds.\n\nI am trying to build you somewhere permanent. A place where saying your name is not a sad thing people wince at. A place where it is the point.',
  candles: 166,
  memories: [
    {
      id: 'mm1',
      title: 'The dandelions',
      body:
        'She picked them from the cracks in the sidewalk and handed them to strangers on the bus. Every single time, she said “for you” like she was giving away jewellery.',
      date: '2022-05-02',
    },
    {
      id: 'mm2',
      title: 'Cinnamon toast at 5am',
      body:
        'She woke before the sun and climbed into my bed with cold feet. Then she demanded cinnamon toast, and then she ate half of mine.',
      date: '2023-01-19',
    },
    {
      id: 'mm3',
      title: 'Her version of a song',
      body:
        'She did not know the words to anything. She committed anyway, at the top of her lungs, in the back of the car.',
      date: '2023-06-30',
    },
  ],
};

export const askKinds: Record<AskKind, { label: string; icon: string }> = {
  meal: { label: 'A meal', icon: 'restaurant-outline' },
  ride: { label: 'A ride', icon: 'car-outline' },
  company: { label: 'Company', icon: 'people-outline' },
  errand: { label: 'An errand', icon: 'bag-handle-outline' },
  practical: { label: 'Something practical', icon: 'construct-outline' },
};
