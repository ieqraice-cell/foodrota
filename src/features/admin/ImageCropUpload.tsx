import { useRef, useState, type ChangeEvent } from 'react';
import { Check, Crop, Loader2, Upload, X, ZoomIn } from 'lucide-react';
import { auth } from '@/src/lib/firebase';
import { ResilientImage } from '@/src/components/ui/ResilientImage';
import { useToast } from '@/src/components/ui/Toast';

interface ImageCropUploadProps {
  label: string;
  value: string;
  onChange: (url: string) => void;
  aspectRatio?: number;
}

export function ImageCropUpload({
  label,
  value,
  onChange,
  aspectRatio = 1,
}: ImageCropUploadProps) {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [rawDataUrl, setRawDataUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [uploading, setUploading] = useState(false);

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast('Selecione uma imagem JPG, PNG ou WebP.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setRawDataUrl(String(reader.result));
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const applyCropAndUpload = async () => {
    const img = imgRef.current;
    if (!img || !rawDataUrl) return;

    const targetW = aspectRatio > 1.2 ? 960 : 720;
    const targetH = Math.round(targetW / aspectRatio);
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);

    const iw = img.naturalWidth || 800;
    const ih = img.naturalHeight || 800;
    const baseScale = Math.max(targetW / iw, targetH / ih);
    const drawW = iw * baseScale * zoom;
    const drawH = ih * baseScale * zoom;

    const maxPanX = Math.max(0, (drawW - targetW) / 2);
    const maxPanY = Math.max(0, (drawH - targetH) / 2);

    const dx = (targetW - drawW) / 2 + (offsetX / 100) * maxPanX;
    const dy = (targetH - drawH) / 2 + (offsetY / 100) * maxPanY;

    ctx.drawImage(img, dx, dy, drawW, drawH);

    const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.84);

    setUploading(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const resp = await fetch('/api/uploads', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          filename: 'cropped.jpg',
          mimeType: 'image/jpeg',
          dataBase64: compressedDataUrl,
        }),
      });
      const json = (await resp.json()) as { url?: string; error?: string };
      if (!resp.ok || !json.url) {
        throw new Error(json.error || 'Erro no upload da foto.');
      }
      onChange(json.url);
      setRawDataUrl(null);
      showToast('Foto recortada, comprimida e enviada!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro no upload da foto.', 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
        {label}
      </label>

      <div className="mt-1.5 flex items-center gap-3">
        <ResilientImage
          src={value}
          alt={label}
          className={`shrink-0 rounded-xl border border-zinc-200 object-cover dark:border-zinc-700 ${
            aspectRatio > 1.2 ? 'h-16 w-28' : 'h-16 w-16'
          }`}
        />

        <div className="flex flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 hover:border-[#EA1D2C] hover:text-[#EA1D2C] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
            >
              <Upload className="h-3.5 w-3.5" />
              Enviar Foto (Crop & Compressão)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileSelect}
              className="hidden"
            />
          </div>

          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Ou cole a URL da imagem (/src/assets/... ou https://...)"
            className="h-8 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs focus:border-[#EA1D2C] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
          />
        </div>
      </div>

      {/* Interactive Crop & Compress Modal */}
      {rawDataUrl && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-white p-5 shadow-2xl dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <h3 className="inline-flex items-center gap-2 font-display text-base font-bold">
                <Crop className="h-4 w-4 text-[#EA1D2C]" />
                Recortar e Comprimir Foto
              </h3>
              <button
                type="button"
                onClick={() => setRawDataUrl(null)}
                className="rounded-lg p-1 text-zinc-400 hover:text-zinc-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div
              className="relative mx-auto mt-4 overflow-hidden rounded-xl border border-zinc-300 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800"
              style={{
                width: '100%',
                aspectRatio: String(aspectRatio),
                maxHeight: '280px',
              }}
            >
              <img
                ref={imgRef}
                src={rawDataUrl}
                alt="Pré-visualização do recorte"
                className="h-full w-full object-cover transition-transform"
                style={{
                  transform: `scale(${zoom}) translate(${offsetX * 0.25}%, ${offsetY * 0.25}%)`,
                }}
              />
            </div>

            <div className="mt-4 space-y-2.5 text-xs">
              <label className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <ZoomIn className="h-3.5 w-3.5" /> Zoom
                </span>
                <input
                  type="range"
                  min={1}
                  max={2.4}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-48 accent-[#EA1D2C]"
                />
              </label>

              <label className="flex items-center justify-between gap-3">
                <span className="font-semibold">Posição Horizontal</span>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  step={5}
                  value={offsetX}
                  onChange={(e) => setOffsetX(Number(e.target.value))}
                  className="w-48 accent-[#EA1D2C]"
                />
              </label>

              <label className="flex items-center justify-between gap-3">
                <span className="font-semibold">Posição Vertical</span>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  step={5}
                  value={offsetY}
                  onChange={(e) => setOffsetY(Number(e.target.value))}
                  className="w-48 accent-[#EA1D2C]"
                />
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRawDataUrl(null)}
                className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold dark:border-zinc-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={() => void applyCropAndUpload()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA1D2C] px-4 py-2 text-xs font-bold text-white hover:bg-[#c81623] disabled:bg-zinc-400"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                Aplicar & Salvar Foto
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
