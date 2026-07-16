import { CanActivate, ExecutionContext, Injectable, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { RedisService } from '../redis/redis.service';

// Routes an account with an unchanged admin-issued default password may
// still reach. Everything else is blocked server-side so this isn't just a
// frontend redirect a direct API call could skip past.
const MUST_CHANGE_PASSWORD_ALLOWLIST = ['/auth/change-password', '/auth/logout', '/auth/validate'];

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private redisService: RedisService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers['authorization'];

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Session token missing or invalid');
    }

    const token = authHeader.split(' ')[1];
    const session = await this.redisService.getSession(token);

    if (!session) {
      throw new UnauthorizedException('Session expired or invalidated');
    }

    // Sliding expiration: any authenticated request (including the
    // heartbeat ping from the idle-timeout prompt) pushes the 2h TTL
    // forward, so an actively-used session never gets cut off mid-use.
    await this.redisService.touchSession(token);

    if (session.mustChangePassword && !MUST_CHANGE_PASSWORD_ALLOWLIST.includes(request.path)) {
      throw new ForbiddenException('You must change your password before continuing');
    }

    // Attach user information to request
    request.user = session;
    request.sessionToken = token;

    return true;
  }
}
