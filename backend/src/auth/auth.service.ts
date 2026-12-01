import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { getDb } from '../db';

export interface AuthUser {
  id: number;
  email: string;
  role: 'CONTRACTOR' | 'OFFICER_L1' | 'OFFICER_L2' | 'OFFICER_L3' | 'ADMIN';
  company_id: number | null;
  full_name: string;
}

@Injectable()
export class AuthService {
  constructor(private readonly jwtService: JwtService) {}

  async validateUser(email: string, pass: string): Promise<AuthUser> {
    const db = getDb();
    const user = await db('users').where({ email, is_active: true }).first();
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const isMatch = await bcrypt.compare(pass, user.password_hash);
    if (!isMatch) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      company_id: user.company_id,
      full_name: user.full_name,
    };
  }

  async login(user: AuthUser) {
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      company_id: user.company_id,
      full_name: user.full_name,
    };
    return {
      access_token: this.jwtService.sign(payload),
      user,
    };
  }

  async getUserById(id: number): Promise<AuthUser | null> {
    const db = getDb();
    const user = await db('users').where({ id, is_active: true }).first();
    if (!user) return null;
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      company_id: user.company_id,
      full_name: user.full_name,
    };
  }
}
