const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { PrismaClient } = require('@prisma/client');

function runPrisma(args) {
  const result = spawnSync('npx', ['prisma', ...args], { encoding: 'utf8' });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  if (output.trim()) process.stdout.write(output);
  if (result.status !== 0) {
    process.stderr.write(`Prisma command failed: prisma ${args.join(' ')}\\n`);
    process.exit(result.status ?? 1);
  }
}

async function main() {
  const prisma = new PrismaClient();
  let existingSchema = false;
  let appliedMigrations = 0;
  try {
    const [tables] = await prisma.$queryRaw`
      SELECT
        to_regclass('"User"') IS NOT NULL AS user_table_exists,
        to_regclass('_prisma_migrations') IS NOT NULL AS migrations_table_exists
    `;
    existingSchema = Boolean(tables?.user_table_exists);
    if (tables?.migrations_table_exists) {
      const [count] = await prisma.$queryRaw`
        SELECT COUNT(*)::int AS count
        FROM "_prisma_migrations"
        WHERE finished_at IS NOT NULL
      `;
      appliedMigrations = Number(count?.count ?? 0);
    }
  } finally {
    await prisma.$disconnect();
  }

  if (existingSchema && appliedMigrations === 0) {
    console.warn('Existing Mawadda database found without applied Prisma migration history. Baseline existing schema migrations before applying the new email migration.');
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
  }

  runPrisma(['migrate', 'deploy']);
}

main().catch((error) => {
  console.error('Database migration preparation failed:', error);
  process.exit(1);
});
