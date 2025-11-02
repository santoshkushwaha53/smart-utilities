import { Router } from 'express';
import { astroChatController } from '../src/controllers/astrochat.controller.js';

const router = Router();
router.post('/v1/message', astroChatController.postMessage);

export default router;   // <= important in ESM
