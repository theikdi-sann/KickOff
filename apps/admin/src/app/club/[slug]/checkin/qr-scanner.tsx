'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { Html5Qrcode } from 'html5-qrcode';

type QrScannerProps = {
  onDecode: (text: string) => void;
  onError: (message: string) => void;
};

function isLocalhost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

function cameraErrorMessage(error: unknown): string {
  if (typeof window !== 'undefined' && !window.isSecureContext && !isLocalhost()) {
    return 'Camera access requires HTTPS or localhost. Open this page over HTTPS or use localhost.';
  }

  const name =
    typeof error === 'object' && error !== null && 'name' in error
      ? String((error as { name?: unknown }).name)
      : '';
  const message = error instanceof Error ? error.message : String(error ?? '');

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || /permission/i.test(message)) {
    return 'Camera permission was denied. Allow camera access in the browser, then try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || /no camera|requested device/i.test(message)) {
    return 'No camera was found on this device. Use manual token entry instead.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || /in use|not readable|readable/i.test(message)) {
    return 'The camera is already in use by another app. Close it and try again.';
  }

  return message || 'Could not start the camera. Use manual token entry instead.';
}

export function QrScanner({ onDecode, onError }: QrScannerProps) {
  const reactId = useId();
  const elementId = `qr-reader-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const decodedRef = useRef(false);
  const onDecodeRef = useRef(onDecode);
  const onErrorRef = useRef(onError);
  const [status, setStatus] = useState<'starting' | 'running' | 'stopped'>('starting');

  useEffect(() => {
    onDecodeRef.current = onDecode;
  }, [onDecode]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    let disposed = false;

    async function start() {
      if (typeof window !== 'undefined' && !window.isSecureContext && !isLocalhost()) {
        onErrorRef.current(
          'Camera access requires HTTPS or localhost. Open this page over HTTPS or use localhost.',
        );
        setStatus('stopped');
        return;
      }

      try {
        const { Html5Qrcode: Html5QrcodeClass, Html5QrcodeSupportedFormats } = await import(
          'html5-qrcode'
        );

        if (disposed) return;

        const scanner = new Html5QrcodeClass(elementId, {
          formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
          verbose: false,
        });
        scannerRef.current = scanner;

        if (disposed) {
          scanner.clear();
          return;
        }

        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 240, height: 240 },
            aspectRatio: 1,
          },
          (decodedText) => {
            // The camera keeps emitting frames. Lock after the first read so
            // one activation can only produce one scan request.
            if (decodedRef.current) return;
            decodedRef.current = true;
            onDecodeRef.current(decodedText);
          },
          () => {
            // Per-frame "no QR found" errors are expected; ignore them.
          },
        );

        if (disposed) {
          await scanner.stop().catch(() => undefined);
          scanner.clear();
          return;
        }

        setStatus('running');
      } catch (error) {
        if (disposed) return;
        setStatus('stopped');
        onErrorRef.current(cameraErrorMessage(error));
      }
    }

    void start();

    return () => {
      disposed = true;
      const scanner = scannerRef.current;
      scannerRef.current = null;
      if (!scanner) return;
      scanner
        .stop()
        .catch(() => undefined)
        .finally(() => {
          try {
            scanner.clear();
          } catch {
            // The scanner may already be cleared.
          }
        });
    };
  }, [elementId]);

  return (
    <div className="space-y-2">
      <div className="relative mx-auto w-full max-w-sm overflow-hidden rounded-xl bg-slate-900">
        <div id={elementId} className="w-full [&_video]:block [&_video]:w-full" />
        {status === 'starting' && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900 text-sm text-white/80">
            Starting camera...
          </div>
        )}
      </div>
      <p className="text-center text-xs text-slate-500">
        Point the camera at the fan&apos;s pass QR. One scan is read per activation.
      </p>
    </div>
  );
}
