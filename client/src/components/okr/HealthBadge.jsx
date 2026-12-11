import React from 'react';
import { healthMeta } from '../../utils/okr';

export default function HealthBadge({ health }) {
  const meta = healthMeta(health);
  return <span className={`ws-badge whitespace-nowrap shrink-0 ${meta.badge}`}>{meta.label}</span>;
}
