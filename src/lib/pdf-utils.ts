import jsPDF from 'jspdf';
import { HeadingLine } from '@/lib/types';
import { timesBase64 } from './fonts/times-base64';
import { amiriBase64 } from './fonts/amiri-base64';

export const registerFonts = (doc: jsPDF) => {
  if (timesBase64) {
    doc.addFileToVFS('Times.ttf', timesBase64);
    doc.addFont('Times.ttf', 'Times', 'normal');
  }
  if (amiriBase64) {
    doc.addFileToVFS('Amiri.ttf', amiriBase64);
    doc.addFont('Amiri.ttf', 'Amiri', 'normal');
  }
};

export const drawReportHeading = (doc: jsPDF, lines: HeadingLine[], startY: number = 15): number => {
  let currentY = startY;
  const pageWidth = doc.internal.pageSize.getWidth();

  lines.forEach((line) => {
    if (!line.text.trim()) return;

    // Font family logic
    const font = line.isArabic ? 'Amiri' : 'Times';
    doc.setFont(font, line.isBold ? 'bold' : 'normal');
    doc.setFontSize(line.fontSize);

    // Render text
    doc.text(line.text, pageWidth / 2, currentY, { align: 'center' });

    // Spacing for next line
    currentY += (line.fontSize * 0.3527) + line.spacing; // convert pt to mm then add spacing
  });

  return currentY;
};
