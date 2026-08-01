import React from 'react';

export function StatSkeleton() {
  return (
    <div className="bg-white rounded-3xl p-5 border border-slate-200/60 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <div className="w-10 h-10 rounded-2xl skeleton-shimmer" />
        <div className="w-12 h-5 rounded-full skeleton-shimmer" />
      </div>
      <div className="space-y-2 pt-2">
        <div className="w-20 h-4 rounded skeleton-shimmer" />
        <div className="w-28 h-8 rounded-lg skeleton-shimmer" />
      </div>
    </div>
  );
}

export function CardSkeleton() {
  return (
    <div className="bg-white rounded-3xl p-6 border border-slate-200/60 shadow-sm space-y-4">
      <div className="flex items-center justify-between">
        <div className="w-32 h-6 rounded skeleton-shimmer" />
        <div className="w-8 h-8 rounded-xl skeleton-shimmer" />
      </div>
      <div className="w-full h-12 rounded-xl skeleton-shimmer" />
      <div className="flex justify-between pt-2">
        <div className="w-20 h-4 rounded skeleton-shimmer" />
        <div className="w-16 h-4 rounded skeleton-shimmer" />
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5 }) {
  return (
    <div className="bg-white rounded-3xl p-6 border border-slate-200/60 shadow-sm space-y-4">
      <div className="w-48 h-6 rounded skeleton-shimmer mb-4" />
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center justify-between py-2 border-b border-slate-100">
            <div className="w-1/3 h-5 rounded skeleton-shimmer" />
            <div className="w-1/4 h-5 rounded skeleton-shimmer" />
            <div className="w-1/6 h-5 rounded skeleton-shimmer" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="ws-card p-6 sm:p-8 space-y-6 max-w-4xl mx-auto animate-fade-in">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-20 h-20 rounded-3xl skeleton-shimmer shrink-0" />
          <div className="space-y-2">
            <div className="w-40 h-6 rounded skeleton-shimmer" />
            <div className="w-24 h-4 rounded skeleton-shimmer" />
            <div className="w-36 h-4 rounded skeleton-shimmer pt-1" />
          </div>
        </div>
        <div className="w-28 h-10 rounded-full skeleton-shimmer" />
      </div>
      <div className="space-y-3 pt-6 border-t border-slate-100">
        <div className="w-20 h-4 rounded skeleton-shimmer" />
        <div className="w-full h-12 rounded-xl skeleton-shimmer" />
      </div>
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-6 animate-fade-in p-2">
      {/* Header Banner Skeleton */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="space-y-2">
          <div className="w-48 h-8 rounded-xl skeleton-shimmer" />
          <div className="w-64 h-4 rounded skeleton-shimmer" />
        </div>
        <div className="w-32 h-10 rounded-full skeleton-shimmer" />
      </div>

      {/* Grid Stats Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatSkeleton />
        <StatSkeleton />
        <StatSkeleton />
        <StatSkeleton />
      </div>

      {/* Main Content Card Skeleton */}
      <CardSkeleton />
    </div>
  );
}

export default PageSkeleton;
