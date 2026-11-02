import type { Message } from '../types';

const hoursAgo = (hours: number) =>
  new Date(Date.now() - hours * 3_600_000).toISOString();

/**
 * The conversations that are already waiting when someone opens the app for
 * the first time. Short, unpolished, the way a real thread looks: one person
 * asking, the other not quite answering yet.
 */
export const DM_SEEDS: Record<string, Message[]> = {
  naomi: [
    {
      id: 'dm_naomi_1',
      authorId: 'naomi',
      body: 'I lit a candle for her at six. The kitchen smelled like the wax you used to hate.',
      createdAt: hoursAgo(27),
    },
    {
      id: 'dm_naomi_2',
      authorId: 'me',
      body: 'The one that smelled like a church?',
      createdAt: hoursAgo(26),
    },
    {
      id: 'dm_naomi_3',
      authorId: 'naomi',
      body: 'That one. I bought three more.',
      createdAt: hoursAgo(25),
    },
    {
      id: 'dm_naomi_4',
      authorId: 'me',
      body: 'Keep one for me.',
      createdAt: hoursAgo(2),
    },
  ],
  colleen: [
    {
      id: 'dm_colleen_1',
      authorId: 'me',
      body: 'Did you sleep?',
      createdAt: hoursAgo(31),
    },
    {
      id: 'dm_colleen_2',
      authorId: 'colleen',
      body: 'Two hours. Then the dog decided four in the morning was morning.',
      createdAt: hoursAgo(29),
    },
    {
      id: 'dm_colleen_3',
      authorId: 'colleen',
      body: 'Are you eating? Actually eating, not just making tea and standing there.',
      createdAt: hoursAgo(5),
    },
  ],
  daniel: [
    {
      id: 'dm_daniel_1',
      authorId: 'daniel',
      body: 'I found the recording of his laugh. Twenty two seconds of it.',
      createdAt: hoursAgo(52),
    },
    {
      id: 'dm_daniel_2',
      authorId: 'me',
      body: 'Twenty two seconds is a lot of luck.',
      createdAt: hoursAgo(51),
    },
    {
      id: 'dm_daniel_3',
      authorId: 'daniel',
      body: 'I played it in the car and had to pull over.',
      createdAt: hoursAgo(49),
    },
  ],
  priya: [
    {
      id: 'dm_priya_1',
      authorId: 'priya',
      body: 'The box is still where it was. I moved it to the new house and put it on the same shelf.',
      createdAt: hoursAgo(74),
    },
    {
      id: 'dm_priya_2',
      authorId: 'me',
      body: 'Same shelf.',
      createdAt: hoursAgo(73),
    },
    {
      id: 'dm_priya_3',
      authorId: 'priya',
      body: 'Same shelf.',
      createdAt: hoursAgo(71),
    },
  ],
};

/** The order those conversations appear in, newest first. */
export const DM_ORDER = ['naomi', 'daniel', 'colleen', 'priya'];
