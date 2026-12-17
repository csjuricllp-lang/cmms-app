import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

/** Marks a request whose JWT was already validated by this guard. */
const AUTHENTICATED = Symbol('jwtAuthenticated');

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private reflector: Reflector) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    // This guard is registered globally and again on most controllers. Each run
    // reloads the user from the database, so only do it once per request.
    const req =
      context.getType() === 'http' ? context.switchToHttp().getRequest() : null;
    if (req?.[AUTHENTICATED] && req.user) {
      return true;
    }

    const ok = (await super.canActivate(context)) as boolean;
    if (ok && req) {
      req[AUTHENTICATED] = true;
    }
    return ok;
  }
}
