import express from 'express';
import authMiddleware from '../middleware/authMiddleware.js';
import {
  getCart,
  addToCart,
  mergeCart,
  updateCartItem,
  removeCartItem,
} from '../controllers/cartController.js';

const router = express.Router();

router.use(authMiddleware);

router.get('/', getCart);
router.post('/', addToCart);
router.post('/merge', mergeCart);
router.put('/:variantId', updateCartItem);
router.delete('/:variantId', removeCartItem);

export default router;
