import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';
import { captureRef } from 'react-native-view-shot';

export interface SharePosterResult {
  ok: boolean;
  message: string;
}

/**
 * Exports a poster view as a high-res PNG on native (view-shot -> expo-sharing)
 * and attempts a real DOM SVG -> PNG file download on web (with navigator.share text fallback).
 */
export async function sharePosterCapture(params: {
  viewRef: unknown;
  fileName: string;
  summaryText: string;
  dialogTitle?: string;
}): Promise<SharePosterResult> {
  const { viewRef, fileName, summaryText, dialogTitle = 'Share Sinew Poster' } = params;

  if (Platform.OS === 'web') {
    try {
      const el = viewRef as { querySelector?: (s: string) => Element | null } | null;
      const svgNode = el && typeof el.querySelector === 'function' ? el.querySelector('svg') : null;
      if (svgNode && typeof XMLSerializer !== 'undefined' && typeof document !== 'undefined') {
        const xml = new XMLSerializer().serializeToString(svgNode);
        const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        try {
          const img = new window.Image();
          img.crossOrigin = 'anonymous';
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new Error('SVG render failed'));
            img.src = url;
          });
          const canvas = document.createElement('canvas');
          const scale = 2;
          canvas.width = Math.max(360, (svgNode.clientWidth || 320) * scale);
          canvas.height = Math.max(480, (svgNode.clientHeight || 420) * scale);
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#0C0C0D';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const pngUrl = canvas.toDataURL('image/png');
            const a = document.createElement('a');
            a.href = pngUrl;
            a.download = `${fileName}.png`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            return { ok: true, message: `Downloaded ${fileName}.png` };
          }
        } finally {
          URL.revokeObjectURL(url);
        }
      }
    } catch {
      // fall through to text share
    }

    try {
      await Share.share({ message: summaryText });
      return { ok: true, message: 'Shared summary text' };
    } catch {
      return { ok: false, message: 'Unable to share right now' };
    }
  }

  try {
    if (!viewRef) throw new Error('Missing view ref');
    const uri = await captureRef(viewRef as Parameters<typeof captureRef>[0], {
      format: 'png',
      quality: 1,
    });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle });
      return { ok: true, message: 'Poster ready to share' };
    }
    await Share.share({ message: summaryText });
    return { ok: true, message: 'Shared summary text' };
  } catch {
    try {
      await Share.share({ message: summaryText });
      return { ok: true, message: 'Shared summary text' };
    } catch {
      return { ok: false, message: 'Unable to share right now' };
    }
  }
}
