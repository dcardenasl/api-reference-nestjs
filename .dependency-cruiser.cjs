// Layer rules (plan NX-D05): controllers never touch data, and a feature uses another one only through its service.
const DATA = '(\\.repository\\.ts$|^src/generated/|(^|/)prisma\\.service\\.ts$)';

module.exports = {
  forbidden: [
    {
      name: 'controllers-do-not-touch-data',
      severity: 'error',
      from: { path: '\\.controller\\.ts$' },
      to: { path: DATA },
    },
    {
      name: 'no-other-feature-repository-or-controller',
      severity: 'error',
      from: { path: '^src/([^/]+)/' },
      to: { path: '^src/[^/]+/.*\\.(repository|controller)\\.ts$', pathNot: '^src/$1/' },
    },
  ],
  options: {
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    doNotFollow: { path: 'node_modules' },
  },
};
