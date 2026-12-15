import { createEffect, onCleanup, For, type JSX } from 'solid-js';
import { createSolidStore } from '@adsq/solid-signal-store';
import { createDynamic, insert } from 'solid-js/web';
import { ChatEngine, DEFAULT_MESSAGE_PATH, FieldRenderer, messageFieldTag, metadataKey, pickPath, type ChatEngineOptions } from '@adsq/chat-maker-core';

let portInstance = 0;

type Row = { id: unknown; role: unknown };

// Keep a row identity across immutable snapshots. Reading a field tracks the
// current store entry, including lookups that require own data descriptors.
function rowView(row: Row, current: () => Record<PropertyKey, unknown>) {
  function read(key: PropertyKey) {
    if (key === 'id' || key === 'role') return row[key];
    return Object.getOwnPropertyDescriptor(current() ?? {}, key)?.value;
  }
  return new Proxy(Object.create(null), {
    get: (_, key) => read(key),
    getOwnPropertyDescriptor(_, key) {
      const value = read(key);
      if (value === undefined && !Object.hasOwn(current() ?? {}, key)) return;
      return { value, writable: false, enumerable: true, configurable: true };
    },
    has: (_, key) => Object.hasOwn(current() ?? {}, key),
    ownKeys: () => Object.keys(current() ?? {}),
    set: () => false, defineProperty: () => false, deleteProperty: () => false,
    preventExtensions: () => false, setPrototypeOf: () => false
  });
}

export interface ChatController {
  feed: (chunk: any | any[]) => void;
  reset: () => void;
  getMessages: () => any[];
  setMessages: (msgs: any[]) => void;
}

export interface ChatMakerProps extends ChatEngineOptions {
  initialMessages?: any[];
  /** Replaces the default answer body, even when the callback returns null. */
  template?: (message: any) => JSX.Element;
  class?: string;
  /** Receives the imperative controller (feed/reset/getMessages/setMessages). */
  controllerRef?: (c: ChatController) => void;
}

export function ChatMaker(props: ChatMakerProps): JSX.Element {
  const engine = new ChatEngine(props);
  if (props.initialMessages && props.initialMessages.length) engine.setMessages(props.initialMessages);

  const api = createSolidStore({ messageList: [...engine.getMessages()] }, 'chat-maker-port:'+ ++portInstance);
  onCleanup(() => api.destroy());
  const state = api.store;
  const messages = () => state.messageList();
  const setMessages = (value: any[]) => { state.$draft.messageList = value; };

  const controller: ChatController = {
    feed: (c) => setMessages([...engine.feed(c)]),
    reset: () => { engine.reset(); setMessages([]); },
    getMessages: () => engine.getMessages(),
    setMessages: (m) => { engine.setMessages(m); setMessages([...engine.getMessages()]); },
  };
  props.controllerRef?.(controller);

  const roleField = props.roleField ?? 'role';

  let slots: Row[] = [];
  function rows() {
    const list = messages();
    let next = slots;
    for (let i = 0; i < list.length; i++) {
      const message = list[i], old = slots[i];
      if (old && old.id === message.id && old.role === message.role) continue;
      if (next === slots) next = slots.slice(0, list.length);
      next[i] = { id: message.id, role: message.role };
    }
    if (next.length !== list.length) next = next.slice(0, list.length);
    slots = next;
    return slots;
  }

  // Construct these two hosts directly, without a string template or HTML sink.
  const list = document.createElement('div');
  createEffect(() => { list.className = props.class ?? ''; });
  insert(list, For({
    get each() { return rows(); },
    children: (row, index) => {
      const message = rowView(row, () => state.messageList[index()]());
      const element = document.createElement('div');
      element.className = 'chat-message';
      const roleValue = () => metadataKey(pickPath(message, roleField)) ?? message.role;
      insert(element, () => {
        const template = props.template;
        if (template) return template(message);
        // Keep field reads inside the projector so a delta never remounts this host.
        return MessageField({
          message,
          class: 'chat-answer',
          role: 'article',
          get 'aria-label'() { return roleValue() || undefined; },
          get path() { return props.contentField || DEFAULT_MESSAGE_PATH; }
        });
      });
      createEffect(() => {
        const role = roleValue();
        if (role == null) element.removeAttribute('data-role');
        else element.dataset.role = String(role);
      });
      return element;
    }
  }));
  return list;
}

export interface MessageFieldProps {
  message: any;
  /** dot/bracket path with || fallbacks. */
  path: string;
  complete?: boolean;
  class?: string;
  as?: string;
  role?: JSX.HTMLAttributes<HTMLElement>['role'];
  'aria-label'?: string;
}

/** Incremental safe DOM rendering for one Markdown field. */
export function MessageField(props: MessageFieldProps) {
  let host: HTMLElement | undefined;
  let renderer: FieldRenderer | undefined;
  let boundHost: HTMLElement | undefined;

  createEffect(() => {
    const msg = props.message;        // tracked
    const complete = props.complete;  // tracked
    // Track configured host tag so a new Dynamic host acquires its own renderer.
    messageFieldTag(props.as);
    if (host && host !== boundHost) { boundHost = host; renderer = new FieldRenderer(host); }
    renderer?.project(msg, props.path, complete ?? !!msg?.complete);
  });

  return createDynamic(
    () => messageFieldTag(props.as) as keyof JSX.IntrinsicElements,
    {
      ref: (el: HTMLElement) => { host = el; },
      get class() { return props.class; },
      get role() { return props.role; },
      get 'aria-label'() { return props['aria-label']; }
    }
  );
}
