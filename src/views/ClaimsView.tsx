import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  MessageSquareWarning,
  Plus,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import { Claim, ClaimEvidence, Order, UserSession } from '../types';

interface ClaimsViewProps {
  session: UserSession;
  orders: Order[];
  claims: Claim[];
  onSubmitClaim: (claim: Omit<Claim, 'id' | 'createdAt' | 'status'>) => Promise<void> | void;
  onRespondClaim: (claimId: string, response: string) => Promise<void> | void;
}

const MAX_EVIDENCE = 3;
const MAX_EVIDENCE_BYTES = 4 * 1024 * 1024;

function readEvidenceFile(file: File): Promise<ClaimEvidence> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        id: `evidence-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        fileName: file.name,
        mimeType: file.type,
        dataUrl: String(reader.result || ''),
      });
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(file);
  });
}

export const ClaimsView: React.FC<ClaimsViewProps> = ({
  session,
  orders,
  claims,
  onSubmitClaim,
  onRespondClaim,
}) => {
  const isProducer = session.role === 'producer';
  const producerId = `producer:${session.email.trim().toLowerCase()}`;
  const visibleClaims = claims.filter((claim) =>
    isProducer
      ? claim.producerId === producerId
      : claim.buyerEmail.toLowerCase() === session.email.trim().toLowerCase()
  );
  const claimOrders = orders.filter((order) =>
    isProducer
      ? (order.producerId || order.tracking?.producerId) === producerId
      : true
  );

  return isProducer ? (
    <ProducerClaimsInbox
      claims={visibleClaims}
      onRespondClaim={onRespondClaim}
    />
  ) : (
    <BuyerClaims
      session={session}
      orders={claimOrders}
      claims={visibleClaims}
      onSubmitClaim={onSubmitClaim}
    />
  );
};

const BuyerClaims: React.FC<{
  session: UserSession;
  orders: Order[];
  claims: Claim[];
  onSubmitClaim: ClaimsViewProps['onSubmitClaim'];
}> = ({ session, orders, claims, onSubmitClaim }) => {
  const [showForm, setShowForm] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState(orders[0]?.id || '');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [evidence, setEvidence] = useState<ClaimEvidence[]>([]);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList?.length) return;
    setFormError('');
    const next = [...evidence];
    for (const file of Array.from(fileList)) {
      if (next.length >= MAX_EVIDENCE) {
        setFormError(`Puedes adjuntar hasta ${MAX_EVIDENCE} archivos.`);
        break;
      }
      if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
        setFormError('Solo se permiten imágenes y videos.');
        continue;
      }
      if (file.size > MAX_EVIDENCE_BYTES) {
        setFormError('Cada archivo debe pesar 4 MB o menos.');
        continue;
      }
      try {
        next.push(await readEvidenceFile(file));
      } catch (error: unknown) {
        setFormError(
          error instanceof Error ? error.message : 'No se pudo leer el archivo.'
        );
      }
    }
    setEvidence(next);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const order = orders.find((entry) => entry.id === selectedOrderId);
    const producerId = order?.producerId || order?.tracking?.producerId;
    if (!order || !producerId || !subject.trim() || !description.trim()) {
      setFormError('Elige un pedido y completa el asunto y la descripción.');
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      await onSubmitClaim({
        orderId: order.id,
        producerId,
        buyerEmail: session.email.trim().toLowerCase(),
        buyerName: session.name,
        authorName: session.name,
        subject: subject.trim(),
        description: description.trim(),
        evidence,
      });
      setSubject('');
      setDescription('');
      setEvidence([]);
      setShowForm(false);
    } catch (error: unknown) {
      setFormError(error instanceof Error ? error.message : 'No se pudo enviar la reclamación.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 max-w-3xl w-full mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-headline font-bold text-on-surface">
            Reclamaciones y Soporte
          </h1>
          <p className="text-xs md:text-sm text-on-surface-variant">
            Envía fotos o videos del pedido. La finca te responderá aquí.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-2 px-4 py-2.5 bg-primary text-pure-white rounded-xl text-xs md:text-sm font-semibold shadow-sm hover:bg-primary-container active:scale-95 transition-all cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Nueva reclamación</span>
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="bg-pure-white rounded-2xl p-5 shadow-[0_4px_12px_rgba(27,67,50,0.06)] flex flex-col gap-4 border border-outline-variant/30"
        >
          <div className="flex items-center gap-2 text-primary font-headline font-bold text-sm">
            <MessageSquareWarning className="w-5 h-5 text-warm-orange" />
            <span>Registrar incidencia o reclamación</span>
          </div>

          <label className="flex flex-col gap-1.5 text-xs font-semibold text-on-surface">
            Pedido asociado
            <select
              value={selectedOrderId}
              onChange={(event) => setSelectedOrderId(event.target.value)}
              className="h-11 px-3 rounded-xl bg-surface-container-low text-sm font-normal border border-outline-variant/30 outline-none focus:border-forest-green"
            >
              {orders.length === 0 && <option value="">No tienes pedidos para reclamar</option>}
              {orders.map((order) => (
                <option key={order.id} value={order.id}>
                  Pedido #{order.id} · RD$ {order.total.toLocaleString()} ({order.estimatedDelivery})
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-semibold text-on-surface">
            Asunto del reclamo
            <input
              type="text"
              required
              placeholder="Ej. Demora en flete, detalle de calidad, etc."
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              className="h-11 px-3.5 rounded-xl bg-surface-container-low text-sm font-normal border border-outline-variant/30 outline-none focus:border-forest-green"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-semibold text-on-surface">
            Descripción detallada
            <textarea
              required
              rows={3}
              placeholder="Explica qué ocurrió para que la finca pueda responderte."
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="p-3.5 rounded-xl bg-surface-container-low text-sm font-normal border border-outline-variant/30 outline-none focus:border-forest-green resize-none"
            />
          </label>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-on-surface">Fotos y videos</span>
            <label className="h-20 rounded-xl border border-dashed border-outline-variant bg-surface-container-low flex items-center justify-center gap-2 text-xs font-semibold text-forest-green cursor-pointer">
              <ImagePlus className="w-4 h-4" />
              Subir imagen o video
              <input
                type="file"
                accept="image/*,video/*"
                multiple
                className="sr-only"
                onChange={(event) => {
                  void handleFiles(event.target.files);
                  event.target.value = '';
                }}
              />
            </label>
            {evidence.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {evidence.map((item) => (
                  <div key={item.id} className="relative rounded-xl overflow-hidden bg-surface-container aspect-square">
                    {item.mimeType.startsWith('video/') ? (
                      <video src={item.dataUrl} className="w-full h-full object-cover" muted />
                    ) : (
                      <img src={item.dataUrl} alt={item.fileName} className="w-full h-full object-cover" />
                    )}
                    <button
                      type="button"
                      aria-label={`Quitar ${item.fileName}`}
                      onClick={() => setEvidence((current) => current.filter((entry) => entry.id !== item.id))}
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-on-surface/80 text-pure-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {formError && <p role="alert" className="text-xs text-error">{formError}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2.5 rounded-xl bg-surface-container text-xs font-semibold text-on-surface cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || orders.length === 0}
              className="px-5 py-2.5 rounded-xl bg-forest-green hover:bg-primary text-pure-white text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-40"
            >
              {submitting ? 'Enviando...' : 'Enviar reclamación'}
            </button>
          </div>
        </form>
      )}

      <ClaimList claims={claims} emptyTitle="No tienes reclamaciones abiertas" />
    </div>
  );
};

const ProducerClaimsInbox: React.FC<{
  claims: Claim[];
  onRespondClaim: ClaimsViewProps['onRespondClaim'];
}> = ({ claims, onRespondClaim }) => {
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const respond = async (claimId: string) => {
    const response = responses[claimId]?.trim();
    if (!response) {
      setError('Escribe una respuesta concreta para el comprador.');
      return;
    }
    setPendingId(claimId);
    setError('');
    try {
      await onRespondClaim(claimId, response);
      setResponses((current) => ({ ...current, [claimId]: '' }));
    } catch (submitError: unknown) {
      setError(submitError instanceof Error ? submitError.message : 'No se pudo enviar la respuesta.');
    } finally {
      setPendingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-5 max-w-3xl w-full mx-auto">
      <div>
        <h1 className="text-2xl font-headline font-bold text-on-surface">
          Reclamaciones de compradores
        </h1>
        <p className="text-xs md:text-sm text-on-surface-variant">
          Revisa lo que enviaron tus compradores y respóndeles desde aquí. La respuesta les llega en su reclamación.
        </p>
      </div>
      {error && <p role="alert" className="text-xs text-error">{error}</p>}
      <ClaimList
        claims={claims}
        emptyTitle="No hay reclamaciones de tus compradores"
        renderExtra={(claim) =>
          claim.producerResponse ? null : (
            <div className="flex flex-col gap-2 pt-2 border-t border-surface-container">
              <label className="text-xs font-semibold text-on-surface" htmlFor={`reply-${claim.id}`}>
                Respuesta para {claim.buyerName}
              </label>
              <textarea
                id={`reply-${claim.id}`}
                rows={3}
                value={responses[claim.id] || ''}
                onChange={(event) =>
                  setResponses((current) => ({ ...current, [claim.id]: event.target.value }))
                }
                placeholder="Explica la solución: reposición, reembolso, nuevo horario o el motivo de lo ocurrido."
                className="p-3 rounded-xl bg-surface-container-low text-sm border border-outline-variant/30 outline-none focus:border-forest-green resize-none"
              />
              <button
                type="button"
                disabled={pendingId === claim.id}
                onClick={() => void respond(claim.id)}
                className="self-end h-10 px-4 rounded-xl bg-forest-green text-pure-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <Send className="w-3.5 h-3.5" />
                Enviar respuesta al comprador
              </button>
            </div>
          )
        }
      />
    </div>
  );
};

const ClaimList: React.FC<{
  claims: Claim[];
  emptyTitle: string;
  renderExtra?: (claim: Claim) => React.ReactNode;
}> = ({ claims, emptyTitle, renderExtra }) => {
  if (claims.length === 0) {
    return (
      <div className="bg-surface-container-low rounded-2xl p-10 text-center flex flex-col items-center gap-3">
        <div className="w-14 h-14 rounded-full bg-light-green text-forest-green flex items-center justify-center">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h2 className="text-base font-headline font-bold text-on-surface">{emptyTitle}</h2>
        <p className="text-sm text-on-surface-variant max-w-sm">
          Las reclamaciones de los pedidos aparecerán aquí, con sus fotos, videos y respuestas.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {claims.map((claim) => (
        <article
          key={claim.id}
          className="bg-pure-white rounded-2xl p-4 sm:p-5 shadow-[0_4px_12px_rgba(27,67,50,0.06)] flex flex-col gap-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-leaf-green">Reclamo #{claim.id.slice(-6)}</span>
                <span aria-hidden="true">·</span>
                <span className="text-on-surface-variant">Pedido: {claim.orderId}</span>
              </div>
              <h3 className="text-base font-headline font-bold text-on-surface mt-0.5">
                {claim.subject}
              </h3>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold capitalize inline-flex items-center gap-1 ${
                claim.status === 'resuelto'
                  ? 'bg-light-green text-forest-green'
                  : 'bg-warm-orange/15 text-warm-orange'
              }`}
            >
              {claim.status === 'resuelto' ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5" />
              )}
              {claim.status === 'resuelto' ? 'respondido' : 'pendiente'}
            </span>
          </div>
          <p className="text-sm text-on-surface-variant leading-relaxed">{claim.description}</p>
          {claim.evidence.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {claim.evidence.map((item) =>
                item.mimeType.startsWith('video/') ? (
                  <video key={item.id} src={item.dataUrl} controls className="w-full aspect-square rounded-xl bg-black object-cover" />
                ) : (
                  <img key={item.id} src={item.dataUrl} alt={item.fileName} className="w-full aspect-square rounded-xl object-cover" />
                )
              )}
            </div>
          )}
          {claim.producerResponse && (
            <div className="rounded-xl bg-light-green/50 p-3">
              <p className="text-xs font-semibold text-forest-green">
                Respuesta de {claim.responderName || 'la finca'}
              </p>
              <p className="mt-1 text-sm text-on-surface">{claim.producerResponse}</p>
              {claim.respondedAt && (
                <p className="mt-1 text-[11px] text-on-surface-variant">{claim.respondedAt}</p>
              )}
            </div>
          )}
          <div className="flex items-center justify-between text-xs text-on-surface-variant pt-2 border-t border-surface-container">
            <span>Iniciado por {claim.authorName}</span>
            <span className="tabular-nums">{claim.createdAt}</span>
          </div>
          {renderExtra?.(claim)}
        </article>
      ))}
    </div>
  );
};
