const { readdir, readFile, unlink } = require('node:fs/promises');
const { join } = require('node:path');
const { inboxDirectory } = require('../dist/auth/local-inbox');

async function takeLink(email, purpose) {
  if (process.env.NODE_ENV !== 'test' || !email.endsWith('@example.test')) throw Error('Expected test inbox');
  const directory = inboxDirectory();
  for (const name of await readdir(directory)) {
    if (!name.endsWith('.eml')) continue;
    const file = join(directory, name);
    const lines = (await readFile(file, 'utf8')).split('\r\n');
    if (!lines.includes('To: ' + email)) continue;
    const url = lines.find(line => line.startsWith(process.env.APP_ORIGIN + '/account/' + purpose + '#'));
    if (!url) continue;
    await unlink(file);
    return url;
  }
  throw Error('Expected synthetic message missing');
}
module.exports = { takeLink };
