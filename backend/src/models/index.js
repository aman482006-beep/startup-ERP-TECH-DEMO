import bcrypt from 'bcryptjs';
import { Schema, model } from 'mongoose';

const ref = (to, required = true) => ({ type: Schema.Types.ObjectId, ref: to, required });
const text = (max = 200) => ({ type: String, trim: true, maxlength: max });
export const SUBJECTS = ['Maths', 'Science', 'English', 'History', 'Geography', 'Art', 'PE'];

// ---------------------------------------------------------------------------
// One schema for everybody: a student, a teacher and the principal are all users.
const user = new Schema(
  {
    name: { ...text(80), required: true },
    email: { ...text(120), required: true, unique: true, lowercase: true },
    password: { type: String, required: true, select: false }, // never leaves the database unless we ask
    role: { type: String, enum: ['admin', 'teacher', 'student'], required: true, index: true },
    portrait: { type: Number, default: () => Math.floor(Math.random() * 500) },
    // teachers
    subject: { type: String, enum: SUBJECTS },
    // students
    class: { ...ref('Class', false), index: true },
    seat: { type: Number, min: 0, max: 23 },
    guardian: { name: text(80), phone: text(30) },
  },
  { timestamps: true },
);

// Hash on the way in, unless the value already is a hash (the seed hashes once and reuses it).
user.pre('save', async function hashPassword() {
  if (!this.isModified('password') || this.password.startsWith('$2')) return;
  this.password = await bcrypt.hash(this.password, 10);
});
user.methods.checkPassword = function checkPassword(guess) {
  return bcrypt.compare(guess, this.password);
};

const klass = new Schema(
  {
    name: { ...text(20), required: true, unique: true },
    room: text(30),
    homeroom: ref('User', false),
  },
  { timestamps: true },
);

// One lesson a day. The three unique indexes are the clashes the timetable must never make:
// a class, a teacher and a room can each only be in one place at a time.
const lesson = new Schema(
  {
    class: ref('Class'),
    teacher: ref('User'),
    subject: { type: String, enum: SUBJECTS, required: true },
    room: text(30),
    day: { type: Number, min: 1, max: 5, required: true },
    period: { type: Number, min: 1, max: 6, required: true },
  },
  { timestamps: true },
);
lesson.index({ class: 1, day: 1, period: 1 }, { unique: true });
lesson.index({ teacher: 1, day: 1, period: 1 }, { unique: true });
lesson.index({ room: 1, day: 1, period: 1 }, { unique: true });

// Who was in class on one day. One document per class per day.
const register = new Schema(
  {
    class: ref('Class'),
    day: { type: String, required: true },
    takenBy: ref('User', false),
    marks: [{ student: ref('User'), status: { type: String, enum: ['present', 'late', 'absent'], default: 'present' } }],
  },
  { timestamps: true },
);
register.index({ class: 1, day: 1 }, { unique: true });

const assignment = new Schema(
  {
    class: ref('Class'),
    teacher: ref('User'),
    subject: { type: String, enum: SUBJECTS, required: true },
    title: { ...text(120), required: true },
    details: text(2000),
    due: { type: String, required: true }, // a school day, YYYY-MM-DD
    outOf: { type: Number, min: 1, max: 100, default: 100 },
  },
  { timestamps: true },
);

// One hand-in per student per assignment.
const submission = new Schema(
  {
    assignment: ref('Assignment'),
    student: ref('User'),
    handedInAt: Date,
    answer: text(5000),
    score: { type: Number, min: 0 },
    feedback: text(500),
  },
  { timestamps: true },
);
submission.index({ assignment: 1, student: 1 }, { unique: true });

// The report card comment. An AI draft is still a draft until a teacher approves it.
const report = new Schema(
  {
    student: ref('User'),
    term: text(40),
    comment: [{ from: text(40), text: text(800) }],
    status: { type: String, enum: ['draft', 'approved'], default: 'draft' },
    approvedBy: ref('User', false),
    approvedAt: Date,
  },
  { timestamps: true },
);
report.index({ student: 1, term: 1 }, { unique: true });

const notice = new Schema(
  {
    title: { ...text(120), required: true },
    body: { ...text(2000), required: true },
    audience: { type: String, enum: ['everyone', 'teachers', 'class'], default: 'everyone' },
    class: ref('Class', false),
    author: ref('User'),
  },
  { timestamps: true },
);

const event = new Schema(
  {
    title: { ...text(120), required: true },
    day: { type: String, required: true },
    time: text(20),
    kind: { type: String, enum: ['event', 'exam', 'holiday'], default: 'event' },
  },
  { timestamps: true },
);

export const User = model('User', user);
export const Class = model('Class', klass);
export const Lesson = model('Lesson', lesson);
export const Register = model('Register', register);
export const Assignment = model('Assignment', assignment);
export const Submission = model('Submission', submission);
export const Report = model('Report', report);
export const Notice = model('Notice', notice);
export const Event = model('Event', event);
