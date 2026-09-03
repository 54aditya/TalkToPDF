import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import settings from '../core/config.js';
import { logger } from '../core/logging.js';
import { get_mongodb } from '../database/connection.js';
import { UserRepository } from '../database/user_repository.js';
import { UnauthorizedException } from '../core/exceptions.js';

export function hash_password(plain) {
  const salt = bcrypt.genSaltSync(10);
  return bcrypt.hashSync(plain, salt);
}

export function verify_password(plain, hashed) {
  try {
    return bcrypt.compareSync(plain, hashed);
  } catch (e) {
    return false;
  }
}

export function create_access_token(userId) {
  const expireMinutes = settings.ACCESS_TOKEN_EXPIRE_MINUTES || 1440;
  const payload = {
    sub: userId,
    exp: Math.floor(Date.now() / 1000) + expireMinutes * 60,
  };
  return jwt.sign(payload, settings.SECRET_KEY, { algorithm: settings.ALGORITHM || 'HS256' });
}

export function decode_token(token) {
  try {
    const payload = jwt.verify(token, settings.SECRET_KEY, { algorithms: [settings.ALGORITHM || 'HS256'] });
    return payload.sub;
  } catch (e) {
    return null;
  }
}

export async function get_current_user_middleware(req, res, next) {
  try {
    const authHeader = req?.headers?.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')){
      throw new UnauthorizedException('Authentication credentials missing.');
    }

    const token = authHeader.split(' ')[1];
    const userId = decode_token(token);
    if (!userId) {
      throw new UnauthorizedException('Invalid or expired authentication token.');
    }

    const db = get_mongodb();
    const repo = new UserRepository(db);
    const user = await repo.get_by_id(userId);
    if (!user) {
      throw new UnauthorizedException('User account not found.');
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}
