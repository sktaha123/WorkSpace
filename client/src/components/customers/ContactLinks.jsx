import { MapPin, MessageCircle, Phone } from 'lucide-react';
import { callUrl, mapUrl, whatsappNumber, whatsappUrl } from '../../utils/customers';

/** Call them, write to them, find them. Only what is known is shown. */
export default function ContactLinks({ name, phone, address, className = '' }) {
  const links = [
    phone && { label: 'Call', icon: Phone, href: callUrl(phone) },
    phone && whatsappNumber(phone) && { label: 'WhatsApp', icon: MessageCircle, href: whatsappUrl(phone), away: true },
    address && { label: 'Map', icon: MapPin, href: mapUrl(address), away: true },
  ].filter(Boolean);
  if (!links.length) return null;
  return (
    <ul className={`flex gap-2 ${className}`}>
      {links.map(({ label, icon: Icon, href, away }) => (
        <li key={label} className="flex-1">
          <a href={href} {...(away && { target: '_blank', rel: 'noreferrer' })} aria-label={`${label}: ${name}`} className="ws-btn-secondary min-h-11 w-full !px-2"><Icon className="h-4 w-4" aria-hidden="true" /> {label}</a>
        </li>
      ))}
    </ul>
  );
}
