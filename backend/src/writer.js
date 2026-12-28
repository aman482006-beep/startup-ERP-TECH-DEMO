import { GoogleGenAI } from '@google/genai';
import { config } from './config.js';
import { studentData } from './lib/stats.js';
import { SUBJECTS } from './models/index.js';

// Every label a sentence in a report comment may carry. The label is what lights up
// in the report card when the teacher points at a sentence.
export const LABELS = [...SUBJECTS, 'Attendance', 'Homework', 'General'];

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const first = (name) => name.split(' ')[0];

// ---------------------------------------------------------------------------
// The facts. One sentence each, already labelled, and only things the database
// can prove: marks, attendance and homework.
export async function facts(student) {
  const [data] = [...(await studentData([student])).values()];
  const { subjects, attendance, missing, average } = data;
  const who = first(student.name);
  const list = [];

  const best = [...subjects].sort((a, b) => b.average - a.average)[0];
  if (best) list.push({ kind: 'best', from: best.subject, text: `${who} is at their strongest in ${best.subject}, with an average of ${best.average}.` });

  const lowest = [...subjects].sort((a, b) => a.average - b.average)[0];
  if (lowest && lowest.subject !== best?.subject) {
    list.push({ kind: 'lowest', from: lowest.subject, text: `${lowest.subject} is the one to work on, with an average of ${lowest.average}.` });
  }

  const rise = [...subjects].sort((a, b) => b.change - a.change)[0];
  if (rise && rise.change >= 5) {
    list.push({ kind: 'rise', from: rise.subject, text: `${rise.subject} has come up ${rise.change} points since the first mark of the term.` });
  }

  const fall = [...subjects].sort((a, b) => a.change - b.change)[0];
  if (fall && fall.change <= -5) {
    list.push({ kind: 'fall', from: fall.subject, text: `${fall.subject} has slipped ${-fall.change} points since the first mark of the term.` });
  }

  const away = attendance.absent;
  const late = attendance.late;
  list.push({
    kind: 'attendance',
    from: 'Attendance',
    text: away === 0 && late === 0
      ? `${who} has not missed a single day this term.`
      : away === 0
        ? `${who} has been late ${late} time${late === 1 ? '' : 's'} but has not missed a day.`
        : `${who} has been absent ${away} day${away === 1 ? '' : 's'} and late ${late} time${late === 1 ? '' : 's'}.`,
  });

  list.push({
    kind: 'homework',
    from: 'Homework',
    text: missing === 0
      ? 'Every assignment has been handed in.'
      : `${missing} assignment${missing === 1 ? ' is' : 's are'} still to hand in.`,
  });

  if (average != null) {
    list.push({ kind: 'overall', from: 'General', text: `${who} is averaging ${average} across every subject this term.` });
  }

  return list;
}

// ---------------------------------------------------------------------------
// The built-in writer: choose the facts the tone needs and say them in order.
// This is what runs when there is no API key, and what the AI is checked against.
const CHOICE = {
  warm: ['best', 'rise', 'attendance', 'homework', 'overall'],
  direct: ['fall', 'lowest', 'homework', 'attendance', 'overall'],
  short: ['best', 'attendance', 'homework'],
};

export function compose(list, tone = 'warm') {
  const wanted = CHOICE[tone] ?? CHOICE.warm;
  const taken = new Set();
  const chosen = [];
  for (const kind of wanted) {
    const hit = list.find((f) => f.kind === kind && !taken.has(f.kind));
    if (hit) {
      chosen.push(hit);
      taken.add(hit.kind);
    }
    if (chosen.length === (tone === 'short' ? 3 : 4)) break;
  }
  for (const fact of list) {
    if (chosen.length >= 2) break;
    if (!taken.has(fact.kind)) chosen.push(fact), taken.add(fact.kind);
  }
  return chosen.map((f) => `[${f.from}] ${f.text}`).join('\n');
}

// ---------------------------------------------------------------------------
// "[Maths] Ava is at her strongest in Maths." -> { from: 'Maths', text: '...' }
export function* pieces(text) {
  let from = 'General';
  for (const raw of String(text).split('\n')) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line) continue;
    const labelled = line.match(/^\[([^\]]+)\]\s*(.*)$/);
    const body = labelled ? labelled[2] : line;
    if (labelled && LABELS.includes(labelled[1])) from = labelled[1];
    if (body) yield { from, text: body };
  }
}

const SYSTEM = [
  'You write a teacher’s end-of-term report comment for one pupil, from the facts you are given.',
  'Answer with 3 to 5 sentences and nothing else.',
  'Every sentence begins with a label in square brackets, chosen from:',
  LABELS.map((l) => `[${l}]`).join(' '),
  'Each sentence states exactly one of the facts, rephrased in your own words.',
  'Never invent a mark, a date, a name or an event that is not in the facts.',
  'Third person, using the pupil’s first name. No preamble, no headings, no markdown.',
  'Tone: warm = encouraging and specific. Direct = honest about what needs work. Short = two or three sentences only.',
].join('\n');

async function gemini(list, tone) {
  const ai = new GoogleGenAI({ apiKey: config.geminiKey });
  const contents = [`Tone: ${tone}`, '', 'Facts:', ...list.map((f) => `- [${f.from}] ${f.text}`)].join('\n');
  let last;
  for (const model of config.geminiModels) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: { systemInstruction: SYSTEM, temperature: 0.6 },
      });
      if (response.text?.trim()) return response.text;
    } catch (error) {
      last = error; // try the next model in the list
    }
  }
  throw last ?? new Error('No model answered');
}

// ---------------------------------------------------------------------------
// The writer the report card actually streams from. Yields one word at a time so
// the comment can be typed out live, and stops the moment the teacher does.
export async function* writeComment(student, tone = 'warm', { signal } = {}) {
  const list = await facts(student);
  let text = '';
  if (config.geminiKey) {
    try {
      text = await gemini(list, tone);
    } catch (error) {
      console.error(`AI: ${error?.message ?? error} — using the built-in writer`);
    }
  }
  if (!text.trim()) text = compose(list, tone);

  for (const piece of pieces(text)) {
    for (const word of piece.text.match(/\S+\s*/g) ?? []) {
      if (signal?.aborted) return;
      yield { from: piece.from, text: word };
      await sleep(30);
    }
  }
}

export const aiLabel = () => (config.geminiKey ? config.geminiModels[0] : 'built-in writer (no GEMINI_API_KEY)');
