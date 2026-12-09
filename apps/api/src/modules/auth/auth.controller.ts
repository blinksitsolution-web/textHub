import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AppConfig } from '../../config/app-config.service';
import { CurrentAuth } from '../../common/current-auth.decorator';
import type { AuthContext } from '../../common/auth-context';
import { Public } from '../../common/public.decorator';
import { requestMeta } from '../../common/request-meta';
import { AuthService } from './auth.service';
import { LoginDto, LogoutDto, RefreshDto, RegisterDto } from './dto';
import { TokenService } from './token.service';

@ApiTags('auth')
@Controller('auth')
@Throttle({ default: { limit: 30, ttl: 60000 } })
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: TokenService,
    private readonly config: AppConfig,
  ) {}

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Register a direct business or reseller organisation' })
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.register(dto, requestMeta(req));
    this.setCookies(res, result.accessToken, result.refreshToken, result.expiresIn);
    return result;
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Log in with email and password' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(dto, requestMeta(req));
    this.setCookies(res, result.accessToken, result.refreshToken, result.expiresIn);
    return result;
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({ summary: 'Rotate a refresh token and issue a new access token' })
  async refresh(
    @Body() dto: RefreshDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const issued = await this.tokens.rotate(dto.refreshToken, requestMeta(req));
    this.setCookies(res, issued.accessToken, issued.refreshToken, issued.expiresIn);
    return {
      accessToken: issued.accessToken,
      refreshToken: issued.refreshToken,
      expiresIn: issued.expiresIn,
    };
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'Revoke a refresh token' })
  async logout(
    @Body() dto: LogoutDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.tokens.revoke(dto.refreshToken, requestMeta(req));
    this.clearCookies(res);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Current user, organisation, role, and permissions' })
  me(@CurrentAuth() auth: AuthContext) {
    return this.auth.me(auth.user.id, auth.tenant.id);
  }

  private setCookies(
    res: Response,
    accessToken: string,
    refreshToken: string,
    expiresIn: number,
  ): void {
    const base = {
      httpOnly: true,
      sameSite: this.config.cookieSameSite,
      secure: this.config.cookieSecure,
      path: '/',
    };
    res.cookie('texthub_access', accessToken, { ...base, maxAge: expiresIn * 1000 });
    res.cookie('texthub_refresh', refreshToken, {
      ...base,
      maxAge: this.config.env.REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000,
    });
  }

  private clearCookies(res: Response): void {
    res.clearCookie('texthub_access', { path: '/' });
    res.clearCookie('texthub_refresh', { path: '/' });
  }
}
