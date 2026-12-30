import { Router } from 'express';
import { getSettings } from '../controllers/setting.controller.js';

const settingRouter = Router();

settingRouter.get('/', getSettings);

export default settingRouter;
