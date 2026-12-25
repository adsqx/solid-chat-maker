import { createSignal, onCleanup } from 'solid-js';
import { codeBlocks, stickToBottom, type CodeBlockOptions, type StickToBottom } from '@adsq/chat-maker-core/dom';

export type * from '@adsq/chat-maker-core/dom';
export { codeBlocks, stickToBottom, createAnnouncer } from '@adsq/chat-maker-core/dom';

/** Give `ref` to the scroll container. It follows new content while the reader is at its end. */
export function createStickToBottom(options?: { threshold?: number }) {
  let stick: StickToBottom | undefined;
  const [atBottom, setAtBottom] = createSignal(true);
  onCleanup(() => stick?.dispose());
  return {
    ref(element: HTMLElement) {
      stick?.dispose();
      const value = stick = stickToBottom(element, options);
      value.subscribe(() => setAtBottom(value.atBottom));
    },
    atBottom,
    scrollToBottom: () => stick?.scrollToBottom()
  };
}

/** A ref that adds copy buttons and highlighting to the code inside the element. */
export function createCodeBlocks(options?: CodeBlockOptions) {
  let blocks: ReturnType<typeof codeBlocks> | undefined;
  onCleanup(() => blocks?.dispose());
  return (element: HTMLElement) => {
    blocks?.dispose();
    blocks = codeBlocks(element, options);
  };
}
