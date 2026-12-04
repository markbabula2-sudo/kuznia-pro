import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { JwtService } from '@nestjs/jwt'
import { compare, hashSync } from 'bcryptjs'
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator'
import { Response } from 'express'
import { Pool } from 'pg'
import { PG } from '../db/db.module'
import { AuthGuard } from './auth.guard'

class LoginDto {
  @IsEmail() email: string
  @IsString() @MinLength(8) @MaxLength(100) password: string
}

// порівнюємо з фіктивним хешем, щоб час відповіді не видавав, чи існує email
const DUMMY_HASH = hashSync('dummy-password', 12)

@Controller('auth')
export class AuthController {
  constructor(@Inject(PG) private readonly pool: Pool, private readonly jwt: JwtService) {}

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const { rows } = await this.pool.query('SELECT id, email, role, password_hash FROM users WHERE email = $1', [
      dto.email.toLowerCase(),
    ])
    const user = rows[0]
    const ok = await compare(dto.password, user?.password_hash ?? DUMMY_HASH)
    if (!user || !ok) throw new UnauthorizedException('Невірний email або пароль')

    const prod = process.env.NODE_ENV === 'production'
    res.cookie('token', await this.jwt.signAsync({ sub: user.id, role: user.role }), {
      httpOnly: true,
      secure: prod,
      sameSite: prod ? 'none' : 'lax',
      maxAge: 8 * 3600 * 1000,
    })
    return { email: user.email, role: user.role }
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie('token')
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(@Req() req: any) {
    return { id: req.user.sub, role: req.user.role }
  }
}
