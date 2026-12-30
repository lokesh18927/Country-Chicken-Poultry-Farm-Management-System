import React from 'react';
import { SaleInvoiceDto } from '../../services/operationsApi';
import { Language } from '../../types/poultry';
import { formatDateIN, formatINR, formatNumberIN } from '../../utils/formatters';

export interface ReceiptFarmInfo {
  name: string;
  location?: string;
  district?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getReceiptLabels(lang: Language) {
  if (lang === 'mr') {
    return {
      brandSub: 'देशी कुक्कुटपालन फार्म',
      billTitle: 'विक्री बिल (80mm)',
      customerBillTitle: 'ग्राहक एकत्रित बिल (80mm)',
      invoiceNo: 'बिल क्र.',
      date: 'दिनांक',
      customer: 'ग्राहक',
      phone: 'मोबाईल',
      period: 'कालावधी',
      billsCount: 'एकूण बिले',
      item: 'तपशील',
      qty: 'नग/वजन',
      rate: 'दर',
      amount: 'रक्कम',
      eggsUnit: 'अंडी',
      birdsUnit: 'पक्षी',
      subtotal: 'एकूण',
      discount: 'सवलत',
      netTotal: 'निव्वळ देय रक्कम',
      paidAmount: 'मिळालेली रक्कम (Paid)',
      balanceDue: 'बाकी रक्कम (Pending)',
      payment: 'पेमेंट',
      mode: 'प्रकार',
      status: 'स्थिती',
      ref: 'संदर्भ / UTR',
      paidBy: 'नोंद करणारे',
      cancelled: '*** रद्द केलेले बिल ***',
      reason: 'कारण',
      thankYou: 'धन्यवाद! पुन्हा भेट द्या.',
      footerNote: 'DeshiFlock — संगणकीकृत पावती',
    };
  }
  return {
    brandSub: 'Country Chicken Poultry Farm',
    billTitle: 'SALES RECEIPT (80mm)',
    customerBillTitle: 'CUSTOMER BILL (80mm)',
    invoiceNo: 'Bill No',
    date: 'Date',
    customer: 'Customer',
    phone: 'Phone',
    period: 'Period',
    billsCount: 'Invoices',
    item: 'Item',
    qty: 'Qty/Wt',
    rate: 'Rate',
    amount: 'Amount',
    eggsUnit: 'eggs',
    birdsUnit: 'birds',
    subtotal: 'Subtotal',
    discount: 'Discount',
    netTotal: 'NET TOTAL',
    paidAmount: 'Paid Amount',
    balanceDue: 'Balance Due',
    payment: 'Payment',
    mode: 'Mode',
    status: 'Status',
    ref: 'Ref / UTR',
    paidBy: 'Billed By',
    cancelled: '*** CANCELLED INVOICE ***',
    reason: 'Reason',
    thankYou: 'Thank you for your business!',
    footerNote: 'DeshiFlock — Computer Generated Receipt',
  };
}

function computeLineDetails(invoice: SaleInvoiceDto, labels: ReturnType<typeof getReceiptLabels>) {
  const isWeight = invoice.saleType === 'birds' && invoice.birdSaleMethod === 'weight';
  const billableQty = isWeight && invoice.weightKg ? invoice.weightKg : invoice.quantity;
  const subtotal = Number((billableQty * invoice.rate).toFixed(2));
  const discount = Number(invoice.discount || 0);
  const sexLabel =
    invoice.saleType === 'birds' && invoice.birdSexCategory
      ? invoice.birdSexCategory === 'male'
        ? labels.birdsUnit === 'पक्षी'
          ? 'नर (Male)'
          : 'Male'
        : invoice.birdSexCategory === 'female'
          ? labels.birdsUnit === 'पक्षी'
            ? 'मादी (Female)'
            : 'Female'
          : invoice.birdSexCategory === 'chick'
            ? labels.birdsUnit === 'पक्षी'
              ? 'पिल्ले (Chick)'
              : 'Chick'
            : ''
      : '';
  const itemDesc =
    invoice.saleType === 'eggs'
      ? `Eggs (${invoice.eggGrade ?? 'standard'})`
      : `Live Birds${sexLabel ? ` [${sexLabel}]` : ''}${invoice.batchCode ? ` · ${invoice.batchCode}` : ''}`;
  const qtyLabel = isWeight && invoice.weightKg
    ? `${invoice.weightKg} kg (${invoice.quantity} ${labels.birdsUnit})`
    : `${formatNumberIN(invoice.quantity)} ${invoice.saleType === 'eggs' ? labels.eggsUnit : labels.birdsUnit}`;
  const rateLabel = isWeight
    ? `₹${invoice.rate}/kg`
    : `₹${invoice.rate}`;

  return { itemDesc, qtyLabel, rateLabel, subtotal, discount };
}

function buildReceiptHtml(
  invoice: SaleInvoiceDto,
  farm: ReceiptFarmInfo,
  lang: Language
): string {
  const l = getReceiptLabels(lang);
  const { itemDesc, qtyLabel, rateLabel, subtotal, discount } = computeLineDetails(invoice, l);
  const locationLine = [farm.location, farm.district].filter(Boolean).join(', ');
  const payMode = invoice.paymentMode.replace(/_/g, ' ').toUpperCase();
  const payStatus = invoice.paymentStatus.toUpperCase();
  const dateText = formatDateIN(invoice.date, lang);

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(invoice.invoiceNumber)}</title>
  <style>
    @page {
      size: 80mm auto;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      width: 80mm;
      background: #fff;
      color: #000;
      font-family: "IBM Plex Mono", "Courier New", "Noto Sans Devanagari", monospace;
      font-size: 11px;
      line-height: 1.38;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .receipt {
      width: 72mm;
      margin: 0 auto;
      padding: 3mm 0 6mm;
      page-break-inside: avoid;
      break-inside: avoid;
      page-break-after: avoid;
      break-after: avoid;
    }
    .center { text-align: center; }
    .right { text-align: right; }
    .bold { font-weight: 700; }
    .title {
      font-size: 15px;
      font-weight: 800;
      letter-spacing: 0.3px;
    }
    .farm {
      font-size: 12px;
      font-weight: 700;
      margin-top: 2px;
    }
    .sub {
      font-size: 10px;
      color: #111;
    }
    .badge {
      display: inline-block;
      margin-top: 4px;
      padding: 1px 6px;
      border: 1px solid #000;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.5px;
    }
    .hr {
      border: 0;
      border-top: 1px dashed #000;
      margin: 6px 0;
    }
    .hr-solid {
      border: 0;
      border-top: 1.5px solid #000;
      margin: 6px 0;
    }
    .row {
      display: flex;
      justify-content: space-between;
      gap: 6px;
      margin: 2px 0;
    }
    .row span:last-child {
      text-align: right;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 2px 0;
    }
    th {
      font-size: 10px;
      font-weight: 700;
      border-bottom: 1px dashed #000;
      padding: 3px 0;
      text-align: left;
    }
    th.right, td.right { text-align: right; }
    td {
      font-size: 11px;
      padding: 4px 0;
      vertical-align: top;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      font-size: 14px;
      font-weight: 800;
      padding: 2px 0;
    }
    .cancelled {
      border: 1.5px solid #000;
      padding: 3px 4px;
      margin: 6px 0;
      font-size: 11px;
      font-weight: 800;
      text-align: center;
    }
    .footer {
      margin-top: 8px;
      text-align: center;
      font-size: 10px;
    }
    .cut-space {
      height: 6mm;
    }
  </style>
</head>
<body>
  <div class="receipt">
    <div class="center">
      <div class="title">DeshiFlock</div>
      <div class="farm">${escapeHtml(farm.name)}</div>
      ${locationLine ? `<div class="sub">${escapeHtml(locationLine)}</div>` : `<div class="sub">${escapeHtml(l.brandSub)}</div>`}
      <div class="badge">${escapeHtml(l.billTitle)}</div>
    </div>

    ${invoice.invoiceStatus === 'cancelled'
      ? `<div class="cancelled">${escapeHtml(l.cancelled)}${invoice.cancellationReason ? `<div style="font-weight:400;font-size:9px;margin-top:2px;">${escapeHtml(l.reason)}: ${escapeHtml(invoice.cancellationReason)}</div>` : ''}</div>`
      : ''}

    <hr class="hr" />

    <div class="row">
      <span>${escapeHtml(l.invoiceNo)}:</span>
      <span class="bold">${escapeHtml(invoice.invoiceNumber)}</span>
    </div>
    <div class="row">
      <span>${escapeHtml(l.date)}:</span>
      <span>${escapeHtml(dateText)}</span>
    </div>
    <div class="row">
      <span>${escapeHtml(l.customer)}:</span>
      <span class="bold">${escapeHtml(invoice.customerName)}</span>
    </div>

    <hr class="hr" />

    <table>
      <thead>
        <tr>
          <th>${escapeHtml(l.item)}</th>
          <th class="right">${escapeHtml(l.rate)}</th>
          <th class="right">${escapeHtml(l.amount)}</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <div class="bold">${escapeHtml(itemDesc)}</div>
            <div class="sub">${escapeHtml(qtyLabel)}</div>
          </td>
          <td class="right">${escapeHtml(rateLabel)}</td>
          <td class="right bold">${escapeHtml(formatINR(subtotal))}</td>
        </tr>
      </tbody>
    </table>

    <hr class="hr" />

    <div class="row">
      <span>${escapeHtml(l.subtotal)}:</span>
      <span>${escapeHtml(formatINR(subtotal))}</span>
    </div>
    ${discount > 0 ? `<div class="row"><span>${escapeHtml(l.discount)}:</span><span>- ${escapeHtml(formatINR(discount))}</span></div>` : ''}

    <hr class="hr-solid" />
    <div class="total-row">
      <span>${escapeHtml(l.netTotal)}</span>
      <span>${escapeHtml(formatINR(invoice.totalAmount))}</span>
    </div>
    <hr class="hr-solid" />

    <div class="row">
      <span>${escapeHtml(l.mode)}:</span>
      <span class="bold">${escapeHtml(payMode)}</span>
    </div>
    <div class="row">
      <span>${escapeHtml(l.status)}:</span>
      <span class="bold">${escapeHtml(payStatus)}</span>
    </div>
    ${invoice.paymentReference ? `<div class="row"><span>${escapeHtml(l.ref)}:</span><span>${escapeHtml(invoice.paymentReference)}</span></div>` : ''}
    ${invoice.actorName ? `<div class="row"><span>${escapeHtml(l.paidBy)}:</span><span>${escapeHtml(invoice.actorName)}</span></div>` : ''}

    <hr class="hr" />
    <div class="footer">
      <div class="bold">${escapeHtml(l.thankYou)}</div>
      <div class="sub" style="margin-top:2px;">${escapeHtml(l.footerNote)}</div>
    </div>
    <div class="cut-space"></div>
  </div>
</body>
</html>`;
}

/**
 * Prints a single 80mm thermal receipt via an isolated hidden iframe so
 * only the receipt prints (no sidebar, modal backdrop, or extra pages).
 */
export function printThermalReceipt(
  invoice: SaleInvoiceDto,
  farm: ReceiptFarmInfo,
  lang: Language
): void {
  const html = buildReceiptHtml(invoice, farm, lang);
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '80mm';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1000);
  };

  const doc = iframe.contentDocument ?? iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    cleanup();
    window.print();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const win = iframe.contentWindow;
  const triggerPrint = () => {
    try {
      win.focus();
      win.print();
    } finally {
      cleanup();
    }
  };

  // Allow layout/fonts to settle briefly before opening the single print dialog.
  window.setTimeout(triggerPrint, 180);
}

interface ThermalReceiptProps {
  invoice: SaleInvoiceDto;
  farm: ReceiptFarmInfo;
  lang: Language;
}

export const ThermalReceipt: React.FC<ThermalReceiptProps> = ({ invoice, farm, lang }) => {
  const l = getReceiptLabels(lang);
  const { itemDesc, qtyLabel, rateLabel, subtotal, discount } = computeLineDetails(invoice, l);
  const locationLine = [farm.location, farm.district].filter(Boolean).join(', ');

  return (
    <div className="thermal-receipt-80mm mx-auto w-[302px] max-w-full bg-white text-black font-mono text-[11px] leading-snug border border-dashed border-slate-300 shadow-sm px-4 py-4 rounded-sm">
      <div className="text-center">
        <div className="text-[15px] font-extrabold tracking-wide">DeshiFlock</div>
        <div className="text-xs font-bold mt-0.5">{farm.name}</div>
        <div className="text-[10px] text-slate-700">{locationLine || l.brandSub}</div>
        <div className="inline-block mt-1.5 px-2 py-0.5 border border-black text-[10px] font-bold tracking-wider">
          {l.billTitle}
        </div>
      </div>

      {invoice.invoiceStatus === 'cancelled' && (
        <div className="my-2 border border-black py-1 px-2 text-center text-[11px] font-extrabold">
          <div>{l.cancelled}</div>
          {invoice.cancellationReason && (
            <div className="font-normal text-[10px] mt-0.5">
              {l.reason}: {invoice.cancellationReason}
            </div>
          )}
        </div>
      )}

      <hr className="border-0 border-t border-dashed border-black my-2" />

      <div className="space-y-0.5">
        <div className="flex justify-between gap-2">
          <span>{l.invoiceNo}:</span>
          <span className="font-bold">{invoice.invoiceNumber}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>{l.date}:</span>
          <span>{formatDateIN(invoice.date, lang)}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>{l.customer}:</span>
          <span className="font-bold text-right">{invoice.customerName}</span>
        </div>
      </div>

      <hr className="border-0 border-t border-dashed border-black my-2" />

      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-dashed border-black text-[10px]">
            <th className="py-1 text-left font-bold">{l.item}</th>
            <th className="py-1 text-right font-bold">{l.rate}</th>
            <th className="py-1 text-right font-bold">{l.amount}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="py-1.5 align-top">
              <div className="font-bold">{itemDesc}</div>
              <div className="text-[10px] text-slate-700">{qtyLabel}</div>
            </td>
            <td className="py-1.5 text-right align-top whitespace-nowrap">{rateLabel}</td>
            <td className="py-1.5 text-right align-top font-bold whitespace-nowrap">
              {formatINR(subtotal)}
            </td>
          </tr>
        </tbody>
      </table>

      <hr className="border-0 border-t border-dashed border-black my-2" />

      <div className="space-y-0.5">
        <div className="flex justify-between">
          <span>{l.subtotal}:</span>
          <span>{formatINR(subtotal)}</span>
        </div>
        {discount > 0 && (
          <div className="flex justify-between">
            <span>{l.discount}:</span>
            <span>- {formatINR(discount)}</span>
          </div>
        )}
      </div>

      <hr className="border-0 border-t-2 border-black my-2" />
      <div className="flex justify-between items-center text-[14px] font-extrabold">
        <span>{l.netTotal}</span>
        <span>{formatINR(invoice.totalAmount)}</span>
      </div>
      <hr className="border-0 border-t-2 border-black my-2" />

      <div className="space-y-0.5">
        <div className="flex justify-between">
          <span>{l.mode}:</span>
          <span className="font-bold uppercase">{invoice.paymentMode.replace('_', ' ')}</span>
        </div>
        <div className="flex justify-between">
          <span>{l.status}:</span>
          <span className="font-bold uppercase">{invoice.paymentStatus}</span>
        </div>
        {invoice.paymentReference && (
          <div className="flex justify-between gap-2">
            <span>{l.ref}:</span>
            <span className="text-right break-all">{invoice.paymentReference}</span>
          </div>
        )}
        {invoice.actorName && (
          <div className="flex justify-between gap-2">
            <span>{l.paidBy}:</span>
            <span className="text-right">{invoice.actorName}</span>
          </div>
        )}
      </div>

      <hr className="border-0 border-t border-dashed border-black my-2" />
      <div className="text-center text-[10px]">
        <div className="font-bold">{l.thankYou}</div>
        <div className="text-slate-600 mt-0.5">{l.footerNote}</div>
      </div>
    </div>
  );
};

// ===================== COMBINED CUSTOMER 80mm BILL =====================

function computeCustomerTotals(invoices: SaleInvoiceDto[], labels: ReturnType<typeof getReceiptLabels>) {
  let subtotal = 0;
  let totalDiscount = 0;
  let netTotal = 0;
  let paidAmount = 0;
  let balanceDue = 0;

  const lines = invoices.map((inv) => {
    const line = computeLineDetails(inv, labels);
    subtotal += line.subtotal;
    totalDiscount += line.discount;
    netTotal += Number(inv.totalAmount);
    if (inv.paymentStatus === 'paid') {
      paidAmount += Number(inv.totalAmount);
    } else {
      balanceDue += Number(inv.totalAmount);
    }
    return { inv, ...line };
  });

  return {
    lines,
    subtotal: Number(subtotal.toFixed(2)),
    totalDiscount: Number(totalDiscount.toFixed(2)),
    netTotal: Number(netTotal.toFixed(2)),
    paidAmount: Number(paidAmount.toFixed(2)),
    balanceDue: Number(balanceDue.toFixed(2)),
  };
}

function buildCustomerReceiptHtml(
  customerName: string,
  customerPhone: string | undefined,
  invoices: SaleInvoiceDto[],
  farm: ReceiptFarmInfo,
  lang: Language,
  periodLabel: string
): string {
  const l = getReceiptLabels(lang);
  const { lines, subtotal, totalDiscount, netTotal, paidAmount, balanceDue } =
    computeCustomerTotals(invoices, l);
  const locationLine = [farm.location, farm.district].filter(Boolean).join(', ');
  const printedAt = new Date().toLocaleDateString(lang === 'mr' ? 'mr-IN' : 'en-IN');

  const rowsHtml = lines
    .map(
      ({ inv, itemDesc, qtyLabel, rateLabel, subtotal: lineSub, discount: lineDisc }) => `
        <tr>
          <td>
            <div class="bold">${escapeHtml(itemDesc)}</div>
            <div class="sub">${escapeHtml(inv.invoiceNumber)} · ${escapeHtml(formatDateIN(inv.date, lang))}</div>
            <div class="sub">${escapeHtml(qtyLabel)} × ${escapeHtml(rateLabel)}${lineDisc > 0 ? ` (-${escapeHtml(formatINR(lineDisc))})` : ''}</div>
            <div class="sub" style="text-transform:uppercase;">${escapeHtml(inv.paymentStatus)} · ${escapeHtml(inv.paymentMode.replace(/_/g, ' '))}</div>
          </td>
          <td class="right bold">${escapeHtml(formatINR(lineDisc > 0 ? inv.totalAmount : lineSub))}</td>
        </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(customerName)} - 80mm Bill</title>
  <style>
    @page { size: 80mm auto; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 80mm;
      background: #fff;
      color: #000;
      font-family: "IBM Plex Mono", "Courier New", "Noto Sans Devanagari", monospace;
      font-size: 11px;
      line-height: 1.38;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .receipt {
      width: 72mm;
      margin: 0 auto;
      padding: 3mm 0 6mm;
      page-break-inside: avoid;
      break-inside: avoid;
      page-break-after: avoid;
      break-after: avoid;
    }
    .center { text-align: center; }
    .right { text-align: right; }
    .bold { font-weight: 700; }
    .title { font-size: 15px; font-weight: 800; letter-spacing: 0.3px; }
    .farm { font-size: 12px; font-weight: 700; margin-top: 2px; }
    .sub { font-size: 9.5px; color: #111; }
    .badge {
      display: inline-block;
      margin-top: 4px;
      padding: 1px 6px;
      border: 1px solid #000;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.4px;
    }
    .hr { border: 0; border-top: 1px dashed #000; margin: 6px 0; }
    .hr-solid { border: 0; border-top: 1.5px solid #000; margin: 6px 0; }
    .row { display: flex; justify-content: space-between; gap: 6px; margin: 2px 0; }
    .row span:last-child { text-align: right; }
    table { width: 100%; border-collapse: collapse; margin: 2px 0; }
    th {
      font-size: 10px;
      font-weight: 700;
      border-bottom: 1px dashed #000;
      padding: 3px 0;
      text-align: left;
    }
    th.right, td.right { text-align: right; }
    td {
      font-size: 10.5px;
      padding: 4px 0;
      vertical-align: top;
      border-bottom: 1px dotted #999;
    }
    tr:last-child td { border-bottom: 0; }
    .total-row {
      display: flex;
      justify-content: space-between;
      font-size: 14px;
      font-weight: 800;
      padding: 2px 0;
    }
    .footer { margin-top: 8px; text-align: center; font-size: 10px; }
    .cut-space { height: 6mm; }
  </style>
</head>
<body>
  <div class="receipt">
    <div class="center">
      <div class="title">DeshiFlock</div>
      <div class="farm">${escapeHtml(farm.name)}</div>
      ${locationLine ? `<div class="sub">${escapeHtml(locationLine)}</div>` : `<div class="sub">${escapeHtml(l.brandSub)}</div>`}
      <div class="badge">${escapeHtml(l.customerBillTitle)}</div>
    </div>

    <hr class="hr" />

    <div class="row">
      <span>${escapeHtml(l.customer)}:</span>
      <span class="bold">${escapeHtml(customerName)}</span>
    </div>
    ${customerPhone ? `<div class="row"><span>${escapeHtml(l.phone)}:</span><span>${escapeHtml(customerPhone)}</span></div>` : ''}
    <div class="row">
      <span>${escapeHtml(l.period)}:</span>
      <span>${escapeHtml(periodLabel)}</span>
    </div>
    <div class="row">
      <span>${escapeHtml(l.billsCount)}:</span>
      <span class="bold">${lines.length}</span>
    </div>
    <div class="row">
      <span>${escapeHtml(l.date)}:</span>
      <span>${escapeHtml(printedAt)}</span>
    </div>

    <hr class="hr" />

    <table>
      <thead>
        <tr>
          <th>${escapeHtml(l.item)}</th>
          <th class="right">${escapeHtml(l.amount)}</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <hr class="hr" />

    <div class="row">
      <span>${escapeHtml(l.subtotal)}:</span>
      <span>${escapeHtml(formatINR(subtotal))}</span>
    </div>
    ${totalDiscount > 0 ? `<div class="row"><span>${escapeHtml(l.discount)}:</span><span>- ${escapeHtml(formatINR(totalDiscount))}</span></div>` : ''}

    <hr class="hr-solid" />
    <div class="total-row">
      <span>${escapeHtml(l.netTotal)}</span>
      <span>${escapeHtml(formatINR(netTotal))}</span>
    </div>
    <hr class="hr-solid" />

    <div class="row">
      <span>${escapeHtml(l.paidAmount)}:</span>
      <span class="bold">${escapeHtml(formatINR(paidAmount))}</span>
    </div>
    <div class="row">
      <span class="bold">${escapeHtml(l.balanceDue)}:</span>
      <span class="bold">${escapeHtml(formatINR(balanceDue))}</span>
    </div>

    <hr class="hr" />
    <div class="footer">
      <div class="bold">${escapeHtml(l.thankYou)}</div>
      <div class="sub" style="margin-top:2px;">${escapeHtml(l.footerNote)}</div>
    </div>
    <div class="cut-space"></div>
  </div>
</body>
</html>`;
}

export function printCustomerThermalReceipt(
  customerName: string,
  customerPhone: string | undefined,
  invoices: SaleInvoiceDto[],
  farm: ReceiptFarmInfo,
  lang: Language,
  periodLabel: string
): void {
  const html = buildCustomerReceiptHtml(customerName, customerPhone, invoices, farm, lang, periodLabel);
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '80mm';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1000);
  };

  const doc = iframe.contentDocument ?? iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    cleanup();
    window.print();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const win = iframe.contentWindow;
  window.setTimeout(() => {
    try {
      win.focus();
      win.print();
    } finally {
      cleanup();
    }
  }, 180);
}

interface CustomerThermalReceiptProps {
  customerName: string;
  customerPhone?: string;
  invoices: SaleInvoiceDto[];
  farm: ReceiptFarmInfo;
  lang: Language;
  periodLabel: string;
}

export const CustomerThermalReceipt: React.FC<CustomerThermalReceiptProps> = ({
  customerName,
  customerPhone,
  invoices,
  farm,
  lang,
  periodLabel,
}) => {
  const l = getReceiptLabels(lang);
  const { lines, subtotal, totalDiscount, netTotal, paidAmount, balanceDue } =
    computeCustomerTotals(invoices, l);
  const locationLine = [farm.location, farm.district].filter(Boolean).join(', ');
  const printedAt = new Date().toLocaleDateString(lang === 'mr' ? 'mr-IN' : 'en-IN');

  return (
    <div className="thermal-receipt-80mm mx-auto w-[302px] max-w-full bg-white text-black font-mono text-[11px] leading-snug border border-dashed border-slate-300 shadow-sm px-4 py-4 rounded-sm">
      <div className="text-center">
        <div className="text-[15px] font-extrabold tracking-wide">DeshiFlock</div>
        <div className="text-xs font-bold mt-0.5">{farm.name}</div>
        <div className="text-[10px] text-slate-700">{locationLine || l.brandSub}</div>
        <div className="inline-block mt-1.5 px-2 py-0.5 border border-black text-[10px] font-bold tracking-wider">
          {l.customerBillTitle}
        </div>
      </div>

      <hr className="border-0 border-t border-dashed border-black my-2" />

      <div className="space-y-0.5">
        <div className="flex justify-between gap-2">
          <span>{l.customer}:</span>
          <span className="font-bold text-right">{customerName}</span>
        </div>
        {customerPhone && (
          <div className="flex justify-between gap-2">
            <span>{l.phone}:</span>
            <span>{customerPhone}</span>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <span>{l.period}:</span>
          <span className="text-right">{periodLabel}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>{l.billsCount}:</span>
          <span className="font-bold">{lines.length}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>{l.date}:</span>
          <span>{printedAt}</span>
        </div>
      </div>

      <hr className="border-0 border-t border-dashed border-black my-2" />

      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-dashed border-black text-[10px]">
            <th className="py-1 text-left font-bold">{l.item}</th>
            <th className="py-1 text-right font-bold">{l.amount}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map(({ inv, itemDesc, qtyLabel, rateLabel, subtotal: lineSub, discount: lineDisc }) => (
            <tr key={inv.id} className="border-b border-dotted border-slate-400 last:border-b-0">
              <td className="py-1.5 align-top pr-2">
                <div className="font-bold">{itemDesc}</div>
                <div className="text-[9.5px] text-slate-700">
                  {inv.invoiceNumber} · {formatDateIN(inv.date, lang)}
                </div>
                <div className="text-[9.5px] text-slate-700">
                  {qtyLabel} × {rateLabel}
                  {lineDisc > 0 ? ` (-${formatINR(lineDisc)})` : ''}
                </div>
                <div className="text-[9.5px] uppercase text-slate-600">
                  {inv.paymentStatus} · {inv.paymentMode.replace('_', ' ')}
                </div>
              </td>
              <td className="py-1.5 text-right align-top font-bold whitespace-nowrap">
                {formatINR(lineDisc > 0 ? inv.totalAmount : lineSub)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <hr className="border-0 border-t border-dashed border-black my-2" />

      <div className="space-y-0.5">
        <div className="flex justify-between">
          <span>{l.subtotal}:</span>
          <span>{formatINR(subtotal)}</span>
        </div>
        {totalDiscount > 0 && (
          <div className="flex justify-between">
            <span>{l.discount}:</span>
            <span>- {formatINR(totalDiscount)}</span>
          </div>
        )}
      </div>

      <hr className="border-0 border-t-2 border-black my-2" />
      <div className="flex justify-between items-center text-[14px] font-extrabold">
        <span>{l.netTotal}</span>
        <span>{formatINR(netTotal)}</span>
      </div>
      <hr className="border-0 border-t-2 border-black my-2" />

      <div className="space-y-0.5">
        <div className="flex justify-between">
          <span>{l.paidAmount}:</span>
          <span className="font-bold">{formatINR(paidAmount)}</span>
        </div>
        <div className="flex justify-between">
          <span className="font-bold">{l.balanceDue}:</span>
          <span className="font-bold">{formatINR(balanceDue)}</span>
        </div>
      </div>

      <hr className="border-0 border-t border-dashed border-black my-2" />
      <div className="text-center text-[10px]">
        <div className="font-bold">{l.thankYou}</div>
        <div className="text-slate-600 mt-0.5">{l.footerNote}</div>
      </div>
    </div>
  );
};
