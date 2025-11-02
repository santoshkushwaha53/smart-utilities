import { doAstroChat } from '../services/astrochat.service.js';

export const astroChatController = {
  async postMessage(req, res) {
    try {
      const { expertId, question, tone, user } = req.body || {};
      if (!question) return res.status(400).json({ error: 'question is required' });

      const { answerHtml } = await doAstroChat({ expertId, question, tone, user });
      res.json({ ok: true, answerHtml });
    } catch (e) {
      console.error('[astrochat] error:', e);
      res.status(500).json({ ok:false, error:e.message });
    }
  }
};
