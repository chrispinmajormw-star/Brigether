'use client';
import { Icon } from './Icons';
import { useT } from '@/lib/i18n';

type Props = {
  canScreen: boolean;
  onScreen: () => void;
  onDocument: (file: File | null) => void;
  onPhotos: (files: File[]) => void;
  onCamera: () => void;
  onClose: () => void;
};

const row = 'w-full flex items-center gap-3 text-left rounded-2xl p-3 hover:bg-sand transition cursor-pointer';
const badge = 'w-10 h-10 rounded-2xl bg-sand grid place-items-center shrink-0';
const DOC_TYPES = '.pdf,application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export function PresentMenu({ canScreen, onScreen, onDocument, onPhotos, onCamera, onClose }: Props) {
  const t = useT();
  return (
    <div className="fixed bottom-[4.75rem] sm:bottom-24 inset-x-0 flex justify-center z-30 px-3 pb-[env(safe-area-inset-bottom)]">
      <div role="group" aria-label={t('Present')} className="bg-white text-ink rounded-3xl p-2 w-full max-w-sm shadow-2xl max-h-[70dvh] overflow-y-auto">
        <div className="flex items-center justify-between px-3 pt-2 pb-1">
          <p className="font-bold">{t('Present')}</p>
          <button onClick={onClose} aria-label={t('Close')} className="p-2 rounded-full hover:bg-sand">
            <Icon name="x" className="w-4 h-4" />
          </button>
        </div>

        {canScreen && (
          <button onClick={onScreen} className={row}>
            <span className={badge}><Icon name="screen" /></span>
            <span>
              <span className="block font-semibold">{t('Share your screen')}</span>
              <span className="block text-xs text-ink/60">{t('Entire screen, a window or a browser tab')}</span>
            </span>
          </button>
        )}

        <label className={row}>
          <span className={badge}><Icon name="copy" /></span>
          <span>
            <span className="block font-semibold">{t('Present a PDF or Word document')}</span>
            <span className="block text-xs text-ink/60">{t('PDF is best. Word (.docx) may look slightly different.')}</span>
          </span>
          <input type="file" accept={DOC_TYPES} className="sr-only"
            onChange={(e) => {
              const file = e.target.files && e.target.files[0] ? e.target.files[0] : null;
              e.target.value = '';
              onDocument(file);
            }} />
        </label>

        <label className={row}>
          <span className={badge}><Icon name="image" /></span>
          <span>
            <span className="block font-semibold">{t('Show photos or slides')}</span>
            <span className="block text-xs text-ink/60">{t('Pick pictures from your device and flip through them')}</span>
          </span>
          <input type="file" accept="image/*" multiple className="sr-only"
            onChange={(e) => {
              const files = e.target.files ? Array.from(e.target.files) : [];
              e.target.value = '';
              onPhotos(files);
            }} />
        </label>

        <button onClick={onCamera} className={row}>
          <span className={badge}><Icon name="camera" /></span>
          <span>
            <span className="block font-semibold">{t('Show with your camera')}</span>
            <span className="block text-xs text-ink/60">{t('Point it at a board, a book or paper. Your own camera turns off while you do.')}</span>
          </span>
        </button>

        {!canScreen && (
          <p className="px-3 pt-1 pb-2 text-xs text-ink/60">
            {t('Phones cannot share their whole screen from a browser, so present a document, photos or your camera.')}
          </p>
        )}
      </div>
    </div>
  );
}
