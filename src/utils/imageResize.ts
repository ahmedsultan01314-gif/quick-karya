/**
 * Downscale (preserving full uncropped aspect ratio) and iteratively compress
 * any selected portfolio image on Web to JPEG so it fits cleanly under 140 KB
 * (~185,000 data-URI characters) for Firestore without blocking large files.
 */
export function compressPortfolioImageFile(
  file: File,
  maxDimension = 1080,
  quality = 0.78,
  targetMaxChars = 185000
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.type && !file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (JPG, PNG, or WebP).'));
      return;
    }

    const loadAndCompress = (sourceUrl: string, shouldRevoke: boolean) => {
      const img = new Image();
      img.onerror = () => {
        if (shouldRevoke) URL.revokeObjectURL(sourceUrl);
        reject(new Error('Could not decode selected image. Please try another photo.'));
      };
      img.onload = () => {
        try {
          const origW = img.naturalWidth || img.width || maxDimension;
          const origH = img.naturalHeight || img.height || maxDimension;

          const drawScaled = (dim: number, q: number): string => {
            let width = origW;
            let height = origH;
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
              return '';
            }
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            return canvas.toDataURL('image/jpeg', q);
          };

          const passes: Array<[number, number]> = [
            [maxDimension, quality],
            [maxDimension, 0.62],
            [900, 0.54],
            [760, 0.46],
            [620, 0.38],
            [500, 0.32],
            [400, 0.26],
            [320, 0.22],
            [240, 0.2]
          ];

          let bestResult = '';
          for (const [dim, q] of passes) {
            const candidate = drawScaled(dim, q);
            if (!candidate) continue;
            if (!bestResult || candidate.length < bestResult.length) {
              bestResult = candidate;
            }
            if (candidate.length <= targetMaxChars) {
              if (shouldRevoke) URL.revokeObjectURL(sourceUrl);
              resolve(candidate);
              return;
            }
          }

          if (shouldRevoke) URL.revokeObjectURL(sourceUrl);
          if (bestResult) {
            resolve(bestResult);
          } else {
            reject(new Error('Could not process selected image.'));
          }
        } catch {
          if (shouldRevoke) URL.revokeObjectURL(sourceUrl);
          reject(new Error('Could not compress selected image.'));
        }
      };
      img.src = sourceUrl;
    };

    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const objectUrl = URL.createObjectURL(file);
      loadAndCompress(objectUrl, true);
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      loadAndCompress(String(reader.result || ''), false);
    };
    reader.readAsDataURL(file);
  });
}
