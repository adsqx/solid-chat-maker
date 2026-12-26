import { commit, createSignal, getOwner, onCleanup, type Accessor } from '#solid';
import { createTrace, type Trace, type TraceItem, type TraceMapper } from '@adsq/chat-maker-core/trace';

export type * from '@adsq/chat-maker-core/trace';
export { createTrace, readTrace, anthropicTrace, openaiResponsesTrace, aiSdkTrace } from '@adsq/chat-maker-core/trace';

/** A trace whose steps are a signal. Unchanged steps keep their identity for `<For>`. */
export function createTraceSignal<Frame = any>(map?: TraceMapper<Frame>): { trace: Trace<Frame>; steps: Accessor<readonly TraceItem[]> } {
  if (!getOwner()) throw Error('Create a trace within a Solid owner');
  const trace = createTrace<Frame>(map);
  const [steps, setSteps] = createSignal(trace.steps);
  onCleanup(trace.subscribe(() => { commit(() => setSteps(() => trace.steps)); }));
  return { trace, steps };
}
