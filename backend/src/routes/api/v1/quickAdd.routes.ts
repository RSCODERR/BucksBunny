import { Router } from 'express';
import {
  getQuickAddItems,
  createQuickAddItem,
  updateQuickAddItem,
  deleteQuickAddItem,
  triggerQuickAddItem,
} from '../../../controllers/quickAdd.controller';
import { authenticateUser } from '../../../middlewares/auth.middleware';

const router = Router();

router.get('/', authenticateUser, getQuickAddItems);
router.post('/', authenticateUser, createQuickAddItem);
router.patch('/:id', authenticateUser, updateQuickAddItem);
router.delete('/:id', authenticateUser, deleteQuickAddItem);
router.post('/:id/trigger', authenticateUser, triggerQuickAddItem);

export default router;
