export interface OrderPdfItem {
  categoryName: string;
  sizeName: string;
  partNumber?: string;
  brand?: string;
  qty: number;
  currentStock?: number;
}

export async function generateOrderPdf({
  storeName,
  companyName,
  date,
  invoiceNumber,
  items,
}: {
  storeName: string;
  companyName?: string;
  date: string;
  invoiceNumber?: string;
  items: OrderPdfItem[];
}) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF();
  const totalQty = items.reduce((sum, item) => sum + item.qty, 0);

  doc.setFontSize(16);
  doc.text(`${storeName || 'Workshop Stock'} — Stock Order`, 14, 18);

  doc.setFontSize(10);
  doc.setTextColor(90);
  const metaParts = [
    companyName ? `Company: ${companyName}` : '',
    `Date: ${date}`,
    invoiceNumber ? `Invoice: ${invoiceNumber}` : '',
    `Items: ${items.length}`,
    `Total Qty: ${totalQty}`,
  ].filter(Boolean);
  doc.text(metaParts.join('   |   '), 14, 25);

  autoTable(doc, {
    startY: 32,
    head: [['#', 'Category', 'Model / Size', 'Part No.', 'Brand', 'Order Qty']],
    body: items.map((item, idx) => [
      String(idx + 1),
      item.categoryName,
      item.sizeName,
      item.partNumber || '-',
      item.brand || '-',
      String(item.qty),
    ]),
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [15, 23, 42] },
  });

  const safeCompany = (companyName || 'order')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const filename = `${safeCompany || 'stock-order'}-${date}.pdf`;

  return { doc, filename, totalQty };
}

export async function shareOrderPdfWhatsApp({
  storeName,
  companyName,
  date,
  invoiceNumber,
  items,
}: {
  storeName: string;
  companyName?: string;
  date: string;
  invoiceNumber?: string;
  items: OrderPdfItem[];
}): Promise<'shared' | 'downloaded'> {
  const { doc, filename, totalQty } = await generateOrderPdf({
    storeName,
    companyName,
    date,
    invoiceNumber,
    items,
  });
  const blob = doc.output('blob');
  const file = new File([blob], filename, { type: 'application/pdf' });

  const lines = [
    `*${storeName || 'Workshop Stock'} - Stock Order*`,
    companyName ? `Company: ${companyName}` : '',
    `Date: ${date}`,
    invoiceNumber ? `Invoice: ${invoiceNumber}` : '',
    ...items.map(
      (item, i) =>
        `${i + 1}. ${item.categoryName} - ${item.sizeName}${
          item.partNumber ? ` (#${item.partNumber})` : ''
        }${item.brand ? ` [${item.brand}]` : ''} : Qty ${item.qty}`
    ),
    `Total Items: ${items.length} | Total Qty: ${totalQty}`,
  ].filter(Boolean);

  const text = lines.join('\n');

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    await navigator.share({
      files: [file],
      title: companyName ? `Stock Order - ${companyName}` : 'Stock Order',
      text,
    });
    return 'shared';
  }

  doc.save(filename);
  const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(waUrl, '_blank', 'noopener,noreferrer');
  return 'downloaded';
}
