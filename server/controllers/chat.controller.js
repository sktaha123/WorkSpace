const { supabaseAdmin } = require('../config/supabase');

exports.getCompanyChats = async (req, res) => {
  try {
    const { data: chats, error } = await supabaseAdmin
      .from('chats')
      .select('*')
      .eq('company_id', req.company.id);

    if (error) throw error;
    res.status(200).json({ success: true, chats });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch chats.' });
  }
};

exports.getChatMessages = async (req, res) => {
  try {
    const { chatId } = req.params;

    const { data: messages, error } = await supabaseAdmin
      .from('messages')
      .select('*')
      .eq('chat_id', chatId)
      .order('created_at', { ascending: true })
      .limit(100);

    if (error) throw error;

    // Fetch sender profiles
    const senderIds = messages?.map(m => m.sender_id).filter(Boolean) || [];
    let profilesMap = {};
    if (senderIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select('id, name, username, avatar_url')
        .in('id', senderIds);
      profiles?.forEach(p => { profilesMap[p.id] = p; });
    }

    const result = messages.map(m => ({
      ...m,
      sender: profilesMap[m.sender_id] || { id: m.sender_id, name: 'User', username: 'user' },
    }));

    res.status(200).json({ success: true, messages: result });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching messages.' });
  }
};

exports.sendMessage = async (req, res) => {
  try {
    const { chatId } = req.params;
    const { content } = req.body;

    let fileUrl = null;
    let fileName = null;

    // Handle file upload to Supabase Storage
    if (req.file) {
      const storagePath = `chat/${chatId}/${Date.now()}_${req.file.originalname}`;
      const { error: uploadError } = await supabaseAdmin.storage
        .from('worksphere-files')
        .upload(storagePath, req.file.buffer, { contentType: req.file.mimetype });

      if (!uploadError) {
        const { data: pub } = supabaseAdmin.storage.from('worksphere-files').getPublicUrl(storagePath);
        fileUrl = pub.publicUrl;
        fileName = req.file.originalname;
      }
    }

    const { data: message, error } = await supabaseAdmin
      .from('messages')
      .insert({ chat_id: chatId, sender_id: req.user.id, content, file_url: fileUrl, file_name: fileName })
      .select()
      .single();

    if (error) throw error;

    const { data: senderProfile } = await supabaseAdmin
      .from('profiles')
      .select('id, name, username, avatar_url')
      .eq('id', req.user.id)
      .single();

    const fullMessage = {
      ...message,
      sender: senderProfile || { id: req.user.id, name: req.user.email?.split('@')[0], username: 'user' },
    };

    // Broadcast via Socket.IO
    req.io?.to(`chat_${chatId}`).emit('new_message', fullMessage);

    res.status(201).json({ success: true, message: fullMessage });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to send message.' });
  }
};
