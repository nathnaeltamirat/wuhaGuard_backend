import { Router } from 'express';
import { getPayments } from '../controllers/payment.controller.js';

const paymentRouter = Router();

paymentRouter.get('/', getPayments);

export default paymentRouter;
