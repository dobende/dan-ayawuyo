import 'dotenv/config';
import { PrismaClient, Role } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import * as bcrypt from 'bcrypt';

const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:password@localhost:5433/campcare_dev?schema=public';
const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  const email = process.env.ADMIN_EMAIL;
  const name = process.env.ADMIN_NAME || 'System Administrator';
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error(
      'Set ADMIN_EMAIL and ADMIN_PASSWORD (and optionally ADMIN_NAME) before running the seed. ' +
        'Self-registration can only ever create STUDENT_STAFF accounts, so this is the only way to bootstrap the first administrator.',
    );
  }

  const existing = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });

  if (existing) {
    if (existing.role === Role.ADMIN) {
      console.log(`"${email}" is already an ADMIN. Nothing to do.`);
      return;
    }

    // Promote the existing account without touching its password.
    await prisma.user.update({
      where: { id: existing.id },
      data: { role: Role.ADMIN },
    });

    await prisma.auditLog.create({
      data: {
        userId: existing.id,
        action: 'ADMIN_SEEDED',
        details: `Promoted existing user ${email} to ADMIN via seed script`,
      },
    });

    console.log(`Promoted existing user "${email}" to ADMIN.`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, await bcrypt.genSalt(10));

  const user = await prisma.user.create({
    data: {
      email: email.toLowerCase(),
      name,
      passwordHash,
      role: Role.ADMIN,
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: user.id,
      action: 'ADMIN_SEEDED',
      details: `Created ADMIN user ${email} via seed script`,
    },
  });

  console.log(`Created ADMIN user "${email}".`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
