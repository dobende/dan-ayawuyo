import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Role, Prisma } from '@prisma/client';

@Injectable()
export class UsersService {
  constructor(
    private prisma: PrismaService,
    private authService: AuthService,
    private configService: ConfigService,
    private notificationsService: NotificationsService,
  ) {}

  async findAll(role?: Role) {
    const where = role ? { role } : {};
    return this.prisma.user.findMany({
      where,
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        mustChangePassword: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createUser(adminId: string, dto: { email: string; name: string; role: Role }) {
    this.authService.validateEmailDomain(dto.email);

    const email = dto.email.toLowerCase();
    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new ConflictException('A user with this email address already exists');
    }

    const defaultPassword = this.configService.get<string>('DEFAULT_USER_PASSWORD');
    if (!defaultPassword) {
      throw new BadRequestException(
        'DEFAULT_USER_PASSWORD is not configured on the server. Set it in the backend .env before creating users here.',
      );
    }

    const passwordHash = await bcrypt.hash(defaultPassword, await bcrypt.genSalt(10));

    const user = await this.prisma.user.create({
      data: {
        email,
        name: dto.name,
        passwordHash,
        role: dto.role,
        mustChangePassword: true,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: adminId,
        action: 'CREATE_USER',
        details: `Created user ${email} with role ${dto.role} and a default password (must change on first login)`,
      },
    });

    await this.notificationsService.notifyUserCreated(
      { email: user.email, name: user.name, role: user.role },
      defaultPassword,
    );

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
    };
  }

  async findOfficers() {
    return this.prisma.user.findMany({
      where: { role: Role.MAINTENANCE_OFFICER },
      select: {
        id: true,
        name: true,
        email: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  async updateRole(adminId: string, userId: string, newRole: Role) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.id === adminId) {
      throw new BadRequestException('You cannot modify your own administrator role');
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: { role: newRole },
    });

    // Audit Log
    await this.prisma.auditLog.create({
      data: {
        userId: adminId,
        action: 'UPDATE_USER_ROLE',
        details: `Updated role of user ${userId} to ${newRole}`,
      },
    });

    return {
      id: updatedUser.id,
      email: updatedUser.email,
      name: updatedUser.name,
      role: updatedUser.role,
    };
  }

  async remove(adminId: string, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.id === adminId) {
      throw new BadRequestException('You cannot delete your own administrator account');
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.user.delete({ where: { id: userId } });

        await tx.auditLog.create({
          data: {
            userId: adminId,
            action: 'DELETE_USER',
            details: `Deleted user ${user.email} (${userId})`,
          },
        });
      });
    } catch (err) {
      // Users with maintenance history (submitted requests, assignments, or
      // status update logs) are protected by a foreign key constraint so
      // that history isn't silently lost. Surface this as a clear 409
      // instead of an unhandled 500.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
        throw new ConflictException(
          'This user has existing maintenance requests, assignments, or status logs and cannot be deleted. Consider changing their role instead.',
        );
      }
      throw err;
    }

    return { success: true };
  }
}
