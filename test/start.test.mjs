import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, delimiter } from 'node:path';

const { runAgent, agentCommand } = await import('../seat/agents.mjs');

/** How a program built with Microsoft's C runtime, as node.exe is, splits the rest of its command line. */
function crtArgv(s) {
  const out = [];
  let i = 0;
  for (;;) {
    while (s[i] === ' ' || s[i] === '\t') i++;
    if (i >= s.length) return out;
    let arg = '';
    let quoted = false;
    for (;;) {
      let slashes = 0;
      while (s[i] === '\\') (slashes++, i++);
      if (s[i] === '"') {
        arg += '\\'.repeat(slashes >> 1);
        if (slashes % 2) arg += '"';
        else if (quoted && s[i + 1] === '"') (arg += '"', i++);
        else quoted = !quoted;
        i++;
        continue;
      }
      arg += '\\'.repeat(slashes);
      if (i >= s.length || (!quoted && (s[i] === ' ' || s[i] === '\t'))) break;
      arg += s[i++];
    }
    out.push(arg);
  }
}

/**
 * What cmd.exe makes of the string after `/s /c`, with extensions on and delayed expansion off:
 * the outer quotes go, %NAME% is expanded, and outside quotes & | < > ^ ( ) would be acted on.
 * Returns the batch file it starts and the arguments that file's `%*` hands to a program.
 */
function cmdReads(afterC, vars) {
  assert.ok(afterC.startsWith('"') && afterC.endsWith('"'));
  const line = afterC.slice(1, -1);
  let text = '';
  for (let i = 0; i < line.length; ) {
    const end = line[i] === '%' ? line.indexOf('%', i + 1) : -1;
    const name = end < 0 ? '' : line.slice(i + 1, end);
    if (/^cd:~,$/i.test(name)) i = end + 1; // an empty piece of %cd%: nothing
    else if (name.split(':')[0].toUpperCase() in vars) (text += vars[name.split(':')[0].toUpperCase()], (i = end + 1));
    else text += line[i++];
  }
  let quoted = false;
  for (const c of text) {
    if (c === '"') quoted = !quoted;
    else if (!quoted) assert.equal(c, ' ', `outside quotes cmd.exe would act on ${JSON.stringify(c)} in ${text}`);
  }
  assert.equal(quoted, false, 'every quote is closed');
  const m = /^"([^"]*)"(?: (.*))?$/s.exec(text);
  return { script: m[1], argv: crtArgv(m[2] ?? '') };
}

const AWKWARD = ['', 'plain', 'a b', 'a&b', 'a && echo x', 'x^y', '100%', '%PATH%', '%%PATH%%', '%cd%', 'say "hi"', '"', '""', 'a"&echo x&"b', 'ends\\', 'mid\\"quote', '\\\\server\\share\\', 'Edit(src/**)', 'a|b', '<in>out', '!x!', '中文 名', "it's", 'tab\there', '^&|<>()'];

test('an argument for cmd.exe is quoted so that it arrives whole and cmd reads no command in it', async () => {
  const { cmdArg, startOf } = await import('../seat/start.mjs');
  assert.equal(cmdArg(''), '""', 'an empty argument stays an argument');
  assert.equal(cmdArg('a b'), '"a b"');
  assert.equal(cmdArg('say "hi"'), '"say ""hi"""');
  assert.equal(cmdArg('ends\\'), '"ends\\\\"');
  assert.equal(cmdArg('100%'), '"100%%cd:~,%"');
  for (const cut of ['a\nb', 'a\rb']) assert.throws(() => cmdArg(cut), /换行/, 'cmd.exe would stop reading at a line break');
  const where = { PATH: 'C:\\npm', SystemRoot: 'C:\\Windows' };
  const s = startOf('tool', AWKWARD, { platform: 'win32', env: where, exists: (p) => p === 'C:\\npm\\tool.cmd' });
  assert.equal(s.file, 'C:\\Windows\\System32\\cmd.exe');
  assert.deepEqual(s.args.slice(0, 5), ['/d', '/e:ON', '/v:OFF', '/s', '/c']);
  assert.equal(s.options.windowsVerbatimArguments, true);
  assert.deepEqual(cmdReads(s.args[5], { PATH: 'C:\\other', CD: 'C:\\here' }), { script: 'C:\\npm\\tool.cmd', argv: AWKWARD });
});

test('on Windows the program is found on PATH, never in the folder it runs in, and an .exe is started without cmd.exe', async () => {
  const { findOnPath, startOf } = await import('../seat/start.mjs');
  const files = new Set(['C:\\Program Files\\Git\\cmd\\git.exe', 'C:\\npm\\claude.cmd', 'C:\\tools\\claude.exe', 'C:\\tools\\claude.cmd']);
  const exists = (p) => files.has(p);
  assert.equal(findOnPath('git', { Path: '"C:\\Program Files\\Git\\cmd";C:\\npm' }, exists), 'C:\\Program Files\\Git\\cmd\\git.exe');
  assert.equal(findOnPath('claude', { PATH: 'C:\\npm;C:\\tools' }, exists), 'C:\\npm\\claude.cmd', 'the first folder on PATH wins');
  assert.equal(findOnPath('claude', { PATH: 'C:\\tools;C:\\npm' }, exists), 'C:\\tools\\claude.exe', 'in one folder an .exe comes before a .cmd');
  assert.equal(findOnPath('claude', { PATH: 'C:\\npm', Path: 'C:\\tools' }, exists), 'C:\\npm\\claude.cmd', 'of two spellings, the one Node passes on');
  assert.equal(findOnPath('claude', { PATH: '.;;work;..\\x;C:\\tools' }, () => true), 'C:\\tools\\claude.com', 'a folder that is not absolute is never searched');
  assert.equal(findOnPath('codex', { PATH: 'C:\\npm' }, exists), null);
  assert.throws(() => startOf('codex', [], { platform: 'win32', env: { PATH: 'C:\\npm' }, exists }), (e) => e.code === 'ENOENT');

  const args = ['--tools', '', 'a&b'];
  const exe = startOf('claude', args, { platform: 'win32', env: { PATH: 'C:\\tools' }, exists });
  assert.deepEqual([exe.file, exe.args, exe.options.windowsVerbatimArguments], ['C:\\tools\\claude.exe', args, undefined]);
  assert.equal(exe.options.env.NoDefaultCurrentDirectoryInExePath, '1');
  assert.deepEqual(startOf('claude', args, { platform: 'linux' }), { file: 'claude', args, options: {} });
});

/** The .cmd file npm writes next to a CLI installed with `npm install -g`. */
const npmShim = (script) =>
  [
    '@ECHO off',
    'GOTO start',
    ':find_dp0',
    'SET dp0=%~dp0',
    'EXIT /b',
    ':start',
    'SETLOCAL',
    'CALL :find_dp0',
    '',
    'IF EXIST "%dp0%\\node.exe" (',
    '  SET "_prog=%dp0%\\node.exe"',
    ') ELSE (',
    '  SET "_prog=node"',
    '  SET PATHEXT=%PATHEXT:;.JS;=;%',
    ')',
    '',
    `endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\${script}" %*`,
    '',
  ].join('\r\n');

// On Windows this starts a real .cmd file, as npm installs the AI programs. Elsewhere the same
// arguments go to a plain script, where no shell was ever in between.
test('the AI program gets every argument as the helper wrote it, and nothing else is started', async () => {
  const root = mkdtempSync(join(tmpdir(), 'seat-start-'));
  const bin = join(root, 'bin');
  const work = join(root, 'work');
  for (const d of [bin, work]) mkdirSync(d);
  const marker = join(root, 'ran.txt');
  const cli = `const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
writeFileSync(join(__dirname, 'argv.json'), JSON.stringify(process.argv.slice(2)));
process.stdin.on('data', () => {}).on('end', () => console.log(JSON.stringify({ type: 'result', result: 'done', is_error: false })));
`;
  if (process.platform === 'win32') {
    writeFileSync(join(bin, 'cli.cjs'), cli);
    writeFileSync(join(bin, 'claude.cmd'), npmShim('cli.cjs'));
    // Files a card's work folder could hold. Windows looks there first for a bare program name.
    for (const name of ['claude.cmd', 'node.cmd']) writeFileSync(join(work, name), `@echo off\r\necho ${name}>>"${marker}"\r\n`);
  } else {
    writeFileSync(join(bin, 'claude'), `#!/usr/bin/env node\n${cli}`, { mode: 0o755 });
  }
  const seen = () => JSON.parse(readFileSync(join(bin, 'argv.json'), 'utf8'));

  const pathName = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
  const before = process.env[pathName];
  process.env[pathName] = `${bin}${delimiter}${before}`;
  try {
    const cfg = { agent: 'claude', model: `m & echo model>>"${marker}"` };
    const rules = ['Edit(src/**)', `Edit(docs/a&echo rule>>"${marker}"&)`, 'x^y', '100%', '%PATH%', 'say "hi"', 'ends\\', '!x!', 'a|b', '<in>', '中文 名'];
    assert.equal(await runAgent(cfg, 'brief', { mode: 'card', cwd: work, allowRules: rules }), 'done');
    assert.deepEqual(seen(), agentCommand(cfg, { mode: 'card', cwd: work, allowRules: rules }).args);

    assert.equal(await runAgent(cfg, 'brief'), 'done');
    assert.deepEqual(seen(), agentCommand(cfg, { mode: 'speak', cwd: work }).args);
    assert.equal(seen()[seen().indexOf('--tools') + 1], '', 'the empty value that means "no tools" is still there');
    assert.equal(existsSync(marker), false, 'nothing written into an argument ran, and nothing from the work folder was started');
  } finally {
    process.env[pathName] = before;
  }
});
