import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { ConfigService } from '@nestjs/config';
import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';

describe('AuthService', () => {
  let service: AuthService;
  let prismaMock: any;
  let redisMock: any;

  beforeEach(async () => {
    prismaMock = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      auditLog: {
        create: jest.fn(),
      },
    };

    redisMock = {
      invalidateUserSessions: jest.fn(),
      setSession: jest.fn(),
      getSession: jest.fn(),
      deleteSession: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: RedisService, useValue: redisMock },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockImplementation((key) => {
              if (key === 'ALLOWED_DOMAINS') {
                return 'miva.university,student.miva.university';
              }
              return null;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('register', () => {
    it('should reject email domains not in the allowed list', async () => {
      await expect(
        service.register({
          email: 'test@invalid.com',
          name: 'Test User',
          passwordHash: 'password123',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should accept allowed domains and create user', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);
      prismaMock.user.create.mockResolvedValue({
        id: 'user-123',
        email: 'test@miva.university',
        name: 'Test User',
        role: Role.STUDENT_STAFF,
      });

      const result = await service.register({
        email: 'test@miva.university',
        name: 'Test User',
        passwordHash: 'password123',
      });

      expect(result.id).toBe('user-123');
      expect(prismaMock.user.create).toHaveBeenCalled();
    });

    it('should always create self-registered users with the STUDENT_STAFF role, ignoring any role passed in', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);
      prismaMock.user.create.mockResolvedValue({
        id: 'user-456',
        email: 'test@miva.university',
        name: 'Test User',
        role: Role.STUDENT_STAFF,
      });

      await service.register({
        email: 'test@miva.university',
        name: 'Test User',
        passwordHash: 'password123',
        // @ts-expect-error role is not part of the register DTO and must be ignored
        role: Role.ADMIN,
      });

      expect(prismaMock.user.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ role: Role.STUDENT_STAFF }) }),
      );
    });

    it('should reject already registered emails', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ id: 'existing' });

      await expect(
        service.register({
          email: 'test@miva.university',
          name: 'Test User',
          passwordHash: 'password123',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('login', () => {
    it('should verify password and return token with single session invalidation', async () => {
      const passwordHash = await bcrypt.hash('secret', 10);
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-123',
        email: 'test@miva.university',
        passwordHash,
        name: 'Test User',
        role: Role.STUDENT_STAFF,
      });

      const result = await service.login({
        email: 'test@miva.university',
        passwordHash: 'secret',
      });

      expect(result.sessionToken).toBeDefined();
      expect(result.user.id).toBe('user-123');
      
      // Verify single session enforcement was triggered
      expect(redisMock.invalidateUserSessions).toHaveBeenCalledWith('user-123');
      expect(redisMock.setSession).toHaveBeenCalled();
    });

    it('should throw on incorrect password', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-123',
        email: 'test@miva.university',
        passwordHash: 'some_hash',
      });

      await expect(
        service.login({
          email: 'test@miva.university',
          passwordHash: 'wrong_password',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
