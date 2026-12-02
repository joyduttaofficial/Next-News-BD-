import React from 'react';
import { BD_DIVISIONS } from '../../shared/bangladeshData';

interface BangladeshMapSvgProps {
  divisionCounts: Array<{ divisionId: string; count: number }>;
}

export const BangladeshMapSvg: React.FC<BangladeshMapSvgProps> = ({ divisionCounts }) => {
  const countMap = new Map(divisionCounts.map((d) => [d.divisionId, d.count]));
  const maxCount = Math.max(1, ...divisionCounts.map((d) => d.count));

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
      <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex items-center justify-center">
        <svg
          viewBox="0 0 340 330"
          className="w-full max-w-[280px] h-auto"
          role="img"
          aria-label="বাংলাদেশের ৮ বিভাগ অনুযায়ী পাঠক ও সংবাদ বিন্যাস মানচিত্র"
        >
          {/* Stylized geometric outline of Bangladesh */}
          <path
            d="M85,35 L130,30 L155,65 L195,70 L235,85 L285,105 L275,145 L245,165 L265,200 L290,265 L255,295 L235,245 L205,240 L175,280 L145,275 L120,255 L85,260 L75,215 L65,165 L55,115 L75,75 Z"
            className="fill-slate-200 dark:fill-slate-800 stroke-slate-400 dark:stroke-slate-600"
            strokeWidth="2"
          />

          {BD_DIVISIONS.map((div) => {
            const cnt = countMap.get(div.id) || 0;
            const radius = cnt > 0 ? 10 + Math.round((cnt / maxCount) * 14) : 8;
            return (
              <g key={div.id} transform={`translate(${div.mapX}, ${div.mapY})`}>
                <circle
                  r={radius}
                  className={
                    cnt > 0
                      ? 'fill-[#C8102E]/80 stroke-white dark:stroke-slate-900'
                      : 'fill-slate-400/60 stroke-white dark:stroke-slate-900'
                  }
                  strokeWidth="2"
                />
                <text
                  y={radius + 12}
                  textAnchor="middle"
                  className="text-[10px] font-semibold fill-slate-700 dark:fill-slate-300"
                >
                  {div.nameEn} ({cnt})
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="space-y-2.5">
        <h4 className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
          Division Breakdown (Real Recorded Events)
        </h4>
        {BD_DIVISIONS.map((div) => {
          const cnt = countMap.get(div.id) || 0;
          const pct = maxCount > 0 && cnt > 0 ? Math.max(4, Math.round((cnt / maxCount) * 100)) : 0;
          return (
            <div key={div.id} className="space-y-1">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="font-medium text-slate-800 dark:text-slate-200">{div.nameEn} ({div.nameBn})</span>
                <span className="font-mono text-slate-600 dark:text-slate-400">{cnt}</span>
              </div>
              <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-[#0B192C] dark:bg-rose-500 rounded-full" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
