import { mkdirSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
for (const f of ['app.js', 'api/ticket.js', 'api/compile.js', 'editor-entry.js', 'lib/compiler.js']) {
  const check = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  if (check.status !== 0) throw Error(check.stderr || 'Invalid JavaScript: ' + f);
}
const { tickets, validate } = await import('./tickets.js');
validate();
console.log(
  'EXAMIN: 512 unique tickets, 1024 unique questions, 512 unique practical conditions verified.'
);
const g = spawnSync('g++', ['--version'], { encoding: 'utf8' });
if (g.status !== 0) throw Error('Native GCC unavailable');
const sources = tickets
  .map((t, i) =>
    t.solution
      .replace(/^#include.*$/gm, '')
      .replace(/^using namespace std;$/gm, '')
      .replace('int main()', 'int task_' + i + '()')
  )
  .join('\n');
const cases = tickets
  .map(
    (t, i) =>
      '{istringstream in(' +
      JSON.stringify(t.task[2]) +
      ');ostringstream out;cin.rdbuf(in.rdbuf());cout.rdbuf(out.rdbuf());cin.clear();cout.clear();cout.flags(ios::skipws|ios::dec);cout.precision(6);task_' +
      i +
      '();if(norm(out.str())!=norm(' +
      JSON.stringify(t.task[3]) +
      ')){cerr<<"Sample mismatch ' +
      (i + 1) +
      ' got ["<<out.str()<<"]\\n";++errors;}}'
  )
  .join('\n');
const harness =
  '#include <iostream>\n#include <algorithm>\n#include <cmath>\n#include <iomanip>\n#include <string>\n#include <sstream>\nusing namespace std;\nstring norm(string s){istringstream i(s);string w,r;while(i>>w){if(!r.empty())r+=" ";r+=w;}return r;}\n' +
  sources +
  '\nint main(){int errors=0;auto *oldIn=cin.rdbuf();auto *oldOut=cout.rdbuf();\n' +
  cases +
  '\ncin.rdbuf(oldIn);cout.rdbuf(oldOut);return errors?1:0;}\n';
writeFileSync('/tmp/examin-bank-test.cpp', harness);
const c = spawnSync(
  'g++',
  ['-std=c++17', '-O0', '/tmp/examin-bank-test.cpp', '-o', '/tmp/examin-bank-test'],
  { encoding: 'utf8', timeout: 120000 }
);
if (c.status !== 0) throw Error(c.stderr || 'GCC build failed');
const test = spawnSync('/tmp/examin-bank-test', [], { encoding: 'utf8', timeout: 15000 });
if (test.status !== 0) throw Error(test.stderr || 'Sample test failed');
console.log('EXAMIN: all 512 C++ reference solutions compiled and sample outputs matched.');
mkdirSync('public', { recursive: true });
for (const f of ['index.html', 'style.css', 'app.js'])
  copyFileSync(f, 'public/' + f);
const publicTickets = tickets.map(({ number, questions, task }) => ({ number, questions, task }));
if (publicTickets.some(t => 'answers' in t || 'solution' in t)) throw Error('Private answers exposed');
writeFileSync('public/tickets.js', 'export const tickets = ' + JSON.stringify(publicTickets) + ';\n');
console.log('EXAMIN: browser ticket bank contains questions and samples only.');
await build({
  entryPoints: ['editor-entry.js'],
  outfile: 'public/editor.js',
  bundle: true,
  format: 'esm',
  minify: true,
  target: 'es2022'
});
