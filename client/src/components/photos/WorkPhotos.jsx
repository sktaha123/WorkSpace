import { useCallback, useState } from 'react';
import API from '../../services/api';
import useLoad from '../../hooks/useLoad';
import Modal from '../Modal';
import ProofPhoto from './ProofPhoto';
import { tr } from '../../utils/language';

const noteOf = (p) => (p.in_app === false ? tr('Not taken in the app') : p.time_known === false ? tr('Phone time') : null);

/** The photos of a task side by side. A tap shows one full size. */
export function PhotoGrid({ photos }) {
  const [open, setOpen] = useState(null);
  return (
    <>
      <div className={`grid gap-3 ${photos.length > 1 ? 'grid-cols-2' : ''}`}>
        {photos.map((p) => <ProofPhoto key={p.id} url={p.url} kind={p.kind} takenAt={p.taken_at} note={noteOf(p)} onOpen={() => setOpen(p)} />)}
      </div>
      <Modal isOpen={Boolean(open)} onClose={() => setOpen(null)} title={open?.kind === 'BEFORE' ? tr('Before') : tr('After')} maxWidth="max-w-4xl">
        {open && (
          <>
            <img src={open.url} alt={`${open.kind === 'BEFORE' ? tr('Before') : tr('After')} the work, full size`} className="mx-auto max-h-[65vh] w-auto max-w-full object-contain" />
            <a href={open.url} target="_blank" rel="noreferrer" className="ws-btn-secondary mt-4 w-full sm:ml-auto sm:flex sm:w-fit">{tr('Open the photo')}</a>
          </>
        )}
      </Modal>
    </>
  );
}

/** The same in a task's panel, loaded when the panel opens. */
export default function WorkPhotos({ companyId, taskId }) {
  const [photos, setPhotos] = useState([]);
  const load = useCallback(async () => {
    const { data } = await API.get(`/companies/${companyId}/tasks/${taskId}/photos`);
    return () => setPhotos(data.photos);
  }, [companyId, taskId]);
  const { loading, failed, reload } = useLoad(load, ['tasks']);
  if (loading) return <div className="skeleton-shimmer aspect-[8/3] w-full" aria-label="Loading" />;
  if (failed) return <button type="button" onClick={() => reload()} className="ws-btn-secondary w-full">{tr('The photos did not load. Try again')}</button>;
  return <PhotoGrid photos={photos} />;
}
