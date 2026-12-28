const ROLE_KEY = 'fernhill-preview-role';
const CLASS_NAMES = ['6A', '6B', '7A', '7B', '8A', '8B'];
const CLASS_IDS = Object.fromEntries(CLASS_NAMES.map((name) => [name, 'class-' + name.toLowerCase()]));
const STUDENT_NAMES = [
  'Emma Wilson', 'Noah Carter', 'Olivia Brooks', 'Liam Foster', 'Ava Mitchell', 'Ethan Hughes',
  'Sofia Ramirez', 'Lucas Bennett', 'Mia Thompson', 'Mason Reed', 'Chloe Adams', 'Henry Walsh',
  'Grace Kim', 'Jack Sullivan', 'Zoe Turner', 'Owen Price', 'Lily Morgan', 'Caleb Stone',
  'Nora Hayes', 'Leo Grant', 'Ruby Lane', 'Max Donovan', 'Isla Perry', 'Dylan Shaw',
];
const ROOM = {
  Art: 'Studio', PE: 'Gym', Maths: 'Room 14', Science: 'Lab 2',
  English: 'Room 11', History: 'Room 6', Geography: 'Room 8',
};
const SUBJECTS = {
  English: 85, Geography: 86, History: 78, Maths: 93, Science: 85,
};
const iso = (date) => {
  const d = new Date(date);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};
const shift = (days) => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return iso(d);
};
const today = shift(0);
const tomorrow = shift(1);
const wednesday = shift(2);
const thursday = shift(3);
const friday = shift(4);
const nextMonday = shift(7);
const emailFor = (name) => name.toLowerCase().replace(/[^a-z]+/g, '.') + '@fernhill.test';
const idFor = (name) => 'student-' + name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');

const currentRole = () => {
  const saved = localStorage.getItem(ROLE_KEY);
  if (saved === 'signedout') return null;
  return ['admin', 'teacher', 'student'].includes(saved) ? saved : 'teacher';
};
const userFor = (role) => {
  if (role === 'admin') return { id: 'admin-helen', name: 'Helen Marsh', email: 'admin@fernhill.test', role: 'admin', portrait: 34 };
  if (role === 'student') return {
    id: idFor('Emma Wilson'), name: 'Emma Wilson', email: emailFor('Emma Wilson'),
    role: 'student', portrait: 0, class: { _id: CLASS_IDS['8B'], name: '8B', room: 'Room 14' },
  };
  return { id: 'teacher-daniel', name: 'Daniel Cole', email: 'daniel.cole@fernhill.test', role: 'teacher', subject: 'Maths', portrait: 1 };
};

const classList = CLASS_NAMES.map((name, i) => ({
  id: CLASS_IDS[name], _id: CLASS_IDS[name], name,
  room: ['Room 14', 'Lab 2', 'Room 11', 'Room 6', 'Room 8', 'Room 14'][i],
  students: 24,
  homeroom: { _id: 'teacher-' + i, name: ['Daniel Cole', 'Rachel Nolan', 'Peter Hart', 'Julia Quinn', 'Simon Ellis', 'Daniel Cole'][i], portrait: [1, 14, 19, 10, 27, 1][i] },
}));

const class8BNames = STUDENT_NAMES.map((name, seat) => ({
  id: idFor(name), _id: idFor(name), name, email: emailFor(name), role: 'student',
  portrait: seat, seat, class: { _id: CLASS_IDS['8B'], name: '8B', room: 'Room 14' },
  guardian: { name: 'Alex ' + name.split(' ')[1], phone: '+1 512 555 0100' },
}));
const rosterFor = (className) => className === '8B'
  ? class8BNames
  : Array.from({ length: 24 }, (_, i) => ({
      id: 'student-' + className.toLowerCase() + '-' + (i + 1),
      _id: 'student-' + className.toLowerCase() + '-' + (i + 1),
      name: ['Avery', 'Jordan', 'Taylor', 'Morgan', 'Riley', 'Jamie'][i % 6] + ' ' + ['Abbott', 'Barnes', 'Clarke', 'Dalton'][Math.floor(i / 6)],
      email: 'student' + (i + 1) + '@fernhill.test', role: 'student', portrait: 24 + i,
      seat: i, class: { _id: CLASS_IDS[className], name: className },
      guardian: { name: 'Parent ' + (i + 1), phone: '+1 512 555 0100' },
    }));

const teacherList = [
  ['Daniel Cole', 'Maths', 1, 'daniel.cole@fernhill.test'],
  ['Rachel Nolan', 'Science', 14, 'rachel.nolan@fernhill.test'],
  ['Peter Hart', 'English', 19, 'peter.hart@fernhill.test'],
  ['Julia Quinn', 'History', 10, 'julia.quinn@fernhill.test'],
  ['Simon Ellis', 'Geography', 27, 'simon.ellis@fernhill.test'],
  ['Clara Vega', 'Art', 12, 'clara.vega@fernhill.test'],
  ['Marcus Boyd', 'PE', 17, 'marcus.boyd@fernhill.test'],
].map(([name, subject, portrait, email], i) => ({
  id: 'teacher-' + i, _id: 'teacher-' + i, name, email, subject, portrait,
  lessons: 5, homeroom: i === 0 ? '8B' : null,
}));

const studentDays = Array.from({ length: 20 }, (_, i) => ({
  day: shift(i - 19),
  status: i === 0 ? 'absent' : 'present',
}));
const emmaSubjects = Object.entries(SUBJECTS).map(([subject, average]) => ({
  subject, average, marks: [Math.max(40, average - 4), average],
}));
const emmaProfile = {
  ...class8BNames[0],
  average: 85.4,
  subjects: emmaSubjects,
  concerns: [],
  missing: [],
  attendance: { present: 49, late: 0, absent: 1, total: 50, days: studentDays },
};
const concernStudents = {
  'Max Donovan': { concern: { text: 'Absent 4 of the last 10 days', weight: 4 }, portrait: 21 },
  'Caleb Stone': { concern: { text: '5 assignments not handed in', weight: 3 }, portrait: 17 },
  'Mason Reed': { concern: { text: 'Science is down 19 points this term', weight: 2 }, portrait: 9 },
};
const profileFor = (id) => {
  if (id === emmaProfile.id || id === 'emma' || id === 'student-emma') return emmaProfile;
  const student = class8BNames.find((s) => s.id === id)
    || class8BNames.find((s) => s.name === Object.keys(concernStudents).find((name) => id === idFor(name)));
  if (!student) return { ...emmaProfile, id, name: 'Sample Student' };
  const extras = concernStudents[student.name];
  return {
    ...student,
    average: student.name === 'Mason Reed' ? 68 : student.name === 'Max Donovan' ? 64 : 73,
    subjects: emmaSubjects.map((s) => ({ ...s, average: Math.max(45, s.average - (student.name === 'Mason Reed' && s.subject === 'Science' ? 19 : 8)) })),
    concerns: extras ? [extras.concern] : [],
    missing: [],
    attendance: {
      present: student.name === 'Max Donovan' ? 45 : 48, late: 1,
      absent: student.name === 'Max Donovan' ? 4 : 1, total: 50, days: studentDays,
    },
  };
};

const teacherMatrix = [
  ['6A', null, '8B', '8A', '7B', '7A'],
  ['6B', '6A', null, '8B', '8A', '7B'],
  ['7A', '6B', '6A', null, '8B', '8A'],
  ['7B', '7A', '6B', '6A', null, '8B'],
  ['8A', '7B', '7A', '6B', '6A', null],
];
const studentMatrix = [
  ['Art', 'PE', 'Maths', 'Science', 'English', 'History'],
  ['Geography', 'Art', 'PE', 'Maths', 'Science', 'English'],
  ['History', 'Geography', 'Art', 'PE', 'Maths', 'Science'],
  ['English', 'History', 'Geography', 'Art', 'PE', 'Maths'],
  ['Science', 'English', 'History', 'Geography', 'Art', 'PE'],
];
const weekday = () => {
  const d = new Date().getDay();
  return d >= 1 && d <= 5 ? d : 5;
};
const teacherLessons = () => teacherMatrix.flatMap((classes, day) =>
  classes.flatMap((className, period) => className ? [{
    id: 'lesson-' + day + '-' + period,
    class: { _id: CLASS_IDS[className], name: className },
    teacher: { _id: 'teacher-daniel', name: 'Daniel Cole', portrait: 1 },
    subject: 'Maths', room: 'Room 14', day: day + 1, period: period + 1,
  }] : []));
const studentLessons = () => studentMatrix.flatMap((subjects, day) =>
  subjects.map((subject, period) => ({
    id: 'lesson-8b-' + day + '-' + period,
    class: { _id: CLASS_IDS['8B'], name: '8B' },
    teacher: { _id: 'teacher-' + subject.toLowerCase(), name: 'Teacher', portrait: 14 },
    subject, room: ROOM[subject], day: day + 1, period: period + 1,
  })));

const teacherAssignments = [
  { id: 'assignment-6a', title: 'Adding fractions, set A', subject: 'Maths', due: tomorrow, className: '6A', handedIn: 13 },
  { id: 'assignment-8b', title: 'Quadratic patterns, set B', subject: 'Maths', due: tomorrow, className: '8B', handedIn: 9 },
  { id: 'assignment-6b', title: 'Adding fractions, set A', subject: 'Maths', due: wednesday, className: '6B', handedIn: 14 },
  { id: 'assignment-7a', title: 'Solving for x', subject: 'Maths', due: thursday, className: '7A', handedIn: 9 },
  { id: 'assignment-7b', title: 'Solving for x', subject: 'Maths', due: friday, className: '7B', handedIn: 12 },
  { id: 'assignment-8a', title: 'Quadratic patterns, set B', subject: 'Maths', due: nextMonday, className: '8A', handedIn: 14 },
].map((a) => ({
  ...a, details: 'Show how you got there, not only the final answer.',
  outOf: 20, class: { _id: CLASS_IDS[a.className], name: a.className },
  teacher: { _id: 'teacher-daniel', name: 'Daniel Cole' },
  marked: 0, students: 24, overdue: false,
}));
const studentAssignments = [
  { id: 'emma-mark-1', title: 'Fractions review', subject: 'Maths', due: shift(-7), outOf: 20, mine: { handedInAt: shift(-8) + 'T08:30:00.000Z', answer: 'I showed each step.', score: 17, feedback: 'Good working.' } },
  { id: 'emma-mark-2', title: 'Book review', subject: 'English', due: shift(-5), outOf: 20, mine: { handedInAt: shift(-6) + 'T08:30:00.000Z', answer: 'My review is attached.', score: 17, feedback: '' } },
  { id: 'emma-mark-3', title: 'Plant cell model', subject: 'Science', due: shift(-3), outOf: 20, mine: { handedInAt: shift(-4) + 'T08:30:00.000Z', answer: 'I labelled the cell.', score: 17, feedback: '' } },
  { id: 'assignment-8b', title: 'Quadratic patterns, set B', subject: 'Maths', due: tomorrow, outOf: 20, details: 'Complete each question and show your working.', mine: null },
].map((a) => ({
  ...a, class: { _id: CLASS_IDS['8B'], name: '8B' },
  teacher: { _id: 'teacher-daniel', name: 'Daniel Cole' },
  overdue: a.due < today,
}));

const events = [
  { id: 'event-science-fair', title: 'Science fair set-up', day: today, time: '3:15 PM', kind: 'event' },
  { id: 'event-winter-concert', title: 'Winter concert', day: shift(2), time: '6:00 PM', kind: 'event' },
  { id: 'event-maths-exam', title: 'Maths exam, grade 8', day: shift(3), time: '9:25 AM', kind: 'exam' },
  { id: 'event-parent-evening', title: 'Parent evening', day: shift(8), time: '5:30 PM', kind: 'event' },
  { id: 'event-history-exam', title: 'History exam, grade 7', day: shift(10), time: '11:30 AM', kind: 'exam' },
];
const notices = [
  { id: 'notice-1', title: 'Winter concert on Thursday evening', body: 'Doors open at 6:00 in the main hall. Choir and orchestra students should arrive by 5:15.', audience: 'everyone', author: { name: 'Helen Marsh', role: 'admin', portrait: 34 }, at: today + 'T09:00:00.000Z' },
  { id: 'notice-2', title: 'Report cards are due on Friday', body: 'Please approve every comment for your homeroom class by the end of the day.', audience: 'teachers', author: { name: 'Helen Marsh', role: 'admin', portrait: 34 }, at: today + 'T08:00:00.000Z' },
  { id: 'notice-3', title: 'Bring a calculator tomorrow', body: 'We start with the graphs you drew this week. The school can lend you one if you need it.', audience: 'class', class: { _id: CLASS_IDS['8B'], name: '8B' }, author: { name: 'Daniel Cole', role: 'teacher', portrait: 1 }, at: today + 'T07:00:00.000Z', mine: true },
  { id: 'notice-4', title: 'Maths homework reminder', body: 'Please show every step in your working.', audience: 'class', class: { _id: CLASS_IDS['8B'], name: '8B' }, author: { name: 'Daniel Cole', role: 'teacher', portrait: 1 }, at: today + 'T06:00:00.000Z', mine: true },
];

const letterFor = (value) => value >= 90 ? 'A' : value >= 80 ? 'B' : value >= 70 ? 'C' : value >= 60 ? 'D' : 'F';
const reportFor = (studentId) => {
  const student = profileFor(studentId);
  const subjects = student.subjects.map((subject) => ({
    ...subject,
    marks: [Math.max(40, subject.average - 5), subject.average],
    change: subject.average >= 85 ? 4 : -2,
    letter: letterFor(subject.average),
  }));
  return {
    student: { id: student.id, name: student.name, portrait: student.portrait, class: student.class },
    term: 'Autumn 2026',
    subjects,
    average: student.average,
    missing: student.name === 'Max Donovan' ? 4 : 0,
    attendance: {
      present: student.attendance.present, late: student.attendance.late,
      absent: student.attendance.absent, total: student.attendance.total,
    },
    comment: [{ from: 'Maths', text: student.name === 'Emma Wilson' ? 'Emma has made excellent progress in Maths and should keep explaining each step clearly.' : 'There is steady progress this term. Keep practising and asking questions when something is unclear.' }],
    status: 'approved',
    approvedBy: 'Daniel Cole',
    approvedAt: today + 'T09:00:00.000Z',
  };
};

const teacherAbout = {
  classes: classList.map((c, i) => ({
    id: c.id, name: c.name, faces: [0, 1, 2, 3, 4, 5].map((n) => n + i * 3),
    average: [76, 64, 74, 69, 79, 70][i],
  })),
  attention: ['Max Donovan', 'Caleb Stone', 'Mason Reed'].map((name) => {
    const s = profileFor(idFor(name));
    return {
      id: s.id, name: s.name, portrait: concernStudents[name].portrait,
      class: { _id: CLASS_IDS['8B'], name: '8B' }, concern: concernStudents[name].concern,
    };
  }),
};
const studentData = () => {
  const role = currentRole();
  const data = role === 'student' ? studentAssignments : teacherAssignments;
  return data.map((a) => ({ ...a, class: { ...a.class }, teacher: { ...a.teacher }, mine: a.mine ? { ...a.mine } : a.mine }));
};
const noticesForRole = () => currentRole() === 'student' ? notices.filter((n) => n.audience !== 'teachers').slice(0, 3) : notices.slice();

function todayForAdmin() {
  const attendance = Array.from({ length: 20 }, (_, i) => ({ day: shift(i - 19), status: i === 2 ? 'absent' : 'present' }));
  return {
    day: today, term: 'Autumn 2026', students: 144, teachers: 7, approved: 7,
    subjects: Object.entries(SUBJECTS).map(([subject, average]) => ({ subject, average })),
    attention: teacherAbout.attention,
    present: 130, late: 4, absent: 10,
    classes: classList.map((c, i) => ({ id: c.id, name: c.name, registered: i !== 4 && i !== 5, students: 24, faces: teacherAbout.classes[i].faces, lessons: [] })),
    attendance,
  };
}

function attendanceFor(classId) {
  const className = CLASS_NAMES.find((name) => CLASS_IDS[name] === classId) || '8B';
  return {
    class: { id: CLASS_IDS[className], name: className, room: 'Room 14' },
    day: today, today: true, savedBy: 'Daniel Cole', savedAt: today + 'T08:25:00.000Z',
    students: rosterFor(className).map((s, i) => ({
      id: s.id, name: s.name, portrait: s.portrait, seat: i,
      status: i === 4 ? 'late' : i === 7 ? 'absent' : 'present',
      week: ['present', 'present', i === 7 ? 'absent' : 'present', 'present', 'present'],
    })),
  };
}

function marksFor(assignmentId) {
  const a = teacherAssignments.find((x) => x.id === assignmentId) || teacherAssignments[0];
  const students = rosterFor(a.class.name).map((s, i) => ({
    id: s.id, name: s.name, portrait: s.portrait,
    handedInAt: i < a.handedIn ? today + 'T08:30:00.000Z' : null,
    answer: i < a.handedIn ? 'I showed each step of my working.' : '',
    score: null, feedback: '',
  }));
  return { id: a.id, title: a.title, class: a.class, due: a.due, outOf: a.outOf, students };
}

export function demoRequest(method, path, body = {}) {
  const role = currentRole();
  const me = role ? userFor(role) : null;
  if (method === 'GET' && path === '/auth/me') return me;
  if (method === 'POST' && path === '/auth/login') {
    const email = String(body.email || '').toLowerCase();
    const map = {
      'admin@fernhill.test': 'admin',
      'daniel.cole@fernhill.test': 'teacher',
      'emma.wilson@fernhill.test': 'student',
    };
    const chosen = map[email];
    if (!chosen || body.password !== 'fernhill-demo') throw new Error('Use a listed Fernhill demo account and password: fernhill-demo');
    localStorage.setItem(ROLE_KEY, chosen);
    return userFor(chosen);
  }
  if (method === 'POST' && path === '/auth/logout') { localStorage.setItem(ROLE_KEY, 'signedout'); return { ok: true }; }
  if (!me) {
    const error = new Error('Please sign in with a Fernhill demo account.');
    error.status = 401;
    throw error;
  }
  if (method === 'GET' && path === '/classes/lessons') return role === 'teacher' ? teacherLessons() : studentLessons();
  if (method === 'GET' && path === '/teachers') return teacherList;
  if (method === 'GET' && path === '/today/teacher') return teacherAbout;
  if (method === 'GET' && path === '/today') return todayForAdmin();
  if (method === 'GET' && path === '/assignments') return studentData();
  if (method === 'GET' && path === '/events') return events.slice().sort((a, b) => a.day.localeCompare(b.day));
  if (method === 'GET' && path === '/notices') return noticesForRole();
  if (method === 'GET' && path === '/classes') return classList;
  if (method === 'GET' && path === '/students') return class8BNames.map((s) => profileFor(s.id));
  const classReports = path.match(/^\\/reports\\/class\\/([^/?]+)$/);
  if (method === 'GET' && classReports) return rosterFor(CLASS_NAMES.find((name) => CLASS_IDS[name] === classReports[1]) || '8B').map((s, i) => ({ id: s.id, name: s.name, portrait: s.portrait, status: i < 7 ? 'approved' : i === 7 ? 'draft' : 'empty' }));
  const reportMatch = path.match(/^\\/reports\\/([^/?]+)$/);
  if (method === 'GET' && reportMatch) return reportFor(reportMatch[1]);
  const studentMatch = path.match(/^\/students\/([^/?]+)$/);
  if (method === 'GET' && studentMatch) return profileFor(studentMatch[1]);
  const attendanceMatch = path.match(/^\/attendance\/([^/?]+)$/);
  if (method === 'GET' && attendanceMatch) return attendanceFor(attendanceMatch[1]);
  const marksMatch = path.match(/^\/assignments\/([^/?]+)\/marks$/);
  if (method === 'GET' && marksMatch) return marksFor(marksMatch[1]);
  if (method === 'POST' && path === '/events') {
    const item = { id: 'event-' + Date.now(), kind: 'event', ...body };
    events.push(item);
    return { id: item.id };
  }
  if (method === 'DELETE' && path.startsWith('/notices/')) {
    const index = notices.findIndex((n) => n.id === path.split('/').at(-1));
    if (index >= 0) notices.splice(index, 1);
    return null;
  }
  if (method === 'POST' && path === '/notices') {
    const item = { id: 'notice-' + Date.now(), at: new Date().toISOString(), author: { name: me.name, portrait: me.portrait }, mine: true, ...body };
    notices.unshift(item);
    return { id: item.id };
  }
  if (method === 'DELETE' && path.startsWith('/events/')) {
    const index = events.findIndex((e) => e.id === path.split('/').at(-1));
    if (index >= 0) events.splice(index, 1);
    return null;
  }
  if (method === 'POST' && path === '/assignments') return { id: 'assignment-new' };
  if (method === 'POST' && path.includes('/hand-in')) return { ok: true };
  if (method === 'PUT' || method === 'DELETE' || method === 'POST') return { ok: true };
  return [];
}

export async function demoStreamComment(studentId, tone, { onPiece } = {}) {
  const sentence = tone === 'short'
    ? 'Emma has worked steadily and should keep showing each step.'
    : tone === 'direct'
      ? 'Emma understands the material well. Regular practice will help her explain each method with confidence.'
      : 'Emma has had a positive term, with strong work in Maths and steady progress across her subjects. Keep asking questions and showing each step.';
  for (const word of sentence.split(' ')) onPiece?.({ from: 'Daniel Cole', text: word + ' ' });
}
