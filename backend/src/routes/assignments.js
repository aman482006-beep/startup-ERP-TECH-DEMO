import { Router } from 'express';
import { z } from 'zod';
import { schoolDay } from '../dates.js';
import { check, found, HttpError, id } from '../http.js';
import { allow, staff } from '../middleware/auth.js';
import { Assignment, Submission, User } from '../models/index.js';

const router = Router();

const dayInput = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a due date');

// The teacher only ever sees the work they set; a student only their class's.
router.get('/assignments', async (req, res) => {
  const filter =
    req.user.role === 'teacher'
      ? { teacher: req.user._id }
      : req.user.role === 'student'
        ? { class: req.user.class?._id ?? null }
        : {};
  const list = await Assignment.find(filter)
    .populate('class', 'name')
    .populate('teacher', 'name')
    .sort({ due: 1, title: 1 });

  const submissions = await Submission.find({
    assignment: { $in: list.map((a) => a._id) },
    ...(req.user.role === 'student' && { student: req.user._id }),
  });
  const byAssignment = new Map();
  for (const s of submissions) {
    const key = String(s.assignment);
    const entry = byAssignment.get(key) ?? { handedIn: 0, marked: 0, mine: null };
    if (s.handedInAt) entry.handedIn += 1;
    if (s.score != null) entry.marked += 1;
    entry.mine = s;
    byAssignment.set(key, entry);
  }

  const today = schoolDay();
  const size = new Map();
  if (req.user.role !== 'student') {
    const rows = await User.aggregate([
      { $match: { role: 'student' } },
      { $group: { _id: '$class', n: { $sum: 1 } } },
    ]);
    for (const r of rows) size.set(String(r._id), r.n);
  }

  res.json(
    list.map((a) => {
      const mine = byAssignment.get(String(a._id)) ?? { handedIn: 0, marked: 0, mine: null };
      const shared = {
        id: a._id,
        title: a.title,
        details: a.details,
        subject: a.subject,
        due: a.due,
        outOf: a.outOf,
        class: { _id: a.class._id, name: a.class.name },
        teacher: { _id: a.teacher?._id, name: a.teacher?.name },
        overdue: a.due < today,
      };
      if (req.user.role === 'student') {
        return {
          ...shared,
          mine: mine.mine
            ? {
                handedInAt: mine.mine.handedInAt?.toISOString() ?? null,
                answer: mine.mine.answer,
                score: mine.mine.score ?? null,
                feedback: mine.mine.feedback ?? '',
              }
            : null,
        };
      }
      return {
        ...shared,
        handedIn: mine.handedIn,
        marked: mine.marked,
        students: size.get(String(a.class._id)) ?? 0,
      };
    }),
  );
});

const createInput = z.object({
  class: id,
  title: z.string().trim().min(2).max(120),
  details: z.string().trim().max(2000).optional(),
  due: dayInput,
  outOf: z.coerce.number().int().min(1).max(100),
});

router.post('/assignments', allow('teacher'), async (req, res) => {
  const data = check(createInput, req.body);
  const created = await Assignment.create({ ...data, teacher: req.user._id, subject: req.user.subject });
  res.status(201).json({ id: created._id });
});

// Only the teacher who set it (or the principal) may look at the mark sheet.
async function owned(id, user) {
  const assignment = await found(
    Assignment.findById(id).populate('class', 'name').populate('teacher', 'name'),
    'assignment',
  );
  if (user.role === 'teacher' && String(assignment.teacher?._id) !== String(user._id)) {
    throw new HttpError(403, 'You do not have access to this page');
  }
  return assignment;
}

router.get('/assignments/:id/marks', async (req, res) => {
  const a = await owned(req.params.id, req.user);
  const students = await User.find({ class: a.class._id, role: 'student' }).sort({ name: 1 });
  const submissions = await Submission.find({ assignment: a._id });
  const mine = new Map(submissions.map((s) => [String(s.student), s]));
  res.json({
    id: a._id,
    title: a.title,
    details: a.details,
    subject: a.subject,
    due: a.due,
    outOf: a.outOf,
    class: { _id: a.class._id, name: a.class.name },
    teacher: a.teacher?._id,
    overdue: a.due < schoolDay(),
    students: students.map((s) => {
      const sub = mine.get(String(s._id));
      return {
        id: s._id,
        name: s.name,
        portrait: s.portrait,
        answer: sub?.answer,
        handedInAt: sub?.handedInAt?.toISOString() ?? null,
        score: sub?.score ?? null,
        feedback: sub?.feedback ?? '',
      };
    }),
  });
});

const marksInput = z.object({
  marks: z
    .array(
      z.object({
        student: id,
        score: z.number().min(0).nullable(),
        feedback: z.string().max(500).optional(),
      }),
    )
    .min(1, 'Change at least one mark'),
});

router.put('/assignments/:id/marks', async (req, res) => {
  const a = await owned(req.params.id, req.user);
  const { marks } = check(marksInput, req.body);
  const roster = await User.find({ class: a.class._id, role: 'student' }).select('_id');
  const known = new Set(roster.map((s) => String(s._id)));
  if (marks.some((m) => !known.has(m.student))) throw new HttpError(400, 'That student is not in this class');
  await Submission.bulkWrite(
    marks.map((m) => ({
      updateOne: {
        filter: { assignment: a._id, student: m.student },
        update: { $set: { score: m.score, feedback: m.feedback ?? '' } },
        upsert: true,
      },
    })),
  );
  res.status(204).end();
});

// A student hands their own work in, and may change it until it is marked.
router.post('/assignments/:id/hand-in', async (req, res) => {
  const a = await found(Assignment.findById(req.params.id), 'assignment');
  if (req.user.role !== 'student') throw new HttpError(403, 'Only students hand work in');
  if (String(a.class) !== String(req.user.class?._id)) {
    throw new HttpError(403, 'That assignment is not for your class');
  }
  const { answer } = check(z.object({ answer: z.string().trim().min(1).max(5000) }), req.body);
  const submission = await Submission.findOneAndUpdate(
    { assignment: a._id, student: req.user._id },
    { $set: { answer, handedInAt: new Date() } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  res.status(201).json({ id: submission._id });
});

router.delete('/assignments/:id', async (req, res) => {
  const a = await owned(req.params.id, req.user);
  await Promise.all([Submission.deleteMany({ assignment: a._id }), a.deleteOne()]);
  res.status(204).end();
});

export default router;
