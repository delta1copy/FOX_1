import React, { useState, useEffect } from 'react';
import {
  FlaskConical, Dna, Atom, FileText, Search, ExternalLink,
  ShieldCheck, RefreshCw, CheckCircle2, AlertTriangle, Layers
} from 'lucide-react';
import { validateScienceIdentifier } from '../utils/rules';
import { apiFetch } from '../utils/api';

interface ScienceWorkbenchProps {
  initialExample?: string;
}

export const ScienceWorkbench: React.FC<ScienceWorkbenchProps> = ({
  initialExample = 'TP53'
}) => {
  const [activeTab, setActiveTab] = useState<'compounds' | 'proteins' | 'structures' | 'trials'>('proteins');
  const [queryInput, setQueryInput] = useState(initialExample);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  // Quick try example chips as mandated by the science skill
  const exampleChips = [
    { label: 'TP53 (Tumor Suppressor)', tab: 'proteins' as const, query: 'P04637' },
    { label: 'BRCA1 (DNA Repair)', tab: 'proteins' as const, query: 'P38398' },
    { label: 'Imatinib (Gleevec)', tab: 'compounds' as const, query: 'Imatinib' },
    { label: 'Aspirin (Compound)', tab: 'compounds' as const, query: '2244' },
    { label: '1CBS (RCSB Crystal)', tab: 'structures' as const, query: '1CBS' },
    { label: '4HHB (Hemoglobin PDB)', tab: 'structures' as const, query: '4HHB' },
    { label: 'Osimertinib (Clinical Trials)', tab: 'trials' as const, query: 'Osimertinib' },
  ];

  const handleSearch = async (tabOverride?: string, queryOverride?: string) => {
    const targetTab = tabOverride || activeTab;
    const targetQuery = queryOverride || queryInput;
    if (!targetQuery.trim()) return;

    setLoading(true);
    setError(null);

    let apiType = 'uniprot';
    if (targetTab === 'compounds') apiType = 'pubchem';
    else if (targetTab === 'structures') apiType = 'pdb';
    else if (targetTab === 'trials') apiType = 'clinicaltrials';

    try {
      const res = await apiFetch(`/api/science/query?type=${apiType}&query=${encodeURIComponent(targetQuery.trim())}`);
      const result = await res.json();
      if (!res.ok || result.error) {
        throw new Error(result.error || 'Failed to retrieve authoritative record.');
      }
      setData(result);
    } catch (err: any) {
      setError(err.message);
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Auto-load initial example on mount so user never lands on empty state
    handleSearch('proteins', 'P04637');
  }, []);

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 shadow-xl overflow-hidden">
      {/* Top Header & Overview */}
      <div className="p-4 bg-slate-900/90 border-b border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-teal-500/20 text-teal-300 border border-teal-500/30">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>Google DeepMind Science Skills Workbench</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-teal-500/20 text-teal-300 border border-teal-500/40">
                  Authoritative NIH / PDB / UniProt
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Cross-database bioinformatics, chemical compound explorer, and 3D macromolecular analysis
              </p>
            </div>
          </div>

          {/* Tab Navigation */}
          <div className="flex items-center gap-1 p-1 bg-slate-950 rounded-xl border border-slate-800 text-xs">
            <button
              onClick={() => {
                setActiveTab('proteins');
                setQueryInput('P04637');
                handleSearch('proteins', 'P04637');
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                activeTab === 'proteins' ? 'bg-teal-600 text-white font-semibold' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Dna className="w-3.5 h-3.5" />
              <span>Proteins (UniProt)</span>
            </button>
            <button
              onClick={() => {
                setActiveTab('structures');
                setQueryInput('1CBS');
                handleSearch('structures', '1CBS');
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                activeTab === 'structures' ? 'bg-teal-600 text-white font-semibold' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Structures (PDB)</span>
            </button>
            <button
              onClick={() => {
                setActiveTab('compounds');
                setQueryInput('Imatinib');
                handleSearch('compounds', 'Imatinib');
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                activeTab === 'compounds' ? 'bg-teal-600 text-white font-semibold' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Atom className="w-3.5 h-3.5" />
              <span>Compounds (PubChem)</span>
            </button>
            <button
              onClick={() => {
                setActiveTab('trials');
                setQueryInput('Osimertinib');
                handleSearch('trials', 'Osimertinib');
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                activeTab === 'trials' ? 'bg-teal-600 text-white font-semibold' : 'text-slate-400 hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Trials (ClinicalTrials)</span>
            </button>
          </div>
        </div>

        {/* Quick-Try Example Chips Bar */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 text-xs">
          <span className="text-[11px] font-semibold text-slate-400 shrink-0">Try Examples:</span>
          {exampleChips.map((chip, idx) => (
            <button
              key={idx}
              onClick={() => {
                setActiveTab(chip.tab);
                setQueryInput(chip.query);
                handleSearch(chip.tab, chip.query);
              }}
              className="px-2.5 py-1 rounded-full bg-slate-800/80 hover:bg-teal-500/20 text-slate-300 hover:text-teal-200 border border-slate-700/80 hover:border-teal-500/40 whitespace-nowrap transition-colors cursor-pointer text-[11px]"
              aria-label={`Load example ${chip.label}`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Search Query Input Bar */}
        <div className="flex items-center gap-2 mt-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder={
                activeTab === 'proteins'
                  ? 'Enter UniProt Accession (e.g. P04637 for TP53, P38398 for BRCA1)...'
                  : activeTab === 'structures'
                  ? 'Enter 4-character PDB ID (e.g. 1CBS, 4HHB, 7XYZ)...'
                  : activeTab === 'compounds'
                  ? 'Enter PubChem CID or compound name (e.g. Imatinib, 2244, Aspirin)...'
                  : 'Enter disease or drug name (e.g. Osimertinib, Melanoma)...'
              }
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-teal-500"
              aria-label="Scientific identifier input"
            />
          </div>
          <button
            onClick={() => handleSearch()}
            disabled={loading || !queryInput.trim()}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold tracking-wide disabled:opacity-50 cursor-pointer transition-colors shadow-md shadow-teal-600/30"
          >
            {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            <span>Fetch Data</span>
          </button>
        </div>
      </div>

      {/* Main Results View */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {loading && (
          <div className="flex flex-col items-center justify-center p-12 text-slate-400 text-xs">
            <RefreshCw className="w-6 h-6 animate-spin text-teal-400 mb-2" />
            <span>Querying authoritative scientific repositories...</span>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-sm">Query Failed</p>
              <p className="mt-1">{error}</p>
            </div>
          </div>
        )}

        {/* Data Card: Proteins (UniProt) */}
        {data && data.type === 'uniprot' && !loading && (
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-500/20 text-teal-300 text-[11px] font-mono border border-teal-500/30 mb-2">
                  <ShieldCheck className="w-3 h-3" />
                  <span>[Literature curated & Experimentally validated]</span>
                </div>
                <h3 className="text-xl font-bold text-white">{data.proteinName}</h3>
                <p className="text-xs text-slate-400 font-mono mt-0.5">
                  Accession: <span className="text-teal-300 font-bold">{data.accession}</span> • Gene: {data.geneName} • Organism: {data.organism}
                </p>
              </div>
              <a
                href={`https://www.uniprot.org/uniprotkb/${data.accession}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-teal-300 border border-slate-700 transition-colors"
              >
                <span>View on UniProt</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {/* Protein Metrics Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-[11px] text-slate-400">Sequence Length</span>
                <p className="text-lg font-bold font-mono text-teal-300">{data.sequenceLength} aa</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-[11px] text-slate-400">AlphaFold 3D Model</span>
                <p className="text-sm font-semibold text-emerald-400 mt-1">Available (_v6 CIF)</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-[11px] text-slate-400">Database Provenance</span>
                <p className="text-xs font-mono text-slate-300 mt-1 truncate">{data.provenance}</p>
              </div>
            </div>

            {/* Sequence Preview */}
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1 font-mono">
                <span>AMINO ACID SEQUENCE (FIRST 100 RESIDUES)</span>
                <span>FASTA FORMAT</span>
              </div>
              <pre className="font-mono text-xs text-teal-200 bg-slate-900 p-2.5 rounded-lg overflow-x-auto whitespace-pre-wrap break-all border border-slate-800">
                {data.sequencePreview}...
              </pre>
            </div>

            {/* AlphaFold Confidence Scale Info */}
            <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 text-xs">
              <span className="font-semibold text-slate-300">AlphaFold DB pLDDT Structural Confidence Key:</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
                <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#0053D6]/20 border border-[#0053D6]/40 text-[#65CBF3]">
                  <div className="w-2.5 h-2.5 rounded-full bg-[#0053D6]" />
                  <span>Very High (&gt;90)</span>
                </div>
                <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#65CBF3]/20 border border-[#65CBF3]/40 text-[#65CBF3]">
                  <div className="w-2.5 h-2.5 rounded-full bg-[#65CBF3]" />
                  <span>Confident (70-90)</span>
                </div>
                <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#FFDB13]/20 border border-[#FFDB13]/40 text-[#FFDB13]">
                  <div className="w-2.5 h-2.5 rounded-full bg-[#FFDB13]" />
                  <span>Low (50-70)</span>
                </div>
                <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#FF7D45]/20 border border-[#FF7D45]/40 text-[#FF7D45]">
                  <div className="w-2.5 h-2.5 rounded-full bg-[#FF7D45]" />
                  <span>Very Low (&lt;50)</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Data Card: Structures (PDB) */}
        {data && data.type === 'pdb' && !loading && (
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-[11px] font-mono border border-blue-500/30 mb-2">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>[Experimentally determined via Crystallography/Cryo-EM]</span>
                </div>
                <h3 className="text-xl font-bold text-white font-mono">{data.pdbId}</h3>
                <p className="text-sm text-slate-300 mt-1">{data.title}</p>
              </div>
              <a
                href={`https://www.rcsb.org/structure/${data.pdbId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-blue-300 border border-slate-700 transition-colors"
              >
                <span>RCSB Record</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-[11px] text-slate-400">Experimental Method</span>
                <p className="text-sm font-bold text-blue-300 mt-1">{data.method}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-[11px] text-slate-400">Resolution</span>
                <p className="text-sm font-bold font-mono text-emerald-300 mt-1">{data.resolution} Å</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-[11px] text-slate-400">Release Date</span>
                <p className="text-sm font-mono text-slate-300 mt-1">{data.releaseDate || 'Verified'}</p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-400 font-mono">Modern mmCIF coordinate file:</span>
              <a
                href={data.cifUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-400 hover:underline font-mono"
              >
                Download {data.pdbId}.cif
              </a>
            </div>
          </div>
        )}

        {/* Data Card: Compounds (PubChem) */}
        {data && data.type === 'compounds' && !loading && (
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-mono border border-emerald-500/30 mb-2">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>[PubChem Chemical Entity Record]</span>
                </div>
                <h3 className="text-xl font-bold text-white">{data.iupacName}</h3>
                <p className="text-xs font-mono text-emerald-400 mt-0.5">PubChem CID: {data.cid}</p>
              </div>
              {data.cid && (
                <a
                  href={`https://pubchem.ncbi.nlm.nih.gov/compound/${data.cid}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-emerald-300 border border-slate-700 transition-colors"
                >
                  <span>PubChem Page</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              {data.imageUrl && (
                <div className="flex flex-col items-center justify-center p-3 rounded-xl bg-white border border-slate-800">
                  <img
                    src={data.imageUrl}
                    alt={data.iupacName}
                    className="max-h-48 object-contain"
                  />
                  <span className="text-[10px] text-slate-500 font-mono mt-1">2D Structure Representation</span>
                </div>
              )}
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[11px] text-slate-400">Molecular Formula</span>
                  <p className="text-base font-bold font-mono text-emerald-300">{data.formula || 'N/A'}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[11px] text-slate-400">Molecular Weight</span>
                  <p className="text-base font-bold font-mono text-slate-200">{data.molecularWeight} g/mol</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[11px] text-slate-400">Canonical SMILES</span>
                  <p className="text-xs font-mono text-emerald-200 break-all bg-slate-900 p-2 rounded-lg mt-1 border border-slate-800">
                    {data.smiles || 'N/A'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Data Card: Clinical Trials */}
        {data && data.type === 'clinicaltrials' && !loading && (
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-white">Active Clinical Trials for &quot;{data.query}&quot;</h3>
                <p className="text-xs text-slate-400 font-mono mt-0.5">{data.provenance}</p>
              </div>
            </div>

            <div className="space-y-3">
              {data.studies && data.studies.length > 0 ? (
                data.studies.map((study: any, idx: number) => (
                  <div key={idx} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-0.5 rounded font-mono text-xs font-bold bg-teal-500/20 text-teal-300 border border-teal-500/30">
                        {study.nctId}
                      </span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                        {study.status || 'Active'}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-200">{study.title}</p>
                    {study.conditions && study.conditions.length > 0 && (
                      <div className="flex flex-wrap gap-1 text-[11px] text-slate-400">
                        <span>Conditions:</span>
                        {study.conditions.map((c: string, ci: number) => (
                          <span key={ci} className="px-1.5 py-0.2 rounded bg-slate-800/80 text-slate-300">
                            {c}
                          </span>
                        ))}
                      </div>
                    )}
                    <a
                      href={`https://clinicaltrials.gov/study/${study.nctId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-teal-400 hover:underline pt-1"
                    >
                      <span>View Study Protocol</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400">No active clinical studies matched.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
