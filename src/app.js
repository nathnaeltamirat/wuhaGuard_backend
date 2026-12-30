import express from 'express';
import adminRouter from './routes/admin.route.js';
import errorMiddleware from './middlewares/error.middleware.js';
import orderRouter from './routes/order.route.js';
import deviceRouter from './routes/device.route.js';
import paymentRouter from './routes/payment.route.js';
import settingRouter from './routes/setting.route.js';
import cors from 'cors';
const app = express();
app.use(
  cors({
    origin: (origin, callback) => {
      const allowed = ['http://localhost:5173'];
      if (!origin || allowed.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed'));
      }
    },
    credentials: true,
  }),
);
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use('/api/v1/admin', adminRouter);
app.use('/api/v1/orders', orderRouter);
app.use('/api/v1/devices', deviceRouter);
app.use('/api/v1/payment-methods', paymentRouter);
app.use('/api/v1/settings', settingRouter);
app.use('/api/v1/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Server is live and running',
  });
});
app.use(errorMiddleware);
export default app;
