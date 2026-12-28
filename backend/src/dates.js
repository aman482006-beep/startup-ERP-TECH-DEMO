// The school calendar. A term is a run of weekdays; the demo has no holidays inside it.
export const TERM = 'Autumn';
export const TERM_DAYS = 60;

export const toDay = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromDay = (day) => new Date(`${day}T12:00:00`);
export const weekday = (day) => fromDay(day).getDay(); // 0 Sunday .. 6 Saturday
export const isSchoolDay = (day) => weekday(day) >= 1 && weekday(day) <= 5;

export const addDays = (day, n) => {
  const d = fromDay(day);
  d.setDate(d.getDate() + n);
  return toDay(d);
};

// Today, or Friday when it is the weekend: the school is closed, the app never opens on a Saturday.
export const schoolDay = () => {
  let day = toDay(new Date());
  while (!isSchoolDay(day)) day = addDays(day, -1);
  return day;
};

// The n school days ending on (and including) day, oldest first.
export const lastSchoolDays = (n, end = schoolDay()) => {
  const days = [];
  let day = end;
  while (!isSchoolDay(day)) day = addDays(day, -1);
  while (days.length < n) {
    days.unshift(day);
    day = addDays(day, -1);
  }
  return days;
};

// The Monday to Friday week that contains day.
export const weekOf = (day) => {
  const monday = addDays(day, -((weekday(day) + 6) % 7));
  return Array.from({ length: 5 }, (_, i) => addDays(monday, i));
};
