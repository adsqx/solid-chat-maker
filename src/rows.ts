import { createSignal, getListener, type Signal } from 'solid-js';
import type { ChatMessage } from '@adsq/chat-maker-core';

type Key = string | number;

/** Core snapshots share unchanged branches. Subscribe only to keys that a
 * template actually reads, including own descriptors used by Core selectors. */
export function createRow(key: Key, snapshot: ChatMessage) {
  const fields = new Map<PropertyKey, Signal<unknown>>();
  let enumeration: Signal<ChatMessage> | undefined;

  function value(name: PropertyKey): unknown {
    return Object.getOwnPropertyDescriptor(snapshot, name)?.value;
  }
  function read(name: PropertyKey) {
    if (!getListener()) return value(name);
    let signal = fields.get(name);
    if (!signal) fields.set(name, signal = createSignal(value(name)));
    return signal[0]();
  }

  const message = new Proxy<ChatMessage>(Object.create(null), {
    get: (_, name) => read(name),
    getOwnPropertyDescriptor(_, name) {
      const field = read(name);
      if (field === undefined && !Object.hasOwn(snapshot, name)) return;
      return { value: field, writable: false, enumerable: true, configurable: true };
    },
    has(_, name) {
      read(name);
      return Object.hasOwn(snapshot, name);
    },
    ownKeys() {
      if (!getListener()) return Object.keys(snapshot);
      enumeration ??= createSignal(snapshot);
      return Object.keys(enumeration[0]());
    },
    set: () => false, defineProperty: () => false, deleteProperty: () => false,
    preventExtensions: () => false, setPrototypeOf: () => false
  });

  return {
    key, message,
    publish(next: ChatMessage) {
      snapshot = next;
      for (const [name, [, set]] of fields) set(value(name));
      enumeration?.[1](next);
    }
  };
}

export type Row = ReturnType<typeof createRow>;

/** Match each occurrence once, including duplicate IDs in restored history. */
export function restoreRows(rows: Row[], messages: ChatMessage[], keyOf: (message: ChatMessage, index: number) => Key) {
  const old = new Map<Key, Row[]>();
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    const matches = old.get(row.key);
    if (matches) matches.push(row);
    else old.set(row.key, [row]);
  }
  let changed = rows.length !== messages.length;
  const next = messages.map((snapshot, index) => {
    const key = keyOf(snapshot, index);
    const row = old.get(key)?.pop();
    if (row !== rows[index]) changed = true;
    if (!row) return createRow(key, snapshot);
    row.publish(snapshot);
    return row;
  });
  return changed ? next : rows;
}
