import { batch, createSignal, getOwner, onCleanup, type Accessor } from 'solid-js';
import { createChatSession, type ChatSession, type SessionOptions, type SessionStatus } from '@adsq/chat-maker-core/session';

export type * from '@adsq/chat-maker-core/session';
export { createChatSession } from '@adsq/chat-maker-core/session';

/** A conversation controller with signals for its state, disposed with the owner. */
export function createSession(options: SessionOptions): {
  session: ChatSession; status: Accessor<SessionStatus>; error: Accessor<string | undefined>;
} {
  if (!getOwner()) throw Error('Create a chat session within a Solid owner');
  const session = createChatSession(options);
  const [status, setStatus] = createSignal(session.status);
  const [error, setError] = createSignal(session.error);
  session.subscribe(() => batch(() => { setStatus(session.status); setError(() => session.error); }));
  onCleanup(() => session.dispose());
  return { session, status, error };
}
