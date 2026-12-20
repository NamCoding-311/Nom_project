'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useStore, formatVnd } from '@/context/StoreContext';
import { buildZaloUrl } from '@/components/PaymentQrCard';
import type { Product } from '@/lib/types';
import {
  Bot,
  X,
  Send,
  Sparkles,
  MessageCircle,
  Plus,
  Leaf,
} from 'lucide-react';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  products?: Product[];
}

const QUICK_PROMPTS = [
  'Món cốm nào bán chạy nhất?',
  'Bánh cốm ít ngọt giá bao nhiêu?',
  'Cốm tươi bảo quản được bao lâu?',
  'Cách thanh toán bằng mã QR?',
];

function renderFormattedText(text: string) {
  const lines = text.split('\n');
  return lines.map((line, lIdx) => {
    if (!line.trim()) return <div key={lIdx} className="h-1.5" />;
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <p key={lIdx} className="leading-relaxed">
        {parts.map((part, pIdx) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return (
              <strong key={pIdx} className="font-bold">
                {part.slice(2, -2)}
              </strong>
            );
          }
          return <React.Fragment key={pIdx}>{part}</React.Fragment>;
        })}
      </p>
    );
  });
}

export function FloatingSupportWidget() {
  const { settings, addToCart } = useStore();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [interactionId, setInteractionId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text:
        'Dạ xin chào! Em là **Trợ lý AI của Tiệm Cốm Nốm (Cốm Mễ Trì gia truyền 20 năm)**.\nEm chuyên tư vấn các món cốm tươi, bánh cốm ít ngọt, chả cốm, set quà biếu và hướng dẫn thanh toán **VietQR** ạ!',
    },
  ]);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, loading]);

  const sendQuestion = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          previous_interaction_id: interactionId,
        }),
      });
      const data = await res.json();
      if (data.interaction_id) {
        setInteractionId(data.interaction_id);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          sender: 'bot',
          text:
            data.reply ||
            `Dạ mời anh/chị ghé chọn **Cốm Non Mễ Trì Gói Lá Sen** hoặc nhắn Zalo **${settings.zalo_phone}** để bếp hỗ trợ nhanh nhất ạ!`,
          products: Array.isArray(data.suggestedProducts) ? data.suggestedProducts : undefined,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'bot',
          text: `Hiện kết nối đang gián đoạn nhẹ, anh/chị nhắn trực tiếp qua **Zalo ${settings.zalo_phone}** để chủ lò cốm Mễ Trì tư vấn ngay nhé!`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const zaloHref = buildZaloUrl(settings.zalo_phone);

  return (
    <>
      {/* Floating Action Buttons (Bottom Left/Right without colliding with Toasts) */}
      <div className="fixed bottom-5 left-5 sm:left-auto sm:right-5 z-40 flex flex-col items-start sm:items-end gap-3">
        {/* Chat Window */}
        {open && (
          <div className="w-[calc(100vw-2.5rem)] sm:w-[385px] h-[520px] max-h-[78vh] rounded-3xl bg-[#FAF8F2] border border-[#DCE6D7] shadow-2xl flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-4 py-3.5 bg-gradient-to-r from-[#18281C] to-[#2E6F40] text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-[#ECFCCB] text-[#2E6F40] flex items-center justify-center shrink-0">
                  <Bot className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate leading-tight">
                    {settings.assistant_name}
                  </p>
                  <p className="text-[11px] text-[#ECFCCB] flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#84CC16] inline-block" />
                    <span>Chỉ tư vấn đặc sản Cốm Mễ Trì Nốm</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <a
                  href={zaloHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Chat trực tiếp với chủ tiệm trên Zalo"
                  className="px-2.5 py-1 rounded-full bg-[#0068FF] hover:bg-[#0054CC] text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
                >
                  <MessageCircle className="w-3 h-3" />
                  <span>Zalo</span>
                </a>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Đóng cửa sổ trợ lý AI"
                  className="p-1.5 rounded-full hover:bg-white/15 text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3.5">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${
                    m.sender === 'user' ? 'items-end' : 'items-start'
                  } gap-2`}
                >
                  <div
                    className={`max-w-[88%] px-3.5 py-2.5 rounded-2xl text-xs sm:text-[13px] shadow-2xs space-y-1 ${
                      m.sender === 'user'
                        ? 'bg-[#2E6F40] text-white rounded-br-sm'
                        : 'bg-white border border-[#DCE6D7] text-[#18281C] rounded-bl-sm'
                    }`}
                  >
                    {renderFormattedText(m.text)}
                  </div>

                  {/* Suggested Product Mini-Cards inside AI reply */}
                  {m.sender === 'bot' && m.products && m.products.length > 0 && (
                    <div className="w-full max-w-[92%] space-y-1.5">
                      {m.products.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-2.5 p-2 rounded-2xl bg-white border border-[#DCE6D7] shadow-2xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={p.image_url}
                              alt={p.name}
                              className="w-11 h-11 rounded-xl object-cover shrink-0 bg-[#F1F5EE]"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#18281C] truncate">
                                {p.name}
                              </p>
                              <p className="text-[11px] font-semibold text-[#2E6F40]">
                                {formatVnd(p.price)}{' '}
                                <span className="text-[#526657] font-normal">/ {p.unit}</span>
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => addToCart(p, 1)}
                            className="px-2.5 py-1.5 rounded-full bg-[#ECFCCB] hover:bg-[#2E6F40] text-[#2E6F40] hover:text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Thêm</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {loading && (
                <div className="flex items-center gap-2 text-xs text-[#526657] px-3 py-2 rounded-2xl bg-white border border-[#DCE6D7] w-fit">
                  <Leaf className="w-3.5 h-3.5 text-[#65A30D] animate-spin" />
                  <span>Bé Cốm đang chọn món ngon cho bạn...</span>
                </div>
              )}
            </div>

            {/* Quick Prompt Chips */}
            <div className="px-3 py-2 bg-[#F1F5EE] border-t border-[#DCE6D7] flex gap-1.5 overflow-x-auto">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => sendQuestion(qp)}
                  className="px-2.5 py-1 rounded-full bg-white hover:bg-[#ECFCCB] border border-[#DCE6D7] text-[11px] font-medium text-[#18281C] whitespace-nowrap cursor-pointer transition-colors"
                >
                  {qp}
                </button>
              ))}
            </div>

            {/* Input Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendQuestion(input);
              }}
              className="p-3 bg-white border-t border-[#DCE6D7] flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Hỏi về cốm Mễ Trì, bánh cốm, quà biếu..."
                className="flex-1 px-3.5 py-2.5 rounded-full bg-[#FAF8F2] border border-[#DCE6D7] text-xs focus:outline-none focus:border-[#2E6F40]"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Gửi câu hỏi"
                className="w-9 h-9 rounded-full bg-[#2E6F40] hover:bg-[#235631] disabled:opacity-50 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}

        {/* Dual Floating Buttons: Zalo Direct + AI Cốm Assistant */}
        <div className="flex items-center gap-2.5">
          <a
            href={zaloHref}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-3 rounded-full bg-[#0068FF] hover:bg-[#0054CC] text-white text-xs sm:text-sm font-bold shadow-lg flex items-center gap-2 transition-transform hover:scale-105"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Chat Zalo</span>
          </a>

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="px-4 py-3 rounded-full bg-gradient-to-r from-[#18281C] to-[#2E6F40] hover:from-[#235631] hover:to-[#2E6F40] text-[#ECFCCB] text-xs sm:text-sm font-bold shadow-lg flex items-center gap-2 cursor-pointer transition-transform hover:scale-105 border border-[#84CC16]/40"
          >
            <Sparkles className="w-4 h-4 text-[#84CC16]" />
            <span>{open ? 'Thu gọn AI' : 'Trợ lý AI Cốm Nốm'}</span>
          </button>
        </div>
      </div>
    </>
  );
}
