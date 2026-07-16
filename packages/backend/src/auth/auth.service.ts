import { Injectable, BadRequestException, UnauthorizedException, ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { Role } from '@prisma/client';

@Injectable()
export class AuthService {
  private allowedDomains: string[] = [];

  constructor(
    private prisma: PrismaService,
    private redisService: RedisService,
    private configService: ConfigService,
  ) {
    const domainsStr = this.configService.get<string>('ALLOWED_DOMAINS') || '';
    this.allowedDomains = domainsStr.split(',').map((d) => d.trim().toLowerCase()).filter(Boolean);
  }

  validateEmailDomain(email: string) {
    if (this.allowedDomains.length === 0) {
      return; // If no domains configured, allow registration
    }
    const parts = email.split('@');
    if (parts.length < 2) {
      throw new BadRequestException('Invalid email address format');
    }
    const domain = parts[1].toLowerCase();
    
    // Check if domain is allowed
    const isAllowed = this.allowedDomains.some((allowed) => domain === allowed || domain.endsWith('.' + allowed));
    if (!isAllowed) {
      throw new BadRequestException(`Email domain @${domain} is not permitted for registration`);
    }
  }

  async register(dto: { email: string; name: string; passwordHash: string }) {
    this.validateEmailDomain(dto.email);

    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (existingUser) {
      throw new ConflictException('A user with this email address already exists');
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(dto.passwordHash, salt);

    // Public self-registration is always STUDENT_STAFF. Elevated roles
    // (MAINTENANCE_OFFICER, ADMIN) can only be granted by an existing
    // administrator via the user management panel.
    const user = await this.prisma.user.create({
      data: {
        email: dto.email.toLowerCase(),
        name: dto.name,
        passwordHash,
        role: Role.STUDENT_STAFF,
      },
    });

    // Create Audit Log
    await this.prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'USER_REGISTRATION',
        details: `User registered with role ${user.role}`,
      },
    });

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    };
  }

  async login(dto: { email: string; passwordHash: string }) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (!user || !(await bcrypt.compare(dto.passwordHash, user.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password credentials');
    }

    // --- Single Session Enforcement ---
    // Invalidate previous active session if exists
    await this.redisService.invalidateUserSessions(user.id);

    // Generate new session token
    const sessionToken = crypto.randomUUID();

    const sessionData = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
    };

    // Store in Redis (2h TTL)
    await this.redisService.setSession(sessionToken, sessionData, 7200);

    // Create Audit Log
    await this.prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'USER_LOGIN',
        details: `User logged in from token ${sessionToken.substring(0, 8)}...`,
      },
    });

    return {
      sessionToken,
      user: sessionData,
    };
  }

  async changePassword(userId: string, sessionToken: string, dto: { currentPassword: string; newPassword: string }) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Session user no longer exists');
    }

    if (!(await bcrypt.compare(dto.currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, await bcrypt.genSalt(10));

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash, mustChangePassword: false },
    });

    // Keep the current session alive (same token, same remaining TTL) but
    // clear the forced-change flag so the frontend gate stops redirecting.
    await this.redisService.patchSession(sessionToken, { mustChangePassword: false });

    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'CHANGE_PASSWORD',
        details: user.mustChangePassword
          ? 'User set a new password to replace their admin-issued default password'
          : 'User changed their password',
      },
    });

    return { success: true };
  }

  async logout(sessionToken: string) {
    const session = await this.redisService.getSession(sessionToken);
    
    if (session) {
      await this.prisma.auditLog.create({
        data: {
          userId: session.id,
          action: 'USER_LOGOUT',
          details: `User logged out`,
        },
      });
    }

    await this.redisService.deleteSession(sessionToken);
    return { success: true };
  }
}
