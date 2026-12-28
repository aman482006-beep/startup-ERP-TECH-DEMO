import { Router } from 'express';
import { auth } from '../middleware/auth.js';
import assignments from './assignments.js';
import attendance from './attendance.js';
import authRoutes from './auth.js';
import classes from './classes.js';
import events from './events.js';
import notices from './notices.js';
import reports from './reports.js';
import students from './students.js';
import teachers from './teachers.js';
import today from './today.js';

const router = Router();

// Signing in is the only thing that needs no session.
router.use('/auth', authRoutes);

// From here on, every request says who it is first, and each route checks again
// what that person is allowed to do.
router.use(auth);
router.use(notices);
router.use(events);
router.use(classes);
router.use(students);
router.use(teachers);
router.use(attendance);
router.use(assignments);
router.use(reports);
router.use(today);

export default router;
