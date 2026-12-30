import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

export async function openLocalStore(directory) {
  const file = join(directory, 'state.json');
  const db = await readFile(file, 'utf8').then(JSON.parse, async error => {
    if (error.code !== 'ENOENT') throw error;
    const seed = JSON.parse(await readFile(new URL('../content/bank.json', import.meta.url), 'utf8'));
    return {...seed, history: {}, requests: []};
  });
  // Active matches belong to this local runtime. Content and question history persist.
  db.rooms = Object.create(null);
  await mkdir(join(directory, 'assets'), {recursive: true});
  return {
    db,
    mode: 'محاكيات لعبون',
    uploads: join(directory, 'assets'),
    async save() {
      const {rooms, ...content} = db;
      await writeFile(file + '.tmp', JSON.stringify(content), {mode: 0o600});
      await rename(file + '.tmp', file);
    },
  };
}
