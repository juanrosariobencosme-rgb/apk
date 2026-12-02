/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppShell } from './components/AppShell';
import { InvoiceModal } from './components/InvoiceModal';
import { ProducerProfileModal } from './components/ProducerProfileModal';
import { ToastContainer } from './components/ToastContainer';
import {
  AppView,
  CartItem,
  ChatMessage,
  ChatThread,
  Claim,
  Order,
  OrderItem,
  OrderStatus,
  OrderTracking,
  Producer,
  ProducerTransferAccount,
  Product,
  ProductCategory,
  ProductReview,
  ToastNotification,
  UserSession,
} from './types';
import {
  apiFetch as fetch,
  apiUrl,
  isDemoDataEnabled,
  isAndroidDemoBuild,
  shouldUseLocalDemoBehavior,
  setApiAccessToken,
  wsUrl,
} from './utils/api';
import { LoginView, RegisterView } from './views/AuthView';
import { BuyerHomeView } from './views/BuyerHomeView';
import { CartView } from './views/CartView';
import { ChatView } from './views/ChatView';
import { CheckoutView } from './views/CheckoutView';
import { ExploreCatalogView } from './views/ExploreCatalogView';
import {
  BuyerOrdersView,
  FavoritesView,
  ProfileView,
} from './views/FavoritesAndOrdersView';
import { OrderSuccessView } from './views/OrderSuccessView';
import { OrderTrackingView } from './views/OrderTrackingView';
import { ProducerAnalyticsView } from './views/ProducerAnalyticsView';
import { ProducerDashboardView } from './views/ProducerDashboardView';
import { ProducerInventoryView } from './views/ProducerInventoryView';
import { ProducerOrdersView } from './views/ProducerOrdersView';
import { ProducerPublishView } from './views/ProducerPublishView';
import { ProductDetailView } from './views/ProductDetailView';
import { ClaimsView } from './views/ClaimsView';
import { isProductAvailableForPurchase, MINIMUM_ORDERABLE_STOCK } from './utils/productAvailability';
import { toPublicDrivers } from './utils/drivers';
import {
  DEMO_CLAIMS,
  DEMO_DRIVERS,
  DEMO_FIXTURE_VERSION,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_PRODUCER_EMAIL,
  DEMO_THREADS,
} from './data/demoFixtures';

const STORAGE_KEY = 'mano_a_mano_state_v1';
const DEMO_PRODUCT_ID = /^(marisco|fruta|vegetal|tuber|grano|lacteo|huevos)-/i;
const DEMO_ORDER_ID = /^DEMO-MM-/i;
const SAMPLE_PRODUCT_ID = /^sample-/i;
const SAMPLE_ORDER_ID = /^SAMPLE-MM-/i;

function isDemoProductId(id: string): boolean {
  return DEMO_PRODUCT_ID.test(id);
}

function unreadCountForRole(thread: ChatThread, role: UserSession['role']): number {
  const unreadCount =
    role === 'producer' ? thread.unreadForProducer : thread.unreadForBuyer;
  return typeof unreadCount === 'number'
    ? unreadCount
    : thread.unreadCount || 0;
}

function buildProducerDirectory(products: Product[], session: UserSession): Producer[] {
  const producers = new Map<string, Producer>();
  const sessionProducerId = `producer:${session.email.trim().toLowerCase()}`;
  for (const product of products) {
    if (producers.has(product.producerId)) continue;
    const initials = product.producerName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase();
    producers.set(product.producerId, {
      id: product.producerId,
      name: product.producerName,
      farmName: product.farmName,
      location: product.location,
      province: product.province,
      distanceKm: 0,
      rating: product.reviewCount > 0 ? product.rating : 0,
      reviewCount: product.reviewCount,
      verified: false,
      bio: '',
      specialty: '',
      phone: product.producerId === sessionProducerId
        ? session.phone
        : product.producerPhone || '',
      hasFreight: product.producerId === sessionProducerId
        ? Boolean(session.hasFreight || session.usesThirdPartyFreight)
        : product.producerHasFreight,
      freightNote: product.producerId === sessionProducerId
        ? session.freightNote
        : product.producerFreightNote,
      avatarUrl: product.producerId === sessionProducerId
        ? session.avatarUrl
        : product.producerAvatarUrl,
      drivers: product.producerId === sessionProducerId
        ? toPublicDrivers(session.drivers)
        : product.producerDrivers,
      initials,
    });
  }
  return [...producers.values()];
}

function mergeOrders(existing: Order[], incoming: Order[]): Order[] {
  const ordersById = new Map(existing.map((order) => [order.id, order]));
  for (const order of incoming) {
    ordersById.set(order.id, { ...ordersById.get(order.id), ...order });
  }
  return [...ordersById.values()];
}

interface PersistedState {
  products: Product[];
  orders: Order[];
  cart: CartItem[];
  favorites: string[];
  session: UserSession;
  threads: ChatThread[];
  claims: Claim[];
  hiddenChatIdsByUser: Record<string, string[]>;
  hiddenOrderIdsByUser: Record<string, string[]>;
  demoFixtureVersion?: number;
}

const DEFAULT_SESSION: UserSession = {
  isAuthenticated: false,
  role: 'buyer',
  name: '',
  email: '',
  phone: '',
  location: '',
};

const DEFAULT_CART: CartItem[] = [];

const DEFAULT_FAVORITES: string[] = [];
const DEFAULT_THREADS: ChatThread[] = [];
const DEFAULT_CLAIMS: Claim[] = [];

function sanitizeSession(rawSession: UserSession): UserSession {
  if (rawSession.role === 'buyer') {
    return {
      isAuthenticated: rawSession.isAuthenticated,
      role: 'buyer',
      name: rawSession.name,
      email: rawSession.email,
      phone: rawSession.phone,
      location: rawSession.location,
      firebaseUid: rawSession.firebaseUid,
      avatarUrl: rawSession.avatarUrl,
    };
  }
  return {
    ...rawSession,
    hasFreight: rawSession.hasFreight ?? false,
    freightNote: rawSession.freightNote,
  };
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (
        Array.isArray(parsed.products) &&
        Array.isArray(parsed.orders) &&
        Array.isArray(parsed.cart) &&
        Array.isArray(parsed.favorites) &&
        parsed.session
      ) {
        const seafoodSubcategories = new Set([
          'Pescados',
          'Camarones',
          'Langostas',
          'Cangrejos',
          'Calamares',
          'Moluscos',
        ]);
        let products = parsed.products
          .filter((product) =>
            !isDemoProductId(product.id) &&
            (isDemoDataEnabled || !SAMPLE_PRODUCT_ID.test(product.id))
          )
          .map((product) => ({
            ...product,
            category: seafoodSubcategories.has(product.category)
              ? 'Mariscos'
              : product.category,
          }));
        let orders = parsed.orders.filter(
          (order) =>
            !DEMO_ORDER_ID.test(order.id) &&
            (isDemoDataEnabled || !SAMPLE_ORDER_ID.test(order.id)) &&
            order.items.every((item) =>
              !isDemoProductId(item.productId) &&
              (isDemoDataEnabled || !SAMPLE_PRODUCT_ID.test(item.productId))
            )
        );
        let threads = Array.isArray(parsed.threads) ? parsed.threads : DEFAULT_THREADS;
        let claims = Array.isArray(parsed.claims) ? parsed.claims : DEFAULT_CLAIMS;
        if (isDemoDataEnabled && parsed.demoFixtureVersion !== DEMO_FIXTURE_VERSION) {
          const mergeById = <T extends { id: string }>(current: T[], fixtures: T[]) => {
            const existingIds = new Set(current.map((item) => item.id));
            return [
              ...fixtures.filter((item) => !existingIds.has(item.id)),
              ...current,
            ];
          };
          products = mergeById(products, DEMO_PRODUCTS);
          orders = mergeById(orders, DEMO_ORDERS);
          threads = mergeById(threads, DEMO_THREADS);
          claims = mergeById(claims, DEMO_CLAIMS);
        }
        const productIds = new Set(products.map((product) => product.id));
        const restoredSession = sanitizeSession({
          ...DEFAULT_SESSION,
          ...parsed.session,
        });
        if (
          isDemoDataEnabled &&
          restoredSession.role === 'producer' &&
          restoredSession.email.toLowerCase() === DEMO_PRODUCER_EMAIL
        ) {
          const demoDriverCedulas = new Map(
            DEMO_DRIVERS.map((driver) => [driver.id, driver.cedula])
          );
          restoredSession.drivers = (restoredSession.drivers || []).map((driver) => ({
            ...driver,
            cedula: driver.cedula || demoDriverCedulas.get(driver.id),
          }));
        }
        const localDemoAuthenticationEnabled =
          import.meta.env.DEV ||
          isAndroidDemoBuild ||
          import.meta.env.VITE_ENABLE_TEMPORARY_ACCOUNTS === 'true';

        return {
          products,
          orders,
          cart: parsed.cart.filter((item) => productIds.has(item.productId)),
          favorites: parsed.favorites.filter((id) => productIds.has(id)),
          session: restoredSession.backendToken || localDemoAuthenticationEnabled
            ? restoredSession
            : { ...restoredSession, isAuthenticated: false },
          threads,
          claims,
          hiddenChatIdsByUser:
            parsed.hiddenChatIdsByUser &&
            typeof parsed.hiddenChatIdsByUser === 'object'
              ? parsed.hiddenChatIdsByUser
              : {},
          hiddenOrderIdsByUser:
            parsed.hiddenOrderIdsByUser &&
            typeof parsed.hiddenOrderIdsByUser === 'object'
              ? parsed.hiddenOrderIdsByUser
              : {},
          demoFixtureVersion: isDemoDataEnabled
            ? DEMO_FIXTURE_VERSION
            : undefined,
        };
      }
    }
  } catch {
    // Fallback
  }
  return {
    products: isDemoDataEnabled ? DEMO_PRODUCTS : [],
    orders: isDemoDataEnabled ? DEMO_ORDERS : [],
    cart: DEFAULT_CART,
    favorites: DEFAULT_FAVORITES,
    session: DEFAULT_SESSION,
    threads: isDemoDataEnabled ? DEMO_THREADS : DEFAULT_THREADS,
    claims: isDemoDataEnabled ? DEMO_CLAIMS : DEFAULT_CLAIMS,
    hiddenChatIdsByUser: {},
    hiddenOrderIdsByUser: {},
    demoFixtureVersion: isDemoDataEnabled
      ? DEMO_FIXTURE_VERSION
      : undefined,
  };
}

export default function App() {
  const [initial] = useState<PersistedState>(() => loadInitialState());
  const [products, setProducts] = useState<Product[]>(initial.products);
  const [orders, setOrders] = useState<Order[]>(initial.orders);
  const [cart, setCart] = useState<CartItem[]>(initial.cart);
  const [favorites, setFavorites] = useState<string[]>(initial.favorites);
  const [session, setSession] = useState<UserSession>(initial.session);
  const [hiddenChatIdsByUser, setHiddenChatIdsByUser] = useState<
    Record<string, string[]>
  >(initial.hiddenChatIdsByUser);
  const [hiddenOrderIdsByUser, setHiddenOrderIdsByUser] = useState<
    Record<string, string[]>
  >(initial.hiddenOrderIdsByUser);

  const [threads, setThreads] = useState<ChatThread[]>(initial.threads);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [trackingOrderId, setTrackingOrderId] = useState<string>('');

  const [claims, setClaims] = useState<Claim[]>(initial.claims);

  const [currentView, setCurrentView] = useState<AppView>(() => {
    if (!initial.session.isAuthenticated) return 'login';
    const params = new URLSearchParams(window.location.search);
    const paramView = params.get('view') as AppView | null;
    if (params.get('product') && initial.products.some((p) => p.id === params.get('product'))) {
      return 'product-detail';
    }
    if (paramView && ['explore', 'buyer-orders', 'chat', 'cart', 'profile', 'claims'].includes(paramView)) {
      return paramView;
    }
    return initial.session.role === 'producer' ? 'producer-dashboard' : 'home';
  });
  const [viewHistory, setViewHistory] = useState<AppView[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('product') || '';
  });
  const [exploreCategory, setExploreCategory] = useState<ProductCategory | 'Todos'>('Todos');
  const [exploreSearch, setExploreSearch] = useState<string>('');
  const [lastOrder, setLastOrder] = useState<Order | null>(null);
  const [lastOrderCount, setLastOrderCount] = useState(0);
  const [lastOrderTotal, setLastOrderTotal] = useState(0);
  const [activeProducerModal, setActiveProducerModal] = useState<Producer | null>(null);
  const [invoiceModalOrder, setInvoiceModalOrder] = useState<Order | null>(null);
  const [toasts, setToasts] = useState<ToastNotification[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const activeThreadIdRef = useRef<string | null>(null);
  const currentViewRef = useRef<AppView>('home');
  activeThreadIdRef.current = activeThreadId;
  currentViewRef.current = currentView;
  const chatIdentityKey = `${session.role}:${(session.email || session.name).toLowerCase()}`;
  const hiddenChatIds = hiddenChatIdsByUser[chatIdentityKey] || [];
  const visibleThreads = threads
    .filter((thread) => !hiddenChatIds.includes(thread.id))
    .map((thread) => ({
      ...thread,
      unreadCount: unreadCountForRole(thread, session.role),
    }));
  const hiddenOrderIds = hiddenOrderIdsByUser[chatIdentityKey] || [];
  const buyerVisibleOrders = orders.filter((order) => !hiddenOrderIds.includes(order.id));
  const sessionProducerId =
    session.role === 'producer'
      ? `producer:${session.email.trim().toLowerCase()}`
      : '';
  const producerOrders = orders.filter(
    (order) =>
      (order.producerId || order.tracking?.producerId) === sessionProducerId
  );
  const pendingProducerClaimsCount = claims.filter(
    (claim) =>
      claim.producerId === sessionProducerId && claim.status !== 'resuelto'
  ).length;

  useEffect(() => {
    try {
      const payload: PersistedState = {
        products,
        orders,
        cart,
        favorites,
        session,
        threads,
        claims,
        hiddenChatIdsByUser,
        hiddenOrderIdsByUser,
        demoFixtureVersion: isDemoDataEnabled
          ? DEMO_FIXTURE_VERSION
          : undefined,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    products,
    orders,
    cart,
    favorites,
    session,
    threads,
    claims,
    hiddenChatIdsByUser,
    hiddenOrderIdsByUser,
  ]);

  useEffect(() => {
    setApiAccessToken(session.backendToken);
  }, [session.backendToken]);

  const applyServerStock = useCallback(
    (
      stockByProductId?: Record<
        string,
        { stock: number; maxStock: number; paused?: boolean; price?: number }
      >,
      customProducts?: Product[],
      reviewsByProductId?: Record<string, ProductReview[]>
    ) => {
      if (
        !stockByProductId &&
        !Array.isArray(customProducts) &&
        !reviewsByProductId
      ) {
        return;
      }

      setProducts((prev) => {
        const nextList = [...prev];
        const remoteProductsById = new Map(
          (customProducts || []).map((product) => [product.id, product])
        );
        if (Array.isArray(customProducts)) {
          for (const cp of customProducts) {
            if (!nextList.some((p) => p.id === cp.id)) {
              nextList.unshift(cp);
            }
          }
        }
        return nextList.map((p) => {
          const entry = stockByProductId?.[p.id];
          const publicProduct = remoteProductsById.get(p.id);
          const extraReviews = reviewsByProductId?.[p.id];
          let mergedReviews = p.reviews;
          let nextRating = p.rating;
          let nextReviewCount = p.reviewCount;

          if (Array.isArray(extraReviews) && extraReviews.length > 0) {
            const existingIds = new Set(p.reviews.map((r) => r.id));
            const newOnes = extraReviews.filter((r) => !existingIds.has(r.id));
            if (newOnes.length > 0) {
              mergedReviews = [...newOnes, ...p.reviews];
              nextReviewCount = p.reviewCount + newOnes.length;
              const sumAll =
                p.rating * p.reviewCount +
                newOnes.reduce((acc, r) => acc + r.rating, 0);
              nextRating = Number((sumAll / Math.max(1, nextReviewCount)).toFixed(1));
            }
          }

          return {
            ...p,
            producerPhone: publicProduct?.producerPhone ?? p.producerPhone,
            producerName: publicProduct?.producerName ?? p.producerName,
            farmName: publicProduct?.farmName ?? p.farmName,
            producerAvatarUrl: publicProduct?.producerAvatarUrl ?? p.producerAvatarUrl,
            producerDrivers: publicProduct?.producerDrivers ?? p.producerDrivers,
            producerHasFreight: publicProduct?.producerHasFreight ?? p.producerHasFreight,
            producerHasOwnFreight:
              publicProduct?.producerHasOwnFreight ?? p.producerHasOwnFreight,
            producerFreightNote: publicProduct?.producerFreightNote ?? p.producerFreightNote,
            stock: entry ? Math.max(0, entry.stock) : p.stock,
            maxStock: entry
              ? Math.max(p.maxStock, entry.maxStock || entry.stock)
              : p.maxStock,
            paused: entry ? entry.paused ?? p.paused : p.paused,
            price: entry?.price ?? p.price,
            reviews: mergedReviews,
            rating: nextRating,
            reviewCount: nextReviewCount,
          };
        });
      });

      if (stockByProductId) {
        setCart((prevCart) =>
          prevCart
            .map((item) => {
              const entry = stockByProductId[item.productId];
              if (!entry) return item;
              if (entry.paused || entry.stock <= MINIMUM_ORDERABLE_STOCK) return null;
              return {
                ...item,
                quantity: Math.min(item.quantity, entry.stock),
              };
            })
            .filter((it): it is CartItem => it !== null)
        );
      }
    },
    []
  );

  // Sync the latest stock from the server on mount and every 30 seconds.
  useEffect(() => {
    if (shouldUseLocalDemoBehavior(session.backendToken)) return;

    const syncStock = () => {
      fetch(apiUrl('/api/products'))
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            data: {
              stockByProductId?: Record<
                string,
                { stock: number; maxStock: number; paused?: boolean; price?: number }
              >;
              customProducts?: Product[];
              reviewsByProductId?: Record<string, ProductReview[]>;
              orders?: Order[];
              order?: Order;
            } | null
          ) => {
            if (data) {
              applyServerStock(
                data.stockByProductId,
                data.customProducts,
                data.reviewsByProductId
              );
            }
          }
        )
        .catch(() => {
          // Ignore transient network errors
        });
    };

    syncStock();
    const timer = window.setInterval(syncStock, 30000);
    return () => window.clearInterval(timer);
  }, [applyServerStock, session.backendToken]);

  // Real-time WebSocket connection for multi-user chat, stock & live tracking
  useEffect(() => {
    if (isAndroidDemoBuild || !session.backendToken) return;

    let closed = false;
    let reconnectTimer: number | undefined;

    const connect = () => {
      if (closed) return;
      const socket = new WebSocket(wsUrl());
      wsRef.current = socket;

      socket.onopen = () => {
        socket.send(JSON.stringify({ type: 'auth', token: session.backendToken }));
      };

      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(String(event.data)) as {
            type?: string;
            error?: string;
            threads?: ChatThread[];
            claims?: Claim[];
            claim?: Claim;
            thread?: ChatThread;
            threadId?: string;
            message?: ChatMessage;
            unreadForBuyer?: number;
            unreadForProducer?: number;
            readerRole?: UserSession['role'];
            trackingByOrderId?: Record<string, OrderTracking>;
            orderStatusById?: Record<string, OrderStatus>;
            orders?: Order[];
            order?: Order;
            orderId?: string;
            tracking?: OrderTracking;
            status?: OrderStatus;
            stockByProductId?: Record<
              string,
              { stock: number; maxStock: number; paused?: boolean; price?: number }
            >;
            customProducts?: Product[];
            reviewsByProductId?: Record<string, ProductReview[]>;
            productId?: string;
            deletedProductId?: string;
            review?: ProductReview;
          };

          if (payload.type === 'auth:ok') {
            if (session.role === 'producer') {
              socket.send(
                JSON.stringify({
                  type: 'orders:subscribe',
                  producerId: `producer:${session.email.trim().toLowerCase()}`,
                })
              );
            }
          } else if (payload.type === 'auth:error') {
            console.error(payload.error || 'WebSocket authentication failed.');
            setApiAccessToken(undefined);
            setSession((current) => ({
              ...current,
              isAuthenticated: false,
              backendToken: undefined,
            }));
            setCurrentView('login');
            setViewHistory([]);
            socket.close();
          } else if (payload.type === 'sync:init') {
            if (Array.isArray(payload.threads)) {
              setThreads(
                payload.threads.map((thread) => ({
                  ...thread,
                  unreadCount: unreadCountForRole(thread, session.role),
                }))
              );
            }
            if (Array.isArray(payload.claims)) {
              setClaims(payload.claims);
            }
            if (Array.isArray(payload.orders)) {
              setOrders((prev) => mergeOrders(prev, payload.orders!));
            }
            if (payload.trackingByOrderId || payload.orderStatusById) {
              setOrders((prev) =>
                prev.map((o) => ({
                  ...o,
                  status: payload.orderStatusById?.[o.id] || o.status,
                  tracking: payload.trackingByOrderId?.[o.id] || o.tracking,
                }))
              );
            }
            if (
              payload.stockByProductId ||
              payload.customProducts ||
              payload.reviewsByProductId
            ) {
              applyServerStock(
                payload.stockByProductId,
                payload.customProducts,
                payload.reviewsByProductId
              );
            }
          } else if (payload.type === 'products:stock_sync') {
            applyServerStock(payload.stockByProductId, payload.customProducts);
          } else if (payload.type === 'orders:sync' && Array.isArray(payload.orders)) {
            setOrders((prev) => mergeOrders(prev, payload.orders!));
          } else if (
            (payload.type === 'orders:new' || payload.type === 'orders:updated') &&
            payload.order &&
            (
              payload.order.producerId === sessionProducerId ||
              payload.order.buyerEmail?.toLowerCase() === session.email.toLowerCase()
            )
          ) {
            setOrders((prev) => mergeOrders(prev, [payload.order!]));
          } else if (payload.type === 'products:deleted' && payload.deletedProductId) {
            setProducts((current) =>
              current.filter((product) => product.id !== payload.deletedProductId)
            );
            setCart((current) =>
              current.filter((item) => item.productId !== payload.deletedProductId)
            );
            setFavorites((current) =>
              current.filter((id) => id !== payload.deletedProductId)
            );
          } else if (
            payload.type === 'products:review_added' &&
            payload.productId &&
            payload.review
          ) {
            applyServerStock(undefined, undefined, {
              [payload.productId]: [payload.review],
            });
          } else if (
            (payload.type === 'chat:thread_created' || payload.type === 'chat:thread_updated') &&
            payload.thread
          ) {
            setThreads((prev) =>
              prev.some((t) => t.id === payload.thread!.id)
                ? prev.map((thread) =>
                    thread.id === payload.thread!.id ? payload.thread! : thread
                  )
                : [payload.thread!, ...prev]
            );
          } else if (
            payload.type === 'chat:read' &&
            payload.threadId
          ) {
            setThreads((prev) =>
                prev.map((thread) => {
                  if (thread.id !== payload.threadId) return thread;
                  const unreadForBuyer =
                    payload.unreadForBuyer ??
                    (payload.readerRole === 'buyer' ? 0 : thread.unreadForBuyer);
                  const unreadForProducer =
                    payload.unreadForProducer ??
                    (payload.readerRole === 'producer' ? 0 : thread.unreadForProducer);
                  const updatedThread = {
                    ...thread,
                    unreadForBuyer,
                    unreadForProducer,
                  };
                  return {
                    ...updatedThread,
                    unreadCount: unreadCountForRole(updatedThread, session.role),
                  };
                })
            );
          } else if (
            payload.type === 'chat:message' &&
            payload.threadId &&
            payload.message
          ) {
            const incomingMsg = payload.message;
            const isOpenThread =
                currentViewRef.current === 'chat' &&
                activeThreadIdRef.current === payload.threadId;
            if (isOpenThread && socket.readyState === WebSocket.OPEN) {
                socket.send(
                  JSON.stringify({
                    type: 'chat:read',
                    threadId: payload.threadId,
                    readerRole: session.role,
                  })
                );
            }
            setThreads((prev) =>
              prev.map((t) => {
                if (t.id !== payload.threadId) return t;
                if (t.messages.some((m) => m.id === incomingMsg.id)) return t;
                  const updatedThread = {
                    ...t,
                    unreadForBuyer: payload.unreadForBuyer ?? t.unreadForBuyer,
                    unreadForProducer:
                      payload.unreadForProducer ?? t.unreadForProducer,
                  };
                return {
                    ...updatedThread,
                    ...(isOpenThread
                      ? session.role === 'producer'
                        ? { unreadForProducer: 0 }
                        : { unreadForBuyer: 0 }
                      : {}),
                    unreadCount: isOpenThread
                      ? 0
                      : unreadCountForRole(updatedThread, session.role),
                  messages: [...t.messages, incomingMsg],
                };
              })
            );
          } else if (
            (payload.type === 'claims:created' || payload.type === 'claims:updated') &&
            payload.claim
          ) {
            setClaims((prev) => [
                payload.claim!,
                ...prev.filter((claim) => claim.id !== payload.claim!.id),
            ]);
          } else if (payload.type === 'tracking:updated' && payload.orderId) {
            setOrders((prev) =>
              prev.map((o) =>
                o.id === payload.orderId
                  ? {
                      ...o,
                      status: payload.status || o.status,
                      tracking: payload.tracking || o.tracking,
                    }
                  : o
              )
            );
          }
        } catch {
          // Ignore malformed WS events
        }
      };

      socket.onclose = () => {
        if (!closed) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
    };

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [session.backendToken, session.email, session.isAuthenticated, session.role, sessionProducerId]);

  const showToast = useCallback(
    (message: string, type: ToastNotification['type'] = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  useEffect(() => {
    const handleExpiredSession = () => {
      setApiAccessToken(undefined);
      setSession((current) => ({
        ...current,
        isAuthenticated: false,
        backendToken: undefined,
      }));
      setCurrentView('login');
      setViewHistory([]);
      showToast('Tu sesión venció. Inicia sesión de nuevo.', 'warning');
    };
    window.addEventListener('mano:auth-expired', handleExpiredSession);
    return () => window.removeEventListener('mano:auth-expired', handleExpiredSession);
  }, [showToast]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    if (shouldUseLocalDemoBehavior(session.backendToken)) return;
    if (!session.isAuthenticated || session.role !== 'producer') return;
    const producerId = `producer:${session.email.trim().toLowerCase()}`;
    const controller = new AbortController();
    const hasLocalAccount = Boolean(session.transferAccount);
    fetch(apiUrl(`/api/producers/${encodeURIComponent(producerId)}/transfer-account`), {
      method: hasLocalAccount ? 'PUT' : 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: hasLocalAccount
        ? JSON.stringify({ account: session.transferAccount })
        : undefined,
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('No se pudieron sincronizar los datos bancarios del productor.');
        if (!hasLocalAccount) {
          const result = await response.json() as { account: ProducerTransferAccount | null };
          setSession((current) =>
            current.email === session.email
              ? { ...current, transferAccount: result.account || undefined }
              : current
          );
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        showToast(
          error instanceof Error ? error.message : 'No se pudieron sincronizar los datos bancarios.',
          'warning'
        );
      });
    return () => controller.abort();
  }, [
    session.isAuthenticated,
    session.role,
    session.email,
    showToast,
  ]);

  const navigate = useCallback((view: AppView) => {
    setCurrentView((prev) => {
      if (prev !== view) {
        setViewHistory((h) => [...h.slice(-8), prev]);
      }
      return view;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigateFromOrderSuccess = useCallback(
    (view: 'buyer-orders' | 'explore') => {
      setViewHistory([]);
      if (view === 'explore') {
        setExploreCategory('Todos');
        setExploreSearch('');
      }
      setCurrentView(view);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleBack = useCallback(() => {
    setViewHistory((prev) => {
      if (prev.length === 0) {
        setCurrentView(
          session.role === 'producer' ? 'producer-dashboard' : 'home'
        );
        return [];
      }
      const previousView = prev[prev.length - 1];
      setCurrentView(previousView);
      return prev.slice(0, -1);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [session.role]);

  const handleToggleFavorite = useCallback(
    (productId: string) => {
      setFavorites((prev) => {
        const exists = prev.includes(productId);
        if (exists) {
          showToast('Eliminado de favoritos', 'info');
          return prev.filter((id) => id !== productId);
        }
        showToast('Guardado en favoritos', 'success');
        return [...prev, productId];
      });
    },
    [showToast]
  );

  const handleAddToCart = useCallback(
    (productId: string, qty = 1) => {
      const product = products.find((p) => p.id === productId);
      if (!product || !isProductAvailableForPurchase(product)) {
        showToast(
          product?.paused
            ? 'La publicación está en actualización'
            : 'Este producto no tiene suficientes existencias disponibles',
          'warning'
        );
        return;
      }
      setCart((prev) => {
        const existing = prev.find((item) => item.productId === productId);
        if (existing) {
          const nextQty = Math.min(product.stock, existing.quantity + qty);
          return prev.map((item) =>
            item.productId === productId ? { ...item, quantity: nextQty } : item
          );
        }
        return [...prev, { productId, quantity: Math.min(product.stock, qty) }];
      });
      showToast(`${product.name} agregado al carrito`);
    },
    [products, showToast]
  );

  const handleUpdateCartQty = useCallback(
    (productId: string, delta: number) => {
      const product = products.find((p) => p.id === productId);
      const maxStock = product ? product.stock : 99;
      setCart((prev) =>
        prev.map((item) =>
          item.productId === productId
            ? {
                ...item,
                quantity: Math.min(maxStock, Math.max(1, item.quantity + delta)),
              }
            : item
        )
      );
    },
    [products]
  );

  const handleRemoveCartItem = useCallback(
    (productId: string) => {
      setCart((prev) => prev.filter((item) => item.productId !== productId));
      showToast('Producto retirado del carrito', 'info');
    },
    [showToast]
  );

  const handleClearCart = useCallback(() => {
    setCart([]);
    showToast('Carrito vaciado', 'info');
  }, [showToast]);

  const handleSelectProduct = useCallback(
    (productId: string) => {
      setSelectedProductId(productId);
      navigate('product-detail');
    },
    [navigate]
  );

  const handleNavigateExplore = useCallback(
    (category: ProductCategory | 'Todos' = 'Todos', search = '') => {
      setExploreCategory(category);
      setExploreSearch(search);
      navigate('explore');
    },
    [navigate]
  );

  const handlePlaceOrder = useCallback(
    async (newOrders: Order[]) => {
      if (newOrders.length === 0) {
        throw new Error('No hay pedidos válidos para confirmar.');
      }
      const requestedItems = newOrders.flatMap((order) => order.items);
      const unavailableItem = requestedItems.find((item) => {
        const product = products.find((entry) => entry.id === item.productId);
        return (
          !product ||
          !isProductAvailableForPurchase(product) ||
          item.quantity > product.stock
        );
      });
      if (unavailableItem) {
        throw new Error('No se pudo confirmar: revisa el stock y el estado de los productos.');
      }

      let serverStockByProductId: Record<string, { stock: number }> | undefined;
      if (!shouldUseLocalDemoBehavior(session.backendToken)) {
        const response = await fetch(apiUrl('/api/orders'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orders: newOrders }),
        });
        if (!response.ok) {
          throw new Error('El servidor no pudo guardar el pedido.');
        }
        const result = (await response.json()) as {
          stockByProductId?: Record<string, { stock: number }>;
        };
        serverStockByProductId = result.stockByProductId;
      }
      const orderedQuantityByProduct = new Map<string, number>();
      for (const item of requestedItems) {
        orderedQuantityByProduct.set(
          item.productId,
          (orderedQuantityByProduct.get(item.productId) || 0) + item.quantity
        );
      }

      setOrders((prev) => mergeOrders(prev, newOrders));
      setProducts((prev) =>
        prev.map((p) => {
          const orderedQuantity = orderedQuantityByProduct.get(p.id);
          if (!orderedQuantity) return p;
          const serverStock = serverStockByProductId?.[p.id]?.stock;
          return {
            ...p,
            stock:
              typeof serverStock === 'number'
                ? serverStock
                : Math.max(0, p.stock - orderedQuantity),
          };
        })
      );
      setCart([]);
      setLastOrder(newOrders[0]);
      setLastOrderCount(newOrders.length);
      setLastOrderTotal(newOrders.reduce((sum, order) => sum + order.total, 0));
      setTrackingOrderId(newOrders[0].id);

      navigate('order-success');
      showToast(
        newOrders.length === 1
          ? `Pedido #${newOrders[0].id} confirmado con éxito`
          : `Se confirmaron ${newOrders.length} pedidos, uno por finca`
      );
    },
    [navigate, products, session.backendToken, showToast]
  );

  const handleDeleteOrder = useCallback(
    (orderId: string) => {
      const order = orders.find((item) => item.id === orderId);
      if (!order) return;

      if (order.status === 'nuevo') {
        const cancelledOrder: Order = {
          ...order,
          status: 'cancelado',
          estimatedDelivery: 'Pedido cancelado por el comprador',
        };
        setOrders((prev) =>
          prev.map((item) => (item.id === orderId ? cancelledOrder : item))
        );
        if (!shouldUseLocalDemoBehavior(session.backendToken)) {
          fetch(apiUrl(`/api/orders/${orderId}`), {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              status: 'cancelado',
              estimatedDelivery: cancelledOrder.estimatedDelivery,
            }),
          }).then(async (response) => {
            const result = await response.json() as {
              order?: Order;
              stockByProductId?: Record<string, { stock: number; maxStock: number; paused?: boolean; price?: number }>;
              error?: string;
            };
            if (!response.ok || !result.order) {
              throw new Error(result.error || 'No se pudo informar la cancelación al productor.');
            }
            setOrders((prev) => prev.map((item) => item.id === orderId ? result.order! : item));
            applyServerStock(result.stockByProductId);
          }).catch((error: unknown) => {
            setOrders((prev) => prev.map((item) => item.id === orderId ? order : item));
            setProducts((prev) =>
              prev.map((product) => {
                const ordered = order.items.find((item) => item.productId === product.id);
                return ordered
                  ? { ...product, stock: Math.max(0, product.stock - ordered.quantity) }
                  : product;
              })
            );
            showToast(
              error instanceof Error ? error.message : 'No se pudo informar la cancelación al productor.',
              'warning'
            );
          });
        }
        setProducts((prev) =>
          prev.map((product) => {
            const ordered = order.items.find(
              (item) => item.productId === product.id
            );
            return ordered
              ? { ...product, stock: product.stock + ordered.quantity }
              : product;
          })
        );
        showToast(`Pedido #${orderId} cancelado. El stock fue devuelto.`, 'info');
        return;
      }

      if (order.status !== 'completado' && order.status !== 'cancelado') return;
      setHiddenOrderIdsByUser((prev) => {
        const hidden = prev[chatIdentityKey] || [];
        return hidden.includes(orderId)
          ? prev
          : { ...prev, [chatIdentityKey]: [...hidden, orderId] };
      });
      showToast(`Pedido #${orderId} eliminado de tu historial`, 'info');
    },
    [applyServerStock, chatIdentityKey, orders, session.backendToken, showToast]
  );

  const handleUpdatePendingOrder = useCallback(
    (orderId: string, draftItems: OrderItem[]): boolean => {
      const order = orders.find((item) => item.id === orderId);
      if (!order || order.status !== 'nuevo' || draftItems.length === 0) {
        showToast('Solo se pueden modificar pedidos pendientes.', 'warning');
        return false;
      }

      const oldQuantities = new Map(
        order.items.map((item) => [item.productId, item.quantity])
      );
      const updatedItems: OrderItem[] = [];
      for (const item of draftItems) {
        const product = products.find((entry) => entry.id === item.productId);
        const availableStock = product
          ? product.stock + (oldQuantities.get(item.productId) || 0)
          : 0;
        const quantity = Math.floor(item.quantity);
        if (
          !product ||
          product.paused ||
          availableStock <= MINIMUM_ORDERABLE_STOCK ||
          quantity < 1 ||
          quantity > availableStock
        ) {
          showToast(
            `${item.productName} no tiene existencias suficientes para ese cambio.`,
            'warning'
          );
          return false;
        }

        updatedItems.push({
          ...item,
          productName: product.name,
          producerName: product.producerName,
          unit: product.unit,
          unitPrice: product.price,
          quantity,
          subtotal: quantity * product.price,
          imageUrl: product.imageUrl,
          illustration: product.illustration,
        });
      }

      const subtotal = updatedItems.reduce((sum, item) => sum + item.subtotal, 0);
      const updatedOrder: Order = {
        ...order,
        items: updatedItems,
        subtotal,
        total: subtotal + order.deliveryCost,
      };

      setProducts((prev) =>
        prev.map((product) => {
          const previousQuantity = oldQuantities.get(product.id) || 0;
          const nextQuantity =
            updatedItems.find((item) => item.productId === product.id)?.quantity ||
            0;
          const nextStock = product.stock + previousQuantity - nextQuantity;
          return nextStock === product.stock
            ? product
            : { ...product, stock: nextStock };
        })
      );
      setOrders((prev) =>
        prev.map((item) => (item.id === orderId ? updatedOrder : item))
      );
      if (shouldUseLocalDemoBehavior(session.backendToken)) {
        showToast(`Pedido #${orderId} actualizado`);
        return true;
      }
      fetch(apiUrl(`/api/orders/${orderId}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: updatedItems,
          subtotal: updatedOrder.subtotal,
          total: updatedOrder.total,
        }),
      }).then(async (response) => {
        const result = await response.json() as {
          order?: Order;
          stockByProductId?: Record<string, { stock: number; maxStock: number; paused?: boolean; price?: number }>;
          error?: string;
        };
        if (!response.ok || !result.order) {
          throw new Error(result.error || 'No se pudo enviar la modificación del pedido al productor.');
        }
        setOrders((prev) => prev.map((item) => item.id === orderId ? result.order! : item));
        applyServerStock(result.stockByProductId);
      }).catch((error: unknown) => {
        setOrders((prev) => prev.map((item) => item.id === orderId ? order : item));
        setProducts((prev) =>
          prev.map((product) => {
            const previousQuantity = oldQuantities.get(product.id) || 0;
            const nextQuantity =
              updatedItems.find((item) => item.productId === product.id)?.quantity || 0;
            return {
              ...product,
              stock: Math.max(0, product.stock + nextQuantity - previousQuantity),
            };
          })
        );
        showToast(
          error instanceof Error
            ? error.message
            : 'No se pudo enviar la modificación del pedido al productor.',
          'warning'
        );
      });
      showToast(`Pedido #${orderId} actualizado`);
      return true;
    },
    [applyServerStock, orders, products, session.backendToken, showToast]
  );

  const handleAuthenticate = useCallback(
    (newSession: UserSession) => {
      const cleanSession = sanitizeSession(newSession);
      if (
        cleanSession.backendToken &&
        (
          session.email.toLowerCase() !== cleanSession.email.toLowerCase() ||
          session.role !== cleanSession.role
        )
      ) {
        setProducts([]);
        setOrders([]);
        setCart([]);
        setFavorites([]);
        setThreads([]);
        setClaims([]);
        setHiddenChatIdsByUser({});
        setHiddenOrderIdsByUser({});
      }
      setApiAccessToken(cleanSession.backendToken);
      setSession(cleanSession);
      navigate(
        cleanSession.role === 'producer' ? 'producer-dashboard' : 'home'
      );
      showToast(`¡Bienvenido, ${cleanSession.name}!`);
    },
    [navigate, session.email, session.role, showToast]
  );

  const handleUpdateProfile = useCallback(
    (updates: Partial<UserSession>) => {
      const nextSession = sanitizeSession({ ...session, ...updates });
      setSession(nextSession);
      if (nextSession.role === 'buyer') {
        setOrders((current) =>
          current.map((order) =>
            order.buyerEmail?.toLowerCase() === session.email.toLowerCase()
              ? { ...order, buyerAvatarUrl: nextSession.avatarUrl }
              : order
          )
        );
        setThreads((current) =>
          current.map((thread) =>
            thread.buyerEmail.toLowerCase() === session.email.toLowerCase()
              ? { ...thread, buyerAvatarUrl: nextSession.avatarUrl }
              : thread
          )
        );
      }
      if (nextSession.backendToken) {
        fetch(apiUrl('/api/auth/profile'), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profile: nextSession }),
        }).then(async (response) => {
          const result = await response.json() as { session?: UserSession; error?: string };
          if (!response.ok || !result.session) {
            throw new Error(result.error || 'No se pudo guardar el perfil en la cuenta.');
          }
          setSession((current) =>
            current.backendToken === nextSession.backendToken
              ? { ...result.session!, firebaseUid: nextSession.firebaseUid }
              : current
          );
        }).catch((error: unknown) => {
          showToast(
            error instanceof Error ? error.message : 'No se pudo guardar el perfil en la cuenta.',
            'warning'
          );
        });
      }
      if (nextSession.role === 'producer') {
        const producerId = `producer:${session.email.trim().toLowerCase()}`;
        const publicProfile = {
          producerName: nextSession.name,
          farmName: nextSession.farmName || nextSession.name,
          producerPhone: nextSession.phone,
          producerAvatarUrl: nextSession.avatarUrl,
          producerDrivers: toPublicDrivers(nextSession.drivers),
          producerHasFreight: Boolean(
            nextSession.hasFreight || nextSession.usesThirdPartyFreight
          ),
          producerHasOwnFreight: nextSession.hasFreight === true,
          producerFreightNote: nextSession.freightNote,
        };
        setProducts((current) => current.map((product) =>
          product.producerId === producerId ? { ...product, ...publicProfile } : product
        ));
        setOrders((current) =>
          current.map((order) =>
            order.producerId === producerId || order.tracking?.producerId === producerId
              ? { ...order, producerAvatarUrl: nextSession.avatarUrl }
              : order
          )
        );
        setThreads((current) =>
          current.map((thread) =>
            thread.producerId === producerId
              ? {
                  ...thread,
                  producerName: nextSession.name,
                  farmName: nextSession.farmName || nextSession.name,
                  producerAvatarUrl: nextSession.avatarUrl,
                }
              : thread
          )
        );
        if (!shouldUseLocalDemoBehavior(nextSession.backendToken)) {
          fetch(apiUrl(`/api/producers/${encodeURIComponent(producerId)}/profile`), {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(publicProfile),
          }).then((response) => {
            if (!response.ok) throw new Error('No se pudieron compartir los datos del perfil con el catálogo.');
          }).catch((error: unknown) => {
            showToast(error instanceof Error ? error.message : 'No se pudieron compartir los datos del perfil.', 'warning');
          });
          if (Object.prototype.hasOwnProperty.call(updates, 'transferAccount')) {
            fetch(apiUrl(`/api/producers/${encodeURIComponent(producerId)}/transfer-account`), {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ account: nextSession.transferAccount || null }),
            }).then((response) => {
              if (!response.ok) throw new Error('No se pudieron guardar los datos bancarios para transferencias.');
            }).catch((error: unknown) => {
              showToast(
                error instanceof Error ? error.message : 'No se pudieron guardar los datos bancarios.',
                'warning'
              );
            });
          }
        }
      }
      showToast('Datos del perfil actualizados correctamente');
      if (nextSession.firebaseUid) {
        void import('./services/googleAuth')
          .then(({ updateGoogleProfile }) => updateGoogleProfile(nextSession))
          .catch((error: unknown) => {
            showToast(
              error instanceof Error
                ? `No se guardó el cambio en Firebase: ${error.message}`
                : 'No se pudo guardar el cambio en Firebase.',
              'warning'
            );
          });
      }
    },
    [session, showToast]
  );

  const handleUpdateStock = useCallback(
    (productId: string, newStock: number) => {
      const normalized = Math.max(0, Math.round(newStock));
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId
            ? {
                ...p,
                stock: normalized,
                maxStock: Math.max(p.maxStock, normalized),
              }
            : p
        )
      );
      if (!shouldUseLocalDemoBehavior(session.backendToken)) {
        fetch(apiUrl(`/api/products/${productId}/stock`), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            stock: normalized,
            paused: products.find((product) => product.id === productId)?.paused,
          }),
        }).catch(() => {
          // Ignore network warning
        });
      }
      showToast('Stock actualizado correctamente');
    },
    [products, session.backendToken, showToast]
  );

  const handleUpdatePrice = useCallback(
    (productId: string, newPrice: number) => {
      const currentProduct = products.find((product) => product.id === productId);
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId
            ? { ...p, price: newPrice, originalPrice: undefined, discountPercent: undefined }
            : p
        )
      );
      if (!shouldUseLocalDemoBehavior(session.backendToken)) {
        fetch(apiUrl(`/api/products/${productId}/stock`), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ price: newPrice }),
        }).catch(() => {
          // Keep the local price if the server is temporarily unavailable.
        });
      }
      showToast(
        currentProduct?.discountPercent
          ? 'Precio actualizado; la oferta anterior se eliminó'
          : 'Precio actualizado correctamente'
      );
    },
    [products, session.backendToken, showToast]
  );

  const handleTogglePause = useCallback(
    (productId: string) => {
      const currentProduct = products.find((product) => product.id === productId);
      if (!currentProduct) return;
      const nextPaused = !currentProduct.paused;
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId ? { ...p, paused: nextPaused } : p
        )
      );
      if (!shouldUseLocalDemoBehavior(session.backendToken)) {
        fetch(apiUrl(`/api/products/${productId}/stock`), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ paused: nextPaused }),
        }).catch(() => {
          // Ignore network warning
        });
      }
      showToast('Estado de publicación actualizado', 'info');
    },
    [products, session.backendToken, showToast]
  );

  const handleDeleteProduct = useCallback(
    (productId: string) => {
      const producerId = `producer:${session.email.trim().toLowerCase()}`;
      const product = products.find((entry) => entry.id === productId);
      if (!product || product.producerId !== producerId) {
        showToast('No se pudo eliminar: el producto no pertenece a tu inventario.', 'warning');
        return;
      }

      setProducts((current) => current.filter((entry) => entry.id !== productId));
      setCart((current) => current.filter((item) => item.productId !== productId));
      setFavorites((current) => current.filter((id) => id !== productId));
      if (!shouldUseLocalDemoBehavior(session.backendToken)) {
        fetch(apiUrl(`/api/products/${encodeURIComponent(productId)}`), {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ producerId }),
        }).then((response) => {
          if (!response.ok) throw new Error('No se pudo eliminar el producto del catálogo compartido.');
        }).catch((error: unknown) => {
          showToast(
            error instanceof Error ? error.message : 'No se pudo eliminar el producto del catálogo.',
            'warning'
          );
        });
      }
      showToast(`“${product.name}” fue eliminado del inventario`, 'success');
    },
    [products, session.email, session.backendToken, showToast]
  );

  const handlePublishProduct = useCallback(
    async (newProduct: Product) => {
      let product = newProduct;
      if (!shouldUseLocalDemoBehavior(session.backendToken)) {
        const response = await fetch(apiUrl('/api/products'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newProduct),
        });
        const result = await response.json() as { error?: string; product?: Product };
        if (!response.ok) {
          throw new Error(result.error || 'No se pudo guardar el producto en el catálogo.');
        }
        product = result.product || newProduct;
      }
      setProducts((prev) => [
        product,
        ...prev.filter((entry) => entry.id !== newProduct.id),
      ]);
      navigate('producer-inventory');
      showToast(`"${newProduct.name}" publicado en el mercado`);
    },
    [navigate, session.backendToken, showToast]
  );

  const handleAddReview = useCallback(
    (productId: string, reviewInput: { rating: number; comment: string }) => {
      const review: ProductReview = {
        id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        author: session.name || 'Comprador verificado',
        dateLabel: 'Hoy',
        rating: reviewInput.rating,
        comment: reviewInput.comment,
      };
      applyServerStock(undefined, undefined, { [productId]: [review] });
      if (!shouldUseLocalDemoBehavior(session.backendToken)) {
        fetch(apiUrl(`/api/products/${productId}/reviews`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(review),
        }).catch(() => {
          // Ignore network warning
        });
      }
      showToast('¡Gracias! Tu reseña ha sido publicada');
    },
    [applyServerStock, session.backendToken, session.name, showToast]
  );

  const handleReorder = useCallback(
    (order: Order) => {
      let addedCount = 0;
      setCart((prev) => {
        let next = [...prev];
        for (const item of order.items) {
          const prod = products.find((p) => p.id === item.productId);
          if (!prod || prod.paused || prod.stock <= 0) continue;
          addedCount += 1;
          const existing = next.find((c) => c.productId === prod.id);
          if (existing) {
            next = next.map((c) =>
              c.productId === prod.id
                ? { ...c, quantity: Math.min(prod.stock, c.quantity + item.quantity) }
                : c
            );
          } else {
            next.push({
              productId: prod.id,
              quantity: Math.min(prod.stock, item.quantity),
            });
          }
        }
        return next;
      });
      if (addedCount > 0) {
        navigate('cart');
        showToast(`Productos del pedido #${order.id} agregados al carrito`);
      } else {
        showToast('Estos productos no tienen stock disponible ahora', 'warning');
      }
    },
    [navigate, products, showToast]
  );

  const handleSubmittedClaim = useCallback(
    async (claimInput: Omit<Claim, 'id' | 'createdAt' | 'status'>) => {
      if (shouldUseLocalDemoBehavior(session.backendToken)) {
        const claim: Claim = {
          ...claimInput,
          id: `SAMPLE-CLAIM-${Date.now()}`,
          createdAt: new Date().toLocaleDateString('es-DO'),
          status: 'pendiente',
        };
        setClaims((prev) => [claim, ...prev]);
        showToast('Reclamación de demostración registrada correctamente.');
        return;
      }

      const response = await fetch(apiUrl('/api/claims'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(claimInput),
      });
      const result = (await response.json()) as {
        claim?: Claim;
        error?: string;
      };
      if (!response.ok || !result.claim) {
        throw new Error(result.error || 'No se pudo guardar la reclamación.');
      }
      setClaims((prev) => [
        result.claim!,
        ...prev.filter((claim) => claim.id !== result.claim!.id),
      ]);
      showToast('Reclamación registrada con éxito. Te contactaremos pronto.');
    },
    [session.backendToken, showToast]
  );

  const handleRespondClaim = useCallback(
    async (claimId: string, responseText: string) => {
      if (shouldUseLocalDemoBehavior(session.backendToken)) {
        setClaims((prev) =>
          prev.map((claim) =>
            claim.id === claimId
              ? {
                  ...claim,
                  status: 'resuelto',
                  producerResponse: responseText,
                  respondedAt: new Date().toLocaleDateString('es-DO'),
                  responderName: session.farmName || session.name,
                }
              : claim
          )
        );
        showToast('Respuesta de demostración enviada al comprador.');
        return;
      }

      const response = await fetch(
        apiUrl(`/api/claims/${encodeURIComponent(claimId)}`),
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            response: responseText,
            responderName: session.farmName || session.name,
          }),
        }
      );
      const result = (await response.json()) as {
        claim?: Claim;
        error?: string;
      };
      if (!response.ok || !result.claim) {
        throw new Error(result.error || 'No se pudo enviar la respuesta al comprador.');
      }
      setClaims((prev) =>
        prev.map((claim) => (claim.id === result.claim!.id ? result.claim! : claim))
      );
      showToast('Respuesta enviada al comprador');
    },
    [session.backendToken, session.farmName, session.name, showToast]
  );

  const handleLogout = useCallback(async () => {
    let googleSignOutFailed = false;
    let backendSignOutFailed = false;
    if (session.backendToken) {
      try {
        const response = await fetch(apiUrl('/api/auth/logout'), { method: 'POST' });
        if (!response.ok) backendSignOutFailed = true;
      } catch {
        backendSignOutFailed = true;
      }
    }
    if (session.firebaseUid) {
      try {
        const { signOutGoogleUser } = await import('./services/googleAuth');
        await signOutGoogleUser();
      } catch {
        googleSignOutFailed = true;
      }
    }
    setApiAccessToken(undefined);
    setSession((prev) => ({
      ...prev,
      isAuthenticated: false,
      backendToken: undefined,
    }));
    setViewHistory([]);
    setCurrentView('login');
    showToast(
      googleSignOutFailed || backendSignOutFailed
        ? 'Sesión cerrada en la app; no se pudo invalidar una de las sesiones remotas.'
        : 'Sesión cerrada',
      googleSignOutFailed || backendSignOutFailed ? 'warning' : 'info'
    );
  }, [session.backendToken, session.firebaseUid, showToast]);

  const handleAdvanceOrderStatus = useCallback(
    async (orderId: string, nextStatus: OrderStatus) => {
      const order = orders.find((entry) => entry.id === orderId);
      if (!order?.tracking) {
        throw new Error('No se encontró el seguimiento del pedido.');
      }
      if (
        nextStatus === 'preparacion' &&
        order.deliveryMethod === 'domicilio' &&
        (!order.tracking.driverName.trim() || !order.tracking.driverPhone.trim())
      ) {
        throw new Error('Asigna un conductor registrado antes de aceptar este pedido.');
      }

      const nextProgress =
        nextStatus === 'preparacion'
          ? Math.max(order.tracking.progressPercent, 35)
          : nextStatus === 'enviado'
            ? Math.max(order.tracking.progressPercent, 65)
            : 100;
      const tracking: OrderTracking = {
        ...order.tracking,
        progressPercent: nextProgress,
        etaMinutes:
          nextStatus === 'completado'
            ? 0
            : Math.max(5, Math.round(order.tracking.etaMinutes * 0.7)),
        currentCheckpoint:
          nextStatus === 'preparacion'
            ? 'Preparando cosecha fresca en finca'
            : nextStatus === 'enviado'
              ? 'Flete en ruta hacia tu dirección'
              : 'Entregado en destino',
        updatedAt: new Date().toISOString(),
      };
      let updatedTracking = tracking;
      let updatedStatus = nextStatus;
      if (!shouldUseLocalDemoBehavior(session.backendToken)) {
        const response = await fetch(apiUrl(`/api/orders/${orderId}/tracking`), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tracking, status: nextStatus }),
        });
        const result = await response.json() as {
          error?: string;
          tracking?: OrderTracking;
          status?: OrderStatus;
        };
        if (!response.ok) {
          throw new Error(result.error || 'No se pudo actualizar el estado del pedido.');
        }
        updatedTracking = result.tracking || tracking;
        updatedStatus = result.status || nextStatus;
      }

      setOrders((current) =>
        current.map((entry) =>
          entry.id === orderId
            ? {
                ...entry,
                  status: updatedStatus,
                  tracking: updatedTracking,
              }
            : entry
        )
      );
      const label =
        nextStatus === 'preparacion'
          ? 'En preparación'
          : nextStatus === 'enviado'
            ? 'Enviado'
            : 'Completado';
      showToast(`Pedido #${orderId} actualizado a: ${label}`);
    },
    [orders, session.backendToken, showToast]
  );

  const handleUpdateTracking = useCallback(
    async (orderId: string, tracking: OrderTracking, nextStatus?: OrderStatus) => {
      let updatedTracking = tracking;
      let updatedStatus = nextStatus;
      if (!shouldUseLocalDemoBehavior(session.backendToken)) {
        const response = await fetch(apiUrl(`/api/orders/${orderId}/tracking`), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tracking, status: nextStatus }),
        });
        const result = await response.json() as {
          error?: string;
          tracking?: OrderTracking;
          status?: OrderStatus;
        };
        if (!response.ok) {
          throw new Error(result.error || 'No se pudo guardar el seguimiento del pedido.');
        }
        updatedTracking = result.tracking || tracking;
        updatedStatus = result.status || nextStatus;
      }
      setOrders((current) =>
        current.map((entry) =>
          entry.id === orderId
            ? {
                ...entry,
                status: updatedStatus || entry.status,
                tracking: updatedTracking,
                estimatedDelivery: tracking.etaMinutes > 0
                  ? `En ruta · Llega en ${tracking.etaMinutes} min`
                  : entry.estimatedDelivery,
              }
            : entry
        )
      );
    },
    []
  );

  const handleSelectThread = useCallback(
    (threadId: string) => {
      setHiddenChatIdsByUser((prev) => {
        const hidden = prev[chatIdentityKey] || [];
        return hidden.includes(threadId)
          ? {
              ...prev,
              [chatIdentityKey]: hidden.filter((id) => id !== threadId),
            }
          : prev;
      });
      setActiveThreadId(threadId);
      setThreads((prev) =>
        prev.map((thread) =>
          thread.id === threadId
            ? {
                ...thread,
                unreadCount: 0,
                unreadForBuyer:
                  session.role === 'buyer' ? 0 : thread.unreadForBuyer,
                unreadForProducer:
                  session.role === 'producer' ? 0 : thread.unreadForProducer,
              }
            : thread
        )
      );
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'chat:read',
            threadId,
            readerRole: session.role,
          })
        );
      }
    },
    [chatIdentityKey, session.role]
  );

  const handleDeleteChat = useCallback(
    (threadId: string) => {
      setHiddenChatIdsByUser((prev) => {
        const hidden = prev[chatIdentityKey] || [];
        return hidden.includes(threadId)
          ? prev
          : { ...prev, [chatIdentityKey]: [...hidden, threadId] };
      });
      setActiveThreadId((current) => (current === threadId ? null : current));
      showToast('Conversación eliminada de tus chats', 'info');
    },
    [chatIdentityKey, showToast]
  );

  const openChatThread = useCallback(
    async (params: {
      producerId: string;
      producerName?: string;
      farmName?: string;
      productId?: string;
      productName?: string;
      orderId?: string;
      buyerName?: string;
      buyerLocation?: string;
    }) => {
      const producerProduct = products.find(
        (product) =>
          product.producerId === params.producerId ||
          product.id === params.productId
      );
      const producerId = params.producerId || producerProduct?.producerId;
      if (!producerId) {
        showToast('No se encontró el productor de este producto', 'warning');
        return;
      }
      const producerName =
        params.producerName || producerProduct?.producerName || 'Productor';
      const farmName =
        params.farmName || producerProduct?.farmName || producerName;
      const initials = producerName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase();

      if (!shouldUseLocalDemoBehavior(session.backendToken)) {
        try {
          const res = await fetch(apiUrl('/api/chats/open'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              producerId,
              producerName,
              farmName,
              buyerName: params.buyerName || session.name,
              buyerEmail: session.email,
              buyerLocation: params.buyerLocation || session.location,
              productId: params.productId,
              productName: params.productName,
              orderId: params.orderId,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { thread?: ChatThread };
            if (data.thread) {
              setThreads((prev) => {
                const exists = prev.some((t) => t.id === data.thread!.id);
                return exists
                  ? prev.map((t) => (t.id === data.thread!.id ? data.thread! : t))
                  : [data.thread!, ...prev];
              });
              handleSelectThread(data.thread.id);
              navigate('chat');
              return;
            }
          }
        } catch {
          // Fallback locally if server unreachable
        }
      }

      const existingLocal = threads.find(
        (thread) =>
          thread.producerId === producerId &&
          thread.buyerEmail.toLowerCase() === session.email.toLowerCase()
      );
      if (existingLocal) {
        handleSelectThread(existingLocal.id);
      } else {
        const fallbackThread: ChatThread = {
          id: `chat-${producerId}-${Date.now().toString(36)}`,
          producerId,
          producerName,
          farmName,
          producerPhone: '',
          producerProvince: producerProduct?.province || '',
          producerAvatarUrl: producerProduct?.producerAvatarUrl,
          producerInitials: initials,
          buyerName: params.buyerName || session.name,
          buyerEmail: session.email,
          buyerAvatarUrl: session.avatarUrl,
          buyerLocation: params.buyerLocation || session.location,
          productId: params.productId,
          productName: params.productName,
          orderId: params.orderId,
          unreadCount: 0,
          messages: [],
        };
        setThreads((prev) => [fallbackThread, ...prev]);
        setActiveThreadId(fallbackThread.id);
      }
      navigate('chat');
    },
    [
      handleSelectThread,
      navigate,
      products,
      session.backendToken,
      session.email,
      session.location,
      session.name,
      showToast,
      threads,
    ]
  );

  const handleSendMessage = useCallback(
    (threadId: string, text: string) => {
      const nowLabel = new Date().toLocaleTimeString('es-DO', {
        hour: 'numeric',
        minute: '2-digit',
      });
      const newMsg: ChatMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        threadId,
        senderRole: session.role,
        senderName: session.name,
        text,
        timestamp: nowLabel,
      };

      setThreads((prev) =>
        prev.map((t) =>
          t.id === threadId
            ? {
                ...t,
                unreadCount: 0,
                unreadForBuyer:
                  session.role === 'buyer' ? 0 : t.unreadForBuyer,
                unreadForProducer:
                  session.role === 'producer' ? 0 : t.unreadForProducer,
                messages: [...t.messages, newMsg],
              }
            : t
        )
      );

      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'chat:send',
            threadId,
            message: newMsg,
          })
        );
      } else if (!shouldUseLocalDemoBehavior(session.backendToken)) {
        fetch(apiUrl(`/api/chats/${threadId}/messages`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newMsg),
        }).catch(() => {
          // Ignore network warning
        });
      }
    },
    [session.backendToken, session.name, session.role]
  );

  const handleTrackOrder = useCallback(
    (orderId: string) => {
      setTrackingOrderId(orderId);
      navigate('order-tracking');
    },
    [navigate]
  );

  const handleOpenChatForOrder = useCallback(
    (order: Order) => {
      const firstItem = order.items[0];
      const matchedProduct = products.find((p) => p.id === firstItem?.productId);
      const producerId =
        order.producerId ||
        order.tracking?.producerId ||
        matchedProduct?.producerId;
      if (!producerId) {
        showToast('No se encontró el productor asociado a este pedido', 'warning');
        return;
      }
      openChatThread({
        producerId,
        producerName: firstItem?.producerName,
        orderId: order.id,
        productId: firstItem?.productId,
        productName: firstItem?.productName,
        buyerName: order.buyerName,
        buyerLocation: `${order.municipality}, ${order.province}`,
      });
    },
    [openChatThread, products, showToast]
  );

  const selectedProduct = products.find((p) => p.id === selectedProductId);
  const producerDirectory = buildProducerDirectory(products, session);
  const selectedProducer = selectedProduct
    ? producerDirectory.find((producer) => producer.id === selectedProduct.producerId)
    : undefined;
  const relatedProducts = products
    .filter((p) => p.id !== selectedProduct?.id && !p.paused && p.stock > 0)
    .slice(0, 4);

  const trackedOrder = orders.find((o) => o.id === trackingOrderId);

  const totalCartItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const unreadMessagesCount = visibleThreads.reduce((sum, t) => sum + (t.unreadCount || 0), 0);

  return (
    <>
      <AppShell
        currentView={currentView}
        onNavigate={navigate}
        onBack={handleBack}
        role={session.role}
        session={session}
        cartCount={totalCartItems}
        unreadMessagesCount={unreadMessagesCount}
      >
        {currentView === 'home' && (
          <BuyerHomeView
            session={session}
            products={products}
            producers={producerDirectory}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
            onAddToCart={handleAddToCart}
            onSelectProduct={handleSelectProduct}
            onNavigateExplore={handleNavigateExplore}
            onOpenProducer={(pr) => setActiveProducerModal(pr)}
          />
        )}

        {currentView === 'explore' && (
          <ExploreCatalogView
            key={`${exploreCategory}-${exploreSearch}`}
            products={products}
            producers={producerDirectory}
            favorites={favorites}
            initialCategory={exploreCategory}
            initialSearch={exploreSearch}
            onToggleFavorite={handleToggleFavorite}
            onAddToCart={handleAddToCart}
            onSelectProduct={handleSelectProduct}
          />
        )}

        {currentView === 'product-detail' && selectedProduct && (
          <ProductDetailView
            product={selectedProduct}
            producer={selectedProducer}
            relatedProducts={relatedProducts}
            isFavorite={favorites.includes(selectedProduct.id)}
            onBack={handleBack}
            onToggleFavorite={handleToggleFavorite}
            onAddToCart={handleAddToCart}
            onSelectProduct={handleSelectProduct}
            onOpenProducer={(pr) => setActiveProducerModal(pr)}
              onOpenChat={(pr, prod) =>
                openChatThread({
                  producerId: pr.id,
                  producerName: pr.name,
                  farmName: pr.farmName,
                  productId: prod.id,
                  productName: prod.name,
                })
              }
              onAddReview={handleAddReview}
              onShare={(msg) => showToast(msg, 'info')}
            />
          )}

        {currentView === 'cart' && (
          <CartView
            cart={cart}
            products={products}
            onUpdateQty={handleUpdateCartQty}
            onRemoveItem={handleRemoveCartItem}
            onClearCart={handleClearCart}
            onCheckout={() => navigate('checkout')}
            onExplore={() => navigate('explore')}
            onSelectProduct={handleSelectProduct}
          />
        )}

        {currentView === 'checkout' && (
          <CheckoutView
            cart={cart}
            products={products}
            session={session}
            onBackToCart={() => navigate('cart')}
            onPlaceOrder={handlePlaceOrder}
          />
        )}

        {currentView === 'order-success' && lastOrder && (
          <OrderSuccessView
            order={lastOrder}
            orderCount={lastOrderCount}
            totalAmount={lastOrderTotal}
            onTrackOrder={handleTrackOrder}
            onViewOrders={() => navigateFromOrderSuccess('buyer-orders')}
            onContinueShopping={() => navigateFromOrderSuccess('explore')}
            onViewInvoice={(ord) => setInvoiceModalOrder(ord)}
          />
        )}

        {currentView === 'order-tracking' && trackedOrder && (
          <OrderTrackingView
            order={trackedOrder}
            producer={producerDirectory.find(
              (producer) =>
                producer.id ===
                (trackedOrder.producerId || trackedOrder.tracking?.producerId)
            )}
            onOpenChat={handleOpenChatForOrder}
          />
        )}

        {currentView === 'chat' && (
          <ChatView
            session={session}
            threads={visibleThreads}
            activeThreadId={activeThreadId}
            orders={orders}
            onSelectThread={handleSelectThread}
            onSendMessage={handleSendMessage}
            onDeleteThread={handleDeleteChat}
            onTrackOrder={handleTrackOrder}
          />
        )}

        {currentView === 'favorites' && (
          <FavoritesView
            products={products}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
            onAddToCart={handleAddToCart}
            onSelectProduct={handleSelectProduct}
            onExplore={() => navigate('explore')}
          />
        )}

        {currentView === 'buyer-orders' && (
          <BuyerOrdersView
            orders={buyerVisibleOrders}
            products={products}
            onExplore={() => navigate('explore')}
            onTrackOrder={handleTrackOrder}
            onChatOrder={handleOpenChatForOrder}
            onReorder={handleReorder}
            onDeleteOrder={handleDeleteOrder}
            onUpdateOrder={handleUpdatePendingOrder}
            onViewInvoice={(ord) => setInvoiceModalOrder(ord)}
          />
        )}

        {currentView === 'claims' && (
          <ClaimsView
            session={session}
            orders={orders}
            claims={claims}
            onSubmitClaim={handleSubmittedClaim}
            onRespondClaim={handleRespondClaim}
          />
        )}

        {currentView === 'profile' && (
          <ProfileView
            session={session}
            products={products}
            orders={session.role === 'buyer' ? buyerVisibleOrders : orders}
            favoritesCount={favorites.length}
            unreadMessagesCount={unreadMessagesCount}
            onNavigate={navigate}
            onSelectProduct={handleSelectProduct}
            onUpdateProfile={handleUpdateProfile}
            onLogout={handleLogout}
          />
        )}

        {currentView === 'login' && (
          <LoginView
            onAuthenticate={handleAuthenticate}
            onGoToRegister={() => navigate('register')}
          />
        )}

        {currentView === 'register' && (
          <RegisterView
            onAuthenticate={handleAuthenticate}
            onGoToLogin={() => navigate('login')}
          />
        )}

        {currentView === 'producer-dashboard' && (
          <ProducerDashboardView
            session={session}
            products={products}
            orders={producerOrders}
            pendingClaimsCount={pendingProducerClaimsCount}
            onNavigate={navigate}
          />
        )}

        {currentView === 'producer-inventory' && (
          <ProducerInventoryView
            products={products.filter(
              (product) =>
                product.producerId === `producer:${session.email.trim().toLowerCase()}`
            )}
            onUpdateStock={handleUpdateStock}
            onUpdatePrice={handleUpdatePrice}
            onTogglePause={handleTogglePause}
            onDeleteProduct={handleDeleteProduct}
            onGoToPublish={() => navigate('producer-publish')}
          />
        )}

        {currentView === 'producer-publish' && (
          <ProducerPublishView
            session={session}
            onCancel={handleBack}
            onPublishProduct={handlePublishProduct}
            onSaveDraft={(msg) => showToast(msg, 'info')}
          />
        )}

        {currentView === 'producer-orders' && (
          <ProducerOrdersView
            orders={producerOrders}
            drivers={session.drivers}
            onAdvanceOrderStatus={handleAdvanceOrderStatus}
            onChatWithBuyer={handleOpenChatForOrder}
            onTrackOrder={handleTrackOrder}
            onUpdateTracking={handleUpdateTracking}
            onGoToProfile={() => navigate('profile')}
            onViewInvoice={(ord) => setInvoiceModalOrder(ord)}
          />
        )}

        {currentView === 'producer-analytics' && (
          <ProducerAnalyticsView
            products={products}
            orders={producerOrders}
            onExportSuccess={(msg) => showToast(msg, 'success')}
          />
        )}
      </AppShell>

      <ProducerProfileModal
        producer={activeProducerModal}
        products={products}
        onClose={() => setActiveProducerModal(null)}
        onSelectProduct={handleSelectProduct}
        onStartChat={(pr) =>
          openChatThread({
            producerId: pr.id,
            producerName: pr.name,
            farmName: pr.farmName,
          })
        }
      />

      <InvoiceModal
        order={invoiceModalOrder}
        onClose={() => setInvoiceModalOrder(null)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
