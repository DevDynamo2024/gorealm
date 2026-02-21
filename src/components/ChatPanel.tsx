import { useState, useRef, useEffect } from 'react';
import { useStore, type ChatMessage } from '../store/gameStore';

interface ChatPanelProps {
  onSend?: (content: string) => void;
}

const SYSTEM_MESSAGES: ChatMessage[] = [
  {
    id: 'sys1',
    sender: '系统',
    senderAvatar: '',
    content: '欢迎来到弈境！在这里你可以与全球棋手切磋棋艺。',
    timestamp: Date.now() - 60000,
    type: 'system',
  },
];

export default function ChatPanel({ onSend: externalSend }: ChatPanelProps = {}) {
  const { chatMessages, addChatMessage, currentUser, setShowChat } = useStore();
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const allMessages = [...SYSTEM_MESSAGES, ...chatMessages];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length]);

  const handleSend = () => {
    if (!input.trim() || !currentUser) return;

    if (externalSend) {
      // Online mode: send via WebSocket
      externalSend(input.trim());
    } else {
      // Local mode: add locally + simulate response
      addChatMessage({
        id: `msg_${Date.now()}`,
        sender: currentUser.username,
        senderAvatar: currentUser.avatarUrl,
        content: input.trim(),
        timestamp: Date.now(),
        type: 'chat',
      });

      setTimeout(() => {
        const responses = ['好棋！', '这局很精彩', '加油！', '有意思的下法', '请多指教', '切磋愉快', '再来一局吧'];
        addChatMessage({
          id: `msg_${Date.now()}_bot`, sender: '棋友', senderAvatar: '',
          content: responses[Math.floor(Math.random() * responses.length)],
          timestamp: Date.now(), type: 'chat',
        });
      }, 1000 + Math.random() * 2000);
    }
    setInput('');
  };

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  };

  return (
    <div
      className="animate-slide-in-right"
      style={{
        width: '300px',
        height: '100%',
        borderLeft: 'var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        background: 'rgba(15, 14, 23, 0.95)',
        backdropFilter: 'blur(20px)',
        animation: 'slideInRight 0.3s ease-out',
      }}
    >
      {/* Header */}
      <div style={{
        padding: '16px 18px',
        borderBottom: 'var(--border-subtle)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <h3 style={{ fontSize: '14px', fontWeight: 600 }}>
          聊天室
          <span style={{
            fontSize: '11px',
            color: 'var(--text-muted)',
            marginLeft: '8px',
          }}>
            {allMessages.filter(m => m.type === 'chat').length} 条消息
          </span>
        </h3>
        <button
          onClick={() => setShowChat(false)}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            padding: '4px',
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      {/* Messages */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      }}>
        {allMessages.map(msg => (
          <div key={msg.id} style={{
            padding: msg.type === 'system' ? '8px 12px' : '0',
            borderRadius: 'var(--radius-sm)',
            background: msg.type === 'system' ? 'rgba(78, 205, 196, 0.08)' : 'transparent',
            border: msg.type === 'system' ? '1px solid rgba(78, 205, 196, 0.15)' : 'none',
          }}>
            {msg.type === 'system' ? (
              <div style={{ fontSize: '11px', color: 'var(--accent-jade)', textAlign: 'center' }}>
                {msg.content}
              </div>
            ) : (
              <div style={{ display: 'flex', gap: '8px' }}>
                <div style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '50%',
                  background: 'var(--gradient-primary)',
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '12px',
                  fontWeight: 700,
                }}>
                  {msg.sender[0]}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '2px',
                  }}>
                    <span style={{
                      fontSize: '12px',
                      fontWeight: 600,
                      color: msg.sender === currentUser?.username
                        ? 'var(--accent-primary)'
                        : 'var(--text-secondary)',
                    }}>
                      {msg.sender}
                    </span>
                    <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                      {formatTime(msg.timestamp)}
                    </span>
                  </div>
                  <div style={{
                    fontSize: '13px',
                    color: 'var(--text-primary)',
                    lineHeight: '1.4',
                    wordBreak: 'break-word',
                  }}>
                    {msg.content}
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div style={{
        padding: '12px',
        borderTop: 'var(--border-subtle)',
        display: 'flex',
        gap: '8px',
      }}>
        <input
          className="input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          placeholder="输入消息..."
          style={{ fontSize: '13px', padding: '10px 14px' }}
        />
        <button
          className="btn btn-primary"
          onClick={handleSend}
          disabled={!input.trim()}
          style={{ padding: '10px 14px', flexShrink: 0 }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="22" y1="2" x2="11" y2="13" />
            <polygon points="22 2 15 22 11 13 2 9 22 2" />
          </svg>
        </button>
      </div>
    </div>
  );
}
