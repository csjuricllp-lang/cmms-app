import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  Req,
  Res,
  UseGuards,
  Get,
  BadRequestException,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import * as express from 'express';
import { ThrottlerGuard, Throttle, SkipThrottle } from '@nestjs/throttler';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

import { Public } from './decorators/public.decorator';
import { AllowAnyRole } from './decorators/allow-any-role.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 50, ttl: 60000 } })
  @Post('register')
  async register(@Body() data: RegisterDto) {
    return this.authService.register(data);
  }

  @Public()
  @Throttle({ default: { limit: 50, ttl: 60000 } })
  @Post('register-open')
  async registerOpen(
    @Body() data: import('./dto/register.dto').OpenRegisterDto,
  ) {
    return this.authService.registerOpen(data);
  }

  @Public()
  @Throttle({ default: { limit: 500, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(
    @Body() loginDto: LoginDto,
    @Req() req: express.Request,
    @Res() res: express.Response,
  ) {
    const result: any = await this.authService.login(
      loginDto,
      req.ip || 'unknown',
      req.headers['user-agent'],
    );

    if (result.requires2FA) {
      return res.send({
        requires2FA: true,
        tempToken: result.tempToken,
      });
    }

    res.cookie('refresh_token', result.refresh_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 365 * 24 * 60 * 60 * 1000, // 365 days
    });

    return res.send({
      access_token: result.access_token,
      user: result.user,
      organizationConfig: result.organizationConfig,
    });
  }

  @Public()
  @Throttle({ default: { limit: 50, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('login/2fa')
  async verifyLogin2FA(
    @Body('tempToken') tempToken: string,
    @Body('code') code: string,
    @Req() req: express.Request,
    @Res() res: express.Response,
  ) {
    if (!tempToken || !code) {
      throw new BadRequestException('tempToken and verification code are required.');
    }

    const result = await this.authService.verifyLogin2FA(
      tempToken,
      code,
      req.ip || 'unknown',
      req.headers['user-agent'],
    );

    res.cookie('refresh_token', result.refresh_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 365 * 24 * 60 * 60 * 1000,
    });

    return res.send({
      access_token: result.access_token,
      user: result.user,
      organizationConfig: result.organizationConfig,
    });
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('refresh')
  async refresh(@Req() req: express.Request, @Res() res: express.Response) {
    const refreshToken = req.cookies['refresh_token'];
    if (!refreshToken) {
      return res
        .status(HttpStatus.UNAUTHORIZED)
        .send({ message: 'No refresh token' });
    }

    const result = await this.authService.refresh(refreshToken);

    res.cookie('refresh_token', result.refresh_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 365 * 24 * 60 * 60 * 1000, // 365 days
    });

    return res.send({
      access_token: result.access_token,
    });
  }

  @AllowAnyRole()
  @UseGuards(JwtAuthGuard)
  @Post('switch-organization')
  async switchOrganization(
    @Req() req: any,
    @Res() res: express.Response,
    @Body('organizationId') organizationId: string,
  ) {
    const currentRefreshToken = req.cookies?.['refresh_token'];
    const result = await this.authService.switchOrganization(
      req.user.userId,
      organizationId,
      currentRefreshToken,
    );

    res.cookie('refresh_token', result.refresh_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 365 * 24 * 60 * 60 * 1000, // 365 days
    });

    return res.send({
      access_token: result.access_token,
    });
  }

  @AllowAnyRole()
  @UseGuards(JwtAuthGuard)
  @Post('logout')
  async logout(@Req() req: any, @Res() res: express.Response) {
    const refreshToken = req.cookies['refresh_token'];
    const ip = req.ip || req.connection?.remoteAddress || '';
    const userAgent = req.headers['user-agent'] || '';
    await this.authService.logout(
      req.user.sub || req.user.userId,
      refreshToken,
    );
    res.clearCookie('refresh_token');
    return res.send({ message: 'Logged out successfully' });
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('forgot-password')
  async forgotPassword(@Body('email') email: string) {
    const formattedEmail = email.toLowerCase().trim();
    if (!formattedEmail) {
      throw new Error('Email is required');
    }
    await this.authService.forgotPassword(formattedEmail);
    return {
      message: 'If the email exists, a password reset link has been sent.',
    };
  }

  @AllowAnyRole()
  @Post('2fa/generate')
  @UseGuards(JwtAuthGuard)
  async generate2FA(@Req() req: any) {
    // Generates a new TOTP secret and returns the QR code
    return this.authService.generate2FASecret(req.user.id, req.user.email);
  }

  @AllowAnyRole()
  @Post('2fa/verify')
  @UseGuards(JwtAuthGuard)
  async verify2FA(@Req() req: any, @Body('token') token: string) {
    // Verifies the TOTP code and enables 2FA for the user
    return this.authService.verify2FAAndEnable(req.user.id, token);
  }

  @AllowAnyRole()
  @Post('2fa/setup')
  @UseGuards(JwtAuthGuard)
  async setup2FA(@Req() req: any, @Body('token') token: string) {
    if (!token) {
      throw new BadRequestException('Token is required for 2FA setup.');
    }
    return this.authService.verify2FAAndEnable(req.user.id, token);
  }

  @AllowAnyRole()
  @Post('2fa/disable')
  @UseGuards(JwtAuthGuard)
  async disable2FA(@Req() req: any, @Body('token') token: string) {
    if (!token) {
      throw new BadRequestException('Token is required to disable 2FA.');
    }
    return this.authService.disable2FA(req.user.id, token);
  }

  @SkipThrottle()
  @AllowAnyRole()
  @Get('organization')
  @UseGuards(JwtAuthGuard)
  async getCurrentOrganization(@Req() req: any) {
    const orgId = req.user?.organizationId;
    return this.authService.getOrganizationDetails(orgId);
  }

  @SkipThrottle()
  @AllowAnyRole()
  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getMe(@Req() req: any) {
    const user = await this.authService.findById(req.user.id, req.user?.organizationId);
    const organization = await this.authService.getOrganizationDetails(
      req.user?.organizationId,
    );
    return {
      user,
      organization,
      twoFactorEnabled: user?.twoFactorEnabled || false,
    };
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('reset-password')
  async resetPassword(@Body() body: any) {
    const { token, newPassword } = body;
    if (!token || !newPassword) {
      return { message: 'Token and new password are required.' };
    }
    await this.authService.resetPassword(token, newPassword);
    return { message: 'Password has been successfully reset.' };
  }
}
