export interface OrderPdfItem {
  categoryName: string;
  subcategoryName?: string;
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
  useSubcategory = false,
}: {
  storeName: string;
  companyName?: string;
  date: string;
  invoiceNumber?: string;
  items: OrderPdfItem[];
  useSubcategory?: boolean;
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
    head: [
      ['#', useSubcategory ? 'Subcategory' : 'Category', 'Model / Size', 'Part No.', 'Brand', 'Order Qty'],
    ],
    body: items.map((item, idx) => [
      String(idx + 1),
      useSubcategory ? item.subcategoryName || '-' : item.categoryName,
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
  useSubcategory = false,
}: {
  storeName: string;
  companyName?: string;
  date: string;
  invoiceNumber?: string;
  items: OrderPdfItem[];
  useSubcategory?: boolean;
}): Promise<'shared' | 'downloaded'> {
  const { doc, filename, totalQty } = await generateOrderPdf({
    storeName,
    companyName,
    date,
    invoiceNumber,
    items,
    useSubcategory,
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
        `${i + 1}. ${useSubcategory ? item.subcategoryName || '-' : item.categoryName} - ${item.sizeName}${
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

export interface InventoryReportItem {
  categoryName: string;
  subcategoryName?: string;
  partNumber?: string;
  brand?: string;
  sizeName: string;
  unitPrice: number;
  currentStock: number;
  minStockCount: number;
}

export async function generateInventoryPdf({
  storeName,
  currency,
  includePrice,
  items,
}: {
  storeName: string;
  currency: string;
  includePrice: boolean;
  items: InventoryReportItem[];
}) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF();
  const today = new Date().toISOString().slice(0, 10);

  doc.setFontSize(16);
  doc.text(`${storeName || 'Siriman Motor Works'} — Inventory Sheet`, 14, 18);

  doc.setFontSize(10);
  doc.setTextColor(90);
  doc.text(`Date: ${today}   |   Items: ${items.length}`, 14, 25);

  const head = includePrice
    ? [['Category', 'Part No.', 'Brand', 'Model / Size', 'Price', 'Stock', 'Min']]
    : [['Category', 'Part No.', 'Brand', 'Model / Size', 'Stock', 'Min']];

  const body = items.map((v) => {
    const cat = v.subcategoryName ? `${v.categoryName} · ${v.subcategoryName}` : v.categoryName;
    const base = [cat || '-', v.partNumber || '-', v.brand || '-', v.sizeName];
    if (includePrice) {
      base.push(`${currency} ${Number(v.unitPrice || 0).toLocaleString()}`);
    }
    base.push(String(v.currentStock), String(v.minStockCount));
    return base;
  });

  autoTable(doc, {
    startY: 31,
    head,
    body,
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 23, 42] },
  });

  return { doc, filename: `inventory-sheet-${today}.pdf` };
}

export async function shareInventoryPdfWhatsApp({
  storeName,
  currency,
  includePrice,
  items,
}: {
  storeName: string;
  currency: string;
  includePrice: boolean;
  items: InventoryReportItem[];
}): Promise<'shared' | 'downloaded'> {
  const { doc, filename } = await generateInventoryPdf({
    storeName,
    currency,
    includePrice,
    items,
  });
  const blob = doc.output('blob');
  const file = new File([blob], filename, { type: 'application/pdf' });

  const today = new Date().toISOString().slice(0, 10);
  const text = `*${storeName || 'Siriman Motor Works'} - Inventory Sheet*\nDate: ${today} | Items: ${items.length}`;

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    await navigator.share({
      files: [file],
      title: 'Inventory Sheet',
      text,
    });
    return 'shared';
  }

  doc.save(filename);
  const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(waUrl, '_blank', 'noopener,noreferrer');
  return 'downloaded';
}

export interface HistoryPdfItem {
  date: string;
  type: string;
  itemLabel?: string;
  quantity: number;
  previousStock: number;
  newStock: number;
  note?: string;
}

export async function generateHistoryPdf({
  storeName,
  title,
  items,
}: {
  storeName: string;
  title: string;
  items: HistoryPdfItem[];
}) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF();
  const today = new Date().toISOString().slice(0, 10);

  doc.setFontSize(15);
  doc.text(`${storeName || 'Siriman Motor Works'} — ${title}`, 14, 18);

  doc.setFontSize(10);
  doc.setTextColor(90);
  doc.text(`Printed: ${today}   |   Records: ${items.length}`, 14, 25);

  const hasItemLabels = items.some((i) => Boolean(i.itemLabel));
  const head = hasItemLabels
    ? [['Date', 'Item', 'Type', 'Qty', 'Stock Change', 'Note']]
    : [['Date', 'Type', 'Qty', 'Stock Change', 'Note']];

  const body = items.map((tx) => {
    const qtyText = `${tx.type === 'IN' ? '+' : tx.type === 'OUT' ? '-' : ''}${tx.quantity}`;
    const stockChange = `${tx.previousStock} -> ${tx.newStock}`;
    if (hasItemLabels) {
      return [tx.date, tx.itemLabel || '-', tx.type, qtyText, stockChange, tx.note || '-'];
    }
    return [tx.date, tx.type, qtyText, stockChange, tx.note || '-'];
  });

  autoTable(doc, {
    startY: 31,
    head,
    body,
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 23, 42] },
  });

  return { doc, filename: `stock-history-${today}.pdf` };
}
