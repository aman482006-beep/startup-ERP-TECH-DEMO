import { Router } from 'express';
import { z } from 'zod';
import { check, found } from '../http.js';
import { allow } from '../middleware/auth.js';
import { Event } from '../models/index.js';

const router = Router();

const shape = (e) => ({ id: e._id, title: e.title, day: e.day, ...(e.time ? { time: e.time } : {}), kind: e.kind });

const input = z.object({
  title: z.string().trim().min(2).max(120),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a day'),
  time: z.string().trim().max(20).optional(),
  kind: z.enum(['event', 'exam', 'holiday']).default('event'),
});

// Sorted by day so the calendar can take the next few without thinking.
router.get('/events', async (req, res) => {
  const events = await Event.find().sort({ day: 1 });
  res.json(events.map(shape));
});

router.post('/events', allow('admin'), async (req, res) => {
  const data = check(input, req.body);
  const created = await Event.create(data);
  res.status(201).json({ id: created._id });
});

router.put('/events/:id', allow('admin'), async (req, res) => {
  const data = check(input.partial(), req.body);
  const event = await found(Event.findByIdAndUpdate(req.params.id, data, { new: true }), 'event');
  res.json(shape(event));
});

router.delete('/events/:id', allow('admin'), async (req, res) => {
  const event = await found(Event.findById(req.params.id), 'event');
  await event.deleteOne();
  res.status(204).end();
});

export default router;
