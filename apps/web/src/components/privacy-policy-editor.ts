export type PrivacyBlockType = 'heading' | 'paragraph' | 'bulletList' | 'numberedList';
export type PrivacyListItem = { id: string; html: string };
export type PrivacyBlock = { id: string; type: PrivacyBlockType; html: string; items: PrivacyListItem[] };

export function createPrivacyId(): string {
  const value = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `policy-${value}`;
}

export function createPrivacyBlock(type: PrivacyBlockType, id = createPrivacyId()): PrivacyBlock {
  return { id, type, html: '', items: type === 'bulletList' || type === 'numberedList' ? [{ id: createPrivacyId(), html: '' }] : [] };
}

export function addPrivacyBlock(blocks: PrivacyBlock[], type: PrivacyBlockType, id?: string): PrivacyBlock[] {
  return [...blocks, createPrivacyBlock(type, id)];
}

export function updatePrivacyBlock(blocks: PrivacyBlock[], id: string, patch: Partial<Pick<PrivacyBlock, 'type' | 'html' | 'items'>>): PrivacyBlock[] {
  return blocks.map(block => block.id === id ? { ...block, ...patch } : block);
}

export function removePrivacyBlock(blocks: PrivacyBlock[], id: string): PrivacyBlock[] {
  return blocks.filter(block => block.id !== id);
}

export function changePrivacyBlockType(blocks: PrivacyBlock[], id: string, type: PrivacyBlockType): PrivacyBlock[] {
  return blocks.map(block => {
    if (block.id !== id || block.type === type) return block;
    const wasList = block.type === 'bulletList' || block.type === 'numberedList';
    const becomesList = type === 'bulletList' || type === 'numberedList';
    if (wasList && !becomesList) return { ...block, type, html: block.items.map(item => item.html).filter(Boolean).join('<br>'), items: [] };
    if (!wasList && becomesList) return { ...block, type, items: [{ id: createPrivacyId(), html: block.html }], html: '' };
    return { ...block, type };
  });
}

export function updatePrivacyListItem(blocks: PrivacyBlock[], blockId: string, itemId: string, html: string): PrivacyBlock[] {
  return blocks.map(block => block.id !== blockId ? block : { ...block, items: block.items.map(item => item.id === itemId ? { ...item, html } : item) });
}

export function addPrivacyListItem(blocks: PrivacyBlock[], blockId: string, itemId = createPrivacyId()): PrivacyBlock[] {
  return blocks.map(block => block.id !== blockId ? block : { ...block, items: [...block.items, { id: itemId, html: '' }] });
}

export function removePrivacyListItem(blocks: PrivacyBlock[], blockId: string, itemId: string): PrivacyBlock[] {
  return blocks.map(block => block.id !== blockId ? block : { ...block, items: block.items.filter(item => item.id !== itemId) });
}
