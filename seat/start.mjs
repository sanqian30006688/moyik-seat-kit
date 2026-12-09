// Starting the owner's AI program or git so that every argument arrives as it was written.
// On Windows, Node's `shell: true` joins the arguments unquoted into one cmd.exe line: an empty one
// vanishes and an & inside one starts another command. So the program is looked up on PATH here and
// started directly, and only a .cmd or .bat goes through cmd.exe, with each argument quoted for it.

import { spawn } from 'node:child_process';
import { statSync } from 'node:fs';
import { win32 } from 'node:path';

const isFile = (path) => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

/** Windows names its environment variables in any case; of two spellings Node passes on the first in sort order. */
const envValue = (env, name) => env[Object.keys(env).sort().find((k) => k.toUpperCase() === name.toUpperCase()) ?? name];

/** The program's file on PATH, or null. Only absolute PATH folders are searched, never the folder the program will run in. */
export function findOnPath(name, env = process.env, exists = isFile) {
  for (const entry of String(envValue(env, 'PATH') ?? '').split(';')) {
    const dir = entry.trim().replace(/^"(.*)"$/, '$1');
    if (!win32.isAbsolute(dir)) continue;
    for (const ext of ['.com', '.exe', '.bat', '.cmd']) {
      const file = win32.join(dir, name + ext);
      if (exists(file)) return file;
    }
  }
  return null;
}

/**
 * One argument inside a cmd.exe line. Always in quotes, so cmd reads no command in it; a quote is
 * doubled, which keeps cmd inside the quotes; backslashes before a quote and at the end are doubled
 * for the program's own parser; % is split up so cmd expands no %NAME%.
 */
export function cmdArg(arg) {
  const s = String(arg);
  if (/[\r\n]/.test(s)) throw new Error('参数里有换行，Windows 的命令解释器会在那里把它截断，所以没有启动');
  return `"${s.replace(/(\\*)"/g, '$1$1""').replace(/(\\+)$/, '$1$1').replace(/%/g, '%%cd:~,%')}"`;
}

/** What to hand spawn() to start `cmd` with `args`: unchanged, except on Windows. */
export function startOf(cmd, args, { platform = process.platform, env = process.env, exists } = {}) {
  if (platform !== 'win32') return { file: cmd, args, options: {} };
  const file = findOnPath(cmd, env, exists);
  if (!file) throw Object.assign(new Error(`找不到 ${cmd}`), { code: 'ENOENT' });
  // A batch file that starts a bare `node` must not find one in the work folder either.
  const options = { env: { ...env, NoDefaultCurrentDirectoryInExePath: '1' } };
  if (!/\.(bat|cmd)$/i.test(file)) return { file, args, options };
  return {
    file: win32.join(envValue(env, 'SystemRoot') || 'C:\\Windows', 'System32', 'cmd.exe'),
    args: ['/d', '/e:ON', '/v:OFF', '/s', '/c', `"${[file, ...args].map(cmdArg).join(' ')}"`],
    options: { ...options, windowsVerbatimArguments: true },
  };
}

/** spawn(), with the program found and started as startOf says. `shell: true` is left to the owner's own command line. */
export function start(cmd, args, opts = {}) {
  if (opts.shell) return spawn(cmd, args, opts);
  const s = startOf(cmd, args, { env: opts.env });
  return spawn(s.file, s.args, { ...opts, ...s.options });
}
