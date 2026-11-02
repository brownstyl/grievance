/**
 * A private conversation is one channel with two names in it, in a fixed
 * order so both sides land on the same address without asking the server.
 */
export function dmChannel(a: string, b: string): string {
  return `dm:${[a, b].sort().join('|')}`;
}

export function circleChannel(circleId: string): string {
  return `circle:${circleId}`;
}

export function channelPeople(channel: string): string[] {
  if (!channel.startsWith('dm:')) return [];
  return channel.slice(3).split('|');
}
