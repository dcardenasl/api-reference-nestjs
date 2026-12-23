import { existsSync, readFileSync } from 'node:fs';

const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const root = new URL('../', import.meta.url);

/** The order of the first appearance of each step in the README. */
function position(text: string): number {
  const index = readme.indexOf(text);
  expect(index, `README does not mention "${text}"`).toBeGreaterThanOrEqual(0);
  return index;
}

describe('README.md', () => {
  it('is written in English', () => {
    expect(readme).not.toMatch(/[áéíóúñ¿¡]/i);
    expect(readme).not.toMatch(/\b(para|instalar|arrancar|con|el|la)\b/);
    expect(readme).toMatch(/\bthe\b/);
  });

  it('lists the steps to run the API from a clean clone, in order', () => {
    const steps = [
      'pnpm install',
      'docker compose up',
      'export DATABASE_URL',
      'prisma migrate deploy',
      'pnpm build',
      'pnpm start:prod',
      'sh scripts/check.sh',
      'sh scripts/conformance.sh',
    ].map(position);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
  });

  it('documents every A.7 variable with its defaults', () => {
    for (const name of [
      'DATABASE_URL',
      'JWT_SECRET',
      'ACCESS_TOKEN_TTL_SECONDS',
      'REFRESH_TOKEN_TTL_SECONDS',
      'ADMIN_EMAIL',
      'ADMIN_PASSWORD',
    ]) {
      expect(readme).toMatch(new RegExp(`\\|\\s*\`${name}\``));
    }
    expect(readme).toContain('900');
    expect(readme).toContain('604800');
    expect(readme).toMatch(/at least 32 characters/);
  });

  it('names the requirements: Node 26, pnpm and Docker', () => {
    expect(readme).toMatch(/Node(\.js)? 26/);
    expect(readme).toMatch(/pnpm/);
    expect(readme).toMatch(/Docker/);
  });

  it('refers only to files and scripts that exist', () => {
    for (const path of [
      'compose.yaml',
      'scripts/check.sh',
      'scripts/conformance.sh',
      'LICENSE',
      'SECURITY.md',
      'CONTRIBUTING.md',
      'docs/adr',
    ]) {
      expect(readme, path).toContain(path);
      expect(existsSync(new URL(path, root)), path).toBe(true);
    }
  });

  it('uses the scripts of package.json by their real names', () => {
    const scripts = (
      JSON.parse(readFileSync(new URL('package.json', root), 'utf8')) as {
        scripts: Record<string, string>;
      }
    ).scripts;
    for (const [, name] of readme.matchAll(/^pnpm (?:run )?([\w:]+)/gm)) {
      if (name === 'install' || name === 'exec') continue;
      expect(Object.keys(scripts), `pnpm ${name}`).toContain(name);
    }
  });

  it('installs the pinned pnpm with npm and does not rely on corepack', () => {
    const pinned = (
      JSON.parse(readFileSync(new URL('package.json', root), 'utf8')) as {
        packageManager: string;
      }
    ).packageManager;
    expect(readme.toLowerCase()).not.toContain('corepack');
    expect(readme).toContain(`npm install --global ${pinned}`);
  });
});
