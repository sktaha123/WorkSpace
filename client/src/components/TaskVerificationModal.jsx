import React, { useState } from 'react';
import { X, Upload, FileImage, AlertCircle, CheckCircle2, MessageSquare } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../services/api';
import { Spinner } from './Brand';

const MAX_FILE_SIZE_MB = 5;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

export default function TaskVerificationModal({ isOpen, onClose, task, activeCompanyId, onSuccess }) {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen || !task) return null;

  const handleFileChange = (e) => {
    const selectedFile = e.target.files?.[0];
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

    if (selectedFile.size > MAX_FILE_SIZE_BYTES) {
      setErrorMsg(`Image size must be less than ${MAX_FILE_SIZE_MB}MB.`);
      toast.error(`File size exceeds ${MAX_FILE_SIZE_MB}MB limit.`);
      return;
    }

    setFile(selectedFile);
    const reader = new FileReader();
    reader.onloadend = () => {
      setPreviewUrl(reader.result);
    };
    reader.readAsDataURL(selectedFile);
  };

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 animate-fade-in">
      <div className="bg-surface border border-line rounded-[28px] shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-line bg-surface-2/50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-accent/20 text-accent-text flex items-center justify-center shrink-0">
              <FileImage className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-fg truncate">Submit Proof of Work</h3>
              <p className="text-[11px] font-semibold text-fg-3 truncate">{task.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-fg-3 hover:text-fg-2 transition p-1.5 rounded-xl hover:bg-surface-2"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1 scrollbar-thin">
          <div className="bg-warn-soft border border-warn/30 rounded-2xl p-3.5 flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-warn shrink-0 mt-0.5" />
            <p className="text-xs font-semibold text-warn leading-relaxed">
              This task requires photo proof of completion. Uploaded images will be sent to managers for verification.
            </p>
          </div>

          {/* Image Upload Box */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-fg-2 flex items-center justify-between">
              <span>Image Proof *</span>
              <span className="text-[10px] text-fg-3 font-semibold">Max {MAX_FILE_SIZE_MB}MB</span>
            </label>

            <div className="relative group">
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
              />
              <div className={`border-2 border-dashed rounded-2xl p-4 text-center transition-all ${
                previewUrl 
                  ? 'border-accent bg-accent/5' 
                  : 'border-line hover:border-line-strong bg-surface-2'
              }`}>
                {previewUrl ? (
                  <div className="space-y-3">
                    <img
                      src={previewUrl}
                      alt="Proof preview"
                      className="max-h-48 mx-auto rounded-xl object-contain shadow-sm border border-line"
                    />
                    <div className="flex items-center justify-center gap-2 text-xs font-bold text-accent-text">
                      <CheckCircle2 className="w-4 h-4" />
                      <span className="truncate max-w-[200px]">{file?.name}</span>
                      <span className="text-[10px] text-fg-3">({(file.size / (1024 * 1024)).toFixed(2)} MB)</span>
                    </div>
                    <p className="text-[10px] font-semibold text-fg-3">Tap or click to replace image</p>
                  </div>
                ) : (
                  <div className="py-4 space-y-2">
                    <div className="w-10 h-10 rounded-full bg-surface-2 flex items-center justify-center mx-auto text-fg-3 group-hover:scale-110 transition">
                      <Upload className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-fg">Tap to upload photo or screenshot</p>
                      <p className="text-[10px] text-fg-3 font-medium mt-0.5">PNG, JPG, WebP up to 5MB</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Note to Authorities */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-fg-2 flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-fg-3" />
              <span>Note for Upper Authorities (Optional)</span>
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Add any additional details or explanations for your manager..."
              className="w-full p-3 text-xs bg-surface-2/60 border border-line rounded-xl shadow-xs placeholder:text-fg-3 resize-none transition focus:bg-surface focus:border-fg focus:outline-none text-fg font-medium"
            />
          </div>

          {errorMsg && (
            <p className="text-xs font-bold text-bad bg-bad-soft p-2.5 rounded-xl border border-bad/30">
              {errorMsg}
            </p>
          )}

          {/* Footer Action Buttons */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl text-xs font-bold text-fg-2 hover:bg-surface-2 transition"
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !file}
              className="h-10 px-5 rounded-2xl text-xs font-extrabold bg-inverse text-inverse-fg hover:opacity-90 disabled:opacity-50 transition shadow-xs flex items-center gap-2 justify-center"
            >
              {submitting ? (
                <>
                  <Spinner className="w-4" />
                  <span>Submitting...</span>
                </>
              ) : (
                <span>Submit for Review</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
