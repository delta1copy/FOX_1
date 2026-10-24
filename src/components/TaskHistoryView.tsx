import React, { useState, useEffect } from 'react';
import { History, Download, Trash2, CheckCircle2, Clock, Sparkles } from 'lucide-react';

export interface TaskRecord {
  id: string;
  title: string;
  category: string;
  status: 'Completed' | 'In Progress' | 'Saved';
  timestamp: string;
  details: string;
}

export const TaskHistoryView: React.FC = () => {
  const [tasks, setTasks] = useState<TaskRecord[]>(() => {
    try {
      const saved = localStorage.getItem('fox_ai_tasks_log');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [
      {
        id: 'task-1',
        title: 'Master Resume Ingestion & Extraction',
        category: 'Resume & Career',
        status: 'Completed',
        timestamp: 'Today at 12:20 PM',
        details: 'Extracted contact details, full-stack competencies, and verified work history.'
      },
      {
        id: 'task-2',
        title: 'Three.js Mochi-Puff Simulation Tuning',
        category: '3D Simulation',
        status: 'Completed',
        timestamp: 'Today at 12:25 PM',
        details: 'Configured 8 visual presets, 6-layer GPU shell fur shaders, and boop squash physics.'
      },
      {
        id: 'task-3',
        title: 'Science Workbench Integration',
        category: 'Bioinformatics',
        status: 'Completed',
        timestamp: 'Today at 12:30 PM',
        details: 'Connected PubChem, RCSB PDB, UniProt, and ClinicalTrials.gov with provenance badges.'
      }
    ];
  });

  const exportTasks = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(tasks, null, 2));
    const a = document.createElement('a');
    a.href = dataStr;
    a.download = `fox_ai_task_history_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const clearTasks = () => {
    if (confirm('Clear task history?')) {
      setTasks([]);
      localStorage.removeItem('fox_ai_tasks_log');
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 shadow-xl overflow-hidden">
      <div className="p-4 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
            <History className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Task & Memory History</h2>
            <p className="text-xs text-slate-400">Autonomous task records, actions log, and data portability</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={exportTasks}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-white transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
          <button
            onClick={clearTasks}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-red-500/20 text-xs text-slate-400 hover:text-red-300 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {tasks.map((t) => (
          <div key={t.id} className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-white text-sm">{t.title}</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                {t.status}
              </span>
            </div>
            <p className="text-xs text-slate-300">{t.details}</p>
            <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono pt-1 border-t border-slate-800/80">
              <span>Category: {t.category}</span>
              <span>{t.timestamp}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
