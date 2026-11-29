import { test, before, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails } from '@firebase/rules-unit-testing';
import { ref, uploadString, getBytes, deleteObject } from 'firebase/storage';
let env;
before(async () => { env = await initializeTestEnvironment({ projectId:'demo-laboon-local', storage:{host:'127.0.0.1',port:9199,rules:readFileSync('storage.rules','utf8')} }); });
after(async () => { await env?.cleanup(); });
test('Storage denies protected reads/writes for anonymous and signed-in clients', async () => {
  for (const client of [env.unauthenticatedContext(),env.authenticatedContext('player')]) {
    const target=ref(client.storage(),'private/test.txt');
    await assertFails(uploadString(target,'test'));
    await assertFails(getBytes(target));
    await assertFails(deleteObject(target));
  }
});
