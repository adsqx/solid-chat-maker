// What the adapter needs from Solid, for 1.9. The twin for Solid 2 is solid-2.ts; `#solid` in package.json picks one by the
// export condition `solid-2`.
import { createEffect, For, on, type Accessor, type JSX } from 'solid-js';
import { createDynamic } from 'solid-js/web';

export { batch as commit, createMemo, createSignal, getListener, getOwner, onCleanup } from 'solid-js';
export { insert } from 'solid-js/web';
export type { Accessor, JSX, Signal } from 'solid-js';

/** Runs `run` after each change of what `source` reads. */
export const watch = <T>(source: Accessor<T>, run: (value: T) => void): void => createEffect(on(source, value => run(value)));

/** One node for each item, kept while the item stays. */
export const each = <T>(list: Accessor<readonly T[]>, children: (item: T) => JSX.Element): JSX.Element =>
  For({ get each() { return list(); }, children });

/** An element whose tag may change. */
export const element = (tag: Accessor<string>, props: object): JSX.Element =>
  createDynamic(tag as Accessor<'div'>, props);
