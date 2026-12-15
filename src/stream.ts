import {onCleanup,getOwner} from 'solid-js';
import {createStreamBinding,type StreamOptions,type StreamController} from '@adsq/chat-maker-core/stream';
export type * from '@adsq/chat-maker-core/stream';
export function createChatStream(host:()=>HTMLElement|null,options:StreamOptions):StreamController{
  if(!getOwner())throw Error('Create a chat stream within a Solid owner');
  const stream=createStreamBinding(host,options);
  onCleanup(()=>stream.dispose());
  return stream;
}

export {connectChatHistory} from '@adsq/chat-maker-core/stream';

import {createTemplateStream as createTemplate,type TemplateController} from '@adsq/chat-maker-core/stream';
export function createTemplateStream(options:StreamOptions):TemplateController{
  if(!getOwner())throw Error('Create a template stream within a Solid owner');
  const stream=createTemplate(options);
  onCleanup(()=>stream.dispose());
  return stream;
}
