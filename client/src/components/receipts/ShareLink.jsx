import { Copy, ExternalLink, Share } from 'lucide-react';
import toast from 'react-hot-toast';
import { whatsappNumber, whatsappUrl } from '../../utils/customers';
import ThreadCheck from '../ui/ThreadCheck';

/** The page for a customer is made: send it. `message` is what WhatsApp starts with, with the link in it. With their `phone` it opens their chat. */
export default function ShareLink({ url, customer, note, message, foot, phone }) {
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); toast.success('Link copied'); } catch { toast.error('Could not copy the link.'); }
  };
  return (
    <>
      <div className="text-center">
        <ThreadCheck className="mx-auto h-10 w-[60px]" />
        <p className="mt-3 text-lg font-semibold text-fg">The page for {customer} is ready</p>
        <p className="mt-1 text-sm text-fg-2">{note}</p>
      </div>
      <div className="mt-6 space-y-3">
        <a data-autofocus href={whatsappUrl(phone, message)} target="_blank" rel="noreferrer" className="ws-btn-primary min-h-12 w-full"><Share className="h-4 w-4" /> {whatsappNumber(phone) ? 'Send on WhatsApp' : 'Share on WhatsApp'}</a>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={copy} className="ws-btn-secondary min-h-12"><Copy className="h-4 w-4" /> Copy the link</button>
          <a href={`${url}?preview=1`} target="_blank" rel="noreferrer" className="ws-btn-secondary min-h-12"><ExternalLink className="h-4 w-4" /> See the page</a>
        </div>
      </div>
      <p className="mt-4 text-center text-xs text-fg-3">{foot}</p>
    </>
  );
}
