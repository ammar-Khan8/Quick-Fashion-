import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import pool from './db/postgres.js';
import productsRouter from './routes/products.js';
import authRouter from './routes/auth.js';
import adminRouter from './routes/admin.js';
import cartRouter from './routes/cart.js';
import addressesRouter from './routes/addresses.js';
// import paymentsRouter from './routes/payments.js';

const app = express();
const port = process.env.PORT || 3000;

// credentials: true is required so the browser sends the httpOnly refresh-token
// cookie on cross-origin requests (e.g. Vite dev server → Express)
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
// cookie-parser lets Express read req.cookies (our httpOnly refreshToken cookie lives here)
app.use(cookieParser());

app.use('/api/products', productsRouter);
app.use('/api/auth', authRouter);
app.use('/api/admin', adminRouter);
app.use('/api/cart', cartRouter);
app.use('/api/addresses', addressesRouter);
// Payments routes: create orders, verify payments, get payment history
// app.use('/api/payments', paymentsRouter);

app.listen(port, () => {
  console.log(`Server is running on ${port}`);
});
