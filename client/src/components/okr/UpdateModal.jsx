import CheckinModal from './CheckinModal';
import EntryModal from './EntryModal';

/** Whatever this number needs from a person: an amount to add, or its new value. */
export default function UpdateModal({ keyResult, ...rest }) {
  const props = { isOpen: Boolean(keyResult), keyResult, ...rest };
  return keyResult?.source === 'ENTRIES' ? <EntryModal {...props} /> : <CheckinModal {...props} />;
}
