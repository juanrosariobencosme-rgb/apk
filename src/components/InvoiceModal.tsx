import React, { useRef } from 'react';
import { Download, Printer, X } from 'lucide-react';
import { Order } from '../types';
import { formatCurrency } from '../utils/format';
import { getWarrantyPolicyDescription } from '../utils/warranty';

interface InvoiceModalProps {
  order: Order | null;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({ order, onClose }) => {
  const invoiceRef = useRef<HTMLDivElement | null>(null);

  if (!order) return null;

  // Format date as DD/MM/YY
  const dateObj = new Date();
  const day = String(dateObj.getDate()).padStart(2, '0');
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const year = String(dateObj.getFullYear()).slice(-2);
  const formattedDate = `${day}/${month}/${year}`;

  const padOrderNumber = (id: string) => {
    const numericOnly = id.replace(/\D/g, '');
    if (!numericOnly) return id.toUpperCase();
    return numericOnly.padStart(5, '0').slice(-5);
  };

  const invoiceNumber = padOrderNumber(order.id);

  // Minimum 8 rows to match the reference invoice sheet appearance
  const totalDisplayRows = Math.max(8, order.items.length);
  const emptyRowsCount = totalDisplayRows - order.items.length;

  const paymentMethodLabel =
    order.paymentMethod === 'contra_entrega'
      ? 'PAGO CONTRA ENTREGA'
      : order.paymentMethod === 'transferencia'
      ? 'TRANSFERENCIA (DATOS POR COORDINAR)'
      : order.paymentMethod === 'credito'
      ? 'PAGO A CRÉDITO'
      : 'TARJETA (COBRO POR COORDINAR)';

  const deliveryMethodLabel =
    order.deliveryMethod === 'domicilio' ? 'ENVÍO A DOMICILIO' : 'RETIRO DIRECTO EN FINCA';

  const handlePrint = () => {
    const printContent = invoiceRef.current;
    if (!printContent) return;

    // Use a hidden iframe to print without window.open
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = 'none';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      window.print();
      return;
    }

    doc.open();
    doc.write(`
      <!DOCTYPE html>
      <html lang="es">
        <head>
          <meta charset="utf-8" />
          <title>Factura-${order.id}</title>
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; }
            body { background: #fff; color: #111; padding: 24px; font-size: 13px; }
            .invoice-box { max-width: 780px; margin: 0 auto; border: 1px solid #ccc; padding: 20px; }
            .header-table { width: 100%; margin-bottom: 16px; border-collapse: collapse; }
            .header-table td { vertical-align: middle; }
            .logo-img { height: 75px; object-fit: contain; }
            .factura-title { font-size: 32px; font-weight: 900; letter-spacing: 1px; text-align: right; }
            .info-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
            .info-table td { border: 1px solid #bfbfbf; padding: 6px 10px; font-size: 12px; }
            .info-label { font-weight: bold; width: 130px; background: #fafafa; }
            .num-red { color: #d32f2f; font-weight: bold; font-family: monospace; font-size: 14px; }
            .items-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
            .items-table th { background-color: #0070ba; color: #ffffff; padding: 8px 10px; font-size: 12px; font-weight: bold; text-align: left; border: 1px solid #005a96; }
            .items-table td { border: 1px solid #bfbfbf; padding: 8px 10px; font-size: 12px; }
            .text-center { text-align: center; }
            .text-right { text-align: right; }
            .footer-table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            .footer-table td { vertical-align: top; }
            .pay-header { background-color: #f5a623; color: #111; font-weight: 800; font-size: 12px; padding: 8px 10px; text-align: center; letter-spacing: 0.5px; }
            .pay-body { border: 1px solid #bfbfbf; border-top: none; padding: 12px; font-size: 11px; line-height: 1.6; min-height: 110px; }
            .green-box { background-color: #43a047; color: #ffffff; font-weight: bold; font-size: 12px; padding: 6px 12px; border: 1px solid #388e3c; }
            .white-box { border: 1px solid #bfbfbf; padding: 6px 12px; font-size: 12px; font-weight: bold; text-align: right; }
            .firma-box { margin-top: 35px; border-top: 1px solid #555; width: 220px; float: right; text-align: center; font-size: 12px; font-weight: bold; padding-top: 6px; }
            @media print {
              body { padding: 0; }
              .invoice-box { border: none; padding: 0; }
            }
          </style>
        </head>
        <body>
          <div class="invoice-box">
            ${printContent.innerHTML}
          </div>
        </body>
      </html>
    `);
    doc.close();

    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.print();
      } finally {
        setTimeout(() => {
          if (document.body.contains(iframe)) {
            document.body.removeChild(iframe);
          }
        }, 1500);
      }
    }, 300);
  };

  const handleDownloadHtml = () => {
    const invoiceBox = invoiceRef.current;
    if (!invoiceBox) return;

    const htmlContent = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Factura-${order.id}-Mano-a-Mano</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; }
    body { background: #f4f6f8; padding: 30px 15px; color: #111; font-size: 13px; }
    .invoice-wrapper { max-width: 780px; margin: 0 auto; background: #fff; border: 1px solid #ccc; padding: 25px; box-shadow: 0 4px 12px rgba(0,0,0,0.08); }
    .header-table { width: 100%; margin-bottom: 16px; border-collapse: collapse; }
    .header-table td { vertical-align: middle; }
    .logo-img { height: 75px; object-fit: contain; }
    .factura-title { font-size: 32px; font-weight: 900; letter-spacing: 1px; text-align: right; }
    .info-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    .info-table td { border: 1px solid #bfbfbf; padding: 6px 10px; font-size: 12px; }
    .info-label { font-weight: bold; width: 130px; background: #fafafa; }
    .num-red { color: #d32f2f; font-weight: bold; font-family: monospace; font-size: 14px; }
    .items-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
    .items-table th { background-color: #0070ba; color: #ffffff; padding: 8px 10px; font-size: 12px; font-weight: bold; text-align: left; border: 1px solid #005a96; }
    .items-table td { border: 1px solid #bfbfbf; padding: 8px 10px; font-size: 12px; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .footer-table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    .footer-table td { vertical-align: top; }
    .pay-header { background-color: #f5a623; color: #111; font-weight: 800; font-size: 12px; padding: 8px 10px; text-align: center; letter-spacing: 0.5px; }
    .pay-body { border: 1px solid #bfbfbf; border-top: none; padding: 12px; font-size: 11px; line-height: 1.6; min-height: 110px; }
    .green-box { background-color: #43a047; color: #ffffff; font-weight: bold; font-size: 12px; padding: 6px 12px; border: 1px solid #388e3c; }
    .white-box { border: 1px solid #bfbfbf; padding: 6px 12px; font-size: 12px; font-weight: bold; text-align: right; }
    .firma-box { margin-top: 35px; border-top: 1px solid #555; width: 220px; float: right; text-align: center; font-size: 12px; font-weight: bold; padding-top: 6px; }
    @media print {
      body { background: #fff; padding: 0; }
      .invoice-wrapper { border: none; box-shadow: none; padding: 0; }
    }
  </style>
</head>
<body>
  <div class="invoice-wrapper">
    ${invoiceBox.innerHTML}
  </div>
</body>
</html>`;

    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Factura-${order.id}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Factura oficial"
      onClick={onClose}
    >
      <div
        className="bg-pure-white w-full max-w-3xl rounded-2xl shadow-2xl p-4 sm:p-6 my-auto flex flex-col gap-4 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Controls */}
        <div className="flex items-center justify-between pb-3 border-b border-surface-container gap-2">
          <div className="flex items-center gap-2">
            <span className="text-base font-headline font-bold text-on-surface">
              Factura Comercial #{order.id}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-on-surface inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Imprimir o Guardar como PDF"
            >
              <Printer className="w-4 h-4 text-forest-green" />
              <span className="hidden sm:inline">Imprimir / PDF</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadHtml}
              className="px-3.5 py-2 rounded-xl bg-forest-green hover:bg-primary text-pure-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
              title="Descargar factura"
            >
              <Download className="w-4 h-4" />
              <span>Descargar</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant cursor-pointer ml-1 shrink-0"
              aria-label="Cerrar modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Container Matching image_04da4c7c.png */}
        <div
          ref={invoiceRef}
          className="bg-pure-white p-3 sm:p-5 border border-outline-variant/60 rounded-xl text-black select-text"
          style={{ fontFamily: 'Arial, sans-serif' }}
        >
          {/* Header Row: Logo on Left, FACTURA on Right */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center">
              <img
                src="/logo-de-mano-en-mano.jpg"
                alt="De Mano en Mano Marketplace"
                className="h-16 sm:h-20 w-auto object-contain"
              />
            </div>
            <div className="text-right">
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-wide text-black uppercase">
                FACTURA
              </h1>
            </div>
          </div>

          {/* Details Grid: Left: Factura A / Teléfono / Dirección, Right: Detalles de la factura / Número / Fecha */}
          <div className="grid grid-cols-1 md:grid-cols-2 border border-neutral-400 mb-3 text-xs">
            {/* Left Column */}
            <div className="divide-y divide-neutral-400 border-b md:border-b-0 md:border-r border-neutral-400">
              <div className="grid grid-cols-12 p-1.5 sm:p-2 bg-neutral-50/50">
                <span className="col-span-4 font-bold text-neutral-800 uppercase">
                  FACTURA A:
                </span>
                <span className="col-span-8 font-semibold text-neutral-900 truncate">
                  {order.buyerName || 'No indicado'}
                </span>
              </div>
              <div className="grid grid-cols-12 p-1.5 sm:p-2">
                <span className="col-span-4 font-bold text-neutral-800 uppercase">
                  TELÉFONO:
                </span>
                <span className="col-span-8 text-neutral-900 font-mono">
                  {order.buyerPhone || 'No indicado'}
                </span>
              </div>
              <div className="grid grid-cols-12 p-1.5 sm:p-2">
                <span className="col-span-4 font-bold text-neutral-800 uppercase">
                  DIRECCIÓN:
                </span>
                <span className="col-span-8 text-neutral-900">
                  {[order.buyerAddress, order.municipality, order.province].filter(Boolean).join(', ') || 'No indicado'}
                </span>
              </div>
            </div>

            {/* Right Column */}
            <div className="divide-y divide-neutral-400">
              <div className="p-1.5 sm:p-2 font-bold text-neutral-800 uppercase text-center bg-neutral-50/50">
                DETALLES DE LA FACTURA
              </div>
              <div className="grid grid-cols-12 p-1.5 sm:p-2">
                <span className="col-span-5 font-bold text-neutral-800 uppercase">
                  NÚMERO:
                </span>
                <span className="col-span-7 font-mono font-bold text-red-600 text-sm">
                  {invoiceNumber}
                </span>
              </div>
              <div className="grid grid-cols-12 p-1.5 sm:p-2">
                <span className="col-span-5 font-bold text-neutral-800 uppercase">
                  FECHA:
                </span>
                <span className="col-span-7 text-neutral-900 font-medium">
                  {formattedDate}
                </span>
              </div>
            </div>
          </div>

          {/* Table: Blue Header matching image_04da4c7c.png */}
          <div className="overflow-x-auto border border-neutral-400 mb-4">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-[#0070ba] text-white uppercase text-[11px] font-bold">
                  <th className="border border-[#005a96] p-2 text-center w-12">NO</th>
                  <th className="border border-[#005a96] p-2 text-left">SERVICIO / PRODUCTO</th>
                  <th className="border border-[#005a96] p-2 text-center w-16">CANT</th>
                  <th className="border border-[#005a96] p-2 text-right w-24">PRECIO</th>
                  <th className="border border-[#005a96] p-2 text-right w-28">TOTAL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300">
                {order.items.map((item, idx) => (
                  <tr key={item.productId || idx} className="hover:bg-neutral-50">
                    <td className="border border-neutral-300 p-2 text-center text-neutral-600 font-mono">
                      {idx + 1}
                    </td>
                    <td className="border border-neutral-300 p-2 text-neutral-900 font-medium">
                      {item.productName}
                      <span className="text-[10px] text-neutral-500 block">
                        Origen: {item.producerName || 'Finca asociada'}
                      </span>
                      {item.warrantyPolicy && (
                        <span className="text-[10px] text-neutral-500 block">
                          Garantía: {getWarrantyPolicyDescription(item.warrantyPolicy, item.warrantyCustomTerms)}
                        </span>
                      )}
                    </td>
                    <td className="border border-neutral-300 p-2 text-center text-neutral-800 font-mono">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="border border-neutral-300 p-2 text-right text-neutral-800 font-mono">
                      {formatCurrency(item.unitPrice)}
                    </td>
                    <td className="border border-neutral-300 p-2 text-right text-neutral-900 font-bold font-mono">
                      {formatCurrency(item.subtotal)}
                    </td>
                  </tr>
                ))}

                {/* Delivery Fee Row if applicable */}
                {order.deliveryCost > 0 && (
                  <tr className="bg-neutral-50/50">
                    <td className="border border-neutral-300 p-2 text-center text-neutral-600 font-mono">
                      {order.items.length + 1}
                    </td>
                    <td className="border border-neutral-300 p-2 text-neutral-900 font-medium">
                      Servicio de Flete y Transporte Agrícola
                      <span className="text-[10px] text-neutral-500 block">
                        {order.deliveryDistanceKm?.toFixed(2) || 'Distancia estimada'} km × RD$ {order.freightRatePerKm || 75}/km
                      </span>
                    </td>
                    <td className="border border-neutral-300 p-2 text-center text-neutral-800 font-mono">
                      1 flete
                    </td>
                    <td className="border border-neutral-300 p-2 text-right text-neutral-800 font-mono">
                      {formatCurrency(order.deliveryCost)}
                    </td>
                    <td className="border border-neutral-300 p-2 text-right text-neutral-900 font-bold font-mono">
                      {formatCurrency(order.deliveryCost)}
                    </td>
                  </tr>
                )}
                {(order.warrantyFee || 0) > 0 && (
                  <tr className="bg-neutral-50/50">
                    <td className="border border-neutral-300 p-2 text-center text-neutral-600 font-mono">
                      {order.items.length + (order.deliveryCost > 0 ? 2 : 1)}
                    </td>
                    <td className="border border-neutral-300 p-2 text-neutral-900 font-medium">
                      Protección de garantía
                      <span className="text-[10px] text-neutral-500 block">
                        Recargo aceptado por el comprador
                      </span>
                    </td>
                    <td className="border border-neutral-300 p-2 text-center text-neutral-800 font-mono">
                      1 servicio
                    </td>
                    <td className="border border-neutral-300 p-2 text-right text-neutral-800 font-mono">
                      {formatCurrency(order.warrantyFee || 0)}
                    </td>
                    <td className="border border-neutral-300 p-2 text-right text-neutral-900 font-bold font-mono">
                      {formatCurrency(order.warrantyFee || 0)}
                    </td>
                  </tr>
                )}

                {/* Empty Filler Rows to match physical printed invoice look */}
                {Array.from({ length: Math.max(1, emptyRowsCount - (order.deliveryCost > 0 ? 1 : 0)) }).map(
                  (_, i) => (
                    <tr key={`empty-${i}`} className="h-7">
                      <td className="border border-neutral-300 p-2 text-center text-neutral-300">
                        {order.items.length + (order.deliveryCost > 0 ? 2 : 1) + i}
                      </td>
                      <td className="border border-neutral-300 p-2"></td>
                      <td className="border border-neutral-300 p-2"></td>
                      <td className="border border-neutral-300 p-2"></td>
                      <td className="border border-neutral-300 p-2"></td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>

          {/* Bottom Grid: Left: INFORMACIÓN DE PAGO (Amber/Yellow banner), Right: Subtotal/IVA/Total (Green boxes) */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
            {/* Payment Info Box (Left) */}
            <div className="md:col-span-7 border border-neutral-400 rounded-xs overflow-hidden">
              <div className="bg-[#f5a623] text-black font-extrabold uppercase text-xs py-1.5 px-3 text-center tracking-wider">
                INFORMACIÓN DE PAGO
              </div>
              <div className="p-3 text-[11px] text-neutral-800 space-y-1.5 leading-relaxed bg-neutral-50/30">
                <div className="flex justify-between">
                  <span className="font-bold text-neutral-900">MÉTODO:</span>
                  <span className="font-semibold text-neutral-800">{paymentMethodLabel}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-bold text-neutral-900">TIPO DE ENTREGA:</span>
                  <span>{deliveryMethodLabel}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-bold text-neutral-900">ESTADO DEL PEDIDO:</span>
                  <span className="font-bold uppercase text-[#0070ba]">
                    {order.status === 'completado' ? 'ENTREGADO' : 'CONFIRMADO / EN TRÁMITE'}
                  </span>
                </div>
                <div className="text-[10px] text-neutral-500 pt-1 border-t border-neutral-200">
                  Comercio agrícola directo · República Dominicana · Gracias por apoyar la producción local.
                </div>
              </div>
            </div>

            {/* Totals & Signature (Right) */}
            <div className="md:col-span-5 flex flex-col gap-3">
              <div className="border border-neutral-400 text-xs overflow-hidden">
                <div className="grid grid-cols-12 border-b border-neutral-400">
                  <div className="col-span-6 bg-[#43a047] text-white font-bold p-1.5 text-right uppercase border-r border-[#388e3c]">
                    SUBTOTAL:
                  </div>
                  <div className="col-span-6 p-1.5 text-right font-mono font-semibold text-neutral-900 bg-white">
                    {formatCurrency(order.subtotal + order.deliveryCost + (order.warrantyFee || 0))}
                  </div>
                </div>

                <div className="grid grid-cols-12 border-b border-neutral-400">
                  <div className="col-span-6 bg-[#43a047] text-white font-bold p-1.5 text-right uppercase border-r border-[#388e3c]">
                    I.V.A.:
                  </div>
                  <div className="col-span-6 p-1.5 text-right font-mono text-neutral-700 bg-white">
                    RD$ 0.00
                  </div>
                </div>

                <div className="grid grid-cols-12">
                  <div className="col-span-6 bg-[#43a047] text-white font-extrabold p-2 text-right uppercase border-r border-[#388e3c]">
                    TOTAL:
                  </div>
                  <div className="col-span-6 p-2 text-right font-mono font-extrabold text-sm text-neutral-900 bg-white">
                    {formatCurrency(order.total)}
                  </div>
                </div>
              </div>

              {/* Signature Line matching image_04da4c7c.png */}
              <div className="pt-6 pr-2">
                <div className="border-t border-neutral-700 pt-1 text-center">
                  <span className="text-[11px] font-bold text-neutral-800 tracking-wider">
                    FIRMA:
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer info message */}
        <div className="flex items-center justify-between text-xs text-on-surface-variant pt-2">
          <span>Esta factura es un comprobante de compra emitido directamente por el productor.</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-surface-container text-xs font-semibold text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
