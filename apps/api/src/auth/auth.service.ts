import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcryptjs';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from './auth.types';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}
  private permissions(user: Awaited<ReturnType<AuthService['findUser']>>) {
    if (!user) return [];
    return [
      ...new Set(
        user.roles.flatMap((link) =>
          link.role.permissions.map((item) => item.permission.key),
        ),
      ),
    ];
  }
  private findUser(email: string) {
    return this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: {
        roles: {
          include: {
            role: {
              include: { permissions: { include: { permission: true } } },
            },
          },
        },
      },
    });
  }
  async login(email: string, password: string) {
    const user = await this.findUser(email);
    if (!user?.active || !(await compare(password, user.passwordHash)))
      throw new UnauthorizedException('E-mail ou senha inválidos.');
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastAccessAt: new Date() },
    });
    return this.issue({
      id: user.id,
      name: user.name,
      email: user.email,
      roles: user.roles.map((item) => item.role.name),
      permissions: this.permissions(user),
    });
  }
  async issue(payload: AuthUser) {
    const accessToken = await this.jwt.signAsync(payload, {
      secret: this.config.getOrThrow('JWT_SECRET'),
      expiresIn: this.config.get('JWT_ACCESS_TTL') ?? '15m',
    });
    const refreshToken = await this.jwt.signAsync(
      { sub: payload.id },
      {
        secret: this.config.getOrThrow('JWT_REFRESH_SECRET'),
        expiresIn: this.config.get('JWT_REFRESH_TTL') ?? '7d',
      },
    );
    await this.prisma.refreshToken.create({
      data: {
        userId: payload.id,
        tokenHash: this.digest(refreshToken),
        expiresAt: new Date(Date.now() + 7 * 86400000),
      },
    });
    return { user: payload, accessToken, refreshToken };
  }
  async refresh(token: string) {
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string }>(token, {
        secret: this.config.getOrThrow('JWT_REFRESH_SECRET'),
      });
      const stored = await this.prisma.refreshToken.findFirst({
        where: {
          userId: payload.sub,
          tokenHash: this.digest(token),
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
      });
      if (!stored) throw new Error('invalid');
      await this.prisma.refreshToken.update({
        where: { id: stored.id },
        data: { revokedAt: new Date() },
      });
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        include: {
          roles: {
            include: {
              role: {
                include: { permissions: { include: { permission: true } } },
              },
            },
          },
        },
      });
      if (!user?.active) throw new Error('inactive');
      return this.issue({
        id: user.id,
        name: user.name,
        email: user.email,
        roles: user.roles.map((item) => item.role.name),
        permissions: this.permissions(user),
      });
    } catch {
      throw new UnauthorizedException('Sessão expirada.');
    }
  }
  async logout(token?: string) {
    if (token)
      await this.prisma.refreshToken.updateMany({
        where: { tokenHash: this.digest(token), revokedAt: null },
        data: { revokedAt: new Date() },
      });
  }
  private digest(value: string) {
    return createHash('sha256').update(value).digest('hex');
  }
  async hashPassword(value: string) {
    return hash(value, 12);
  }
}
