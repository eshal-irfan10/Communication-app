import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { userQueries } from './db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';
const JWT_EXPIRES = '7d';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
}

export interface JwtPayload {
  userId: string;
  username: string;
  email: string;
}

export async function registerUser(
  username: string,
  email: string,
  password: string
): Promise<{ user: AuthUser; token: string } | { error: string }> {
  if (!username || !email || !password) {
    return { error: 'All fields are required' };
  }
  if (password.length < 6) {
    return { error: 'Password must be at least 6 characters' };
  }
  if (userQueries.findByEmail.get(email)) {
    return { error: 'Email already registered' };
  }
  if (userQueries.findByUsername.get(username)) {
    return { error: 'Username already taken' };
  }

  const id = uuidv4();
  const passwordHash = await bcrypt.hash(password, 12);
  userQueries.create.run(id, username, email.toLowerCase(), passwordHash);

  const user: AuthUser = { id, username, email: email.toLowerCase() };
  const token = signToken(user);
  return { user, token };
}

export async function loginUser(
  email: string,
  password: string
): Promise<{ user: AuthUser; token: string } | { error: string }> {
  const user = userQueries.findByEmail.get(email.toLowerCase());
  if (!user) {
    return { error: 'Invalid email or password' };
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    return { error: 'Invalid email or password' };
  }

  const authUser: AuthUser = { id: user.id, username: user.username, email: user.email };
  const token = signToken(authUser);
  return { user: authUser, token };
}

export function signToken(user: AuthUser): string {
  const payload: JwtPayload = {
    userId: user.id,
    username: user.username,
    email: user.email,
  };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES });
}

export function verifyToken(token: string): JwtPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as JwtPayload;
  } catch {
    return null;
  }
}

export function getUserFromToken(token: string): AuthUser | null {
  const payload = verifyToken(token);
  if (!payload) return null;
  return { id: payload.userId, username: payload.username, email: payload.email };
}
