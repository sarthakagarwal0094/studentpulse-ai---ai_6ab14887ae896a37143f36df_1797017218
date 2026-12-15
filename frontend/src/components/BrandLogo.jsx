import React from 'react';
import { GraduationCap } from 'lucide-react';
import { Link } from 'react-router-dom';

export function BrandLogo({ to = '/', compact = false }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5 group focus:outline-none">
      <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#2563EB] group-hover:bg-[#DBEAFE] transition-colors">
        <GraduationCap className="w-5 h-5" />
      </div>
      {!compact && (
        <span className="text-lg font-bold tracking-tight text-[#0F172A]">
          StudentPulse <span className="text-[#2563EB]">AI</span>
        </span>
      )}
    </Link>
  );
}
