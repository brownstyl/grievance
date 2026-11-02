import type { Comment } from './types';

/**
 * Hearts are optional in the seeded conversations, so all reading goes through
 * here instead of five components each inventing their own fallback.
 */
export function lovesOf(comment: Comment) {
  return { count: comment.loveCount ?? 0, mine: Boolean(comment.loved) };
}

/**
 * Threads stay one level deep, the way they do on a phone: a reply answers a
 * comment, and a reply to a reply joins the same little group underneath.
 *
 * A parent is a place in the conversation, never a ceiling. Every comment is
 * walked up to the one that started its thread, so an answer written under an
 * answer is still shown, under the comment everyone is actually reading. There
 * is no cap on how many answers a comment can collect. Anything whose parent
 * no longer exists comes back as a root, so a comment can never be lost in a
 * hole, and a chain that points at itself stops instead of spinning.
 */
export function threadOf(comments: Comment[]) {
  const byId = new Map(comments.map((cm) => [cm.id, cm]));
  const roots: Comment[] = [];
  const replies = new Map<string, Comment[]>();

  const rootOf = (cm: Comment): Comment => {
    let at = cm;
    const seen = new Set<string>([cm.id]);
    while (at.parentId) {
      const parent = byId.get(at.parentId);
      if (!parent || seen.has(parent.id)) break;
      seen.add(parent.id);
      at = parent;
    }
    return at;
  };

  for (const cm of comments) {
    const root = rootOf(cm);
    if (root.id === cm.id) {
      roots.push(cm);
      continue;
    }
    const list = replies.get(root.id) ?? [];
    list.push(cm);
    replies.set(root.id, list);
  }

  return { roots, repliesOf: (id: string) => replies.get(id) ?? [] };
}

/** "3 comments", "1 comment", "No comments yet". */
export function commentsLabel(count: number) {
  if (count === 0) return 'No comments yet';
  return `${count.toLocaleString()} ${count === 1 ? 'comment' : 'comments'}`;
}

/** The short form that has to fit a third of a narrow phone. */
export function commentVerb(count: number) {
  return count > 0 ? count.toLocaleString() : 'Comment';
}
