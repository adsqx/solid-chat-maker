import { batch, createEffect, createMemo, createSignal, For, type JSX } from 'solid-js';
import { createDynamic, insert } from 'solid-js/web';
import {
  ChatEngine, DEFAULT_MESSAGE_PATH, FieldRenderer, messageFieldTag, metadataKey, pickPath, rowKey,
  type ChatEngineOptions, type ChatMakerHandle, type ChatMessage
} from '@adsq/chat-maker-core';
import { createRow, restoreRows } from './rows.js';

export type { ChatMakerHandle, ChatMakerHandle as ChatController, ChatMessage, ChatEngineOptions, FieldModes } from '@adsq/chat-maker-core';

export interface ChatMakerProps<T extends object = ChatMessage> extends ChatEngineOptions {
  initialMessages?: readonly T[];
  /** Replaces the default answer body, even when the callback returns null. */
  template?: (message: T) => JSX.Element;
  /** JSX child callback, used when template is absent. */
  children?: (message: T) => JSX.Element;
  /** Stable row identity for restored history. Does not change Core's feed grouping. */
  messageKey?: (message: T) => string | number;
  class?: string;
  controllerRef?: (controller: ChatMakerHandle<T>) => void;
}

export function ChatMaker<T extends object = ChatMessage>(props: ChatMakerProps<T>): JSX.Element {
  const engine = new ChatEngine(props);
  const initial = props.initialMessages;
  if (initial?.length) engine.setMessages(initial);

  const roleField = props.roleField ?? 'role';
  const idField = props.idField ?? 'message.message_id';
  const split = !!props.splitOnRoleChange;
  const messageKey = props.messageKey;
  function keyOf(message: ChatMessage, index: number) {
    if (messageKey) return messageKey(message as T);
    const id = metadataKey(message.id) ?? metadataKey(pickPath(message, idField));
    return id === undefined ? index : rowKey(id, metadataKey(message.role), split);
  }

  let rows = engine.getMessages().map((message, index) => createRow(keyOf(message, index), message));
  const [listRows, setRows] = createSignal(rows);
  const controller: ChatMakerHandle<T> = {
    feed: chunk => batch(() => {
      // Only a new or re-keyed row needs a structural update to <For>.
      let next = rows;
      function publish(index: number, row: ChatMessage) {
        const key = keyOf(row, index);
        const slot = next[index];
        if (slot && slot.key === key) slot.publish(row);
        else {
          if (next === rows) next = rows.slice();
          next[index] = createRow(key, row);
        }
      }
      if (Array.isArray(chunk)) {
        const changes = new Map<number, ChatMessage>();
        engine.feedChanges(chunk, ({ index, row }) => changes.set(index, row));
        for (const [index, row] of changes) publish(index, row);
      } else {
        engine.feedChanges(chunk, ({ index, row }) => publish(index, row));
      }
      if (next !== rows) setRows(rows = next);
    }),
    reset() {
      engine.reset();
      setRows(rows = []);
    },
    getMessages: () => engine.getMessages() as T[],
    setMessages: messages => batch(() => {
      engine.setMessages(messages);
      setRows(rows = restoreRows(rows, engine.getMessages(), keyOf));
    }),
  };
  props.controllerRef?.(controller);

  const list = document.createElement('div');
  createEffect(() => { list.className = props.class ?? ''; });
  insert(list, For({
    get each() { return listRows(); },
    children: ({ message }) => {
      const element = document.createElement('div');
      element.className = 'chat-message';
      const roleValue = createMemo(() => metadataKey(pickPath(message, roleField)) ?? metadataKey(message.role));
      insert(element, () => {
        const template = props.template ?? props.children;
        if (template) return template(message as T);
        return MessageField({
          message,
          class: 'chat-answer',
          role: 'article',
          get 'aria-label'() { return roleValue(); },
          get path() { return props.contentField || DEFAULT_MESSAGE_PATH; }
        });
      });
      createEffect(() => {
        const role = roleValue();
        if (role == null) element.removeAttribute('data-role');
        else element.dataset.role = role;
      });
      return element;
    }
  }));
  return list;
}

export interface MessageFieldProps<T = unknown> {
  message: T;
  /** dot/bracket path with || fallbacks. */
  path: string;
  complete?: boolean;
  class?: string;
  as?: string;
  role?: JSX.HTMLAttributes<HTMLElement>['role'];
  'aria-label'?: string;
}

/** Incremental safe DOM rendering for one Markdown field. */
export function MessageField<T = unknown>(props: MessageFieldProps<T>) {
  const [host, setHost] = createSignal<HTMLElement>();
  const renderer = createMemo(() => {
    const element = host();
    return element && new FieldRenderer(element);
  });
  const selected = createMemo<unknown>(() => pickPath(props.message, props.path));
  const complete = createMemo(() => props.complete ?? !!pickPath(props.message, 'complete'));
  createEffect(() => renderer()?.projectValue(selected(), props.path, complete()));

  return createDynamic(
    () => messageFieldTag(props.as) as keyof JSX.IntrinsicElements,
    {
      ref: (element: HTMLElement) => { setHost(element); },
      get class() { return props.class; },
      get role() { return props.role; },
      get 'aria-label'() { return props['aria-label']; }
    }
  );
}
