import { Router } from 'express';
import { z } from 'zod';
import { TERM } from '../dates.js';
import { check, found, HttpError } from '../http.js';
import { staff } from '../middleware/auth.js';
import { Report, User } from '../models/index.js';
import { studentData } from '../lib/stats.js';
import { writeComment } from '../writer.js';

const router = Router();

async function reportFor(student) {
  const [mine] = [...(await studentData([student])).values()];
  const saved = await Report.findOne({ student: student._id, term: TERM }).populate('approvedBy', 'name');
  return {
    student: {
      id: student._id,
      name: student.name,
      portrait: student.portrait,
      class: { _id: student.class?._id, name: student.class?.name },
    },
    term: TERM,
    subjects: mine.subjects,
    average: mine.average,
    missing: mine.missing,
    attendance: {
      present: mine.attendance.present,
      late: mine.attendance.late,
      absent: mine.attendance.absent,
      total: mine.attendance.total,
    },
    comment: saved?.comment ?? [],
    status: saved?.status ?? 'empty',
    approvedBy: saved?.approvedBy?.name ?? null,
    approvedAt: saved?.approvedAt ? saved.approvedAt.toISOString() : null,
  };
}

const studentOf = async (value, user) => {
  const student = await found(User.findOne({ _id: value, role: 'student' }).populate('class', 'name room'), 'student');
  if (user.role === 'student' && String(user._id) !== String(student._id)) {
    throw new HttpError(403, 'You do not have access to this page');
  }
  return student;
};

// The list down the side of the report page: one row per pupil, with what state
// their card is in. A card with no comment is "empty", not "draft".
router.get('/reports/class/:classId', staff, async (req, res) => {
  const students = await User.find({ class: req.params.classId, role: 'student' }).sort({ name: 1 });
  const saved = await Report.find({ student: { $in: students.map((s) => s._id) }, term: TERM });
  const byStudent = new Map(saved.map((r) => [String(r.student), r.status]));
  res.json(
    students.map((s) => ({
      id: s._id,
      name: s.name,
      portrait: s.portrait,
      status: byStudent.get(String(s._id)) ?? 'empty',
    })),
  );
});

router.get('/reports/:studentId', async (req, res) => {
  res.json(await reportFor(await studentOf(req.params.studentId, req.user)));
});

const commentInput = z.object({
  comment: z
    .array(z.object({ from: z.string().trim().min(1).max(40), text: z.string().trim().max(800) }))
    .max(20),
  status: z.enum(['draft', 'approved']),
});

router.put('/reports/:studentId', staff, async (req, res) => {
  const student = await studentOf(req.params.studentId, req.user);
  const { comment, status } = check(commentInput, req.body);
  await Report.findOneAndUpdate(
    { student: student._id, term: TERM },
    {
      $set: {
        comment,
        status,
        ...(status === 'approved'
          ? { approvedBy: req.user._id, approvedAt: new Date() }
          : { approvedBy: null, approvedAt: null }),
      },
    },
    { upsert: true, setDefaultsOnInsert: true },
  );
  res.json(await reportFor(student));
});

// ---------------------------------------------------------------------------
// The comment, written live. One Server-Sent Event per word, so the report card
// can be typed out in front of the teacher. The comment is saved as a draft when
// the stream ends: nothing is approved here, a person still has to do that.
router.post('/reports/:studentId/write', staff, async (req, res) => {
  const student = await studentOf(req.params.studentId, req.user);
  const { tone } = check(z.object({ tone: z.enum(['warm', 'direct', 'short']).default('warm') }), req.body ?? {});

  res.status(200);
  res.setHeader('content-type', 'text/event-stream; charset=utf-8');
  res.setHeader('cache-control', 'no-cache, no-transform');
  res.setHeader('connection', 'keep-alive');
  res.setHeader('x-accel-buffering', 'no');
  res.flushHeaders?.();

  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const gone = new AbortController();
  res.on('close', () => gone.abort());

  const comment = [];
  try {
    for await (const piece of writeComment(student, tone, { signal: gone.signal })) {
      if (gone.signal.aborted) break;
      comment.push(piece);
      send('piece', piece);
    }
    if (gone.signal.aborted) return; // the teacher pressed Stop: keep what was already saved
    await Report.findOneAndUpdate(
      { student: student._id, term: TERM },
      {
        $set: {
          comment,
          status: 'draft',
          approvedBy: null,
          approvedAt: null,
        },
      },
      { upsert: true, setDefaultsOnInsert: true },
    );
    send('done', { pieces: comment.length });
    res.end();
  } catch (error) {
    if (gone.signal.aborted) return;
    console.error('writeComment:', error);
    send('problem', { message: 'The comment could not be written. Try again.' });
    res.end();
  }
});

export default router;
