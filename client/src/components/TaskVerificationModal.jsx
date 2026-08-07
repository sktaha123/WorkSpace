import React, { useState } from 'react';
import { X, Upload, FileImage, AlertCircle, CheckCircle2, MessageSquare } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../services/api';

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
        toast.success('Proof of work submitted! Task moved to Under Review.');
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white border border-slate-200/90 rounded-[28px] shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#a3e635]/20 text-[#3f6212] flex items-center justify-center shrink-0">
              <FileImage className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-slate-900 truncate">Submit Proof of Work</h3>
              <p className="text-[11px] font-semibold text-slate-500 truncate">{task.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 transition p-1.5 rounded-xl hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1 scrollbar-thin">
          <div className="bg-amber-50/80 border border-amber-200/80 rounded-2xl p-3.5 flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-xs font-semibold text-amber-800 leading-relaxed">
              This task requires photo proof of completion. Uploaded images will be sent to managers for verification.
            </p>
          </div>

          {/* Image Upload Box */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
              <span>Image Proof *</span>
              <span className="text-[10px] text-slate-400 font-semibold">Max {MAX_FILE_SIZE_MB}MB</span>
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
                  ? 'border-[#a3e635] bg-[#a3e635]/5' 
                  : 'border-slate-200 hover:border-slate-400 bg-slate-50/60'
              }`}>
                {previewUrl ? (
                  <div className="space-y-3">
                    <img
                      src={previewUrl}
                      alt="Proof preview"
                      className="max-h-48 mx-auto rounded-xl object-contain shadow-sm border border-slate-200"
                    />
                    <div className="flex items-center justify-center gap-2 text-xs font-bold text-[#3f6212]">
                      <CheckCircle2 className="w-4 h-4" />
                      <span className="truncate max-w-[200px]">{file?.name}</span>
                      <span className="text-[10px] text-slate-400">({(file.size / (1024 * 1024)).toFixed(2)} MB)</span>
                    </div>
                    <p className="text-[10px] font-semibold text-slate-400">Tap or click to replace image</p>
                  </div>
                ) : (
                  <div className="py-4 space-y-2">
                    <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-500 group-hover:scale-110 transition">
                      <Upload className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800">Tap to upload photo or screenshot</p>
                      <p className="text-[10px] text-slate-400 font-medium mt-0.5">PNG, JPG, WebP up to 5MB</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Note to Authorities */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
              <span>Note for Upper Authorities (Optional)</span>
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Add any additional details or explanations for your manager..."
              className="w-full p-3 text-xs bg-slate-50/60 border border-slate-200 rounded-xl shadow-xs placeholder:text-slate-400 resize-none transition focus:bg-white focus:border-slate-900 focus:outline-none text-slate-800 font-medium"
            />
          </div>

          {errorMsg && (
            <p className="text-xs font-bold text-red-600 bg-red-50 p-2.5 rounded-xl border border-red-200">
              {errorMsg}
            </p>
          )}

          {/* Footer Action Buttons */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !file}
              className="h-10 px-5 rounded-2xl text-xs font-extrabold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 transition shadow-xs flex items-center gap-2 justify-center"
            >
              {submitting ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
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
