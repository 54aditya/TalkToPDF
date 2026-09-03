import { Router } from 'express';
import { ValidationException, UnauthorizedException } from '../../core/exceptions.js';
import { get_mongodb } from '../../database/connection.js';
import { UserRepository } from '../../database/user_repository.js';
import {
  hash_password,
  verify_password,
  create_access_token,
  get_current_user_middleware,
} from '../../services/auth_service.js';
import { logger } from '../../core/logging.js';

const router = Router();
console.log("auth.js",1234567);

router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      throw new ValidationException('Name, email, and password are required.');
    }

    const db = get_mongodb();
    const repo = new UserRepository(db);

    const existing = await repo.get_by_email(email);
    if (existing) {
      throw new ValidationException('An account with this email address already exists.');
    }

    const hashed = hash_password(password);
    const user = await repo.create(name, email, hashed);

    const token = create_access_token(user._id);
    logger.info(`New user registered: ${email}`);

    return res.status(201).json({
      access_token: token,
      token_type: 'bearer',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  console.log(req);
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const db = get_mongodb();
    const repo = new UserRepository(db);

    const user = await repo.get_by_email(email);
    if (!user || !verify_password(password, user.hashed_password)) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const token = create_access_token(user._id);
    logger.info(`User logged in: ${email}`);

    return res.json({
      access_token: token,
      token_type: 'bearer',
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', get_current_user_middleware, (req, res) => {
  console.log(req,1111111111111);
  const user = { ...req.user };
  delete user.hashed_password;
  return res.json(user);
});

export default router;
