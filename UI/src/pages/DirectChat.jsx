import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import './DirectChat.css';
import { Smile, ArrowLeft, Search, Check, CheckCheck, Film } from 'lucide-react';
import io from 'socket.io-client';
import Sidebar from '../components/Sidebar';
import Avatar from '../components/Avatar';
import BottomNav from '../components/BottomNav';
import StoryTray from '../components/StoryTray';
import API, { SOCKET_URL } from '../api/axios';
import GifPicker from '../components/GifPicker';
import { getViewedStoryIds, STORY_VIEWED_EVENT } from '../utils/storyViews';

const socket = io(SOCKET_URL, {
  autoConnect: false,
  transports: ['websocket', 'polling'],
});

const quickEmojis = ['🙂', '❤️', '😂', '👏', '✨', '🙏', '🔥', '😍'];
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
  const [historyRetry, setHistoryRetry] = useState(0);
  const [chatStories, setChatStories] = useState([]);
  const [viewedStoryIds, setViewedStoryIds] = useState(() => getViewedStoryIds(currentUserId));
  const [storyClock, setStoryClock] = useState(Date.now());

  const chatBottomRef = useRef(null);
  const inputRef = useRef(null);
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

    socket.auth = { token: localStorage.getItem('token') };
    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.connect();

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.disconnect();
    };
  }, []);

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

    socket.on('receive_message', handleReceive);
    socket.on('user_typing', handleUserTyping);
    socket.on('user_stop_typing', handleUserStopTyping);
    socket.on('messages_read', handleMessagesRead);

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
    if (!text || !activeRoomId || !activeChat || isSending) return;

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
    if (!activeRoomId || !activeChat || isSending) return;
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
                <span className={`chat-connection chat-connection--${connectionStatus}`}>
                  <span className="chat-connection__dot" />
                  {connectionStatus === 'connected' ? 'Live' : 'Reconnecting'}
                </span>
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
                    const isMe = m.senderId === currentUser._id;
                    const timeFormatted = m.createdAt
                      ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : '';

                    return (
                      <div
                        key={m._id}
                        className={`chat-message ${isMe ? 'chat-message--outgoing' : 'chat-message--incoming'}`}
                      >
                        <div className={`chat-message__bubble ${m.messageType === 'gif' ? 'chat-message__bubble--gif' : ''}`}>
                          {m.messageType === 'gif'
                            ? <img src={m.gifUrl} alt="GIF message" loading="lazy" />
                            : renderMessageText(m.text || '')}
                        </div>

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
                <div className="chat-composer__emoji-wrap">
                  <button
                    type="button"
                    className="chat-composer__emoji-toggle"
                    aria-label="Choose a GIF"
                    onClick={() => setIsGifPickerOpen(true)}
                    disabled={isSending}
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
                  disabled={isSending}
                />
                <button
                  type="submit"
                  className="chat-composer__send"
                  disabled={!input.trim() || isSending}
                >
                  {isSending ? 'Sending…' : 'Send'}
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
    </div>
  );
}