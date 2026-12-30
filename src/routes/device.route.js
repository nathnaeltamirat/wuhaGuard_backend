import { Router } from 'express';

import { getDevice } from '../controllers/device.controller.js';

const deviceRouter = Router();

deviceRouter.post('/', getDevice);

export default deviceRouter;
