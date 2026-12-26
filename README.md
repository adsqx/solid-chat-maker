# Chat Maker for SolidJS

SolidJS components and helpers that show a streaming AI chat: a message list with safe, incrementally rendered Markdown, on [Chat Maker Core](https://github.com/adsqx/chat-maker-core). Bring your own endpoint, input and CSS. The components create DOM nodes and run in the browser only (no server rendering).

## Install

Git preview `0.0.0-stream.14`. Replace the SHAs with reviewed commits and use the Core revision pinned in this package's `package.json`. `prepare` builds on install. The npm release `stream.13` is older and has none of the optional entries.

```sh
npm install 'git+https://github.com/adsqx/chat-maker-core.git#CORE_SHA' 'git+https://github.com/adsqx/solid-chat-maker.git#ADAPTER_SHA' solid-js@^1.9.14
```

On Solid 2 install `solid-js@2 @solidjs/web@2` and add the export condition `solid-2`: `resolve.conditions: ['solid-2', ...defaultClientConditions]` in Vite and `customConditions: ['solid-2']` in `tsconfig.json`. Without it the build stops at an import Solid 2 no longer has.

## Example

```tsx
import {Show} from 'solid-js';
import {ChatMaker, type ChatController} from '@adsq/chat-maker-solid';
import {createSession} from '@adsq/chat-maker-solid/session';
import {openaiChat} from '@adsq/chat-maker-core/presets';

export function Chat() {
  let chat: ChatController | undefined, input!: HTMLInputElement;
  const {session, status} = createSession({
    chat: () => chat,
    map: openaiChat,
    request: history => ({url: '/api/chat', body: JSON.stringify({messages: history})}),
  });
  return <>
    <ChatMaker controllerRef={api => { chat = api; }} />
    <form onSubmit={event => { event.preventDefault(); void session.send(input.value); input.value = ''; }}>
      <input ref={input} /> <button>Send</button>
    </form>
    <Show when={status() === 'submitted' || status() === 'streaming'}>
      <button onClick={() => session.stop()}>Stop</button>
    </Show>
  </>;
}
```

## Size

gzip -9, minified, Solid external, Core included. The adapter's own code is 1.5 kB. [Method and versions](https://github.com/adsqx/chat-maker-core/blob/main/bench/compare/RESULTS.md).

| render one streamed Markdown answer | kB |
| --- | ---: |
| **`MessageField`** | **29.3** |
| `solid-markdown` 2 (without GFM) | 35.3 |

| message list, streaming answer, stop and regenerate | kB |
| --- | ---: |
| **`ChatMaker` + `createSession` + `openaiChat`** | **36.4** |
| `@ai-sdk/solid` 1.x `useChat` + `solid-markdown` (no list component) | 44.2 |

## Performance

Milliseconds to stream an answer with code, tables and lists, Chromium 159 on a shared Xeon VM; "over" means stopped after 2.5 s. Timings vary about 40% between runs.

| renderer | 20k chars, 4 per update | 20k, 100 per update | 100k, 100 per update | DOM nodes removed (20k) | selection |
| --- | ---: | ---: | ---: | ---: | --- |
| **`MessageField`** | 447 | 123 | 1550 | 15 | kept |
| `solid-markdown` + `remark-gfm` | over | over | over | 143889 | lost |

## Optional entries

None of them is part of the default import.

| entry | gives | details |
| --- | --- | --- |
| `./stream` | one answer or selected fields, main thread or Worker | [guide](docs/guide.md) |
| `./session` | `createSession`: send, stop, resume, regenerate, edit with branches, approval, persistence | [session](https://github.com/adsqx/chat-maker-core/blob/main/docs/session.md) |
| `./trace` | `createTraceSignal`: reasoning, tool calls and sources as plain steps | [trace](https://github.com/adsqx/chat-maker-core/blob/main/docs/trace.md) |
| `./dom` | `createStickToBottom`, `createCodeBlocks`: follow the end of the answer, copy buttons, highlighting | [DOM helpers](https://github.com/adsqx/chat-maker-core/blob/main/docs/dom.md) |

More: [guide](docs/guide.md) (fields, templates, Worker mode, update rules).

## Development

Node 22.13 or newer. `npm install`, `npm test`, `npm pack`. Tests check the public JSX types and mount the adapter in jsdom with simulated streams.
