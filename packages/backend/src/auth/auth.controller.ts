import { Controller, Post, Body, Get, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength, MaxLength } from 'class-validator';
import { AuthService } from './auth.service';
import { AuthGuard } from './auth.guard';
import { SessionUser } from './session-user.decorator';

class RegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @IsString()
  @MinLength(6)
  @MaxLength(72)
  passwordHash: string;
}

class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(1)
  passwordHash: string;
}

class ChangePasswordDto {
  @IsString()
  @MinLength(1)
  currentPassword: string;

  @IsString()
  @MinLength(6)
  @MaxLength(72)
  newPassword: string;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('register')
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('logout')
  @ApiBearerAuth('session-token')
  @UseGuards(AuthGuard)
  async logout(@Req() request: any) {
    const token = request.sessionToken;
    return this.authService.logout(token);
  }

  @Get('validate')
  @ApiBearerAuth('session-token')
  @UseGuards(AuthGuard)
  async validate(@SessionUser() user: any) {
    return user;
  }

  @Post('change-password')
  @ApiBearerAuth('session-token')
  @UseGuards(AuthGuard)
  async changePassword(
    @SessionUser() user: any,
    @Req() request: any,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(user.id, request.sessionToken, dto);
  }
}
