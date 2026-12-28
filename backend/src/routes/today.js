import { Router } from 'express';
import { schoolDay, TERM, weekday } from '../dates.js';
import { allow } from '../middleware/auth.js';
import { Class, Lesson, Register, Report, User } from '../models/index.js';
import { classAverage, studentData, subjectAverages, termAttendance } from '../lib/stats.js';

const router = Router();

const faces = (students) => students.map((s) => s.portrait);
const attentionFrom = (students, data, limit = 6) =>
  students
    .map((s) => ({ s, mine: data.get(String(s._id)) }))
    .filter((x) => x.mine?.concerns.length)
    .sort((a, b) => b.mine.concerns[0].weight - a.mine.concerns[0].weight)
    .slice(0, limit)
    .map(({ s, mine }) => ({
      id: s._id,
      name: s.name,
      portrait: s.portrait,
      class: { _id: s.class?._id, name: s.class?.name },
      concern: mine.concerns[0],
      days: mine.attendance.days.slice(-10).map((d) => d.status),
      marks: mine.concerns[0].marks ?? [],
    }));

// ---------------------------------------------------------------------------
// The principal's morning: who is here, which registers are still missing, and
// who is worth a conversation.
router.get('/today', allow('admin'), async (req, res) => {
  const today = schoolDay();
  const [students, teacherCount, classes, registers, approved, subjects, attendance] = await Promise.all([
    User.find({ role: 'student' }).populate('class', 'name').sort({ name: 1 }),
    User.countDocuments({ role: 'teacher' }),
    Class.find().sort({ name: 1 }),
    Register.find({ day: today }).populate('takenBy', 'name'),
    Report.countDocuments({ status: 'approved', term: TERM }),
    subjectAverages(),
    (async () => termAttendance((await User.countDocuments({ role: 'student' })) || 1))(),
  ]);

  const data = await studentData(students);
  const taken = new Map(registers.map((r) => [String(r.class), r]));
  const present = registers.reduce((n, r) => n + r.marks.filter((m) => m.status === 'present').length, 0);
  const late = registers.reduce((n, r) => n + r.marks.filter((m) => m.status === 'late').length, 0);
  const absent = registers.reduce((n, r) => n + r.marks.filter((m) => m.status === 'absent').length, 0);

  const dayLessons = await Lesson.find({ day: weekday(today) }).populate('teacher', 'name').sort({ period: 1 });
  const byClass = new Map();
  for (const l of dayLessons) {
    const key = String(l.class);
    const list = byClass.get(key) ?? [];
    list.push({ id: l._id, period: l.period, subject: l.subject, room: l.room, teacher: l.teacher.name });
    byClass.set(key, list);
  }

  const bySeat = new Map();
  for (const s of students) {
    const key = String(s.class?._id);
    const list = bySeat.get(key) ?? [];
    list.push(s);
    bySeat.set(key, list);
  }

  res.json({
    day: today,
    term: TERM,
    students: students.length,
    teachers: teacherCount,
    approved,
    subjects,
    attention: attentionFrom(students, data),
    present,
    late,
    absent,
    classes: classes.map((c) => {
      const roster = (bySeat.get(String(c._id)) ?? []).sort((a, b) => (a.seat ?? 0) - (b.seat ?? 0));
      return {
        id: c._id,
        name: c.name,
        registered: taken.has(String(c._id)),
        students: roster.length,
        faces: faces(roster.slice(0, 3)),
        lessons: byClass.get(String(c._id)) ?? [],
      };
    }),
    attendance,
  });
});

// ---------------------------------------------------------------------------
// The teacher's own morning: their classes, how those classes are doing in their
// subject, and the pupils in them worth a word.
router.get('/today/teacher', allow('teacher', 'admin'), async (req, res) => {
  const lessons = await Lesson.find({ teacher: req.user._id }).populate('class', 'name');
  const classIds = [...new Set(lessons.map((l) => String(l.class._id)))];
  const classes = await Class.find({ _id: { $in: classIds } }).sort({ name: 1 });
  const students = await User.find({ role: 'student', class: { $in: classIds } })
    .populate('class', 'name')
    .sort({ seat: 1 });
  const data = await studentData(students);
  const roster = new Map();
  for (const s of students) {
    const key = String(s.class?._id);
    const list = roster.get(key) ?? [];
    list.push(s);
    roster.set(key, list);
  }
  const averages = await Promise.all(classes.map((c) => classAverage(c._id, req.user.subject)));

  res.json({
    classes: classes.map((c, i) => ({
      id: c._id,
      name: c.name,
      faces: faces(roster.get(String(c._id)) ?? []),
      average: averages[i],
    })),
    attention: attentionFrom(students, data),
  });
});

export default router;
