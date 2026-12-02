import { buildContent, type Content, type ContentData } from './content';

// Mesma identidade para quem usa o mesmo par SRD + biblioteca (várias telas e o host, um só Map)
const built = new WeakMap<ContentData, { srd: ContentData; content: Content }>();

export function contentFor(srd: ContentData, custom: ContentData): Content {
  const hit = built.get(custom);
  if (hit && hit.srd === srd) return hit.content;
  const content = buildContent(srd, custom);
  built.set(custom, { srd, content });
  return content;
}
