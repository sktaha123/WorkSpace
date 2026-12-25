import React, { useEffect, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import Modal from './Modal';
import toast from 'react-hot-toast';
import API from '../services/api';
import { Spinner } from './Brand';
import { shrinkPhoto } from '../utils/photo';

const MAX_FILE_SIZE_MB = 5;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

/** `photo`: a picture already taken, shown straight away. */
export default function TaskVerificationModal({ isOpen, onClose, task, activeCompanyId, onSuccess, photo }) {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [opening, setOpening] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const choose = async (selectedFile) => {
    setErrorMsg('');

    if (!selectedFile) {
      setFile(null);
      setPreviewUrl(null);
      return;
    }

    if (!selectedFile.type.startsWith('image/')) {
      setErrorMsg('Please select a valid image file (JPG, PNG, WebP, etc.).');
      toast.error('Only image files are allowed.');
      return;
    }

    // A large photo is made smaller here, so only a picture that stays too large is refused.
    setOpening(true);
    try {
      const { file: small } = await shrinkPhoto(selectedFile);
      if (small.size > MAX_FILE_SIZE_BYTES) throw new Error(`The picture can be up to ${MAX_FILE_SIZE_MB} MB.`);
      setFile(small);
      setPreviewUrl(URL.createObjectURL(small));
    } catch (err) {
      setFile(null);
      setPreviewUrl(null);
      setErrorMsg(err.message);
    } finally {
      setOpening(false);
    }
  };
  const given = useRef(null);
  useEffect(() => {
    if (!photo || given.current === photo) return;
    given.current = photo;
    choose(photo);
  }, [photo]);

  if (!isOpen || !task) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      setErrorMsg('Proof of work image is required.');
      toast.error('Please upload an image before submitting.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
      const formData = new FormData();
      formData.append('file', file);
      if (note.trim()) {
        formData.append('note', note.trim());
      }

      const res = await API.post(
        `/companies/${activeCompanyId}/tasks/${task.id}/verify`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );

      if (res.data.success) {
        toast.success('Proof submitted. The task is now under review.');
        onSuccess?.(res.data.task);
        onClose();
      }
    } catch (err) {
      console.error('Task verification submission error:', err);
      const msg = err.response?.data?.message || 'Failed to submit verification.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Send for review" maxWidth="max-w-lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm text-fg-3">
          <span className="font-medium text-fg">{task.title}</span> {photo ? 'goes to your manager to check.' : 'needs a picture of the finished work. A manager sees it and approves it or sends it back.'}
        </p>

        <div>
          <span className="mb-1.5 flex items-center justify-between text-xs font-medium text-fg-2">
            Picture
          </span>
          <label className={`relative block cursor-pointer rounded-lg border border-dashed p-4 text-center transition-colors focus-within:border-accent ${previewUrl ? 'border-line-strong' : 'border-line hover:border-line-strong'}`}>
            <input type="file" accept="image/*" onChange={(e) => choose(e.target.files?.[0])} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label="Choose a picture" />
            {previewUrl ? (
              <>
                <img src={previewUrl} alt="Preview of your picture" className="mx-auto max-h-44 rounded-md object-contain" />
                <span className="mt-2 block truncate text-xs text-fg-3">Choose another to replace it</span>
              </>
            ) : (
              <span className="flex flex-col items-center gap-1.5 py-3">
                {opening ? <Spinner className="w-5" /> : <Upload className="h-5 w-5 text-fg-3" />}
                <span className="text-sm text-fg">{opening ? 'Getting the picture ready' : 'Choose a photo or screenshot'}</span>
                <span className="text-xs text-fg-3">Large photos are made smaller</span>
              </span>
            )}
          </label>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-fg-2">Note for your manager (optional)</span>
          <textarea rows={photo ? 1 : 3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything they should know" className="ws-input w-full resize-none" />
        </label>

        {errorMsg && <p role="alert" className="rounded-lg border border-bad/30 bg-bad-soft px-3 py-2 text-xs text-bad">{errorMsg}</p>}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={submitting} className="ws-btn-secondary">Cancel</button>
          <button type="submit" disabled={submitting || opening || !file} className="ws-btn-primary">
            {submitting ? <><Spinner className="w-4" /> Sending…</> : 'Send for review'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
