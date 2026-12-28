import { Router } from 'express';
import { z } from 'zod';
import { check, found, HttpError, id } from '../http.js';
import { staff } from '../middleware/auth.js';
import { Lesson, Notice } from '../models/index.js';

const router = Router();

// Who may read a notice: everybody sees "everyone", staff see "teachers", and a
// class notice reaches that class, the teachers who teach it, and the principal.
async function visibleTo(user) {
  const or = [{ audience: 'everyone' }];
  if (user.role === 'admin') return or.concat({ audience: 'teachers' }, { audience: 'class' });
  if (user.role === 'teacher') {
    const taught = await Lesson.distinct('class', { teacher: user._id });
    return or.concat({ audience: 'teachers' }, { audience: 'class', class: { $in: taught } });
  }
  return or.concat({ audience: 'class', class: user.class?._id ?? null });
}

const shape = (n, user) => ({
  id: n._id,
  title: n.title,
  body: n.body,
  audience: n.audience,
  ...(n.audience === 'class' && n.class ? { class: { _id: n.class._id, name: n.class.name } } : {}),
  author: n.author
    ? { _id: n.author._id, name: n.author.name, role: n.author.role, portrait: n.author.portrait }
    : null,
  at: n.createdAt.toISOString(),
  mine: String(n.author?._id) === String(user._id),
});

router.get('/notices', async (req, res) => {
  const notices = await Notice.find({ $or: await visibleTo(req.user) })
    .populate('class', 'name')
    .populate('author', 'name role portrait')
    .sort({ createdAt: -1 })
    .limit(50);
  res.json(notices.map((n) => shape(n, req.user)));
});

const input = z.object({
  title: z.string().trim().min(2).max(120),
  body: z.string().trim().min(1).max(2000),
  audience: z.enum(['everyone', 'teachers', 'class']).default('everyone'),
  class: id.nullish(),
});

router.post('/notices', staff, async (req, res) => {
  const data = check(input, req.body);
  if (data.audience !== 'class' && req.user.role !== 'admin') {
    throw new HttpError(403, 'Only the principal can write to the whole school');
  }
  if (data.audience === 'class' && !data.class) throw new HttpError(400, 'Choose a class first');
  const notice = await Notice.create({ ...data, class: data.class ?? undefined, author: req.user._id });
  res.status(201).json({ id: notice._id });
});

router.delete('/notices/:id', async (req, res) => {
  const notice = await found(Notice.findById(req.params.id), 'notice');
  if (req.user.role !== 'admin' && String(notice.author) !== String(req.user._id)) {
    throw new HttpError(403, 'You can only delete a notice you wrote');
  }
  await notice.deleteOne();
  res.status(204).end();
});

export default router;
