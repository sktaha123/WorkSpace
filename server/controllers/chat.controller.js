const { supabaseAdmin } = require('../config/supabase');

exports.getCompanyChats = async (req, res) => {
  try {
    const { data: chats, error } = await supabaseAdmin
      .from('chats')
      .select('*')
      .eq('company_id', req.company.id);

    if (error) throw error;

    // Fetch member profiles for DM chats
    const recipientIds = chats?.map(c => c.recipient_user_id).filter(Boolean) || [];
    let profilesMap = {};
    if (recipientIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select('id, name, username, avatar_url')
        .in('id', recipientIds);
      profiles?.forEach(p => { profilesMap[p.id] = p; });
    }

    const resultChats = (chats || []).map(c => ({
      ...c,
      recipient: profilesMap[c.recipient_user_id] || null,
    }));

    res.status(200).json({ success: true, chats: resultChats });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch chats.' });
  }
};

exports.getOrCreateDMChat = async (req, res) => {
  try {
    const { targetUserId } = req.body;
    if (!targetUserId) {
      return res.status(400).json({ success: false, message: 'targetUserId is required.' });
    }

    // Check if DM chat already exists
    const { data: existingChat } = await supabaseAdmin
      .from('chats')
      .select('*')
      .eq('company_id', req.company.id)
      .eq('type', 'DIRECT')
      .or(`recipient_user_id.eq.${targetUserId},recipient_user_id.eq.${req.user.id}`)
      .maybeSingle();

    if (existingChat) {
      return res.status(200).json({ success: true, chat: existingChat });
    }

    // Fetch target user profile for DM name
    const { data: targetProfile } = await supabaseAdmin
      .from('profiles')
      .select('name, username')
      .eq('id', targetUserId)
      .single();

    // Create new DIRECT chat
    const { data: newChat, error } = await supabaseAdmin
      .from('chats')
      .insert({
        company_id: req.company.id,
        type: 'DIRECT',
        category: 'DIRECT',
        name: targetProfile?.name || targetProfile?.username || 'Direct Message',
        recipient_user_id: targetUserId,
      })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json({ success: true, chat: newChat });
  } catch (error) {
    console.error('Get/Create DM Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to open DM chat.' });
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
      reactions: m.reactions || [],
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
      .insert({
        chat_id: chatId,
        sender_id: req.user.id,
        content,
        file_url: fileUrl,
        file_name: fileName,
        reactions: [],
      })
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
      reactions: [],
      sender: senderProfile || { id: req.user.id, name: req.user.email?.split('@')[0], username: 'user' },
    };

    req.io?.to(`chat_${chatId}`).emit('new_message', fullMessage);
    res.status(201).json({ success: true, message: fullMessage });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to send message.' });
  }
};

exports.toggleMessageReaction = async (req, res) => {
  try {
    const { messageId } = req.params;
    const { emoji } = req.body;

    if (!emoji) {
      return res.status(400).json({ success: false, message: 'Emoji is required.' });
    }

    const { data: existingMsg, error: fetchErr } = await supabaseAdmin
      .from('messages')
      .select('id, chat_id, reactions')
      .eq('id', messageId)
      .single();

    if (fetchErr || !existingMsg) {
      return res.status(404).json({ success: false, message: 'Message not found.' });
    }

    let reactions = Array.isArray(existingMsg.reactions) ? existingMsg.reactions : [];
    const userId = req.user.id;

    // Toggle reaction logic: add if not present, remove if already reacted by user
    const existingIndex = reactions.findIndex(r => r.emoji === emoji && r.userId === userId);
    if (existingIndex > -1) {
      reactions.splice(existingIndex, 1);
    } else {
      reactions.push({ emoji, userId, username: req.user.name || req.user.username || 'User' });
    }

    const { data: updatedMsg, error: updateErr } = await supabaseAdmin
      .from('messages')
      .update({ reactions })
      .eq('id', messageId)
      .select()
      .single();

    if (updateErr) throw updateErr;

    req.io?.to(`chat_${existingMsg.chat_id}`).emit('message_reaction_updated', {
      messageId,
      reactions: updatedMsg.reactions,
    });

    res.status(200).json({ success: true, messageId, reactions: updatedMsg.reactions });
  } catch (error) {
    console.error('Toggle Reaction Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to update reaction.' });
  }
};
