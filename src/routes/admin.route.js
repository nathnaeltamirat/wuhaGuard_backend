import { Router } from 'express';
import {
  adminAddPayment,
  adminCreateDevice,
  admindeleteDevice,
  adminDeletePayment,
  adminEditPayment,
  adminGetDevice,
  adminGetOrder,
  adminGetOrderNumber,
  adminLoginHandler,
  adminOrderUpdate,
  adminSettings,
  adminUpdateDevice,
} from '../controllers/admin.controller.js';
const adminRouter = Router();
adminRouter.post('/login', adminLoginHandler);
adminRouter.get('/orders', adminGetOrder);
adminRouter.get('/orders/:orderNumber', adminGetOrderNumber);
adminRouter.patch('/orders/:orderNumber/status', adminOrderUpdate);
adminRouter.get('/devices', adminGetDevice);
adminRouter.post('/devices', adminCreateDevice);
adminRouter.put('/devices/{id}', adminUpdateDevice);
adminRouter.delete('/devices/{id}', admindeleteDevice);
adminRouter.post('/payment-methods', adminAddPayment);
adminRouter.put('/payment-methods/:id', adminEditPayment);
adminRouter.delete('/payment-methods/:id', adminDeletePayment);
adminRouter.put('/settings', adminSettings);

export default adminRouter;
