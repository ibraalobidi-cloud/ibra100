import html2pdf from 'html2pdf.js';
import { SchoolSettings } from '../types';
import { getDualDateStringWithDay } from './helpers';

export interface PrintOptions {
  title: string;
  subtitle?: string;
  schoolSettings?: SchoolSettings;
  orientation?: 'portrait' | 'landscape';
  elementId?: string;
  htmlContent?: string;
  skipHeaderFooter?: boolean;
  /** تكبير/تصغير الخط والمسافات في الطباعة (1 = الحجم الأصلي) */
  fontScale?: number;
}

/** يغيّر حجم الخط الأساسي للصفحة مؤقتاً (كل أحجام Tailwind مبنية عليه) ويعيد دالة للإرجاع */
function applyRootFontScale(scale?: number): () => void {
  if (!scale || scale === 1) return () => {};
  const root = document.documentElement;
  const previous = root.style.fontSize;
  root.style.fontSize = `${16 * scale}px`;
  return () => {
    root.style.fontSize = previous;
  };
}

/**
 * Builds the complete printable HTML template with official ministry headers and signatures.
 */
export function buildPrintableHtml(options: PrintOptions): string {
  const {
    title,
    subtitle = '',
    schoolSettings,
    orientation = 'landscape',
    elementId,
    htmlContent,
    skipHeaderFooter = false,
  } = options;

  let bodyHtml = htmlContent || '';
  if (!bodyHtml && elementId) {
    const el = document.getElementById(elementId);
    if (el) {
      bodyHtml = el.innerHTML;
    }
  }
  if (!bodyHtml) {
    const mainContent = document.querySelector('main') || document.body;
    bodyHtml = mainContent.innerHTML;
  }

  // Prevent duplicate headers and footers if the document already includes them
  const hasEmbeddedHeader =
    skipHeaderFooter ||
    bodyHtml.includes('المملكة العربية السعودية') ||
    bodyHtml.includes('border-emerald-600') ||
    elementId === 'printable-modal-content';

  if (hasEmbeddedHeader) {
    return `
      <div class="direct-print-root" dir="rtl" style="font-family: 'Tajawal', system-ui, -apple-system, sans-serif; background: #ffffff; color: #0f172a; padding: 16px; box-sizing: border-box; width: 100%;">
        ${bodyHtml}
      </div>
    `;
  }

  const schoolName = schoolSettings?.schoolName || 'المدرسة السعودية';
  const academicYear = schoolSettings?.academicYear || '1447-1448 هـ';
  const principalName = schoolSettings?.principalName || 'مدير المدرسة';
  const reportPreparerName = schoolSettings?.reportPreparerName || 'مُعد التقرير';
  const todayStr = getDualDateStringWithDay(new Date());

  return `
    <div class="direct-print-root" dir="rtl" style="font-family: 'Tajawal', system-ui, -apple-system, sans-serif; background: #ffffff; color: #0f172a; padding: 24px; box-sizing: border-box; width: 100%;">
      <!-- Official Header -->
      <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #059669; padding-bottom: 14px; margin-bottom: 20px;">
        <div style="flex: 1; text-align: right;">
          <div style="font-size: 11px; font-weight: 700; color: #475569; margin-bottom: 2px;">المملكة العربية السعودية</div>
          <div style="font-size: 11px; font-weight: 700; color: #475569; margin-bottom: 2px;">وزارة التعليم</div>
          <div style="font-size: 15px; font-weight: 900; color: #065f46;">${schoolName}</div>
        </div>
        <div style="flex: 1; text-align: center;">
          ${schoolSettings?.logoUrl ? `<img src="${schoolSettings.logoUrl}" style="max-height: 56px; width: auto; margin: 0 auto 8px auto; display: block; border-radius: 6px;" alt="الشعار" />` : ''}
          <h1 style="font-size: 18px; font-weight: 900; color: #0f172a; margin: 0 0 4px 0;">${title}</h1>
          ${subtitle ? `<div style="font-size: 12px; font-weight: 600; color: #64748b; margin: 0;">${subtitle}</div>` : ''}
        </div>
        <div style="flex: 1; text-align: left;">
          <div style="font-size: 11px; font-weight: 700; color: #334155;">العام الدراسي: ${academicYear}</div>
          <div style="font-size: 11px; font-weight: 700; color: #334155;">التاريخ: ${todayStr}</div>
        </div>
      </div>
      
      <!-- Main Content -->
      <div style="margin-bottom: 28px; line-height: 1.6;">
        ${bodyHtml}
      </div>
      
      <!-- Signatures Footer -->
      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-top: 36px; padding-top: 18px; border-top: 1px dashed #cbd5e1; text-align: center; font-size: 12px; font-weight: 700; color: #334155;">
        <div style="flex: 1;">
          <div>مُعد التقرير / المنسق</div>
          <div style="margin-top: 16px; font-weight: 900; color: #0f172a;">${reportPreparerName}</div>
        </div>
        <div style="flex: 1;">
          <div style="width: 110px; height: 60px; border: 2px dashed #94a3b8; border-radius: 8px; display: flex; align-items: center; justify-content: center; margin: 0 auto; color: #94a3b8; font-size: 10px;">
            ختم المدرسة الرسمي
          </div>
        </div>
        <div style="flex: 1;">
          <div>اعتماد مدير المدرسة</div>
          <div style="margin-top: 16px; font-weight: 900; color: #0f172a;">${principalName}</div>
        </div>
      </div>
    </div>
  `;
}

/**
 * Directly downloads the content as a PDF file in the browser without relying on print dialogs.
 */
export async function downloadPdf(options: PrintOptions): Promise<void> {
  const { title, orientation = 'landscape', elementId } = options;
  const filename = `${title.replace(/[/\\?%*:|"<>]/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`;

  // Prefer direct element if available (unless a font scale is requested: then render a clean copy)
  const useScaledCopy = !!options.fontScale && options.fontScale !== 1 && !!options.htmlContent;
  const existingElement = elementId && !useScaledCopy ? document.getElementById(elementId) : null;
  let targetElement: HTMLElement;
  let isTemp = false;

  if (existingElement) {
    targetElement = existingElement;
  } else {
    isTemp = true;
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = buildPrintableHtml(options);
    tempDiv.style.position = 'fixed';
    tempDiv.style.left = '-9999px';
    tempDiv.style.top = '0';
    tempDiv.style.width = orientation === 'portrait' ? '794px' : '1123px';
    tempDiv.style.backgroundColor = '#ffffff';
    tempDiv.style.direction = 'rtl';
    document.body.appendChild(tempDiv);
    targetElement = tempDiv;
  }

  try {
    const opt = {
      margin: [6, 6, 6, 6] as [number, number, number, number],
      filename,
      image: { type: 'jpeg' as const, quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, logging: false },
      jsPDF: { unit: 'mm', format: 'a4', orientation },
    };

    const restoreFont = applyRootFontScale(options.fontScale);
    try {
      await html2pdf().from(targetElement).set(opt).save();
    } finally {
      restoreFont();
    }
  } catch (err) {
    console.error('Download PDF error:', err);
  } finally {
    if (isTemp && targetElement && document.body.contains(targetElement)) {
      document.body.removeChild(targetElement);
    }
  }
}

/**
 * Triggers native print dialog safely. If running in a restricted sandbox or iframe
 * where print is blocked, automatically falls back to generating and downloading the PDF.
 */
export function triggerPrint(options: PrintOptions): void {
  const fullPrintHtml = buildPrintableHtml(options);

  let printWrapper = document.getElementById('app-direct-print-wrapper');
  if (!printWrapper) {
    printWrapper = document.createElement('div');
    printWrapper.id = 'app-direct-print-wrapper';
    document.body.appendChild(printWrapper);
  }
  printWrapper.innerHTML = fullPrintHtml;
  document.body.classList.add('is-printing-active');
  const restoreFont = applyRootFontScale(options.fontScale);
  // الطباعة دائماً بألوان الوضع الفاتح حتى لو كان التطبيق في الوضع الداكن
  const wasDark = document.documentElement.classList.contains('dark');
  if (wasDark) document.documentElement.classList.remove('dark');

  const cleanup = () => {
    restoreFont();
    if (wasDark) document.documentElement.classList.add('dark');
    document.body.classList.remove('is-printing-active');
    if (printWrapper && document.body.contains(printWrapper)) {
      printWrapper.innerHTML = '';
    }
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);
  const focusCleanup = () => setTimeout(cleanup, 800);
  window.addEventListener('focus', focusCleanup, { once: true });

  // Safe print invocation without blocking alert() calls
  setTimeout(() => {
    let printSucceeded = false;
    try {
      window.focus();
      window.print();
      printSucceeded = true;
    } catch (err) {
      console.warn('Browser print dialog is blocked in this container/sandbox. Falling back to PDF export.', err);
    }

    // If print dialog could not be invoked (e.g. sandbox block in iframe), fallback to downloading PDF
    if (!printSucceeded) {
      cleanup();
      downloadPdf(options);
    } else {
      // Fallback cleanup after 2 minutes
      setTimeout(cleanup, 120000);
    }
  }, 200);
}


/**
 * يفتح نافذة طباعة مستقلة تحمل نفس ملفات التنسيق (CSS) والهوية اللونية للتطبيق،
 * حتى تُطبع الألوان كما تظهر على الشاشة تماماً.
 */
export function openStyledPrintWindow(opts: {
  title: string;
  bodyHtml: string;
  pageCss?: string;
  rootFontSizePx?: number;
  width?: number;
  height?: number;
}): Window | null {
  const { title, bodyHtml, pageCss = '', rootFontSizePx = 16, width = 850, height = 1000 } = opts;
  const printWindow = window.open('', '_blank', `width=${width},height=${height},left=150,top=50`);
  if (!printWindow) return null;

  // نسخ تنسيقات التطبيق نفسها (بدلاً من مكتبة Tailwind الخارجية ذات الألوان المختلفة)
  const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
    .map((node) => {
      if (node instanceof HTMLLinkElement) {
        return `<link rel="stylesheet" href="${node.href}">`;
      }
      return node.outerHTML;
    })
    .join('\n');

  const theme = document.documentElement.getAttribute('data-theme');
  const themeAttr = theme ? ` data-theme="${theme}"` : '';

  printWindow.document.write(`<!DOCTYPE html>
<html dir="rtl" lang="ar"${themeAttr}>
  <head>
    <meta charset="utf-8">
    <title>${title}</title>
    <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
    ${styles}
    <style>
      ${rootFontSizePx ? `html { font-size: ${rootFontSizePx}px !important; }` : ''}
      html, body { background: #ffffff !important; margin: 0; }
      body { font-family: 'Cairo', sans-serif; color: #0f172a; }
      *, *::before, *::after {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        color-adjust: exact !important;
      }
      ${pageCss}
    </style>
  </head>
  <body class="p-4">
    ${bodyHtml}
    <script>
      window.onload = function () {
        var go = function () {
          setTimeout(function () {
            window.focus();
            window.print();
            window.onafterprint = function () { window.close(); };
            setTimeout(function () { window.close(); }, 40000);
          }, 300);
        };
        if (document.fonts && document.fonts.ready) { document.fonts.ready.then(go, go); } else { go(); }
      };
    </script>
  </body>
</html>`);
  printWindow.document.close();
  return printWindow;
}
