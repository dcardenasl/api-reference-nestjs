import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const path = new URL('../scripts/conformance.sh', import.meta.url);
const script = readFileSync(path, 'utf8');

describe('scripts/conformance.sh', () => {
  it('is valid shell', () => {
    expect(spawnSync('sh', ['-n', path.pathname]).status).toBe(0);
  });

  it('takes the spec repo path and fails without it', () => {
    const result = spawnSync('sh', [path.pathname], { encoding: 'utf8' });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('SPEC_REPO_PATH');
  });

  it('fails when the spec repo has no conformance/run.sh', () => {
    const result = spawnSync('sh', [path.pathname, '/nonexistent'], {
      encoding: 'utf8',
    });
    expect(result.status).toBe(2);
  });

  it('migrates, builds, starts, runs the suite unchanged, stops and keeps its exit code', () => {
    const order = [
      'prisma" migrate deploy',
      'nest" build',
      'node dist/main &',
      'sh conformance/run.sh',
    ].map((step) => script.indexOf(step));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(script).toContain('code=$?');
    expect(script).toContain('exit "$code"');
    expect(script).toContain(`trap 'kill "$pid"`);
    expect(script).toContain('EXIT INT TERM');
  });
});

describe('scripts/conformance.sh execution with stubbed dependencies', () => {
  // The agent sandbox forbids signalling other processes: the stub app exits by itself and `kill` is a shell
  // function that records its arguments, so nothing here depends on stopping a process.
  const run = (suiteCode: number) => {
    const root = mkdtempSync(join(tmpdir(), 'conformance-'));
    const write = (file: string, content: string) => {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), content);
    };
    write('repo/scripts/conformance.sh', script);
    write('repo/node_modules/.bin/prisma', '#!/bin/sh\nexit 0\n');
    write('repo/node_modules/.bin/nest', '#!/bin/sh\nexit 0\n');
    write(
      'repo/dist/main',
      `require('node:fs').writeFileSync(process.env.APP_PID_FILE, String(process.pid));\nsetTimeout(() => {}, 1500);\n`,
    );
    write('stubs/curl', '#!/bin/sh\nexit 0\n');
    // Exits 99 unless the script passes the base URL, which the real suite requires.
    write(
      'spec/conformance/run.sh',
      `#!/bin/sh\n[ "$1" = "http://localhost:4321" ] || exit 99\nexit ${suiteCode}\n`,
    );
    for (const bin of ['prisma', 'nest']) {
      chmodSync(join(root, 'repo/node_modules/.bin', bin), 0o755);
    }
    chmodSync(join(root, 'stubs/curl'), 0o755);
    const pidFile = join(root, 'app.pid');
    const killLog = join(root, 'kill.log');
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      PATH: `${join(root, 'stubs')}:${process.env.PATH}`,
      PORT: '4321',
      APP_PID_FILE: pidFile,
      KILL_LOG: killLog,
    };
    delete env.BASE_URL;
    const result = spawnSync(
      'sh',
      [
        '-c',
        'kill() { echo "$*" >> "$KILL_LOG"; }; . "$0"',
        join(root, 'repo/scripts/conformance.sh'),
        join(root, 'spec'),
      ],
      { encoding: 'utf8', env, timeout: 30000 },
    );
    const appPid = readFileSync(pidFile, 'utf8');
    const signalled = readFileSync(killLog, 'utf8').trim().split('\n');
    rmSync(root, { recursive: true, force: true });
    return { status: result.status, stopsApp: signalled.includes(appPid) };
  };

  it('keeps a non-zero exit code of the suite and stops the app', () => {
    expect(run(7)).toEqual({ status: 7, stopsApp: true });
  });

  it('returns zero when the suite passes and stops the app', () => {
    expect(run(0)).toEqual({ status: 0, stopsApp: true });
  });
});
