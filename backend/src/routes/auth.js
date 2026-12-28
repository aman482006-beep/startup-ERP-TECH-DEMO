import { rateLimit } from 'express-rate-limit';
import { Router } from 'express';
import { z } from 'zod';
import { check, HttpError } from '../http.js';
import { auth, publicUser, signIn, signOut } from '../middleware/auth.js';
import { User } from '../models/index.js';

const router = Router();

// Twenty tries a quarter of an hour, and a wrong password costs one: nobody can
// brute-force a demo account, and a typo never feels like a lock-out.
const tries = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) =>
    res.status(429).json({ error: 'Too many sign-in attempts. Wait a few minutes and try again.' }),
});

const input = z.object({
  email: z.string().trim().toLowerCase().min(3).max(120),
  password: z.string().min(1).max(200),
});

router.post('/login', tries, async (req, res) => {
  const { email, password } = check(input, req.body);
  const user = await User.findOne({ email }).select('+password').populate('class', 'name room');
  if (!user || !(await user.checkPassword(password))) throw new HttpError(401, 'Wrong email or password');
  signIn(res, user);
  res.json(publicUser(user));
});

router.post('/logout', (req, res) => {
  signOut(res);
  res.json({ ok: true });
});

router.get('/me', auth, (req, res) => {
  res.json(publicUser(req.user));
});

export default router;
