import { Router } from 'express';
import {
  getBudget,
  upsertBudget,
  recommendBudgetAllocations,
  getBudgetAdvice,
  getBudgetHistory,
} from '../../../controllers/budget.controller';
import { authenticateUser } from '../../../middlewares/auth.middleware';

const router = Router();

// GET /api/v1/budgets - Get monthly budget workspace, category allocations & actual spending
router.get('/', authenticateUser, getBudget);

// GET /api/v1/budgets/history - Get previous monthly budgets & performance summary
router.get('/history', authenticateUser, getBudgetHistory);

// GET /api/v1/budgets/advice - Get grounded Bunny's Budget Advice for active budget
router.get('/advice', authenticateUser, getBudgetAdvice);

// POST /api/v1/budgets/recommend - Generate validated allocation preview (never auto-saves)
router.post('/recommend', authenticateUser, recommendBudgetAllocations);

// POST /api/v1/budgets - Create or update confirmed monthly budget (or legacy scalar limit)
router.post('/', authenticateUser, upsertBudget);

// PUT /api/v1/budgets - Update confirmed monthly budget & category allocations
router.put('/', authenticateUser, upsertBudget);

export default router;
