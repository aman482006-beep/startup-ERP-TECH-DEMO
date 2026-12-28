import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { check, found, HttpError } from '../http.js';
import { allow, staff } from '../middleware/auth.js';
import { Assignment, Class, Lesson, Submission, User } from '../models/index.js';
import { SUBJECTS } from '../models/index.js';

const router = Router();

router.get('/teachers', staff, async (req, res) => {
  const teachers = await User.find({ role: 'teacher' }).sort({ name: 1 });
  const [lessons, homerooms] = await Promise.all([
    Lesson.find({ teacher: { $in: teachers.map((t) => t._id) } }).populate('class', 'name'),
    Class.find({ homeroom: { $in: teachers.map((t) => t._id) } }),
  ]);
  const byTeacher = new Map();
  for (const l of lessons) {
    const key = String(l.teacher._id);
    const entry = byTeacher.get(key) ?? { lessons: 0, classes: new Set() };
    entry.lessons += 1;
    entry.classes.add(l.class.name);
    byTeacher.set(key, entry);
  }
  const homeroomOf = new Map(homerooms.map((c) => [String(c.homeroom), c.name]));
  res.json(
    teachers.map((t) => {
      const mine = byTeacher.get(String(t._id)) ?? { lessons: 0, classes: new Set() };
      return {
        id: t._id,
        name: t.name,
        email: t.email,
        subject: t.subject,
        portrait: t.portrait,
        lessons: mine.lessons,
        classes: [...mine.classes].sort(),
        homeroom: homeroomOf.get(String(t._id)) ?? null,
      };
    }),
  );
});

const input = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().min(3).max(120),
  subject: z.enum(SUBJECTS),
});

async function usableEmail(email, except) {
  if (await User.exists({ email, ...(except && { _id: { $ne: except } }) })) {
    throw new HttpError(409, 'That email is already in use');
  }
}

router.post('/teachers', allow('admin'), async (req, res) => {
  const data = check(input, req.body);
  await usableEmail(data.email);
  const password = randomBytes(8).toString('base64url');
  const teacher = await User.create({ ...data, password, role: 'teacher' });
  res.status(201).json({ id: teacher._id, password });
});

router.put('/teachers/:id', allow('admin'), async (req, res) => {
  const data = check(input, req.body);
  const teacher = await found(User.findOne({ _id: req.params.id, role: 'teacher' }), 'teacher');
  await usableEmail(data.email, teacher._id);
  teacher.name = data.name;
  teacher.email = data.email;
  teacher.subject = data.subject;
  await teacher.save();
  res.status(204).end();
});

router.delete('/teachers/:id', allow('admin'), async (req, res) => {
  const teacher = await found(User.findOne({ _id: req.params.id, role: 'teacher' }), 'teacher');
  const assignments = await Assignment.find({ teacher: teacher._id }).select('_id');
  await Promise.all([
    Lesson.deleteMany({ teacher: teacher._id }),
    Submission.deleteMany({ assignment: { $in: assignments.map((a) => a._id) } }),
    Assignment.deleteMany({ teacher: teacher._id }),
    Class.updateMany({ homeroom: teacher._id }, { $unset: { homeroom: 1 } }),
    teacher.deleteOne(),
  ]);
  res.status(204).end();
});

export default router;
