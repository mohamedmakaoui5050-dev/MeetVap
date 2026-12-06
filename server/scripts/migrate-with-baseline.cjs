const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function runPrisma(args) {
  const result = spawnSync('npx', ['prisma', ...args], { encoding: 'utf8' });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  if (output.trim()) process.stdout.write(output);
  if (result.status !== 0) {
    process.stderr.write(`Prisma command failed: prisma ${args.join(' ')}\\n`);
    process.exit(result.status ?? 1);
  }
  return output;
}

const status = spawnSync('npx', ['prisma', 'migrate', 'status'], { encoding: 'utf8' });
const statusOutput = `${status.stdout ?? ''}${status.stderr ?? ''}`;
if (statusOutput.trim()) process.stdout.write(statusOutput);

if (status.status !== 0 && /P3005|database schema is not empty/i.test(statusOutput)) {
  console.warn('Existing database detected without Prisma migration history. Applying a one-time baseline for migrations already represented by the live schema.');
  const migrationsDir = path.join(process.cwd(), 'prisma', 'migrations');
  const migrations = fs.readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(migrationsDir, entry.name, 'migration.sql')))
    .map((entry) => entry.name)
    .filter((name) => name !== '000075_user_email')
    .sort();

  if (migrations.length === 0) {
    throw new Error('No existing migrations were found to baseline.');
  }

  for (const migration of migrations) {
    runPrisma(['migrate', 'resolve', '--applied', migration]);
  }
} else if (status.status !== 0) {
  process.stderr.write('Could not inspect Prisma migration status; refusing to modify the database.\\n');
  process.exit(status.status ?? 1);
}

runPrisma(['migrate', 'deploy']);
