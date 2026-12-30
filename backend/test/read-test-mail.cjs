const { readdir, readFile, unlink } = require('node:fs/promises');
const { join } = require('node:path');
const { inboxDirectory } = require('../dist/auth/local-inbox');

async function takeMessage(email, select) {
  if (process.env.NODE_ENV !== 'test' || !email.endsWith('@example.test')) throw Error('Expected test inbox');
  const directory = inboxDirectory();
  for (const name of await readdir(directory)) {
    if (!name.endsWith('.eml')) continue;
    const file = join(directory, name);
    const lines = (await readFile(file, 'utf8')).split('\r\n');
    if (!lines.includes('To: ' + email)) continue;
    const url = select(lines);
    if (!url) continue;
    await unlink(file);
    return url;
  }
  throw Error('Expected synthetic message missing');
}
function takeLink(email, purpose) {
  return takeMessage(email, lines => lines.find(line => line.startsWith(process.env.APP_ORIGIN + '/account/' + purpose + '#')));
}

function takeCode(email) {
  return takeMessage(email, lines => lines.includes('Subject: Your AyurSutra email verification code') &&
    lines.find(line => /^\d{8}$/.test(line)));
}
function takeDoctorInvitation(email) {
  return takeMessage(email, lines => lines.includes('Subject: Your AyurSutra doctor invitation') &&
    lines.includes(process.env.APP_ORIGIN + '/portal') && lines.find(line => /^[a-f0-9]{64}$/.test(line)));
}
module.exports = { takeLink, takeCode, takeDoctorInvitation };
