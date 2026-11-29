import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPrivacyBlock,
  addPrivacyListItem,
  changePrivacyBlockType,
  createPrivacyBlock,
  removePrivacyBlock,
  removePrivacyListItem,
  updatePrivacyBlock,
  updatePrivacyListItem,
} from '../apps/web/src/components/privacy-policy-editor.ts';

test('policy text blocks keep their own ids and content during edits and deletion', () => {
  let blocks = [];
  blocks = addPrivacyBlock(blocks, 'heading', 'heading-data');
  blocks = updatePrivacyBlock(blocks, 'heading-data', { html: 'البيانات التي نجمعها' });
  blocks = addPrivacyBlock(blocks, 'paragraph', 'paragraph-data');
  blocks = updatePrivacyBlock(blocks, 'paragraph-data', { html: 'نجمع البريد الإلكتروني وبيانات الحساب' });
  blocks = addPrivacyBlock(blocks, 'heading', 'heading-use');
  blocks = updatePrivacyBlock(blocks, 'heading-use', { html: 'استخدام البيانات' });
  blocks = addPrivacyBlock(blocks, 'paragraph', 'paragraph-use');
  blocks = updatePrivacyBlock(blocks, 'paragraph-use', { html: 'نستخدم البيانات لتشغيل الألعاب' });

  blocks = updatePrivacyBlock(blocks, 'paragraph-data', { html: 'نجمع البريد الإلكتروني فقط' });
  blocks = updatePrivacyBlock(blocks, 'heading-use', { html: '' });
  assert.equal(blocks.find(block => block.id === 'paragraph-use').html, 'نستخدم البيانات لتشغيل الألعاب');
  assert.equal(blocks.find(block => block.id === 'heading-data').html, 'البيانات التي نجمعها');

  blocks = removePrivacyBlock(blocks, 'heading-use');
  assert.deepEqual(blocks.map(block => block.id), ['heading-data', 'paragraph-data', 'paragraph-use']);
});

test('separate lists and list items remain independent and numbering order stays stable', () => {
  let blocks = [createPrivacyBlock('numberedList', 'numbered-one'), createPrivacyBlock('bulletList', 'bullet-two')];
  const firstList = blocks[0].items[0].id;
  const secondList = blocks[1].items[0].id;
  blocks = updatePrivacyListItem(blocks, 'numbered-one', firstList, 'بند واحد');
  blocks = addPrivacyListItem(blocks, 'numbered-one', 'numbered-item-two');
  blocks = updatePrivacyListItem(blocks, 'numbered-one', 'numbered-item-two', 'بند اثنان');
  blocks = updatePrivacyListItem(blocks, 'bullet-two', secondList, 'قائمة مستقلة');
  blocks = updatePrivacyListItem(blocks, 'numbered-one', firstList, '');

  assert.deepEqual(blocks[0].items.map(item => item.id), [firstList, 'numbered-item-two']);
  assert.equal(blocks[0].items[0].html, '');
  assert.equal(blocks[0].items[1].html, 'بند اثنان');
  assert.equal(blocks[1].items[0].html, 'قائمة مستقلة');

  blocks = removePrivacyListItem(blocks, 'numbered-one', firstList);
  assert.deepEqual(blocks[0].items.map(item => item.html), ['بند اثنان']);
  assert.equal(blocks[1].items[0].html, 'قائمة مستقلة');
});

test('changing a block type preserves its text while retaining an independent stable block id', () => {
  let blocks = [createPrivacyBlock('paragraph', 'stable-block')];
  blocks = updatePrivacyBlock(blocks, 'stable-block', { html: 'محتوى الفقرة' });
  blocks = changePrivacyBlockType(blocks, 'stable-block', 'numberedList');
  assert.equal(blocks[0].id, 'stable-block');
  assert.equal(blocks[0].type, 'numberedList');
  assert.equal(blocks[0].items[0].html, 'محتوى الفقرة');
  blocks = changePrivacyBlockType(blocks, 'stable-block', 'heading');
  assert.equal(blocks[0].id, 'stable-block');
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[0].html, 'محتوى الفقرة');
});
