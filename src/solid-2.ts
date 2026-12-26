// What the adapter needs from Solid, for 2. The twin of solid-1.ts.
import { createComponent, createEffect, For, createSignal as signal, flush, getOwner, untrack, type Accessor, type Signal } from 'solid-js';
import { dynamic, type JSX } from '@solidjs/web';

export { createMemo, getObserver as getListener, getOwner, onCleanup } from 'solid-js';
export { insert } from '@solidjs/web';
export type { Accessor, Signal } from 'solid-js';
export type { JSX } from '@solidjs/web';

// An effect runs inside a flush. It picks up its writes itself, and a flush of its own would be refused.
let inside = false;

/** All writes of `fn` at once; the DOM is up to date when it returns. */
export function commit<T>(fn: () => T): T {
  try { return fn(); } finally {
    if (!inside && !getOwner()) {
      // Inside an action the writes wait for its end, and only there flush() throws an error of its own.
      try { flush(); } catch (error) {
        if (!(error instanceof Error) || !error.message.startsWith('[FLUSH_IN_ACTION]')) throw error;
      }
    }
  }
}

// History is restored and rows are made while a component is built, so writes under an owner are meant.
export function createSignal<T>(): Signal<T | undefined>;
export function createSignal<T>(value: T): Signal<T>;
export function createSignal(value?: unknown): Signal<unknown> {
  return signal<unknown>(value as object, { ownedWrite: true });
}

export const watch = <T>(source: Accessor<T>, run: (value: T) => void): void =>
  createEffect(source, value => {
    const outer = inside;
    inside = true;
    try { untrack(() => run(value as T)); } finally { inside = outer; }
  });

export const each = <T>(list: Accessor<readonly T[]>, children: (item: T) => JSX.Element): JSX.Element =>
  createComponent(For as (props: object) => JSX.Element, { get each() { return list(); }, children });

export const element = (tag: Accessor<string>, props: object): JSX.Element =>
  createComponent(dynamic(tag as Accessor<'div'>) as (props: object) => JSX.Element, props);
