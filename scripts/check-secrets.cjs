const { readdirSync, readFileSync } = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const patterns = [/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, /\bsk-(?:proj-)?[A-Za-z0-9_-]{24,}/];
const found = []; let checked = 0;
function visit(directory) {
  let entries; try { entries = readdirSync(directory,{withFileTypes:true}); } catch { return; }
  for (const entry of entries) {
    const file = path.join(directory,entry.name);
    if(entry.isDirectory()) visit(file);
    else if(/\.(tsx?|m?js|cjs|json|ya?ml|md|html|css)$/.test(entry.name)) {
      checked++; const content = readFileSync(file,'utf8');
      if(patterns.some(pattern => pattern.test(content))) found.push(path.relative(root,file));
    }
  }
}
['frontend/src','backend/src','docs','.github'].forEach(directory => visit(path.join(root,directory)));
if(found.length) { console.error('Potential credential material in files:',found.join(', ')); process.exitCode=1; }
else console.log('Source secret-pattern scan passed ('+checked+' files). Private environment, backup and test-artifact directories excluded. This is not a full audit.');

