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
const { settle } = await import('./support/solid.mjs');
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
    [{ template: () => null, children: () => 'ignored' }, ''],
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

test('only changed rows and selected values wake up during a simulated tool stream', async t => {
  const { FieldRenderer } = await import('@adsq/chat-maker-core');
  const writes = t.mock.method(FieldRenderer.prototype, 'update');
  const initialMessages = Array.from({ length: 256 }, (_, i) => ({
    id: String(i), content: 'saved', complete: true
  }));
  let api, templates = 0, keys = 0;
  const dispose = render(() => createComponent(ChatMaker, {
    initialMessages, controllerRef: c => { api = c; },
    messageKey: m => { keys++; return m.id; },
    template: m => {
      templates++;
      if (m.id !== 'live') return m.content;
      return [
        createComponent(MessageField, { message: m, path: 'content', class: 'body' }),
        createComponent(MessageField, { message: m, path: '{{tool.label || status}}', class: 'tool' })
      ];
    }
  }), host);
  try {
    api.feed({ id: 'live', content: 'go', tool: { label: 'working' } });
    const first = host.querySelector('.chat-message');
    const tool = host.querySelector('.tool');
    const snapshot = api.getMessages();
    assert.equal(writes.mock.callCount(), 2);
    keys = 0;
    for (let i = 0; i < 100; i++) api.feed({ id: 'live', tool: { progress: i } });
    assert.equal(keys, 100);
    assert.equal(templates, 257);
    assert.equal(writes.mock.callCount(), 2);
    api.feed(Array.from({ length: 100 }, () => ({ id: 'live', content: '!' })));
    assert.equal(keys, 101);
    assert.equal(writes.mock.callCount(), 3);
    assert.equal(host.querySelector('.body').textContent, 'go' + '!'.repeat(100));
    assert.equal(snapshot.at(-1).content, 'go');
    assert.equal(snapshot.at(-1).tool.progress, undefined);
    assert.equal(host.querySelector('.chat-message'), first);
    assert.equal(host.querySelector('.tool'), tool);
    assert.equal(tool.textContent, 'working');
    api.feed({ id: 'live', tool: null, status: 'done' });
    assert.equal(tool.textContent, 'done');
    assert.equal(writes.mock.callCount(), 4);
  } finally { dispose(); }
});

test('role changes preserve a row unless explicitly split, and history reorders by key', () => {
  for (const splitOnRoleChange of [false, true]) {
    let api;
    const dispose = render(() => createComponent(ChatMaker, {
      splitOnRoleChange, controllerRef: c => { api = c; }
    }), host);
    try {
      api.feed({ id: 'x', role: 'assistant', content: 'A' });
      const first = host.querySelector('.chat-answer');
      api.feed({ id: 'x', role: 'tool', content: 'B' });
      const rows = [...host.querySelectorAll('.chat-answer')];
      assert.equal(rows[0], first);
      assert.equal(rows.length, splitOnRoleChange ? 2 : 1);
      assert.equal(rows.at(-1).getAttribute('aria-label'), 'tool');
      assert.equal(rows.at(-1).parentElement.dataset.role, 'tool');
      assert.equal(rows.at(-1).textContent, splitOnRoleChange ? 'B' : 'AB');
      api.setMessages([{ id: 'new', content: 'top' }, ...api.getMessages()]);
      assert.equal(host.querySelectorAll('.chat-answer')[1], first);
    } finally { dispose(); }
  }
});

test('custom key restores duplicate IDs and supports conditional child templates', () => {
  let api;
  const initialMessages = [
    { id: 'x', key: 'a', tool: { label: 'A' } },
    { id: 'x', key: 'b', tool: { label: 'B' } }
  ];
  const dispose = render(() => createComponent(ChatMaker, {
    controllerRef: c => { api = c; }, initialMessages,
    messageKey: m => m.key,
    children: m => 'tool' in m ? m.tool.label : Object.keys(m).join(',')
  }), host);
  try {
    const [a, b] = host.querySelectorAll('.chat-message');
    api.setMessages([initialMessages[1], { id: 'x', key: 'a', extra: 1 }]);
    assert.deepEqual([...host.querySelectorAll('.chat-message')], [b, a]);
    assert.equal(a.textContent, 'id,key,extra');
    api.setMessages([initialMessages[1], { id: 'x', key: 'a', answer: 42 }]);
    assert.equal(a.textContent, 'id,key,answer');
  } finally { dispose(); }
});

test('dynamic path and host select the current value without invoking provider getters', async () => {
  const { createSignal } = await import('solid-js');
  const [path, setPath] = createSignal('content');
  const [as, setAs] = createSignal('section');
  const dispose = render(() => createComponent(MessageField, {
    message: { content: 'A', title: 'B', get complete() { throw Error('provider accessor'); } },
    get path() { return path(); }, get as() { return as(); }
  }), host);
  try {
    assert.equal(host.querySelector('section').textContent, 'A');
    setPath('missing'); settle();
    assert.equal(host.textContent, '');
    setPath('title');
    setAs('article'); settle();
    assert.equal(host.querySelector('article').textContent, 'B');
    setAs('script'); settle();
    assert.equal(host.firstElementChild.localName, 'div');
    assert.equal(host.textContent, 'B');
  } finally { dispose(); }
});

test('byte-split SSE appends repeated UTF-8 tokens and delivers tool snapshots', async t => {
  const frames = [
    { id: 'm', role: 'assistant', content: 'ż', tool: { label: 'wait' } },
    { id: 'm', content: 'ż', tool: { label: 'ready' } }
  ];
  const bytes = new TextEncoder().encode(frames.map(f => 'data: ' + JSON.stringify(f) + '\n\n').join('') + 'data: [DONE]\n\n');
  t.mock.method(globalThis, 'fetch', async () => new Response(new ReadableStream({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    }
  }), { headers: { 'Content-Type': 'text/event-stream' } }));
  const { stream, dispose } = mountTemplate();
  const body = host.querySelector('section'), tool = document.createElement('aside');
  try {
    stream.bind({ host: body, path: 'content' });
    stream.bind({ host: tool, path: 'tool.label', when: label => label !== 'wait', select: label => label.toUpperCase() });
    await stream.start({ url: '/chat', fieldModes: { 'tool.label': 'snapshot' } });
    assert.equal(body.textContent, 'żż');
    assert.equal(tool.textContent, 'READY');
  } finally { dispose(); }
});

test('the owning component cancels a live Worker request and releases the worker', async () => {
  const { createChatStream } = await import('@adsq/chat-maker-solid/stream');
  const previous = globalThis.Worker;
  let created = 0, terminated = 0, stream;
  const packets = [];
  globalThis.Worker = class {
    constructor(url, options) {
      created++;
      assert.equal(url.href, 'https://example.test/stream.worker.mjs');
      assert.equal(options.type, 'module');
    }
    postMessage(command) { packets.push(command); }
    terminate() { terminated++; }
  };
  try {
    assert.throws(() => createChatStream(() => host, { mode: 'main' }), /Solid owner/);
    const dispose = render(() => {
      const section = document.createElement('section');
      stream = createChatStream(() => section, { mode: 'worker', workerUrl: '/stream.worker.mjs' });
      return section;
    }, host);
    assert.equal(created, 0);
    const pending = stream.start({ url: '/chat' });
    assert.equal(created, 1);
    assert.equal(packets[0].request.url, 'https://example.test/chat');
    dispose();
    await assert.rejects(pending, { name: 'AbortError' });
    assert.deepEqual(packets[1], { run: packets[0].run });
    assert.equal(terminated, 1);
    await assert.rejects(stream.start({ url: '/chat' }), /Disposed/);
    assert.equal(created, 1);
  } finally {
    if (previous === undefined) delete globalThis.Worker;
    else globalThis.Worker = previous;
  }
});
