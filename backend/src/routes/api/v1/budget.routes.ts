import { Router } from 'express';
import { getBudget, upsertBudget } from '../../../controllers/budget.controller';
import { authenticateUser } from '../../../middlewares/auth.middleware';

const router = Router();

// GET /api/v1/budgets - Get user monthly budget status & consumption
router.get('/', authenticateUser, getBudget);

// POST /api/v1/budgets - Set or update monthly budget
router.post('/', authenticateUser, upsertBudget);

export default router;
