import { useState } from 'react';
import { Check, Copy, FileCode2 } from 'lucide-react';
import { GeneratedFile } from '../utils/haIntegrationGenerator';

interface IntegrationCodeViewProps {
  files: GeneratedFile[];
  onDownloadZip: () => void;
}

export function IntegrationCodeView({
  files,
  onDownloadZip,
}: IntegrationCodeViewProps) {
  const [selectedPath, setSelectedPath] = useState<string>(files[0]?.path ?? '');
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const handleCopy = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedPath(activeFile.path);
      window.setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Home Assistant Custom Integration
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Generic multi-account <span className="font-mono">custom_components/bescom_bill</span> package — install once, then add each 10-digit Account ID via Home Assistant&apos;s Add Integration UI.
          </p>
        </div>

        <button
          type="button"
          onClick={onDownloadZip}
          className="inline-flex items-center justify-center rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-700"
        >
          Download Complete Package (.zip)
        </button>
      </div>

      {/* 3-Step Install Instructions */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <p className="text-xs font-semibold text-slate-900">01. Install Integration Once</p>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed">
            Unzip and copy <span className="font-mono">custom_components/bescom_bill/</span> into your Home Assistant <span className="font-mono">/config/</span> folder, then restart HA.
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold text-slate-900">02. Add Each Account via UI</p>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed">
            Open Settings → Devices &amp; Services → Add Integration, search <span className="font-medium">BESCOM Monthly Electricity Bill</span>, and enter each 10-digit Account ID. Repeat for multiple properties.
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold text-slate-900">03. Pair Energy Dashboard</p>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed">
            Each account creates its own device and entities (e.g. <span className="font-mono">sensor.bescom_home_meter_reading</span>) ready for Home Assistant&apos;s Energy Dashboard.
          </p>
        </div>
      </div>

      {/* File Explorer + Code Viewer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/70">
          <div className="px-4 py-3 border-b border-slate-200">
            <p className="text-xs font-semibold text-slate-700">
              Package Contents ({files.length} files)
            </p>
          </div>
          <ul className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
            {files.map((file) => {
              const isSelected = file.path === activeFile?.path;
              return (
                <li key={file.path}>
                  <button
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-sky-700 ${
                      isSelected
                        ? 'bg-sky-50 text-sky-900'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <FileCode2
                      className={`h-4 w-4 mt-0.5 shrink-0 ${
                        isSelected ? 'text-sky-700' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-medium truncate">{file.label}</p>
                      <p className="text-[11px] text-slate-500 line-clamp-1">
                        {file.description}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="lg:col-span-8 flex flex-col min-w-0">
          {activeFile && (
            <>
              <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3 bg-white">
                <div className="min-w-0">
                  <p className="font-mono text-xs font-semibold text-slate-900 truncate">
                    {activeFile.path}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {activeFile.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-700"
                >
                  {copiedPath === activeFile.path ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy File</span>
                    </>
                  )}
                </button>
              </div>

              <div className="overflow-auto bg-slate-950 p-5 max-h-[560px]">
                <pre className="font-mono text-xs leading-relaxed text-slate-100">
                  <code>{activeFile.content}</code>
                </pre>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
