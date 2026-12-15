import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const { window } = new JSDOM('<main></main>', { url: 'https://example.test/' });
for (const name of ['window', 'document', 'HTMLElement', 'Node', 'Element', 'location']) {
  globalThis[name] = window[name];
}
const host = document.querySelector('main');

const { createComponent } = await import('solid-js');
const { render } = await import('solid-js/web');
const { ChatMaker, MessageField } = await import('@adsq/chat-maker-solid');
const { createTemplateStream } = await import('@adsq/chat-maker-solid/stream');

function mountHistory() {
  let api;
  const dispose = render(() => createComponent(ChatMaker, {
    initialMessages: [{ role: 'user', content: 'Old' }],
    controllerRef: c => { api = c; },
    template: m => createComponent(MessageField, {
      message: m, path: 'content', get complete() { return m.complete; }
    })
  }), host);
  return { api, update: fn => fn(), dispose };
}

function mountTemplate() {
  let stream;
  const dispose = render(() => {
    stream = createTemplateStream({ mode: 'main', batchMs: 0 });
    return document.createElement('section');
  }, host);
  return { stream, dispose };
}

test('appending tokens preserves anonymous history and the current text node', () => {
  const { api, update, dispose } = mountHistory();
  try {
    const rows = () => [...host.querySelectorAll('.chat-message')];
    const old = rows()[0];
    const feed = content => update(() => api.feed({ id: 'm', role: 'assistant', content }));
    feed('Hello');
    const live = rows()[1];
    const first = () => document.createTreeWalker(live, window.NodeFilter.SHOW_TEXT).nextNode();
    const text = first();
    assert.ok(text);
    feed(' world');
    assert.equal(rows()[0], old);
    assert.equal(rows()[1], live);
    assert.equal(first(), text);
    assert.equal(live.textContent, 'Hello world');
    const history = api.getMessages();
    update(() => api.reset());
    assert.equal(rows().length, 0);
    update(() => api.setMessages(history));
    assert.equal(rows()[1].textContent, 'Hello world');
  } finally { dispose(); }
});

test('only the selected nested value is rendered, and unmount closes the stream', async t => {
  const { stream, dispose } = mountTemplate();
  const slot = host.querySelector('section');
  const unbind = stream.bind({
    host: slot, path: 'items[0].label', select: s => s.toUpperCase()
  });
  const spy = t.mock.method(globalThis, 'fetch', async () => new Response(
    JSON.stringify({ id: 'm', role: 'assistant', items: [{ label: 'ready' }], other: 'hidden' }) + '\n'
  ));
  try {
    await stream.start({ url: '/chat', protocol: 'ndjson' });
    assert.equal(slot.textContent, 'READY');
    assert.equal(spy.mock.callCount(), 1);
    unbind();
    assert.equal(slot.textContent, '');
  } finally { dispose(); }
  await assert.rejects(stream.start({ url: '/chat' }), /Disposed/);
});

test('default body renders only answer text, preserving Markdown nodes across feed and completion', () => {
  let api;
  const dispose = render(() => createComponent(ChatMaker, {
    controllerRef: c => { api = c; },
    initialMessages: [
      { role: 'user', content: 'History', complete: true },
      { role: 'assistant', delta: { tool: 'hidden' }, thinking: 'hidden', complete: true }
    ]
  }), host);
  try {
    const answers = () => [...host.querySelectorAll('.chat-message > .chat-answer[role="article"]')];
    assert.equal(answers()[0].getAttribute('aria-label'), 'user');
    assert.equal(host.textContent, 'History');
    const feed = content => api.feed({ id: 'm', role: 'assistant', choices: [{ delta: { content } }] });
    feed('**Bold** start ');
    const live = answers()[2];
    assert.equal(live.getAttribute('aria-label'), 'assistant');
    const first = live.querySelector('strong').firstChild;
    feed('end');
    api.feed({ id: 'm', role: 'assistant', done: true });
    assert.equal(answers()[2], live);
    assert.equal(live.querySelector('strong').firstChild, first);
    assert.equal(live.textContent, 'Bold start end');
    assert.equal(host.textContent, 'HistoryBold start end');
  } finally { dispose(); }
});

test('contentField overrides the default; a custom template can suppress a row body', () => {
  const initialMessages = [{ role: 'user', content: 'not selected', payload: { parts: [{ body: 'only this' }] }, complete: true }];
  for (const [options, expected] of [
    [{ contentField: 'payload.parts[0].body' }, 'only this'],
    [{ template: () => null }, ''],
    [{ template: m => m.payload.parts[0].body.toUpperCase() }, 'ONLY THIS']
  ]) {
    const dispose = render(() => createComponent(ChatMaker, { initialMessages, ...options }), host);
    try {
      assert.equal(host.textContent, expected);
      assert.equal(host.querySelectorAll('.chat-answer').length, options.template ? 0 : 1);
    } finally { dispose(); }
  }
});

test('restoring the same row without its answer clears stale text without removing the row', () => {
  let api;
  const row = { id: 'm', role: 'assistant', complete: true };
  const dispose = render(() => createComponent(ChatMaker, {
    initialMessages: [{ ...row, content: 'first answer' }],
    controllerRef: c => { api = c; }
  }), host);
  try {
    const body = host.querySelector('.chat-answer');
    assert.equal(body.textContent, 'first answer');
    api.setMessages([{ ...row, thinking: 'not selected' }]);
    assert.equal(host.textContent, '');
    assert.equal(host.querySelector('.chat-answer'), body);
    api.setMessages([{ ...row, content: 'replacement' }]);
    assert.equal(body.textContent, 'replacement');
  } finally { dispose(); }
});

test('Solid fieldModes keep provider snapshots distinct from adjacent token deltas', () => {
  let api;
  const dispose = render(() => createComponent(ChatMaker, {
    fieldModes: {'tool.label':'snapshot'},
    controllerRef: c => { api = c; },
    template: m => createComponent(MessageField, {message:m,path:'tool.label || status'})
  }),host);
  try {
    api.feed({id:'a',content:'ha',status:'searching',tool:{label:'Wait'}});
    const old=api.getMessages()[0];
    api.feed({id:'a',content:'ha',status:'found',tool:{label:'Done'}});
    assert.equal(host.textContent,'Done');
    assert.equal(api.getMessages()[0].content,'haha');
    assert.equal(old.tool.label,'Wait');
    api.feed({id:'a',tool:null});
    assert.equal(host.textContent,'found');
    api.feed({id:'a',status:null});
    assert.equal(host.textContent,'');
  } finally {dispose();}
});
