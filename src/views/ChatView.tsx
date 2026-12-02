import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Camera,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  Phone,
  Search,
  Send,
  Sprout,
  Trash2,
} from 'lucide-react';
import { ChatThread, Order, UserSession } from '../types';

interface ChatViewProps {
  session: UserSession;
  threads: ChatThread[];
  activeThreadId: string | null;
  orders: Order[];
  onSelectThread: (threadId: string) => void;
  onSendMessage: (threadId: string, text: string, imageUrl?: string) => void;
  onDeleteThread: (threadId: string) => void;
  onTrackOrder: (orderId: string) => void;
}

export const ChatView: React.FC<ChatViewProps> = ({
  session,
  threads,
  activeThreadId,
  orders,
  onSelectThread,
  onSendMessage,
  onDeleteThread,
  onTrackOrder,
}) => {
  const [draft, setDraft] = useState('');
  const [threadQuery, setThreadQuery] = useState('');
  const [mobileShowThread, setMobileShowThread] = useState<boolean>(Boolean(activeThreadId));
  const [swipingThread, setSwipingThread] = useState<{
    id: string;
    offset: number;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const swipeStartRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const skipClickRef = useRef<string | null>(null);

  const visibleThreads = useMemo(() => {
    const q = threadQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.producerName.toLowerCase().includes(q) ||
        t.buyerName.toLowerCase().includes(q) ||
        t.farmName.toLowerCase().includes(q) ||
        (t.productName || '').toLowerCase().includes(q)
    );
  }, [threads, threadQuery]);

  const selectedThread = useMemo(() => {
    return threads.find((t) => t.id === activeThreadId) || threads[0] || null;
  }, [threads, activeThreadId]);

  useEffect(() => {
    if (activeThreadId) {
      setMobileShowThread(true);
    }
  }, [activeThreadId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedThread?.id, selectedThread?.messages.length]);

  const linkedOrder = useMemo(() => {
    if (!selectedThread) return undefined;
    if (selectedThread.orderId) {
      return orders.find((o) => o.id === selectedThread.orderId);
    }
    return orders.find((o) => o.producerId === selectedThread.producerId);
  }, [selectedThread, orders]);

  const isProducer = session.role === 'producer';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedThread || !draft.trim()) return;
    onSendMessage(selectedThread.id, draft.trim());
    setDraft('');
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedThread) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      if (result) {
        onSendMessage(selectedThread.id, '📷 [Foto adjunta de cosecha / entrega]', result);
      }
    };
    reader.readAsDataURL(file);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <div>
          <h1 className="text-2xl font-headline font-bold text-on-surface">
            Mensajes Directos
          </h1>
          <p className="text-xs md:text-sm text-on-surface-variant">
            {isProducer
              ? 'Coordina entregas, pedidos y disponibilidad con tus compradores'
              : 'Conversa directamente con productores y proveedores del campo'}
          </p>
        </div>
        <span className="text-xs font-semibold text-leaf-green tabular-nums">
          {threads.length} conversaciones
        </span>
      </div>

      {threads.length === 0 ? (
        <div className="bg-surface-container-low rounded-2xl p-10 text-center flex flex-col items-center gap-3">
          <div className="w-14 h-14 rounded-full bg-light-green text-forest-green flex items-center justify-center">
            <MessageCircle className="w-7 h-7" />
          </div>
          <h2 className="text-base font-headline font-bold text-on-surface">
            Sin conversaciones activas
          </h2>
          <p className="text-sm text-on-surface-variant max-w-sm">
            Abre cualquier producto o perfil de productor para iniciar un chat directo sobre cosechas o entregas.
          </p>
        </div>
      ) : (
        <div className="flex flex-col md:grid md:grid-cols-12 gap-4 h-[calc(100vh-14.5rem)] min-h-[460px]">
          {/* Conversation List */}
          <aside
            className={`md:col-span-4 bg-pure-white rounded-2xl shadow-[0_4px_12px_rgba(27,67,50,0.06)] overflow-hidden flex-1 flex-col ${
              mobileShowThread ? 'hidden md:flex' : 'flex'
            }`}
          >
            <div className="px-4 py-3 border-b border-surface-container flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-headline font-bold text-on-surface uppercase tracking-wider">
                  Conversaciones
                </span>
                <span className="text-xs text-on-surface-variant tabular-nums">
                  {visibleThreads.length} activas
                </span>
              </div>
              <p className="text-[11px] text-on-surface-variant">
                Desliza una conversación a la derecha para eliminarla
              </p>
              {threads.length > 1 && (
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-outline absolute left-3 pointer-events-none" />
                  <input
                    type="text"
                    value={threadQuery}
                    onChange={(e) => setThreadQuery(e.target.value)}
                    placeholder="Buscar chat..."
                    className="w-full h-9 pl-8 pr-3 rounded-xl bg-surface-container-low text-xs text-on-surface placeholder:text-outline outline-none focus:ring-1 focus:ring-forest-green"
                  />
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-surface-container">
              {visibleThreads.map((thread) => {
                const isSelected = selectedThread?.id === thread.id;
                const lastMsg = thread.messages[thread.messages.length - 1];
                const counterpartName = isProducer
                  ? thread.buyerName
                  : thread.producerName;
                const counterpartSub = isProducer
                  ? thread.buyerLocation
                  : `${thread.farmName} · ${thread.producerProvince}`;

                const swipeOffset =
                  swipingThread?.id === thread.id ? swipingThread.offset : 0;

                return (
                  <div
                    key={thread.id}
                    className="relative overflow-hidden"
                  >
                    <div
                      aria-hidden="true"
                      className={`absolute inset-0 flex items-center pl-5 bg-error text-pure-white transition-opacity ${
                        swipeOffset > 0 ? 'opacity-100' : 'opacity-0'
                      }`}
                    >
                      <Trash2 className="w-5 h-5" />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (skipClickRef.current === thread.id) {
                          skipClickRef.current = null;
                          return;
                        }
                        onSelectThread(thread.id);
                        setMobileShowThread(true);
                      }}
                      aria-label={`Conversación con ${counterpartName}. Desliza a la derecha para eliminarla`}
                      className={`relative w-full touch-pan-y p-4 text-left flex items-start gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-light-green/40'
                          : 'bg-pure-white hover:bg-surface-container-low'
                      }`}
                      style={{
                        transform: `translateX(${swipeOffset}px)`,
                        transition:
                          swipeStartRef.current?.id === thread.id
                            ? 'none'
                            : 'transform 180ms ease-out',
                      }}
                      onPointerDown={(event) => {
                        if (event.button !== 0) return;
                        swipeStartRef.current = {
                          id: thread.id,
                          x: event.clientX,
                          y: event.clientY,
                        };
                        event.currentTarget.setPointerCapture(event.pointerId);
                      }}
                      onPointerMove={(event) => {
                        const start = swipeStartRef.current;
                        if (!start || start.id !== thread.id) return;
                        const deltaX = event.clientX - start.x;
                        const deltaY = event.clientY - start.y;
                        if (deltaX > 0 && deltaX > Math.abs(deltaY) * 1.25) {
                          event.preventDefault();
                          setSwipingThread({
                            id: thread.id,
                            offset: Math.min(deltaX, 88),
                          });
                        }
                      }}
                      onPointerUp={(event) => {
                        const start = swipeStartRef.current;
                        swipeStartRef.current = null;
                        if (!start || start.id !== thread.id) return;
                        const deltaX = event.clientX - start.x;
                        const deltaY = event.clientY - start.y;
                        setSwipingThread(null);
                        if (
                          deltaX >= 70 &&
                          deltaX > Math.abs(deltaY) * 1.25
                        ) {
                          skipClickRef.current = thread.id;
                          event.preventDefault();
                          window.setTimeout(() => {
                            if (skipClickRef.current === thread.id) {
                              skipClickRef.current = null;
                            }
                          }, 0);
                          if (selectedThread?.id === thread.id) {
                            setMobileShowThread(false);
                          }
                          onDeleteThread(thread.id);
                        }
                      }}
                      onPointerCancel={() => {
                        swipeStartRef.current = null;
                        setSwipingThread(null);
                      }}
                    >
                      {(isProducer ? thread.buyerAvatarUrl : thread.producerAvatarUrl) ? (
                        <img
                          src={isProducer ? thread.buyerAvatarUrl : thread.producerAvatarUrl}
                          alt={counterpartName}
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-full object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-forest-green text-pure-white font-headline font-bold text-xs flex items-center justify-center shrink-0">
                          {isProducer
                            ? thread.buyerName
                                .split(' ')
                                .map((w) => w[0])
                                .slice(0, 2)
                                .join('')
                                .toUpperCase()
                            : thread.producerInitials}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-headline font-bold text-on-surface truncate">
                            {counterpartName}
                          </p>
                          {lastMsg && (
                            <span className="text-[11px] text-on-surface-variant shrink-0 tabular-nums">
                              {lastMsg.timestamp}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-leaf-green font-medium truncate">
                          {counterpartSub}
                        </p>
                        <div className="flex items-center justify-between gap-2 mt-1">
                          <p className="text-xs text-on-surface-variant truncate">
                            {lastMsg
                              ? lastMsg.text
                              : thread.productName
                              ? `Consulta sobre ${thread.productName}`
                              : 'Toca para iniciar conversación'}
                          </p>
                          {thread.unreadCount > 0 && !isSelected && (
                            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-warm-orange text-pure-white text-[10px] font-bold flex items-center justify-center tabular-nums shrink-0">
                              {thread.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Active Chat Panel */}
          {selectedThread && (
            <section
              className={`md:col-span-8 bg-pure-white rounded-2xl shadow-[0_4px_12px_rgba(27,67,50,0.06)] overflow-hidden flex-1 flex-col ${
                mobileShowThread ? 'flex' : 'hidden md:flex'
              }`}
            >
              {/* Thread Header */}
              <div className="px-4 py-3.5 border-b border-surface-container flex items-center justify-between gap-3 bg-surface-container-low/50">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowThread(false)}
                    className="md:hidden w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-on-surface shrink-0 cursor-pointer"
                    aria-label="Ver todas las conversaciones"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>

                  {(isProducer
                    ? selectedThread.buyerAvatarUrl
                    : selectedThread.producerAvatarUrl) ? (
                    <img
                      src={
                        isProducer
                          ? selectedThread.buyerAvatarUrl
                          : selectedThread.producerAvatarUrl
                      }
                      alt={isProducer ? selectedThread.buyerName : selectedThread.producerName}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-forest-green text-pure-white font-headline font-bold text-xs flex items-center justify-center shrink-0">
                      {isProducer
                        ? selectedThread.buyerName
                            .split(' ')
                            .map((w) => w[0])
                            .slice(0, 2)
                            .join('')
                            .toUpperCase()
                        : selectedThread.producerInitials}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="text-sm md:text-base font-headline font-bold text-on-surface truncate">
                        {isProducer
                          ? selectedThread.buyerName
                          : selectedThread.producerName}
                      </h2>
                      <BadgeCheck className="w-4 h-4 text-leaf-green shrink-0" />
                    </div>
                    <p className="text-xs text-on-surface-variant flex items-center gap-1 truncate">
                      <MapPin className="w-3 h-3 text-leaf-green shrink-0" />
                      <span className="truncate">
                        {isProducer
                          ? selectedThread.buyerLocation
                          : `${selectedThread.farmName} · ${selectedThread.producerProvince}`}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {linkedOrder && !isProducer && (
                    <button
                      type="button"
                      onClick={() => onTrackOrder(linkedOrder.id)}
                      className="px-3 py-2 rounded-xl bg-light-green text-forest-green hover:bg-secondary-container text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Ver ruta</span>
                    </button>
                  )}
                  <a
                    href={`tel:${selectedThread.producerPhone}`}
                    className="w-9 h-9 rounded-full bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-forest-green transition-colors"
                    aria-label="Llamar por teléfono"
                  >
                    <Phone className="w-4 h-4" />
                  </a>
                </div>
              </div>

              {/* Context Bar (Product or Order) */}
              {(selectedThread.productName || linkedOrder) && (
                <div className="px-4 py-2 bg-light-green/35 border-b border-leaf-green/15 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0 text-forest-green font-medium">
                    {linkedOrder ? (
                      <Package className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Sprout className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="truncate">
                      {linkedOrder
                        ? `Pedido #${linkedOrder.id} · ${linkedOrder.estimatedDelivery}`
                        : `Producto: ${selectedThread.productName}`}
                    </span>
                  </div>
                  {linkedOrder && !isProducer && (
                    <button
                      type="button"
                      onClick={() => onTrackOrder(linkedOrder.id)}
                      className="text-forest-green font-bold hover:underline shrink-0 cursor-pointer"
                    >
                      Seguir envío
                    </button>
                  )}
                </div>
              )}

              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 bg-surface-container-lowest">
                {selectedThread.messages.length === 0 ? (
                  <div className="my-auto text-center py-8 px-4 flex flex-col items-center gap-2">
                    <Sprout className="w-8 h-8 text-leaf-green" />
                    <p className="text-sm font-headline font-bold text-on-surface">
                      Inicia la conversación con{' '}
                      {isProducer
                        ? selectedThread.buyerName
                        : selectedThread.producerName}
                    </p>
                    <p className="text-xs text-on-surface-variant max-w-xs">
                      Envía mensajes o fotos de referencia sobre la cosecha, flete o entrega.
                    </p>
                  </div>
                ) : (
                  selectedThread.messages.map((msg) => {
                    const isMine = msg.senderRole === session.role;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col max-w-[85%] sm:max-w-[75%] ${
                          isMine ? 'self-end items-end' : 'self-start items-start'
                        }`}
                      >
                        <div
                          className={`p-3 rounded-2xl text-sm leading-relaxed shadow-xs flex flex-col gap-2 ${
                            isMine
                              ? 'bg-forest-green text-pure-white rounded-br-sm'
                              : 'bg-surface-container text-on-surface rounded-bl-sm'
                          }`}
                        >
                          {msg.imageUrl && (
                            <img
                              src={msg.imageUrl}
                              alt="Adjunto"
                              className="rounded-lg max-h-56 w-auto object-cover shadow-sm"
                            />
                          )}
                          {msg.text && <span>{msg.text}</span>}
                        </div>
                        <span className="text-[11px] text-on-surface-variant mt-1 px-1 tabular-nums">
                          {msg.senderName.split(' ')[0]} · {msg.timestamp}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Message Composer */}
              <form
                onSubmit={handleSubmit}
                className="p-3 border-t border-surface-container bg-pure-white flex items-center gap-2"
              >
                <input
                  type="file"
                  accept="image/*"
                  ref={fileInputRef}
                  onChange={handleImageChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-11 h-11 rounded-xl bg-surface-container-low hover:bg-surface-container text-forest-green flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  aria-label="Subir foto al chat"
                >
                  <Camera className="w-5 h-5" />
                </button>
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={
                    isProducer
                      ? `Responder a ${selectedThread.buyerName}...`
                      : `Escribe un mensaje a ${selectedThread.producerName}...`
                  }
                  className="flex-1 h-11 px-4 rounded-xl bg-surface-container-low text-sm text-on-surface border border-outline-variant/30 focus:border-forest-green focus:bg-pure-white outline-none"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  className="h-11 px-4 rounded-xl bg-forest-green hover:bg-primary disabled:opacity-40 text-pure-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Enviar</span>
                </button>
              </form>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
