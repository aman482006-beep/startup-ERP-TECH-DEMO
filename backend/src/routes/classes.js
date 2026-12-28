import { Router } from 'express';
import { z } from 'zod';
import { check, found, HttpError, id } from '../http.js';
import { allow, mustTeach } from '../middleware/auth.js';
import { Class, Lesson, User } from '../models/index.js';

const router = Router();

// A clash the timetable must never make: 409 with a sentence that says which one.
const clash = (error) => {
  if (error?.code !== 11000) throw error;
  const where = Object.keys(error.keyPattern ?? {})[0];
  throw new HttpError(
    409,
    where === 'teacher'
      ? 'That teacher is already teaching then'
      : where === 'room'
        ? 'That room is already taken then'
        : where === 'name'
          ? 'There is already a class with that name'
          : 'That class already has a lesson in that slot',
  );
};

async function studentCounts(ids) {
  const rows = await User.aggregate([
    { $match: { role: 'student' } },
    { $group: { _id: '$class', n: { $sum: 1 } } },
  ]);
  const map = new Map(rows.map((r) => [String(r._id), r.n]));
  return ids.map((id) => map.get(String(id)) ?? 0);
}

router.get('/classes', async (req, res) => {
  const classes = await Class.find().sort({ name: 1 }).populate('homeroom', 'name portrait');
  const counts = await studentCounts(classes.map((c) => c._id));
  res.json(
    classes.map((c, i) => ({
      id: c._id,
      name: c.name,
      room: c.room,
      homeroom: c.homeroom ? { _id: c.homeroom._id, name: c.homeroom.name, portrait: c.homeroom.portrait } : null,
      students: counts[i],
    })),
  );
});

// What everybody's week looks like. A student only ever sees their own class,
// a teacher only the lessons they teach, the principal all of them.
router.get('/classes/lessons', async (req, res) => {
  const filter =
    req.user.role === 'teacher'
      ? { teacher: req.user._id }
      : req.user.role === 'student'
        ? { class: req.user.class?._id ?? null }
        : {};
  const lessons = await Lesson.find(filter)
    .populate('class', 'name')
    .populate('teacher', 'name portrait')
    .sort({ day: 1, period: 1 });
  res.json(
    lessons.map((l) => ({
      id: l._id,
      class: { _id: l.class._id, name: l.class.name },
      teacher: { _id: l.teacher._id, name: l.teacher.name, portrait: l.teacher.portrait },
      subject: l.subject,
      room: l.room,
      day: l.day,
      period: l.period,
    })),
  );
});

const lessonInput = z.object({
  class: id,
  teacher: id,
  subject: z.enum(['Maths', 'Science', 'English', 'History', 'Geography', 'Art', 'PE']).optional(),
  room: z.string().trim().min(1).max(30),
  day: z.coerce.number().int().min(1).max(5),
  period: z.coerce.number().int().min(1).max(6),
});

router.post('/classes/lessons', allow('admin'), async (req, res) => {
  const data = check(lessonInput, req.body);
  const teacher = await found(User.findOne({ _id: data.teacher, role: 'teacher' }), 'teacher');
  try {
    const lesson = await Lesson.create({
      class: data.class,
      teacher: teacher._id,
      subject: teacher.subject ?? data.subject, // the subject is the teacher's own
      room: data.room,
      day: data.day,
      period: data.period,
    });
    res.status(201).json({ id: lesson._id });
  } catch (error) {
    clash(error);
  }
});

router.delete('/classes/lessons/:id', allow('admin'), async (req, res) => {
  const lesson = await found(Lesson.findById(req.params.id), 'lesson');
  await lesson.deleteOne();
  res.status(204).end();
});

const classInput = z.object({
  name: z.string().trim().min(1).max(20),
  room: z.string().trim().max(30).optional(),
  homeroom: id.nullish(),
});

router.post('/classes', allow('admin'), async (req, res) => {
  const data = check(classInput, req.body);
  try {
    const created = await Class.create({ ...data, homeroom: data.homeroom ?? undefined, room: data.room || undefined });
    res.status(201).json({ id: created._id });
  } catch (error) {
    clash(error);
  }
});

router.delete('/classes/:id', allow('admin'), async (req, res) => {
  const group = await found(Class.findById(req.params.id), 'class');
  if (await User.exists({ class: group._id })) throw new HttpError(409, 'Move its students to another class first');
  await Lesson.deleteMany({ class: group._id });
  await group.deleteOne();
  res.status(204).end();
});

// Move one student to a seat. If somebody sits there, they swap.
router.put('/classes/:id/seats', allow('admin', 'teacher'), async (req, res) => {
  await mustTeach(req.user, req.params.id);
  const { student, seat } = check(z.object({ student: id, seat: z.coerce.number().int().min(0).max(23) }), req.body);
  const mover = await found(
    User.findOne({ _id: student, class: req.params.id, role: 'student' }),
    'student',
  );
  await User.bulkWrite([
    {
      updateOne: {
        filter: { class: mover.class, role: 'student', seat, _id: { $ne: mover._id } },
        update: { $set: { seat: mover.seat } },
      },
    },
    { updateOne: { filter: { _id: mover._id }, update: { $set: { seat } } } },
  ]);
  res.status(204).end();
});

export default router;
