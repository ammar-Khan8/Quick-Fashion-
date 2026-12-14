import express from 'express';
import { loginUser, registerUser, getProfile, updateProfile, refreshAccessToken, logoutUser, verifyEmail } from '../controllers/authController.js';
import authMiddleware from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/register', registerUser);
router.post('/login', loginUser);
router.get('/verify-email', verifyEmail);
// Route to refresh the access token using a refresh token
router.post('/refresh', refreshAccessToken);
router.post('/logout', authMiddleware, logoutUser);
router.get('/profile', authMiddleware, getProfile);
router.put('/profile', authMiddleware, updateProfile);

export default router;
