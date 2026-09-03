import { Router } from 'express';
import healthRouter from './v1/health.js';
import authRouter from './v1/auth.js';
import documentsRouter from './v1/documents.js';
import chatRouter from './v1/chat.js';
import voiceRouter from './v1/voice.js';
import sessionsRouter from './v1/sessions.js';

const apiRouter = Router();

apiRouter.use(healthRouter);
console.log("authRouter", 123456789);
apiRouter.use('/auth', authRouter);
apiRouter.use('/documents', documentsRouter);
apiRouter.use('/chat', chatRouter);
apiRouter.use('/voice', voiceRouter);
apiRouter.use('/sessions', sessionsRouter);

export default apiRouter;
