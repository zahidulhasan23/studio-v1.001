
import { NextRequest, NextResponse } from 'next/server';
import jsPDF from 'jspdf';
import { registerFonts, drawReportHeading } from '@/lib/pdf-utils';
import { formatCurrency, formatDate } from '@/lib/utils';

const containsBangla = (text: string | null | undefined) => {
    if (!text) return false;
    const bengaliRegex = /[\u0980-\u09FF]/;
    return bengaliRegex.test(text);
};

export async function POST(req: NextRequest) {
    const { transactions, currentOrg, startDate, endDate } = await req.json();

    try {
        const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

        registerFonts(doc);

        const pageWidth = doc.internal.pageSize.getWidth();
        let nextY = 15;

        if (currentOrg?.reportHeadingLines && currentOrg.reportHeadingLines.length > 0) {
            nextY = drawReportHeading(doc, currentOrg.reportHeadingLines, 15, 'landscape');
        } else {
            doc.setFont('Times', 'bold').setFontSize(18).text(currentOrg?.name || 'GreenByte Finance', pageWidth / 2, nextY + 10, { align: 'center' });
            nextY += 25;
        }

        doc.setFont('Times', 'normal').setFontSize(14).text('General Ledger', pageWidth / 2, nextY + 15, { align: 'center' });
        nextY += 15;
        if (startDate && endDate) {
            doc.setFontSize(10).text(`Period: ${formatDate(new Date(startDate))} to ${formatDate(new Date(endDate))}`, pageWidth / 2, nextY + 12, { align: 'center' });
            nextY += 12;
        }
        doc.setFont('Times', 'bold').setFontSize(10).text(`Generated on: ${new Date().toLocaleDateString()}`, pageWidth / 2, nextY + 12, { align: 'center' });
        nextY += 12;

        const table = {
            headers: ['Date', 'Type', 'Category', 'Description', 'Amount', 'Cash Balance', 'Bank Balance', 'Total Balance'],
            rows: transactions.map((tx: any) => [
                formatDate(new Date(tx.date)),
                tx.transactionType,
                tx.category || '-',
                tx.description || '-',
                tx.id === 'initial-balance' ? '-' : formatCurrency(tx.displayAmount),
                formatCurrency(tx.cashBalance),
                formatCurrency(tx.bankBalance),
                formatCurrency(tx.totalBalance),
            ])
        };

        const tableTop = nextY + 30;
        const columnWidths = [60, 80, 120, 200, 70, 70, 70, 70];
        const rowHeight = 20;
        let currentY = tableTop;
        const startX = 15;

        doc.setFont('Times', 'bold');
        let currentX = startX;
        table.headers.forEach((header, i) => {
            doc.text(header, currentX, currentY, { align: 'left' });
            currentX += columnWidths[i];
        });
        currentY += rowHeight;

        table.rows.forEach(row => {
            currentX = startX;
            row.forEach((cell, i) => {
                const cellText = String(cell);
                if (containsBangla(cellText)) {
                    doc.setFont('Kalpurush', 'normal');
                } else {
                    doc.setFont('Times', 'normal');
                }
                doc.text(cellText, currentX, currentY, { align: 'left' });
                currentX += columnWidths[i];
            });
            currentY += rowHeight;
            if (currentY > doc.internal.pageSize.getHeight() - 40) {
                doc.addPage();
                currentY = 40;
                doc.setFont('Times', 'bold');
                currentX = startX;
                table.headers.forEach((header, i) => {
                    doc.text(header, currentX, currentY, { align: 'left' });
                    currentX += columnWidths[i];
                });
                currentY += rowHeight;
            }
        });

        const pdfBlob = doc.output('blob');

        return new NextResponse(pdfBlob, {
            headers: {
                'Content-Type': 'application/pdf',
            },
        });
    } catch (error) {
        console.error(error);
        return new NextResponse('Error generating PDF', { status: 500 });
    }
}
