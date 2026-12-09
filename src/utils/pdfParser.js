import * as pdfjsLib from 'pdfjs-dist';
import { safeLogger } from './validators.js';

// Límites de seguridad anti-DoS aprobados por CyberGuard
const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_PDF_PAGES = 15;
const MAX_TEXT_ITEMS_PER_PAGE = 5000;
const MAX_EXTRACTED_CHARS = 150000;

// Worker local para Vite sin dependencias CDN externas (preserva la CSP de vercel.json)
if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.mjs',
      import.meta.url
    ).toString();
  } catch (err) {
    safeLogger.warn('No se pudo inicializar worker de PDF localmente:', err);
  }
}

/**
 * Valida la firma mágica %PDF- en los primeros bytes del archivo
 */
function hasValidPdfMagicHeader(uint8) {
  if (!uint8 || uint8.length < 5) return false;
  // Permite un pequeño offset por si el PDF trae BOM o espacios iniciales (máx 16 bytes)
  const limit = Math.min(uint8.length - 5, 16);
  for (let i = 0; i <= limit; i++) {
    if (
      uint8[i] === 0x25 && // %
      uint8[i + 1] === 0x50 && // P
      uint8[i + 2] === 0x44 && // D
      uint8[i + 3] === 0x46 && // F
      uint8[i + 4] === 0x2d // -
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Extrae texto plano limpio de un archivo .pdf preservando el orden visual
 * (arriba→abajo, izquierda→derecha) y alineando badges numéricos izquierdos (1, 2, 3, 4)
 * con la primera línea de su tarjeta.
 * @param {File} file
 * @returns {Promise<string>}
 */
export async function extractTextFromPdf(file) {
  if (!file) {
    throw new Error('No se ha seleccionado ningún archivo PDF.');
  }
  if (file.size > MAX_PDF_SIZE_BYTES) {
    throw new Error('El archivo PDF supera el límite máximo permitido de 10 MB.');
  }

  let doc = null;
  try {
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    if (!hasValidPdfMagicHeader(bytes)) {
      throw new Error('El archivo no tiene una cabecera PDF válida (%PDF-).');
    }

    const loadingTask = pdfjsLib.getDocument({
      data: bytes,
      useWorkerFetch: false,
      isEvalSupported: false,
      enableXfa: false,
      useSystemFonts: true
    });

    doc = await loadingTask.promise;
    const totalPages = Math.min(doc.numPages || 0, MAX_PDF_PAGES);
    let fullText = '';

    for (let i = 1; i <= totalPages; i++) {
      const page = await doc.getPage(i);
      const viewport = page.getViewport({ scale: 1 });
      const pageWidth = viewport?.width || 600;
      const textContent = await page.getTextContent();

      const rawItems = (textContent.items || [])
        .filter(item => item && typeof item.str === 'string' && item.str.trim().length > 0)
        .slice(0, MAX_TEXT_ITEMS_PER_PAGE)
        .map(item => ({
          str: item.str,
          x: item.transform ? item.transform[4] : 0,
          y: item.transform ? item.transform[5] : 0,
          hasEOL: Boolean(item.hasEOL)
        }));

      // Alinear badges numéricos aislados en el margen izquierdo (ej. [1], [2], [3], [4])
      // con la primera línea de texto de su tarjeta si hay un leve desfase vertical (<= 14pt)
      const badgeMaxX = pageWidth * 0.22;
      for (const item of rawItems) {
        const trimmed = item.str.trim();
        if (/^[1-9]\d?$/.test(trimmed) && item.x <= badgeMaxX) {
          let bestTopLineY = null;
          for (const other of rawItems) {
            if (other === item) continue;
            if (other.x > item.x + 12) {
              const dy = other.y - item.y;
              if (dy >= -6 && dy <= 14) {
                if (bestTopLineY === null || other.y > bestTopLineY) {
                  bestTopLineY = other.y;
                }
              }
            }
          }
          if (bestTopLineY !== null) {
            item.y = bestTopLineY;
          }
        }
      }

      // Ordenar visualmente de arriba a abajo (Y descendente) y de izquierda a derecha (X ascendente)
      rawItems.sort((a, b) => {
        if (Math.abs(a.y - b.y) <= 5) {
          return a.x - b.x;
        }
        return b.y - a.y;
      });

      let lastY = null;
      let pageText = '';

      for (const item of rawItems) {
        const currentY = Math.round(item.y);

        if (lastY !== null && Math.abs(currentY - lastY) > 5) {
          pageText += '\n';
        } else if (pageText.length > 0 && !pageText.endsWith('\n') && !pageText.endsWith(' ')) {
          pageText += ' ';
        }

        pageText += item.str;
        if (item.hasEOL && !pageText.endsWith('\n')) {
          pageText += '\n';
        }
        lastY = currentY;
      }

      fullText += pageText.trim() + '\n\n';
      if (fullText.length >= MAX_EXTRACTED_CHARS) {
        fullText = fullText.slice(0, MAX_EXTRACTED_CHARS);
        break;
      }
    }

    return fullText.trim();
  } catch (err) {
    safeLogger.error('Error extracting text from PDF:', err);
    if (err?.message?.includes('cabecera PDF') || err?.message?.includes('10 MB')) {
      throw err;
    }
    throw new Error('No se pudo leer el archivo PDF. Comprueba que no esté dañado o protegido con contraseña.');
  } finally {
    if (doc && typeof doc.destroy === 'function') {
      try {
        await doc.destroy();
      } catch {
        // Ignorar fallo en limpieza de recursos PDF
      }
    }
  }
}

/**
 * Renderiza páginas de un archivo PDF a imágenes JPEG optimizadas (sin <iframe>/<object>, respeta CSP)
 * para mostrarlas en Modo Ventana o enviarlas a Gemini Vision IA.
 * @param {File} file
 * @returns {Promise<{ pageCount: number, images: string[] }>}
 */
export async function renderPdfToImages(file, { maxPages = 2, maxWidth = 1100, quality = 0.76 } = {}) {
  if (!file) {
    throw new Error('No se ha seleccionado ningún archivo PDF.');
  }
  if (file.size > MAX_PDF_SIZE_BYTES) {
    throw new Error('El archivo PDF supera el límite máximo permitido de 10 MB.');
  }

  let doc = null;
  try {
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    if (!hasValidPdfMagicHeader(bytes)) {
      throw new Error('El archivo no tiene una cabecera PDF válida (%PDF-).');
    }

    const loadingTask = pdfjsLib.getDocument({
      data: bytes,
      useWorkerFetch: false,
      isEvalSupported: false,
      enableXfa: false,
      useSystemFonts: true
    });

    doc = await loadingTask.promise;
    const total = Math.min(doc.numPages || 0, Math.max(1, Math.min(maxPages, 2)));
    const safeMaxWidth = Math.min(Math.max(400, maxWidth), 1200);
    const images = [];

    for (let i = 1; i <= total; i++) {
      const page = await doc.getPage(i);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(2.0, safeMaxWidth / Math.max(1, baseViewport.width));
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport }).promise;

      let dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length > 440000) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.6);
      }
      if (dataUrl.length > 445000) {
        // Reducir resolución si sigue excediendo límite seguro Zod/PostgreSQL
        const scaledCanvas = document.createElement('canvas');
        scaledCanvas.width = Math.max(300, Math.round(canvas.width * 0.72));
        scaledCanvas.height = Math.max(300, Math.round(canvas.height * 0.72));
        const sCtx = scaledCanvas.getContext('2d');
        sCtx.fillStyle = '#ffffff';
        sCtx.fillRect(0, 0, scaledCanvas.width, scaledCanvas.height);
        sCtx.drawImage(canvas, 0, 0, scaledCanvas.width, scaledCanvas.height);
        dataUrl = scaledCanvas.toDataURL('image/jpeg', 0.62);
      }
      images.push(dataUrl);
    }

    return {
      pageCount: doc.numPages || total,
      images
    };
  } catch (err) {
    safeLogger.error('Error rendering PDF to JPEG:', err);
    if (err?.message?.includes('cabecera PDF') || err?.message?.includes('10 MB')) {
      throw err;
    }
    throw new Error('No se pudo renderizar el archivo PDF. Comprueba que sea un PDF válido sin contraseña.');
  } finally {
    if (doc && typeof doc.destroy === 'function') {
      try {
        await doc.destroy();
      } catch {}
    }
  }
}
