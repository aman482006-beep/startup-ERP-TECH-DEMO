import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { HttpError } from '../http.js';
import { Lesson, User } from '../models/index.js';

const COOKIE = 'token';

// Who is calling? Read the cookie, then look the person up again: the role comes from the
// database, never from the token, so a demoted account loses access at once.
export const auth = async (req, res, next) => {
  try {
    const token = req.cookies?.[COOKIE];
    if (!token) throw new HttpError(401, 'Please sign in');
    const payload = jwt.verify(token, config.secret);
    const user = await User.findById(payload.sub).populate('class', 'name room');
    if (!user) throw new HttpError(401, 'Please sign in');
    req.user = user;
    next();
  } catch (error) {
    next(error.status ? error : new HttpError(401, 'Please sign in'));
  }
};

export const allow =
  (...roles) =>
  (req, res, next) =>
    roles.includes(req.user.role) ? next() : next(new HttpError(403, 'You do not have access to this page'));

export const staff = allow('admin', 'teacher');

// A teacher may only touch a class they actually teach. The principal may touch any of them.
export async function mustTeach(user, classId) {
  if (user.role === 'admin') return;
  const teaches = await Lesson.exists({ teacher: user._id, class: classId });
  if (!teaches) throw new HttpError(403, 'You do not teach that class');
}

export function signIn(res, user) {
  const token = jwt.sign({ sub: user._id }, config.secret, { expiresIn: '7d' });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.production,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export const signOut = (res) => res.clearCookie(COOKIE, { path: '/' });

// Exactly what the front end is allowed to know about the signed-in person.
export function publicUser(user) {
  const base = { id: user._id, name: user.name, email: user.email, role: user.role, portrait: user.portrait };
  if (user.role === 'teacher') return { ...base, subject: user.subject };
  if (user.role === 'student') return { ...base, class: user.class };
  return base;
}
