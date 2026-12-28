import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { check, found, HttpError, id } from '../http.js';
import { allow, staff } from '../middleware/auth.js';
import { Class, Register, Report, Submission, User } from '../models/index.js';
import { studentData } from '../lib/stats.js';

const router = Router();

const base = (s) => ({
  id: s._id,
  name: s.name,
  email: s.email,
  portrait: s.portrait,
  seat: s.seat,
  class: s.class ? { _id: s.class._id, name: s.class.name, ...(s.class.room ? { room: s.class.room } : {}) } : null,
  guardian: s.guardian?.name ? { name: s.guardian.name, phone: s.guardian.phone ?? '' } : null,
});

// The list the table and the search box use: marks, concerns and the last ten days.
router.get('/students', staff, async (req, res) => {
  const students = await User.find({ role: 'student' }).populate('class', 'name').sort({ name: 1 });
  const data = await studentData(students, { days: 10 });
  res.json(
    students.map((s) => {
      const mine = data.get(String(s._id));
      return {
        ...base(s),
        average: mine.average,
        missing: mine.missing,
        concerns: mine.concerns,
        attendance: mine.attendance,
      };
    }),
  );
});

router.get('/students/:id', async (req, res) => {
  const student = await found(
    User.findOne({ _id: req.params.id, role: 'student' }).populate('class', 'name room'),
    'student',
  );
  if (req.user.role === 'student' && String(req.user._id) !== String(student._id)) {
    throw new HttpError(403, 'You do not have access to this page');
  }
  const [mine] = [...(await studentData([student])).values()];
  res.json({
    ...base(student),
    average: mine.average,
    missing: mine.missing,
    concerns: mine.concerns,
    attendance: mine.attendance,
    subjects: mine.subjects,
  });
});

const input = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().min(3).max(120),
  class: id,
  guardian: z
    .object({ name: z.string().trim().max(80).optional(), phone: z.string().trim().max(30).optional() })
    .optional(),
});

// The first seat nobody is sitting in.
async function freeSeat(classId, except) {
  const taken = await User.find({ class: classId, role: 'student', ...(except && { _id: { $ne: except } }) })
    .select('seat')
    .then((list) => new Set(list.map((s) => s.seat)));
  return Array.from({ length: 24 }, (_, i) => i).find((seat) => !taken.has(seat)) ?? 0;
}

async function usableEmail(email, except) {
  if (await User.exists({ email, ...(except && { _id: { $ne: except } }) })) {
    throw new HttpError(409, 'That email is already in use');
  }
}

async function full(classId) {
  const n = await User.countDocuments({ class: classId, role: 'student' });
  if (n >= 24) throw new HttpError(409, 'That class already has 24 students');
}

router.post('/students', allow('admin'), async (req, res) => {
  const data = check(input, req.body);
  const group = await found(Class.findById(data.class), 'class');
  await usableEmail(data.email);
  await full(group._id);
  const password = randomBytes(8).toString('base64url');
  const student = await User.create({
    name: data.name,
    email: data.email,
    password,
    role: 'student',
    class: group._id,
    seat: await freeSeat(group._id),
    guardian: data.guardian,
  });
  res.status(201).json({ id: student._id, password });
});

router.put('/students/:id', allow('admin'), async (req, res) => {
  const data = check(input, req.body);
  const student = await found(User.findOne({ _id: req.params.id, role: 'student' }), 'student');
  const group = await found(Class.findById(data.class), 'class');
  await usableEmail(data.email, student._id);
  const moving = !student.class?.equals(group._id);
  if (moving) await full(group._id);
  student.name = data.name;
  student.email = data.email;
  student.class = group._id;
  student.guardian = data.guardian;
  if (moving) student.seat = await freeSeat(group._id, student._id);
  await student.save();
  res.status(204).end();
});

// Their marks and attendance go with them.
router.delete('/students/:id', allow('admin'), async (req, res) => {
  const student = await found(User.findOne({ _id: req.params.id, role: 'student' }), 'student');
  await Promise.all([
    Submission.deleteMany({ student: student._id }),
    Report.deleteMany({ student: student._id }),
    Register.updateMany({ 'marks.student': student._id }, { $pull: { marks: { student: student._id } } }),
    student.deleteOne(),
  ]);
  res.status(204).end();
});

export default router;
