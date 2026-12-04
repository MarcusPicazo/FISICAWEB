import { useEffect, useRef, type ReactNode } from 'react';
import { useI18n } from '../i18n';

export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="dlg-title"
      className={`${wide ? 'w-[min(48rem,95vw)]' : 'w-[min(28rem,95vw)]'} rounded-lg bg-white p-0 text-slate-900 shadow-xl backdrop:bg-black/50 dark:bg-slate-900 dark:text-slate-100`}>
      <div className="flex items-center border-b border-slate-200 px-4 py-3 dark:border-slate-700">
        <h2 id="dlg-title" className="flex-1 text-lg">{title}</h2>
        <button className="btn-ghost" onClick={() => ref.current?.close()} aria-label={t.close}>✕</button>
      </div>
      <div className="max-h-[75vh] overflow-auto p-4">{children}</div>
    </dialog>
  );
}
