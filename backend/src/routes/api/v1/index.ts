import { Router } from 'express';
import { requireDatabase } from '../../../middlewares/database.middleware';
import healthRoutes from './health.routes';
import authRoutes from './auth.routes';
import expenseRoutes from './expense.routes';
import peopleRoutes from './people.routes';
import insightsRoutes from './insights.routes';
import notificationRoutes from './notification.routes';
import budgetRoutes from './budget.routes';
import quickAddRoutes from './quickAdd.routes';

const router = Router();

// API v1 Sub-routes
router.use('/health', healthRoutes);

// Everything below needs the database
router.use(requireDatabase);
router.use('/auth', authRoutes);
router.use('/expenses', expenseRoutes);
router.use('/people', peopleRoutes);
router.use('/insights', insightsRoutes);
router.use('/notifications', notificationRoutes);
router.use('/budgets', budgetRoutes);
router.use('/quick-adds', quickAddRoutes);

export default router;
