const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const backendRoot = path.join(__dirname, '..', 'backend');
const logPath = path.join(__dirname, '_backend_test_output.log');

const targets = process.argv.slice(2);
const files = targets.length > 0
  ? targets
  : [
      'tests/foundation/config.test.ts',
      'tests/foundation/database.test.ts',
      'tests/foundation/app.test.ts',
      'tests/modules/auth.test.ts',
      'tests/modules/organization.test.ts',
      'tests/modules/batches.test.ts',
      'tests/modules/operations.test.ts',
    ];

fs.rmSync(logPath, { force: true });

for (const file of files) {
  const result = spawnSync(
    process.execPath,
    ['--import', 'tsx', '--test', '--test-reporter', 'tap', file],
    {
      cwd: backendRoot,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    }
  );
  const output = [
    `# file ${file}`,
    result.stdout ?? '',
    `# stderr\n${result.stderr ?? ''}`,
    `# status ${result.status}`,
  ].join('\n');
  fs.appendFileSync(logPath, `${output}\n`);
}
console.log('done');
