// What the tests, which are an app here, write differently for Solid 2.
import * as Solid from 'solid-js';

const two = !('batch' in Solid);
/** Solid 2 shows the writes of a page after a microtask, or here. */
export const settle = () => { if (two) Solid.flush(); };
/** An effect whose reads and work are one function. */
export const effect = (source, run) => two ? Solid.createEffect(source, value => { run(value); }) : Solid.createEffect(() => run(source()));
