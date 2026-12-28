import { Router } from 'express';
import { z } from 'zod';
import { schoolDay, weekOf } from '../dates.js';
import { check, found, HttpError } from '../http.js';
import { mustTeach, staff } from '../middleware/auth.js';
import { Class, Register, User } from '../models/index.js';

const router = Router();

const dayInput = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a day');

// One class, one day: who is in, who was in earlier this week, and who saved it.
router.get('/attendance/:classId', staff, async (req, res) => {
  const day = req.query.day ? check(dayInput, String(req.query.day)) : schoolDay();
  const group = await found(Class.findById(req.params.classId), 'class');
  const students = await User.find({ class: group._id, role: 'student' }).sort({ seat: 1 });
  const week = weekOf(day);
  const [here, thatWeek] = await Promise.all([
    Register.findOne({ class: group._id, day }).populate('takenBy', 'name'),
    Register.find({ class: group._id, day: { $in: week } }),
  ]);
  const byDay = new Map(thatWeek.map((r) => [r.day, r]));
  const statusOn = (register, studentId) =>
    register?.marks.find((m) => String(m.student) === String(studentId))?.status ?? null;

  res.json({
    class: { id: group._id, name: group.name, room: group.room },
    day,
    today: day === schoolDay(),
    savedBy: here?.takenBy?.name ?? null,
    savedAt: here ? here.updatedAt.toISOString() : null,
    students: students.map((s) => ({
      id: s._id,
      name: s.name,
      portrait: s.portrait,
      seat: s.seat,
      status: statusOn(here, s._id),
      week: week.map((d) => statusOn(byDay.get(d), s._id)),
    })),
  });
});

const marksInput = z.object({
  day: dayInput,
  marks: z
    .array(z.object({ student: z.string().regex(/^[0-9a-f]{24}$/i, 'That is not a valid id'), status: z.enum(['present', 'late', 'absent']) }))
    .min(1, 'Mark at least one student'),
});

router.put('/attendance/:classId', staff, async (req, res) => {
  await mustTeach(req.user, req.params.classId);
  const { day, marks } = check(marksInput, req.body);
  const group = await found(Class.findById(req.params.classId), 'class');
  const roster = await User.find({ class: group._id, role: 'student' }).select('_id');
  const known = new Set(roster.map((s) => String(s._id)));
  if (marks.some((m) => !known.has(m.student))) throw new HttpError(400, 'That student is not in this class');

  await Register.findOneAndUpdate(
    { class: group._id, day },
    { $set: { takenBy: req.user._id, marks } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  res.status(204).end();
});

export default router;
