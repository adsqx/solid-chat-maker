# Chat Maker for SolidJS

Browser components and streaming bindings for [Chat Maker Core](https://github.com/adsqx/chat-maker-core). The application owns the endpoint, templates and CSS. No framework or parser is bundled with this adapter.

## Install the Git preview

This branch targets Core and adapter `0.0.0-stream.14` with SolidJS `^1.9.14`. Use matching reviewed commits for both packages. Replace `CORE_SHA` with the Core revision in the adapter's `package.json` and `ADAPTER_SHA` with the adapter commit.

```sh
npm install 'git+https://github.com/adsqx/chat-maker-core.git#CORE_SHA' 'git+https://github.com/adsqx/solid-chat-maker.git#ADAPTER_SHA' solid-js@^1.9.14
```

Git installs build via `prepare`. Allow lifecycle scripts only for revisions you trust. To test a source checkout, use Node 22.13+ or 24, then run `npm install`, `npm test` and `npm pack`. Tests check public JSX types, mount the adapter in jsdom and simulate network streams.

### Earlier npm release

The published `stream.13` pair uses Solid Signal Store. The Git preview uses Solid's native signals and has no separate store requirement.

```sh
npm install @adsq/chat-maker-core@0.0.0-stream.13 @adsq/chat-maker-solid@0.0.0-stream.13 @adsq/solid-signal-store@0.2.1
```

## Default answer, or your own template

No template is required for history or manual input. For example:

```tsx
import { ChatMaker } from '@adsq/chat-maker-solid';

<ChatMaker initialMessages={[{ role: 'assistant', content: '**Ready**', complete: true }]} />
```

The default `.chat-answer` article inside each `.chat-message` uses the same incremental renderer as `MessageField`. The core's `DEFAULT_MESSAGE_PATH` selects a single answer (including `content`, `text` and `choices[0].delta.content`), not all provider fields. Use `contentField="payload.parts[0].body"` to replace that selection. With an explicit `template` callback you own the entire row body: return one or more fields, call a trusted formatter or return `null` to leave the body empty. An empty callback result never triggers the default answer.

## Select the visible fields

```tsx
import { onMount, onCleanup } from 'solid-js';
import { createTemplateStream } from '@adsq/chat-maker-solid/stream';

export function Reply() {
  let box!: HTMLDivElement;
  const stream = createTemplateStream({ mode: 'main', batchMs: 16 });
  onMount(() => {
    onCleanup(stream.bind({
      host: box, path: 'choices[0].delta.content || content'
    }));
  });

  return <>
    <div ref={box} />
    <button onClick={() => stream.start({ url: '/api/chat' }).catch(console.error)}>
      Start
    </button>
  </>;
}
```

Use a dedicated empty HTML block per binding. Multiple fields can be visible at once, with optional `role` and `messageId` filters. Stream SSE or NDJSON; for example one line could be `{"id":"m","role":"assistant","content":"Hello"}`. Repeated deltas append, whereas `contentMode: 'snapshot'` treats each value as a replacement. Unbinding clears that slot. Late bindings replay matching data during an active request, not after it has ended.

Custom `select` and `render` functions run on the UI thread. Selecting an object explicitly selects its subtree. Keep paths, URLs and renderers application-controlled. Validate provider data before custom rendering; do not insert untrusted HTML. Field projection is not an authorization boundary.

For a single answer without custom slots use `createChatStream(() => host, options)` from the same entry point. Start a request after mounting; `cancel()` interrupts it. Unmounting disposes the controller. Starting a new request replaces an active one.

## Worker and batching

Pass `mode: 'worker'` and `workerUrl` pointing to a trusted same-origin copy of `@adsq/chat-maker-core/stream.worker.mjs`. Serve that asset as JavaScript and allow it in the application's CSP. In Worker mode the Worker fetches and parses the response; main mode loads no Worker. Preserve the core's lazy main chunk when bundling. For detailed limits see the core README.

Set `batchMs` (0–50, default 16) and `maxBatchCost` (1–1,048,576, default 65,536) at initialization or override them on an individual `start` request. The soft cap counts selected input text in UTF-16 units and 32 per custom non-string value at frame boundaries, not bytes or model tokens.

## Typed history, tools and manual input

```tsx
import { ChatMaker, MessageField, type ChatController } from '@adsq/chat-maker-solid';

interface Reply {
  id: string;
  role: 'user' | 'assistant' | 'tool';
  content?: string;
  tool?: { label: string; results?: { title: string }[] };
  complete?: boolean;
}

export function Conversation() {
  let chat!: ChatController<Reply>;
  const history: readonly Reply[] = [{ id: 'm', role: 'assistant', content: 'Starting' }];
  return <>
    <ChatMaker<Reply>
      initialMessages={history}
      controllerRef={api => { chat = api; }}
      fieldModes={{ 'tool.label': 'snapshot', 'tool.results': 'snapshot' }}
      template={message => <>
        <MessageField message={message} path="content" />
        <MessageField message={message} path="tool.results[0].title || tool.label" />
      </>}
    />
    <button onClick={() => chat.feed([
      { id: 'm', tool: { label: 'Searching' } },
      { id: 'm', content: '…', tool: { results: [{ title: 'Result' }] } }
    ])}>Add batch</button>
  </>;
}
```

`ChatMakerProps<T>` infers the message type from readonly history or an explicit generic. A JSX child callback is also supported. An explicit `template` takes precedence. Render a conditional or custom tool with regular Solid JSX. The controller aliases `ChatMakerHandle<T>` and `ChatController<T>` expose `feed`, `reset`, `getMessages` and `setMessages`. Validate provider-specific data at your boundary. Types describe the expected record shape and cannot guarantee that every streamed frame is complete.

`initialMessages` and engine options configure a mounted instance. Use `setMessages` to replace history. Treat the results of `getMessages()` as read-only snapshots and template arguments as live views. Each row tracks the top-level fields a template reads. `MessageField` also compares its selected value, so an adjacent tool status change can leave the Markdown renderer idle. Passing an array to `feed` coalesces updates by row before publishing them. Existing rows keep their DOM hosts when restored in a different order with stable IDs. Use `messageKey` for custom display identity and `idField` for provider identity. Anonymous rows use their array positions.

Manual `feed` processes decoded chunks on the main thread. A live Worker stream uses the bindings above. Sending the same tokens to both APIs duplicates the work. The `connectChatHistory` helper is available from `/stream` for custom history slots.

## One default renderer

Both MessageField and /stream use Chat Maker Core's FieldCodec and SafeDomOps. The framework owns the surrounding template. Pass a path such as `key.key2.key3`, `{{key.key2.key3}}` or `{{items[0].label || title}}`; only data paths are accepted, not executable expressions. Changing the selected path resets that field. Use the same ID for successive fragments. Identical adjacent text deltas append twice; set contentMode to snapshot when each incoming value replaces the preceding field. A correction does not rebuild surrounding rows. Restored records should include complete: true if no more text is expected. Host render callbacks remain the application's responsibility.

For JSX pass the path as a string prop, e.g. `<MessageField message={row} path="{{key.key2.key3}}" />`. JSX expression evaluation and custom render functions stay on the main thread. A Worker only receives field descriptors for template bindings.

## Field updates (stream.13)

Configure a stable `fieldModes` map when creating ChatMaker. Use exact provider paths,
for example `{ 'tool.matches': 'snapshot', 'meta.label': 'snapshot', 'content': 'delta' }`.
When using a stream controller, pass the map in its `start` request instead.
Unspecified text appends, including repeated tokens; status and results replace by
default. Absent fields are preserved, explicit null clears the branch, and an
explicit snapshot of a list replaces it (including an empty list).

For a template stream, `bind({ host, path: 'status', when: value => value !== 'idle' })`
gates the selected value before any trusted select/render callbacks. The predicate
executes only in the host, not in the Worker. Only select data the host may receive:
even a hidden value is available to the predicate. Keep the Worker assets and
the core package at the same revision.
