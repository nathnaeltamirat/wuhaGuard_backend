const { spawn, execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const port = process.env.PORT || 3000;
const base = 'http://127.0.0.1:' + port;
const root = path.join(__dirname, '..');
async function ready() {
  try {
    const response = await fetch(base + '/health', { signal: AbortSignal.timeout(1500) });
    const data = await response.json();
    return response.ok && data.service === 'wuhaguard-api';
  } catch { return false; }
}
function openConsole() {
  console.log('Admin console: ' + base + '/admin-ui/');
  console.log('API docs: ' + base + '/docs/');
  if (process.platform === 'win32') execFile('rundll32.exe', ['url.dll,FileProtocolHandler', base + '/admin-ui/'], err => {
    if (err) console.error('Open the admin URL shown above in your browser.');
  });
}
async function main() {
  if (await ready()) { openConsole(); return; }
  if (!fs.existsSync(path.join(root, '.env'))) throw new Error('Missing .env. See README.md for setup.');
  const child = spawn(process.execPath, [path.join(root, 'src/server.js')], { cwd: root, stdio: 'inherit', env: process.env });
  let exited = false;
  child.on('exit', code => { exited = true; process.exitCode = code || 0; });
  child.on('error', err => console.error(err.message));
  for (let i = 0; i < 30 && !exited; i++) {
    if (await ready()) { openConsole(); return; }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  if (!exited) { child.kill(); throw new Error('Server did not start. Check the output above and PORT in .env.'); }
}
main().catch(err => { console.error(err.message); process.exitCode = 1; });
