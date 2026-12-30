import { Router } from 'express';
import { createOrder, trackOrder } from '../controllers/order.controller.js';

const orderRouter = Router();

orderRouter.post('/', createOrder);
orderRouter.post('/track', trackOrder);

export default orderRouter;
