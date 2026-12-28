import { Types } from 'mongoose';
import { lastSchoolDays, schoolDay, TERM_DAYS } from '../dates.js';
import { Assignment, Register, Submission } from '../models/index.js';

export const letter = (n) => (n == null ? '–' : n >= 90 ? 'A' : n >= 80 ? 'B' : n >= 70 ? 'C' : n >= 60 ? 'D' : 'F');
const round = (n) => Math.round(n);
const mean = (values) => (values.length ? round(values.reduce((a, b) => a + b, 0) / values.length) : null);

// ---------------------------------------------------------------------------
// The numbers behind every card: marks per subject, days of attendance, work not
// handed in yet, and the concerns that fall out of the three. One pass over a group
// of students, so a page showing 144 of them still costs three queries.
export async function studentData(students, { days: dayLimit } = {}) {
  const ids = students.map((s) => s._id);
  const wanted = new Set(ids.map(String));
  const [submissions, registers, past] = await Promise.all([
    Submission.find({ student: { $in: ids } }).populate('assignment', 'subject outOf due class'),
    Register.find({ 'marks.student': { $in: ids } }).sort({ day: 1 }),
    Assignment.find({ due: { $lt: schoolDay() } }).select('_id class'),
  ]);

  const marks = new Map(); // student -> subject -> [{ due, pct }]
  const handed = new Map(); // student -> assignment ids with something handed in
  const overdueIds = new Set(past.map((a) => String(a._id))); // assignments past their due date
  for (const s of submissions) {
    if (!s.assignment) continue;
    const who = String(s.student);
    if (s.handedInAt && overdueIds.has(String(s.assignment._id))) {
      (handed.get(who) ?? handed.set(who, new Set()).get(who)).add(String(s.assignment._id));
    }
    if (s.score == null) continue;
    const bySubject = marks.get(who) ?? marks.set(who, new Map()).get(who);
    const list = bySubject.get(s.assignment.subject) ?? [];
    list.push({ due: s.assignment.due, pct: round((s.score / s.assignment.outOf) * 100) });
    bySubject.set(s.assignment.subject, list);
  }

  const attendance = new Map(); // student -> [{ day, status }]
  for (const r of registers) {
    for (const m of r.marks) {
      const who = String(m.student);
      if (!wanted.has(who)) continue;
      (attendance.get(who) ?? attendance.set(who, []).get(who)).push({ day: r.day, status: m.status });
    }
  }

  const overdue = new Map(); // class -> assignments past their due date
  for (const a of past) {
    const key = String(a.class);
    overdue.set(key, (overdue.get(key) ?? 0) + 1);
  }

  const out = new Map();
  for (const s of students) {
    const who = String(s._id);
    const subjects = subjectsFrom(marks.get(who));
    const days = attendance.get(who) ?? [];
    const counts = { present: 0, late: 0, absent: 0 };
    for (const d of days) counts[d.status] += 1;
    const classKey = String(s.class?._id ?? s.class);
    const missing = Math.max(0, (overdue.get(classKey) ?? 0) - (handed.get(who)?.size ?? 0));
    const attendanceAll = { ...counts, total: days.length };
    out.set(who, {
      subjects,
      average: mean(subjects.map((x) => x.average)),
      missing,
      attendance: { ...attendanceAll, days: dayLimit ? days.slice(-dayLimit) : days },
      concerns: concernsFrom({ subjects, days, missing }),
    });
  }
  return out;
}

// Every subject the student has been marked in, alphabetical, oldest mark first.
function subjectsFrom(bySubject) {
  if (!bySubject) return [];
  return [...bySubject.entries()]
    .map(([subject, list]) => {
      list.sort((a, b) => a.due.localeCompare(b.due));
      const values = list.map((x) => x.pct);
      const average = mean(values);
      return { subject, average, letter: letter(average), marks: values, change: values.at(-1) - values[0] };
    })
    .sort((a, b) => a.subject.localeCompare(b.subject));
}

// What is worth talking about, strongest first. The thresholds are deliberately high:
// most students have nothing on this list.
function concernsFrom({ subjects, days, missing }) {
  const list = [];
  const recent = days.slice(-10);
  const away = recent.filter((d) => d.status === 'absent').length;
  if (away >= 4) list.push({ kind: 'attendance', weight: away * 6, text: `Absent ${away} of the last 10 days` });
  if (missing >= 4) list.push({ kind: 'missing', weight: missing * 4, text: `${missing} assignments not handed in` });
  for (const s of subjects) {
    const drop = -s.change;
    if (drop >= 15) {
      list.push({
        kind: 'marks',
        subject: s.subject,
        weight: drop,
        text: `${s.subject} is down ${drop} points this term`,
        marks: s.marks,
      });
    }
  }
  return list.sort((a, b) => b.weight - a.weight);
}

// ---------------------------------------------------------------------------
// Whole-school numbers for the dashboards.

// Average mark per subject: across the school, inside one class, or for one teacher.
export async function subjectAverages({ class: classId, teacher } = {}) {
  const steps = [
    { $match: { score: { $ne: null } } },
    { $lookup: { from: 'assignments', localField: 'assignment', foreignField: '_id', as: 'a' } },
    { $unwind: '$a' },
  ];
  if (classId) steps.push({ $match: { 'a.class': new Types.ObjectId(String(classId)) } });
  if (teacher) steps.push({ $match: { 'a.teacher': new Types.ObjectId(String(teacher)) } });
  steps.push(
    {
      $group: {
        _id: '$a.subject',
        total: { $sum: { $divide: ['$score', '$a.outOf'] } },
        n: { $sum: 1 },
      },
    },
    {
      $project: {
        subject: '$_id',
        average: { $round: [{ $multiply: [{ $divide: ['$total', '$n'] }, 100] }, 0] },
      },
    },
    { $sort: { subject: 1 } },
  );
  const rows = await Submission.aggregate(steps);
  return rows.map(({ subject, average }) => ({ subject, average }));
}

// One number: how that class is doing in that subject.
export async function classAverage(classId, subject) {
  const rows = await subjectAverages({ class: classId });
  const hit = subject ? rows.find((r) => r.subject === subject) : undefined;
  if (hit) return hit.average;
  if (subject) return null;
  return mean(rows.map((r) => r.average)) ?? null;
}

// Students away on each day of the term, oldest first: the bubble chart.
export async function termAttendance(students) {
  const days = lastSchoolDays(TERM_DAYS);
  const registers = await Register.find({ day: { $in: days } }).select('day marks');
  const byDay = new Map(registers.map((r) => [r.day, r]));
  const total = students || 1;
  return days.map((day) => {
    const marks = byDay.get(day)?.marks ?? [];
    const away = marks.filter((m) => m.status === 'absent').length;
    return { day, away, rate: round((1 - away / total) * 1000) / 10 };
  });
}
