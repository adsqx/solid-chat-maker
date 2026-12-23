/** @jsxImportSource solid-js */
import {
  ChatMaker, MessageField,
  type ChatController, type ChatMakerHandle, type ChatMakerProps, type ChatMessage
} from '@adsq/chat-maker-solid';
import { createTemplateStream } from '@adsq/chat-maker-solid/stream';

interface Reply {
  id: string;
  role: 'assistant' | 'tool';
  content?: string;
  tool?: { label: string; results: readonly { title: string }[] };
}

const history: readonly Reply[] = [{ id: 'm', role: 'assistant', content: 'hello' }];
let api!: ChatController<Reply>;
const options: ChatMakerProps<Reply> = {
  initialMessages: history,
  messageKey: message => message.id,
  fieldModes: { 'tool.label': 'snapshot' },
  controllerRef: handle => { api = handle; }
};
<ChatMaker {...options} template={message =>
  <section>
    {message.tool?.label}
    <MessageField message={message} path="tool.results[0].title || content" />
  </section>
} />;
<ChatMaker initialMessages={history}>{message => message.content}</ChatMaker>;
<ChatMaker<Reply> template={message => {
  // @ts-expect-error unknown tool field
  return message.tool?.unknown;
}} />;
const handle: ChatMakerHandle<Reply> = api;
handle.feed({ id: 'm', content: '!' });
handle.setMessages(history);
const result: Reply[] = handle.getMessages();
// @ts-expect-error malformed tool result
handle.setMessages([{ ...result[0], tool: { label: 17 } }]);
// @ts-expect-error message key must be a scalar
<ChatMaker<Reply> messageKey={message => message.tool} />;

declare const raw: ChatMessage;
// @ts-expect-error raw provider data must be narrowed
raw.content.toUpperCase();

createTemplateStream({ mode: 'main' }).bind<Reply['tool'], number>({
  host: document.createElement('div'), path: 'tool',
  when: tool => !!tool?.results.length,
  select: tool => tool?.results.length ?? 0,
  render: (node, count) => { node.textContent = count.toFixed(0); }
});
