import { Controller, Get, Post, Patch, Delete, Param, Query, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { IsEnum, IsEmail, IsString, MinLength, MaxLength } from 'class-validator';
import { UsersService } from './users.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { SessionUser } from '../auth/session-user.decorator';
import { Role } from '@prisma/client';

class UpdateRoleDto {
  @IsEnum(Role)
  role: Role;
}

class CreateUserDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @IsEnum(Role)
  role: Role;
}

@ApiTags('users')
@ApiBearerAuth('session-token')
@Controller('users')
@UseGuards(AuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class UsersController {
  constructor(private usersService: UsersService) {}

  @Get()
  async findAll(@Query('role') role?: Role) {
    return this.usersService.findAll(role);
  }

  @Get('officers')
  async findOfficers() {
    return this.usersService.findOfficers();
  }

  @Post()
  async createUser(@SessionUser() admin: any, @Body() dto: CreateUserDto) {
    return this.usersService.createUser(admin.id, dto);
  }

  @Patch(':id/role')
  async updateRole(
    @SessionUser() admin: any,
    @Param('id') userId: string,
    @Body() dto: UpdateRoleDto,
  ) {
    return this.usersService.updateRole(admin.id, userId, dto.role);
  }

  @Delete(':id')
  async remove(@SessionUser() admin: any, @Param('id') userId: string) {
    return this.usersService.remove(admin.id, userId);
  }
}
