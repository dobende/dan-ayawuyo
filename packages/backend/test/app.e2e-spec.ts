import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { Role } from '@prisma/client';

describe('Authentication & Requests (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const testEmail = `student_${Date.now()}@miva.university`;
  const testPassword = 'password123';
  let sessionToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    prisma = moduleFixture.get<PrismaService>(PrismaService);
    await app.init();
  });

  afterAll(async () => {
    // Cleanup test user
    try {
      await prisma.user.delete({ where: { email: testEmail } });
    } catch (e) {}
    await prisma.$disconnect();
    await app.close();
  });

  it('/auth/register (POST) - Register a new student', async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: testEmail,
        name: 'Test Student',
        passwordHash: testPassword,
      })
      .expect(201);

    expect(response.body.email).toBe(testEmail);
    expect(response.body.role).toBe(Role.STUDENT_STAFF);
    expect(response.body.passwordHash).toBeUndefined();
  });

  it('/auth/register (POST) - ignores a client-supplied role and always creates STUDENT_STAFF', async () => {
    const escalationEmail = `escalation_${Date.now()}@miva.university`;

    const response = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: escalationEmail,
        name: 'Escalation Attempt',
        passwordHash: testPassword,
        role: Role.ADMIN,
      })
      .expect(201);

    expect(response.body.role).toBe(Role.STUDENT_STAFF);

    await prisma.user.delete({ where: { email: escalationEmail } });
  });

  it('/auth/login (POST) - Log in student and get token', async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        email: testEmail,
        passwordHash: testPassword,
      })
      .expect(201);

    expect(response.body.sessionToken).toBeDefined();
    expect(response.body.user.email).toBe(testEmail);
    sessionToken = response.body.sessionToken;
  });

  it('/auth/validate (GET) - Validate session token', async () => {
    const response = await request(app.getHttpServer())
      .get('/auth/validate')
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);

    expect(response.body.email).toBe(testEmail);
  });

  it('/requests/categories (GET) - Fetch categories list', async () => {
    const response = await request(app.getHttpServer())
      .get('/requests/categories')
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);

    expect(Array.isArray(response.body)).toBe(true);
    expect(response.body.length).toBeGreaterThan(0);
  });
});
