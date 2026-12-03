import { jsPDF } from 'jspdf';
import type { InvoiceRecord } from './types';

function formatInrPlain(n: number | string | null | undefined): string {
  const v = Number(n ?? 0);
  return 'Rs. ' + (Number.isFinite(v) ? v : 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

export function buildInvoicePdfDoc(invoice: InvoiceRecord): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210;
  const H = 297;
  const margin = 14;
  const seller = invoice.seller_snapshot || {};

  const drawHeaderAndFooter = (pageNum: number) => {
    doc.setFillColor(84, 30, 41);
    doc.rect(0, 0, W, 32, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text((seller.trade_name || 'KPP SILKS').toUpperCase(), margin, 14);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `${seller.legal_name || 'KPP Silks'} — Direct Handloom Weavers`,
      margin,
      20
    );
    doc.text(
      `GSTIN: ${seller.gstin || 'UNVERIFIED'} | State: ${seller.state || 'Tamil Nadu'} (${seller.state_code || '33'})`,
      margin,
      25
    );
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(
      invoice.status === 'voided' ? 'VOIDED INVOICE' : 'TAX INVOICE',
      W - margin,
      19,
      { align: 'right' }
    );

    // Footer
    doc.setFillColor(84, 30, 41);
    doc.rect(0, H - 14, W, 14, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `${seller.trade_name || 'KPP Silks'} | ${seller.website || 'kppsilks.com'} | ${seller.phone || ''} | GSTIN: ${seller.gstin || ''} | Page ${pageNum}`,
      W / 2,
      H - 5.5,
      { align: 'center' }
    );
  };

  let page = 1;
  drawHeaderAndFooter(page);
  let y = 40;

  // Bill metadata
  doc.setTextColor(35, 28, 24);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`Invoice No: ${invoice.bill_no}`, margin, y);
  doc.text(`Date: ${invoice.invoice_date}`, W - margin, y, { align: 'right' });
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Channel: ${invoice.channel.toUpperCase()} | Payment: ${(invoice.payment_method || 'N/A').toUpperCase()} (${invoice.payment_status})`,
    margin,
    y
  );
  doc.text(
    `Place of Supply: ${invoice.place_of_supply_state || seller.state || ''} (${invoice.place_of_supply_code || seller.state_code || ''})`,
    W - margin,
    y,
    { align: 'right' }
  );
  y += 8;

  // Seller vs Buyer
  doc.setFont('helvetica', 'bold');
  doc.text('SELLER (Direct Manufacturer):', margin, y);
  doc.text('BILL TO:', 112, y);
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(65, 58, 52);
  const sellerLines = [
    seller.legal_name || '',
    seller.address_line1 || '',
    seller.address_line2 || '',
    `${seller.city || ''}, ${seller.state || ''} - ${seller.pincode || ''}`,
    `GSTIN: ${seller.gstin || ''}${seller.is_verified_for_production === false ? ' (Provisional)' : ''}`
  ].filter(Boolean);

  const buyerLines = [
    invoice.customer_name || 'Valued Customer',
    invoice.billing_address || '',
    invoice.customer_phone ? `Ph: ${invoice.customer_phone}` : '',
    invoice.customer_email || '',
    invoice.customer_gstin ? `Buyer GSTIN: ${invoice.customer_gstin}` : ''
  ].filter(Boolean);

  let sy = y;
  let by = y;
  sellerLines.forEach((line) => {
    const wrapped = doc.splitTextToSize(line, 90);
    doc.text(wrapped, margin, sy);
    sy += wrapped.length * 4.2;
  });
  buyerLines.forEach((line) => {
    const wrapped = doc.splitTextToSize(line, 84);
    doc.text(wrapped, 112, by);
    by += wrapped.length * 4.2;
  });

  y = Math.max(sy, by) + 5;
  doc.setDrawColor(84, 30, 41);
  doc.setLineWidth(0.5);
  doc.line(margin, y, W - margin, y);
  y += 5;

  const drawTableHeader = () => {
    doc.setFillColor(250, 245, 238);
    doc.rect(margin, y - 1, W - margin * 2, 7.5, 'F');
    doc.setTextColor(35, 28, 24);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text('Description / SKU', margin + 2, y + 4);
    doc.text('HSN', 96, y + 4);
    doc.text('Qty', 112, y + 4, { align: 'right' });
    doc.text('Rate', 136, y + 4, { align: 'right' });
    doc.text('Taxable', 158, y + 4, { align: 'right' });
    doc.text('GST%', 172, y + 4, { align: 'right' });
    doc.text('Total', W - margin - 2, y + 4, { align: 'right' });
    y += 9.5;
  };

  drawTableHeader();

  const lines = invoice.lines || [];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);

  for (const line of lines) {
    const descLines = doc.splitTextToSize(`${line.description} (SKU #${line.sku})`, 78);
    const rowHeight = Math.max(6.5, descLines.length * 4.2 + 2);

    if (y + rowHeight > H - 45) {
      doc.addPage();
      page += 1;
      drawHeaderAndFooter(page);
      y = 40;
      drawTableHeader();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
    }

    doc.setTextColor(35, 28, 24);
    doc.text(descLines, margin + 2, y);
    doc.text(String(line.hsn_code || '5007'), 96, y);
    doc.text(String(line.quantity), 112, y, { align: 'right' });
    doc.text(Number(line.unit_rate_inr).toLocaleString('en-IN'), 136, y, { align: 'right' });
    doc.text(Number(line.taxable_value_inr).toLocaleString('en-IN'), 158, y, { align: 'right' });
    doc.text(`${Number(line.gst_rate_pct)}%`, 172, y, { align: 'right' });
    doc.text(Number(line.line_total_inr).toLocaleString('en-IN'), W - margin - 2, y, {
      align: 'right'
    });
    y += rowHeight;
    doc.setDrawColor(235, 225, 214);
    doc.line(margin, y - 1.5, W - margin, y - 1.5);
  }

  if (y + 42 > H - 18) {
    doc.addPage();
    page += 1;
    drawHeaderAndFooter(page);
    y = 40;
  }

  y += 4;
  doc.setFontSize(8.5);
  const summaryRows: Array<[string, string]> = [
    ['Subtotal', formatInrPlain(invoice.subtotal_inr)],
    ...(Number(invoice.discount_inr) > 0
      ? [['Discount', `- ${formatInrPlain(invoice.discount_inr)}`] as [string, string]]
      : []),
    ['Taxable Value', formatInrPlain(invoice.taxable_value_inr)],
    ...(Number(invoice.cgst_inr) > 0
      ? [
          ['CGST', formatInrPlain(invoice.cgst_inr)] as [string, string],
          ['SGST', formatInrPlain(invoice.sgst_inr)] as [string, string]
        ]
      : []),
    ...(Number(invoice.igst_inr) > 0
      ? [['IGST', formatInrPlain(invoice.igst_inr)] as [string, string]]
      : [])
  ];

  for (const [label, val] of summaryRows) {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(70, 60, 52);
    doc.text(label, 140, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(35, 28, 24);
    doc.text(val, W - margin - 2, y, { align: 'right' });
    y += 5;
  }

  doc.setFillColor(84, 30, 41);
  doc.rect(134, y - 1.5, W - margin - 134, 9, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('GRAND TOTAL', 138, y + 4.5);
  doc.text(formatInrPlain(invoice.total_inr), W - margin - 2, y + 4.5, { align: 'right' });

  return doc;
}

export function buildInvoicePdfBuffer(invoice: InvoiceRecord): Buffer {
  const doc = buildInvoicePdfDoc(invoice);
  const arrayBuf = doc.output('arraybuffer');
  return Buffer.from(arrayBuf);
}
