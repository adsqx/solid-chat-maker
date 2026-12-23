import { getOwner, onCleanup } from 'solid-js';
import {
  createStreamBinding, createTemplateStream as createTemplate,
  type StreamOptions, type StreamController, type TemplateController
} from '@adsq/chat-maker-core/stream';

export type * from '@adsq/chat-maker-core/stream';
export { connectChatHistory } from '@adsq/chat-maker-core/stream';

function owned<T extends StreamController>(create: () => T): T {
  if (!getOwner()) throw Error('Create a chat stream within a Solid owner');
  const stream = create();
  onCleanup(() => stream.dispose());
  return stream;
}

export function createChatStream(host: () => HTMLElement | null, options: StreamOptions): StreamController {
  return owned(() => createStreamBinding(host, options));
}

export function createTemplateStream(options: StreamOptions): TemplateController {
  return owned(() => createTemplate(options));
}
