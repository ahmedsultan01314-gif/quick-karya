/**
 * Downscale and compress an uploaded portfolio image on Web so Firestore
 * document size stays comfortably under the 1MB document limit.
 */
export function compressPortfolioImageFile(
  file: File,
  maxDimension = 720,
  quality = 0.65
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid JPG, PNG, or WebP image file.'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('Image file must be under 10MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Could not load selected image.'));
      img.onload = () => {
        try {
          const drawScaled = (dim: number, q: number): string => {
            let width = img.naturalWidth || img.width || dim;
            let height = img.naturalHeight || img.height || dim;
            if (width > dim || height > dim) {
              if (width >= height) {
                height = Math.round((height * dim) / width);
                width = dim;
              } else {
                width = Math.round((width * dim) / height);
                height = dim;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, width);
            canvas.height = Math.max(1, height);
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              return rawDataUrl;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            return canvas.toDataURL('image/jpeg', q);
          };

          let compressed = drawScaled(maxDimension, quality);
          if (compressed.length > 180000) {
            compressed = drawScaled(540, 0.5);
          }
          if (compressed.length > 180000) {
            compressed = drawScaled(420, 0.42);
          }
          resolve(compressed);
        } catch {
          resolve(rawDataUrl);
        }
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}
