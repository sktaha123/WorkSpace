const { planOf, storageLimit } = require('../config/plans');
const { usage, clearChatFiles } = require('../utils/company-files');

const AGES = [30, 90, 180]; // days

// GET /api/companies/:companyId/storage
exports.getStorage = async (req, res) => {
  try {
    const now = await usage(req.company.id);
    res.json({
      success: true,
      storage: {
        plan: planOf(req.company).name,
        limit: storageLimit(req.company),
        used: now.used,
        chat: now.chat,
        old: AGES.map((days) => ({ days, bytes: now[`chat_${days}`] })),
      },
    });
  } catch (error) {
    console.error('Storage Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load the file space.' });
  }
};

// POST /api/companies/:companyId/storage/clear-chat { days }
exports.clearChat = async (req, res) => {
  try {
    const days = Number(req.body.days);
    if (!AGES.includes(days)) return res.status(400).json({ success: false, message: `Choose ${AGES.join(', ')} days.` });
    const removed = await clearChatFiles(req.company.id, new Date(Date.now() - days * 86400000).toISOString());
    return res.json({ success: true, removed });
  } catch (error) {
    console.error('Clear Chat Files Error:', error.message);
    return res.status(500).json({ success: false, message: 'Could not remove the files. Try again.' });
  }
};
