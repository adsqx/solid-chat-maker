import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const { window } = new JSDOM('<main></main>', { url: 'https://example.test/' });
for (const name of ['window', 'document', 'HTMLElement', 'Node', 'Element', 'location', 'MutationObserver']) {
  globalThis[name] = window[name];
}
const host = document.querySelector('main');

const { createComponent } = await import('solid-js');
const { effect } = await import('./support/solid.mjs');
const { render } = await import('solid-js/web');
const { ChatMaker } = await import('@adsq/chat-maker-solid');
const { createSession } = await import('@adsq/chat-maker-solid/session');
const { createTraceSignal, aiSdkTrace } = await import('@adsq/chat-maker-solid/trace');
const { createStickToBottom, createCodeBlocks } = await import('@adsq/chat-maker-solid/dom');

const tick = () => new Promise(resolve => setTimeout(resolve, 0));

test('session, trace and DOM helpers drive a mounted ChatMaker', async () => {
  const calls = [], states = [];
  const transport = (request, signal, receive) => new Promise((resolve, reject) => {
    calls.push({ signal, receive, resolve });
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
  let chat, value, trace, stick;
  const box = document.createElement('div');
  const dispose = render(() => {
    value = createSession({ chat: () => chat, batchMs: 0, transport, request: () => ({ url: '/chat' }) });
    trace = createTraceSignal(aiSdkTrace());
    stick = createStickToBottom();
    stick.ref(box);
    createCodeBlocks()(box);
    effect(value.status, status => states.push(status));
    box.append(createComponent(ChatMaker, { controllerRef: handle => { chat = handle; } }));
    return box;
  }, host);
  const rows = () => [...host.querySelectorAll('.chat-message')];

  let run = value.session.send('hi');
  await tick();
  calls[0].receive({ content: '**one**\n\n```js\nx\n```' });
  calls[0].resolve();
  await run;
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.deepEqual(states, ['ready', 'submitted', 'streaming', 'ready']);
  assert.equal(rows()[1].querySelector('strong').textContent, 'one');
  assert.equal(rows()[1].querySelector('pre > button').textContent, 'Copy');
  assert.equal(stick.atBottom(), true);

  trace.trace.push({ type: 'tool-input-start', toolCallId: 't', toolName: 'read' });
  const step = trace.steps()[0];
  trace.trace.push({ type: 'tool-input-start', toolCallId: 'u', toolName: 'write' });
  assert.equal(trace.steps()[0], step);

  run = value.session.send('again');
  await tick();
  dispose();
  assert.equal(calls.at(-1).signal.aborted, true);
  await run;
});
