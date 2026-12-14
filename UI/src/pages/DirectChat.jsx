import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import './DirectChat.css';
import {
  Smile,
  ArrowLeft,
  Search,
  Check,
  CheckCheck,
  Film,
  Image as ImageIcon,
  Mic,
  MoreHorizontal,
  MoreVertical,
  Flag,
  Trash2,
  Ban,
  Square,
} from 'lucide-react';
import io from 'socket.io-client';
import Sidebar from '../components/Sidebar';
import Avatar from '../components/Avatar';
import BottomNav from '../components/BottomNav';
import StoryTray from '../components/StoryTray';
import API, { SOCKET_URL } from '../api/axios';
import GifPicker from '../components/GifPicker';
import ReportDialog from '../components/ReportDialog';
import { getViewedStoryIds, STORY_VIEWED_EVENT } from '../utils/storyViews';

const socket = io(SOCKET_URL, {
  autoConnect: false,
  transports: ['websocket', 'polling'],
});

const quickEmojis = ['🙂', '❤️', '😂', '👏', '✨', '🙏', '🔥', '😍'];
const initialStoryClock = Date.now();
const getRoomId = (currentUserId, otherUserId) => {
  if (!currentUserId || !otherUserId) return null;
  return [currentUserId, otherUserId].sort().join('__');
};

const formatMessage = (message) => ({
  ...message,
  senderId: String(message.senderId || message.sender?._id || message.sender),
  senderName: message.senderName || message.sender?.username || 'User',
});

const renderMessageText = (text) => text.split(/(https?:\/\/[^\s]+)/g).map((part, index) => {
  if (!/^https?:\/\//i.test(part)) return part;
  try {
    const url = new URL(part);
    return (
      <a key={`${index}-${url.href}`} href={url.href} target="_blank" rel="noopener noreferrer">
        {part}
      </a>
    );
  } catch {
    return part;
  }
});

const mergeMessages = (current, incoming) => {
  const messagesById = new Map();
  [...current, ...incoming].forEach((message) => {
    const key = String(message._id);
    const existing = messagesById.get(key);
    messagesById.set(key, {
      ...existing,
      ...message,
      read: Boolean(existing?.read || message.read),
    });
  });
  return [...messagesById.values()].sort(
    (first, second) => new Date(first.createdAt) - new Date(second.createdAt)
  );
};

function ChatAvatar({ user, ringClass, avatarClass, hasStory, hasUnseenStory, onOpenStory }) {
  const avatar = (
    <span className={`chat-avatar-ring ${ringClass} ${hasStory ? (hasUnseenStory ? 'chat-avatar-ring--story' : 'chat-avatar-ring--story-seen') : ''}`}>
      <Avatar src={user.profilePic} name={user.username} alt={user.username} className={avatarClass} />
    </span>
  );

  if (!hasStory) return avatar;

  return (
    <button
      type="button"
      className="chat-avatar-story-button"
      onClick={() => onOpenStory(user._id)}
      aria-label={`View ${user.username}'s story`}
      title={`View ${user.username}'s story`}
    >
      {avatar}
    </button>
  );
}

export default function DirectChat() {
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
  const currentUserId = currentUser._id?.toString();
  const [users, setUsers] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [isOtherTyping, setIsOtherTyping] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('connecting');
  const [conversationError, setConversationError] = useState('');
  const [sendError, setSendError] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = useState(false);
  const [isGifPickerOpen, setIsGifPickerOpen] = useState(false);
  const [messageMenuId, setMessageMenuId] = useState(null);
  const [conversationMenuOpen, setConversationMenuOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isBlocking, setIsBlocking] = useState(false);
  const [historyRetry, setHistoryRetry] = useState(0);
  const [chatStories, setChatStories] = useState([]);
  const [viewedStoryIds, setViewedStoryIds] = useState(() => getViewedStoryIds(currentUserId));
  const [storyClock, setStoryClock] = useState(initialStoryClock);

  const chatBottomRef = useRef(null);
  const inputRef = useRef(null);
  const mediaInputRef = useRef(null);
  const recorderRef = useRef(null);
  const recordingStreamRef = useRef(null);
  const recordingChunksRef = useRef([]);
  const recordingStartedAtRef = useRef(0);
  const recordingIntervalRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const activeRoomRef = useRef(null);
  const storyTrayRef = useRef(null);

  const activeRoomId = activeChat ? getRoomId(currentUserId, activeChat._id) : null;
  const { activeStoryUserIds, unseenStoryUserIds } = useMemo(() => {
    const activeStories = chatStories.filter((story) => new Date(story.expiresAt).getTime() > storyClock);
    return {
      activeStoryUserIds: new Set(activeStories.map((story) => String(story.user?._id))),
      unseenStoryUserIds: new Set(
        activeStories
          .filter((story) => !viewedStoryIds.has(String(story._id)))
          .map((story) => String(story.user?._id))
      ),
    };
  }, [chatStories, storyClock, viewedStoryIds]);

  const handleStoriesChange = useCallback((stories) => {
    setChatStories(stories);
  }, []);
  const openStoryFromChat = (userId) => storyTrayRef.current?.openUserStory(userId);

  const sendChatMedia = async (file, messageType, duration = 0, roomId = activeRoomId, recipientId = activeChat?._id) => {
    if (!file || !roomId || !recipientId || isSending) return;
    const formData = new FormData();
    formData.append('roomId', roomId);
    formData.append('recipientId', recipientId);
    formData.append('duration', String(duration));
    formData.append('media', file);

    setIsSending(true);
    setSendError('');
    try {
      const { data } = await API.post('/chat/media', formData);
      if (activeRoomRef.current === roomId) {
        setMessages((previous) => mergeMessages(previous, [formatMessage(data)]));
      }
    } catch (requestError) {
      if (activeRoomRef.current === roomId) {
        setSendError(requestError.response?.data?.message || `Could not send this ${messageType}.`);
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleImageSelected = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setSendError('Choose a JPG, PNG, or WebP image up to 10 MB.');
      return;
    }
    sendChatMedia(file, 'image');
  };

  const stopVoiceRecording = () => {
    if (recordingIntervalRef.current) clearInterval(recordingIntervalRef.current);
    recordingIntervalRef.current = null;
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  };

  const startVoiceRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setSendError('Voice recording is not supported by this browser.');
      return;
    }

    setSendError('');
    try {
      const roomId = activeRoomId;
      const recipientId = activeChat?._id;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingStreamRef.current = stream;
      const mimeType = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
      ].find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      recordingChunksRef.current = [];
      recordingStartedAtRef.current = Date.now();
      recorder.ondataavailable = (event) => {
        if (event.data.size) recordingChunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        setSendError('Voice recording failed. Check your microphone and try again.');
        stream.getTracks().forEach((track) => track.stop());
        recordingStreamRef.current = null;
        setIsRecording(false);
        if (recordingIntervalRef.current) clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        recordingStreamRef.current = null;
        setIsRecording(false);
        if (recordingIntervalRef.current) clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;

        const duration = Math.round((Date.now() - recordingStartedAtRef.current) / 1000);
        const blob = new Blob(recordingChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        recordingChunksRef.current = [];
        if (duration < 1 || !blob.size) {
          setSendError('Record a voice message for at least one second.');
          return;
        }
        const extension = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm';
        const voiceFile = new File([blob], `voice-message.${extension}`, { type: blob.type });
        sendChatMedia(voiceFile, 'voice', Math.min(60, duration), roomId, recipientId);
      };
      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      recordingIntervalRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordingStartedAtRef.current) / 1000);
        setRecordingSeconds(Math.min(60, elapsed));
        if (elapsed >= 60) stopVoiceRecording();
      }, 250);
    } catch (requestError) {
      recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
      recordingStreamRef.current = null;
      setIsRecording(false);
      setSendError(requestError.name === 'NotAllowedError'
        ? 'Allow microphone access to record a voice message.'
        : requestError.message || 'Could not start voice recording.');
    }
  };

  const deleteChatMessage = async (message, scope) => {
    const prompt = scope === 'for-everyone'
      ? 'Delete this message for everyone in the conversation?'
      : 'Delete this message from your view?';
    if (!window.confirm(prompt)) return;
    setMessageMenuId(null);
    try {
      await API.delete(`/chat/messages/${message._id}`, { data: { scope } });
      if (scope === 'for-me') {
        setMessages((previous) => previous.filter((item) => item._id !== message._id));
      } else {
        setMessages((previous) => previous.map((item) => item._id === message._id
          ? { ...item, deletedForEveryone: true, messageType: 'deleted', text: '', mediaUrl: '', gifUrl: '' }
          : item));
      }
    } catch (requestError) {
      setSendError(requestError.response?.data?.message || 'Could not delete this message.');
    }
  };

  const blockActiveChat = async () => {
    if (!activeChat || !window.confirm(`Block @${activeChat.username}? They won’t be able to message you.`)) return;
    setIsBlocking(true);
    setConversationMenuOpen(false);
    setSendError('');
    try {
      await API.patch('/settings', {
        field: 'blockedUsers',
        userId: activeChat._id,
        action: 'add',
      });
      setUsers((previous) => previous.filter((user) => user._id !== activeChat._id));
      setActiveChat(null);
      setMessages([]);
      activeRoomRef.current = null;
      setMobileShowChat(false);
    } catch (requestError) {
      setSendError(requestError.response?.data?.message || 'Could not block this account.');
    } finally {
      setIsBlocking(false);
    }
  };

  useEffect(() => () => {
    if (recordingIntervalRef.current) clearInterval(recordingIntervalRef.current);
    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.onstop = null;
      recorderRef.current.stop();
    }
    recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setStoryClock(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleStoryViewed = (event) => {
      if (event.detail?.userId === currentUserId) {
        setViewedStoryIds(getViewedStoryIds(currentUserId));
      }
    };
    window.addEventListener(STORY_VIEWED_EVENT, handleStoryViewed);
    return () => window.removeEventListener(STORY_VIEWED_EVENT, handleStoryViewed);
  }, [currentUserId]);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const { data } = await API.get('/chat/users');
        setUsers(data);
        if (data.length > 0) {
          activeRoomRef.current = getRoomId(currentUserId, data[0]._id);
          setLoadingHistory(true);
          setActiveChat(data[0]);
        }
      } catch (err) {
        console.error('Failed to load chat users:', err);
      }
    };
    fetchUsers();
  }, [currentUserId]);

  useEffect(() => {
    const handleConnect = () => {
      setConnectionStatus('connected');
      if (activeRoomRef.current) {
        socket.emit('join_room', activeRoomRef.current);
        socket.emit('mark_as_read', { roomId: activeRoomRef.current });
      }
    };
    const handleDisconnect = () => setConnectionStatus('reconnecting');
    const handleConnectError = () => setConnectionStatus('reconnecting');
    const handleChatBlocked = ({ userId }) => {
      setUsers((previous) => previous.filter((user) => String(user._id) !== String(userId)));
      const peerId = activeRoomRef.current?.split('__').find((id) => id !== currentUserId);
      if (String(peerId) !== String(userId)) return;
      activeRoomRef.current = null;
      setActiveChat(null);
      setMessages([]);
      setMobileShowChat(false);
      setConversationError('This conversation is unavailable.');
    };

    socket.auth = { token: localStorage.getItem('token') };
    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.on('chat_blocked', handleChatBlocked);
    socket.connect();

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.off('chat_blocked', handleChatBlocked);
      socket.disconnect();
    };
  }, [currentUserId]);

  useEffect(() => {
    if (!activeRoomId) {
      return undefined;
    }

    let isCurrentConversation = true;

    const handleReceive = (incoming) => {
      if (incoming.roomId === activeRoomId) {
        setMessages((previous) => mergeMessages(previous, [formatMessage(incoming)]));

        if (incoming.senderId !== currentUserId) {
          socket.emit('mark_as_read', { roomId: activeRoomId });
        }
      }
    };

    const handleUserTyping = ({ userId }) => {
      if (userId !== currentUserId) setIsOtherTyping(true);
    };

    const handleUserStopTyping = ({ userId }) => {
      if (userId !== currentUserId) setIsOtherTyping(false);
    };

    const handleMessagesRead = ({ roomId, readerId }) => {
      if (roomId === activeRoomId && readerId !== currentUserId) {
        setMessages((prev) =>
          prev.map((msg) =>
            msg.senderId === currentUserId ? { ...msg, read: true } : msg
          )
        );
      }
    };

    const handleMessageDeleted = ({ messageId, deletedForEveryone, userId }) => {
      if (deletedForEveryone) {
        setMessages((previous) => previous.map((message) => message._id === messageId
          ? { ...message, deletedForEveryone: true, messageType: 'deleted', text: '', mediaUrl: '', gifUrl: '' }
          : message));
      } else if (String(userId) === String(currentUserId)) {
        setMessages((previous) => previous.filter((message) => message._id !== messageId));
      }
    };

    socket.on('receive_message', handleReceive);
    socket.on('user_typing', handleUserTyping);
    socket.on('user_stop_typing', handleUserStopTyping);
    socket.on('messages_read', handleMessagesRead);
    socket.on('message_deleted', handleMessageDeleted);

    socket.emit('join_room', activeRoomId);
    socket.emit('mark_as_read', { roomId: activeRoomId });

    const loadHistory = async () => {
      try {
        const { data } = await API.get(`/chat/${activeRoomId}`);
        if (!isCurrentConversation) return;
        setMessages((previous) =>
          mergeMessages(previous, data.map((message) => formatMessage({
            ...message,
            roomId: message.roomId || activeRoomId,
          })))
        );
      } catch (err) {
        console.error('Failed to load history:', err);
        if (isCurrentConversation) {
          setConversationError('Could not load this conversation.');
        }
      } finally {
        if (isCurrentConversation) setLoadingHistory(false);
      }
    };
    loadHistory();

    return () => {
      isCurrentConversation = false;
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      socket.emit('stop_typing', { roomId: activeRoomId });
      socket.emit('leave_room', activeRoomId);
      socket.off('receive_message', handleReceive);
      socket.off('user_typing', handleUserTyping);
      socket.off('user_stop_typing', handleUserStopTyping);
      socket.off('messages_read', handleMessagesRead);
      socket.off('message_deleted', handleMessageDeleted);
    };
  }, [activeRoomId, currentUserId, historyRetry]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOtherTyping]);

  const handleInputChange = (e) => {
    setInput(e.target.value);
    setSendError('');
    if (!activeRoomId || !currentUserId) return;

    if (e.target.value.trim()) {
      socket.emit('typing', { roomId: activeRoomId });
    } else {
      socket.emit('stop_typing', { roomId: activeRoomId });
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);

    if (e.target.value.trim()) {
      typingTimeoutRef.current = setTimeout(() => {
        socket.emit('stop_typing', { roomId: activeRoomId });
      }, 1500);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || !activeRoomId || !activeChat || isSending || isRecording) return;

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    socket.emit('stop_typing', { roomId: activeRoomId });
    setIsSending(true);
    setSendError('');

    try {
      const { data } = await API.post('/chat/send', {
        roomId: activeRoomId,
        recipientId: activeChat._id,
        text,
      });
      if (activeRoomRef.current === activeRoomId) {
        setMessages((previous) => mergeMessages(previous, [formatMessage(data)]));
        setInput('');
        setIsEmojiPickerOpen(false);
      }
    } catch (err) {
      console.error('Failed to send message:', err);
      if (activeRoomRef.current === activeRoomId) {
        setSendError(err.response?.data?.message || 'Message could not be sent. Please try again.');
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleSendGif = async (gif) => {
    if (!activeRoomId || !activeChat || isSending || isRecording) return;
    setIsSending(true);
    setSendError('');
    setIsGifPickerOpen(false);
    try {
      const { data } = await API.post('/chat/send', {
        roomId: activeRoomId,
        recipientId: activeChat._id,
        messageType: 'gif',
        gifUrl: gif.url,
      });
      if (activeRoomRef.current === activeRoomId) {
        setMessages((previous) => mergeMessages(previous, [formatMessage(data)]));
      }
    } catch (err) {
      console.error('Failed to send GIF:', err);
      if (activeRoomRef.current === activeRoomId) {
        setSendError(err.response?.data?.message || 'GIF could not be sent. Please try again.');
      }
    } finally {
      setIsSending(false);
    }
  };

  const insertEmoji = (emoji) => {
    const inputElement = inputRef.current;
    const start = inputElement?.selectionStart ?? input.length;
    const end = inputElement?.selectionEnd ?? input.length;
    const nextInput = `${input.slice(0, start)}${emoji}${input.slice(end)}`;
    setInput(nextInput);
    setIsEmojiPickerOpen(false);
    requestAnimationFrame(() => {
      inputElement?.focus();
      inputElement?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const selectChat = (user) => {
    activeRoomRef.current = getRoomId(currentUserId, user._id);
    setActiveChat(user);
    setMessages([]);
    setLoadingHistory(true);
    setConversationError('');
    setSendError('');
    setIsOtherTyping(false);
    setIsEmojiPickerOpen(false);
    setMobileShowChat(true);
  };

  const filteredUsers = users.filter(
    (u) =>
      u.username?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.fullName?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="direct-chat-page">
      <Sidebar />

      <div className="chat-shell">
        <StoryTray ref={storyTrayRef} onStoriesChange={handleStoriesChange} showTray={false} />
        <div className="chat-shell__body">
          {/* Left: Contact List */}
          <div
            className={`chat-shell__contacts ${mobileShowChat ? 'chat-shell__contacts--hidden-mobile' : ''}`}
          >
            <div className="chat-contacts__heading">
              <h2 className="chat-contacts__title">{currentUser.username || 'Chats'}</h2>
            </div>

            <div className="chat-contacts__search-wrap">
              <div className="chat-contacts__search">
                <Search size={16} />
                <input
                  type="text"
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            <div className="chat-contacts__list">
              {filteredUsers.length === 0 ? (
                <p className="chat-contacts__empty">No users found</p>
              ) : (
                filteredUsers.map((user) => {
                  const isSelected = activeChat?._id === user._id;
                  return (
                    <div key={user._id} className={`chat-contact ${isSelected ? 'chat-contact--selected' : ''}`}>
                      <ChatAvatar
                        user={user}
                        ringClass="chat-avatar-ring--contact"
                        avatarClass="chat-contact__avatar"
                        hasStory={activeStoryUserIds.has(String(user._id))}
                        hasUnseenStory={unseenStoryUserIds.has(String(user._id))}
                        onOpenStory={openStoryFromChat}
                      />
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => selectChat(user)}
                        className="chat-contact__select"
                      >
                      <div className="chat-contact__details">
                        <span className="chat-contact__username">{user.username}</span>
                        <span className="chat-contact__name">{user.fullName || 'Member'}</span>
                      </div>
                    </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Message Window */}
          <div
            className={`chat-conversation ${!mobileShowChat ? 'chat-conversation--hidden-mobile' : ''}`}
          >
            {activeChat ? (
              <>
              {/* Top Banner */}
              <div className="chat-conversation__header">
                <div className="chat-conversation__identity">
                  <button
                    onClick={() => setMobileShowChat(false)}
                    className="chat-conversation__back"
                    type="button"
                    aria-label="Back to conversations"
                  >
                    <ArrowLeft size={20} />
                  </button>
                  <ChatAvatar
                    user={activeChat}
                    ringClass="chat-avatar-ring--header"
                    avatarClass="chat-conversation__avatar"
                    hasStory={activeStoryUserIds.has(String(activeChat._id))}
                    hasUnseenStory={unseenStoryUserIds.has(String(activeChat._id))}
                    onOpenStory={openStoryFromChat}
                  />
                  <div className="chat-conversation__user">
                    <span className="chat-conversation__username">{activeChat.username}</span>
                    <span className="chat-conversation__status">
                      {isOtherTyping ? (
                        <span className="chat-conversation__typing-label">typing...</span>
                      ) : (
                        activeChat.fullName || 'Conversation'
                      )}
                    </span>
                  </div>
                </div>
                <div className="chat-conversation__header-actions">
                  <span className={`chat-connection chat-connection--${connectionStatus}`}>
                    <span className="chat-connection__dot" />
                    {connectionStatus === 'connected' ? 'Live' : 'Reconnecting'}
                  </span>
                  <div className="chat-conversation__menu-wrap">
                    <button
                      type="button"
                      className="chat-conversation__menu-toggle"
                      aria-label="Conversation actions"
                      aria-expanded={conversationMenuOpen}
                      onClick={() => setConversationMenuOpen((open) => !open)}
                    >
                      <MoreVertical size={19} />
                    </button>
                    {conversationMenuOpen && (
                      <div className="chat-conversation__menu">
                        <button type="button" onClick={() => {
                          setReportTarget({ type: 'profile', id: activeChat._id });
                          setConversationMenuOpen(false);
                        }}>
                          <Flag size={15} /> Report account
                        </button>
                        <button type="button" onClick={blockActiveChat} disabled={isBlocking}>
                          <Ban size={15} /> {isBlocking ? 'Blocking…' : 'Block account'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="chat-thread">
                {loadingHistory ? (
                  <div className="chat-thread__loading">Loading conversation...</div>
                ) : conversationError ? (
                  <div className="chat-thread__empty" role="alert">
                    <p>{conversationError}</p>
                    <button
                      type="button"
                      className="chat-thread__retry"
                      onClick={() => {
                        setConversationError('');
                        setLoadingHistory(true);
                        setHistoryRetry((attempt) => attempt + 1);
                      }}
                    >
                      Try again
                    </button>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="chat-thread__empty">
                    <ChatAvatar
                      user={activeChat}
                      ringClass="chat-avatar-ring--empty"
                      avatarClass="chat-thread__empty-avatar"
                      hasStory={activeStoryUserIds.has(String(activeChat._id))}
                      hasUnseenStory={unseenStoryUserIds.has(String(activeChat._id))}
                      onOpenStory={openStoryFromChat}
                    />
                    <h4 className="chat-thread__empty-title">{activeChat.fullName || activeChat.username}</h4>
                    <p className="chat-thread__empty-copy">Send a message to start chatting.</p>
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMe = String(m.senderId) === String(currentUserId);
                    const timeFormatted = m.createdAt
                      ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : '';

                    return (
                      <div
                        key={m._id}
                        className={`chat-message ${isMe ? 'chat-message--outgoing' : 'chat-message--incoming'}`}
                      >
                        {m.deletedForEveryone ? (
                          <p className="chat-message__deleted">This message was deleted</p>
                        ) : (
                          <div className={`chat-message__bubble ${['gif', 'image'].includes(m.messageType) ? 'chat-message__bubble--media' : ''}`}>
                            {m.messageType === 'gif' ? (
                              <img src={m.gifUrl} alt="GIF message" loading="lazy" />
                            ) : m.messageType === 'image' ? (
                              <a href={m.mediaUrl} target="_blank" rel="noopener noreferrer">
                                <img src={m.mediaUrl} alt="Image message" loading="lazy" />
                              </a>
                            ) : m.messageType === 'voice' ? (
                              <div className="chat-message__audio">
                                <audio src={m.mediaUrl} controls preload="metadata" />
                                <span>Voice message{m.duration ? ` · ${m.duration}s` : ''}</span>
                              </div>
                            ) : renderMessageText(m.text || '')}
                          </div>
                        )}

                        <div className="chat-message__meta">
                          {timeFormatted && (
                            <span className="chat-message__time">{timeFormatted}</span>
                          )}
                          {isMe && (
                            <span aria-label={m.read ? 'Read' : 'Sent'}>
                              {m.read ? (
                                <CheckCheck size={12} className="chat-message__receipt--read" title="Read" />
                              ) : (
                                <Check size={12} className="chat-message__receipt--delivered" title="Delivered" />
                              )}
                            </span>
                          )}
                          {!m.deletedForEveryone && (
                            <div className="chat-message__menu-wrap">
                              <button
                                type="button"
                                className="chat-message__menu-toggle"
                                aria-label="Message actions"
                                aria-expanded={messageMenuId === m._id}
                                onClick={() => setMessageMenuId((id) => id === m._id ? null : m._id)}
                              >
                                <MoreHorizontal size={15} />
                              </button>
                              {messageMenuId === m._id && (
                                <div className="chat-message__menu">
                                  {!isMe && (
                                    <button type="button" onClick={() => {
                                      setReportTarget({ type: 'message', id: m._id });
                                      setMessageMenuId(null);
                                    }}>
                                      <Flag size={14} /> Report message
                                    </button>
                                  )}
                                  <button type="button" onClick={() => deleteChatMessage(m, 'for-me')}>
                                    <Trash2 size={14} /> Delete for me
                                  </button>
                                  {isMe && (
                                    <button type="button" onClick={() => deleteChatMessage(m, 'for-everyone')}>
                                      <Trash2 size={14} /> Delete for everyone
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}

                {isOtherTyping && (
                  <div className="chat-typing">
                    <span className="chat-typing__dot" />
                    <span className="chat-typing__dot" />
                    <span className="chat-typing__dot" />
                  </div>
                )}

                <div ref={chatBottomRef} />
              </div>

              {sendError && <p className="chat-composer__error" role="alert">{sendError}</p>}
              <form onSubmit={handleSendMessage} className="chat-composer">
                <input
                  ref={mediaInputRef}
                  className="chat-composer__file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageSelected}
                  aria-label="Choose image to send"
                />
                <button
                  type="button"
                  className="chat-composer__emoji-toggle"
                  aria-label="Share an image"
                  onClick={() => mediaInputRef.current?.click()}
                  disabled={isSending || isRecording}
                >
                  <ImageIcon size={19} />
                </button>
                <div className="chat-composer__emoji-wrap">
                  <button
                    type="button"
                    className="chat-composer__emoji-toggle"
                    aria-label="Choose a GIF"
                    onClick={() => setIsGifPickerOpen(true)}
                    disabled={isSending || isRecording}
                  >
                    <Film size={19} />
                  </button>
                </div>
                <div className="chat-composer__emoji-wrap">
                  <button
                    type="button"
                    className="chat-composer__emoji-toggle"
                    aria-label="Choose emoji"
                    aria-expanded={isEmojiPickerOpen}
                    onClick={() => setIsEmojiPickerOpen((open) => !open)}
                  >
                    <Smile size={20} />
                  </button>
                  {isEmojiPickerOpen && (
                    <div className="chat-composer__emoji-picker" aria-label="Emoji picker">
                      {quickEmojis.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          aria-label={`Insert ${emoji}`}
                          onClick={() => insertEmoji(emoji)}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <input
                  ref={inputRef}
                  className="chat-composer__input"
                  type="text"
                  placeholder="Message..."
                  aria-label="Write a message"
                  value={input}
                  onChange={handleInputChange}
                  disabled={isSending || isRecording}
                />
                <button
                  type="submit"
                  className="chat-composer__send"
                  disabled={!input.trim() || isSending || isRecording}
                >
                  {isSending ? 'Sending…' : 'Send'}
                </button>
                <button
                  type="button"
                  className={`chat-composer__voice ${isRecording ? 'chat-composer__voice--recording' : ''}`}
                  aria-label={isRecording ? 'Stop and send voice message' : 'Record voice message'}
                  title={isRecording ? `Stop recording (${recordingSeconds}s)` : 'Record voice message'}
                  onClick={isRecording ? stopVoiceRecording : startVoiceRecording}
                  disabled={isSending || (!isRecording && !activeChat)}
                >
                  {isRecording ? <Square size={16} /> : <Mic size={19} />}
                  {isRecording && <span>{recordingSeconds}s</span>}
                </button>
              </form>
              </>
            ) : (
              <div className="chat-conversation__prompt">
                Select a conversation to start messaging
              </div>
            )}
          </div>
        </div>
      </div>
      <BottomNav />
      {isGifPickerOpen && (
        <GifPicker
          onSelect={handleSendGif}
          onClose={() => setIsGifPickerOpen(false)}
        />
      )}
      {reportTarget && (
        <ReportDialog target={reportTarget} onClose={() => setReportTarget(null)} />
      )}
    </div>
  );
}