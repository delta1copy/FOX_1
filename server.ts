import express, { Request, Response } from 'express';
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel, Modality } from '@google/genai';
import { isSafePublicUrl, extractSkillsFromText, calculateJobMatch } from './src/utils/rules';
import { LocalAiEngine } from './src/localAiEngine';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = createServer(app);
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '10mb' }));

// Server-side Gemini client with 'aistudio-build' User-Agent header
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const localEngine = LocalAiEngine.getInstance();

// Health check endpoint
app.get('/api/health', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    hasApiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    models: ['gemini-4-argon', 'gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-3.8-flash-tts', 'gemini-3.8-live'],
    features: ['science_workbench', 'resume_copilot', 'threejs_mochi', 'high_thinking', 'search_grounding', 'maps_grounding', 'tts'],
    timestamp: new Date().toISOString()
  });
});

// Gemini intelligence & Chat endpoint
app.post('/api/gemini/generate', async (req: Request, res: Response) => {
  try {
    const {
      prompt,
      model = 'gemini-3.8-flash',
      systemInstruction = 'You are FOX AI, a brilliant, helpful, truthful, autonomous AI assistant and career co-pilot.',
      enableHighThinking = false,
      enableSearch = false,
      enableMaps = false,
      history = [],
      context = {}
    } = req.body;

    if (!prompt) {
      return res.status(400).json({ error: 'Prompt is required.' });
    }

    // Verify API Key
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      // Graceful zero-cost fallback to local AI engine
      const localResult = localEngine.query(prompt, context);
      return res.json({
        text: `${localResult.answer}\n\n*(Note: Cloud Gemini API key not detected in environment. Response powered by FOX Local AI Engine.)*`,
        model: 'local-ai-engine',
        isLocalFallback: true,
        sources: []
      });
    }

    // Model selection validation
    let chosenModel = model;
    if (enableHighThinking && chosenModel !== 'gemini-4-argon') {
      chosenModel = 'gemini-4-argon';
    }

    const config: any = {
      systemInstruction,
    };

    // Configure high thinking for gemini-4-argon (no maxOutputTokens)
    if (chosenModel === 'gemini-4-argon') {
      config.thinkingConfig = {
        thinkingLevel: ThinkingLevel.HIGH,
      };
    }

    // Configure tools: Search or Maps (cannot combine Maps with Search)
    const tools: any[] = [];
    if (enableSearch && chosenModel !== 'gemini-4-argon') {
      tools.push({ googleSearch: {} });
    } else if (enableMaps && chosenModel !== 'gemini-4-argon') {
      tools.push({ googleMaps: {} });
    }

    if (tools.length > 0) {
      config.tools = tools;
    }

    // Build contents from multi-turn history if present
    let contents: any;
    if (Array.isArray(history) && history.length > 0) {
      const formattedHistory = history.map((msg: any) => ({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(msg.content) }]
      }));
      formattedHistory.push({
        role: 'user',
        parts: [{ text: String(prompt) }]
      });
      contents = formattedHistory;
    } else {
      contents = String(prompt);
    }

    const response = await ai.models.generateContent({
      model: chosenModel,
      contents,
      config,
    });

    const generatedText = response.text || '';
    
    // Extract search groundings if available
    const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const webSources = groundingChunks
      .filter((chunk: any) => chunk.web?.uri)
      .map((chunk: any) => ({
        title: chunk.web?.title || 'Web Source',
        uri: chunk.web?.uri
      }));

    return res.json({
      text: generatedText,
      model: chosenModel,
      isLocalFallback: false,
      sources: webSources
    });
  } catch (error: any) {
    console.error('Gemini Generate Error:', error);
    // On quota error, network error or invalid key, fall back safely to local engine
    const localResult = localEngine.query(req.body.prompt || '', req.body.context);
    return res.json({
      text: `${localResult.answer}\n\n*(Cloud API notice: ${error.message || 'Transient failure'}. Fallback delivered by FOX Local AI Engine.)*`,
      model: 'local-ai-engine',
      isLocalFallback: true,
      errorNotice: error.message
    });
  }
});

// Text-to-Speech using gemini-3.8-flash-tts
app.post('/api/gemini/tts', async (req: Request, res: Response) => {
  try {
    const { text, voice = 'Kore' } = req.body;
    if (!text) {
      return res.status(400).json({ error: 'Text is required for TTS.' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return res.status(503).json({
        error: 'Gemini API key is required for Gemini 3.8 Flash TTS. Browser SpeechSynthesis will be used as fallback.',
        useBrowserTts: true
      });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: text.slice(0, 500),
              speechMetadata: {
                style: 'Warm, clear, and friendly AI companion',
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voice },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      return res.status(500).json({ error: 'No audio returned from Gemini TTS', useBrowserTts: true });
    }

    return res.json({
      audio: base64Audio,
      mimeType: 'audio/wav',
    });
  } catch (error: any) {
    console.error('TTS Error:', error);
    return res.status(500).json({
      error: error.message || 'TTS generation failed',
      useBrowserTts: true
    });
  }
});

// Safe Job Extraction with SSRF defense
app.post('/api/job/extract', async (req: Request, res: Response) => {
  try {
    const { url } = req.body;
    if (!url) {
      return res.status(400).json({ error: 'Job URL is required.' });
    }

    const check = isSafePublicUrl(url);
    if (!check.safe) {
      return res.status(400).json({ error: `Security Warning: ${check.reason}` });
    }

    // Safe fetch with 6 second timeout
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    const fetchResponse = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 FOX-AI/1.0',
        'Accept': 'text/html,application/xhtml+xml,text/plain'
      }
    });
    clearTimeout(timeout);

    if (!fetchResponse.ok) {
      return res.status(422).json({
        error: `Could not access URL: HTTP ${fetchResponse.status} ${fetchResponse.statusText}. Please use the paste description fallback.`
      });
    }

    const rawHtml = await fetchResponse.text();

    // Strip HTML scripts, styles, and tags
    const cleanedText = rawHtml
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
      .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 15000);

    // Extract title & company heuristic
    let title = 'Software Engineer';
    const titleMatch = rawHtml.match(/<title[^>]*>([^<]+)<\/title>/i);
    if (titleMatch) {
      title = titleMatch[1].replace(/[-|].*$/, '').trim();
    }

    const extractedSkills = extractSkillsFromText(cleanedText);

    return res.json({
      title,
      company: check.url?.hostname.replace('www.', '').split('.')[0] || 'Company',
      rawText: cleanedText,
      extractedSkills,
      sourceUrl: url
    });
  } catch (err: any) {
    return res.status(422).json({
      error: `Job extraction failed (${err.message}). You can paste the job description directly into the text field.`
    });
  }
});

// Science APIs proxy & query router
app.get('/api/science/query', async (req: Request, res: Response) => {
  try {
    const type = req.query.type as string;
    const query = req.query.query as string;

    if (!query) {
      return res.status(400).json({ error: 'Query parameter is required.' });
    }

    if (type === 'pubchem') {
      // Search compound by name or CID
      const isCid = /^\d+$/.test(query.trim());
      const pubchemUrl = isCid
        ? `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${query}/property/MolecularFormula,MolecularWeight,IUPACName,CanonicalSMILES/JSON`
        : `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(query)}/property/MolecularFormula,MolecularWeight,IUPACName,CanonicalSMILES/JSON`;

      const pRes = await fetch(pubchemUrl);
      if (!pRes.ok) {
        return res.status(404).json({ error: `PubChem record not found for "${query}"` });
      }
      const data = await pRes.json();
      const props = data.PropertyTable?.Properties?.[0] || {};
      const cid = props.CID;

      return res.json({
        type: 'pubchem',
        cid,
        iupacName: props.IUPACName || query,
        formula: props.MolecularFormula || '',
        molecularWeight: props.MolecularWeight || '',
        smiles: props.CanonicalSMILES || '',
        imageUrl: cid ? `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/PNG` : null,
        provenance: 'PubChem PUG REST API [Authoritative NIH/NCBI Data]'
      });
    }

    if (type === 'pdb') {
      // Query RCSB PDB for macromolecular structure
      const pdbId = query.trim().toUpperCase();
      const pdbUrl = `https://data.rcsb.org/rest/v1/core/entry/${pdbId}`;
      const pRes = await fetch(pdbUrl);
      if (!pRes.ok) {
        return res.status(404).json({ error: `PDB structure "${pdbId}" not found in RCSB archive.` });
      }
      const data = await pRes.json();
      return res.json({
        type: 'pdb',
        pdbId,
        title: data.struct?.title || 'Macromolecular Structure',
        releaseDate: data.rcsb_accession_info?.initial_release_date,
        method: data.exptl?.[0]?.method || 'X-RAY DIFFRACTION',
        resolution: data.rcsb_entry_info?.resolution_combined?.[0] || 'N/A',
        cifUrl: `https://files.rcsb.org/download/${pdbId}.cif`,
        provenance: 'RCSB Protein Data Bank [Authoritative Worldwide PDB]'
      });
    }

    if (type === 'uniprot') {
      // Query UniProtKB
      const accession = query.trim().toUpperCase();
      const uniUrl = `https://rest.uniprot.org/uniprotkb/${accession}.json`;
      const uRes = await fetch(uniUrl);
      if (!uRes.ok) {
        return res.status(404).json({ error: `UniProt accession "${accession}" not found.` });
      }
      const data = await uRes.json();
      const proteinName = data.proteinDescription?.recommendedName?.fullName?.value || 'Protein';
      const geneName = data.genes?.[0]?.geneName?.value || 'N/A';
      const organism = data.organism?.scientificName || 'Homo sapiens';
      const sequence = data.sequence?.value || '';
      const alphaFoldUrl = `https://alphafold.ebi.ac.uk/files/AF-${accession}-F1-model_v6.cif`;

      return res.json({
        type: 'uniprot',
        accession,
        proteinName,
        geneName,
        organism,
        sequenceLength: data.sequence?.length || sequence.length,
        sequencePreview: sequence.slice(0, 100),
        alphaFoldModelUrl: alphaFoldUrl,
        provenance: 'UniProtKB & AlphaFold DB [EMBL-EBI / Swiss-Prot]'
      });
    }

    if (type === 'clinicaltrials') {
      const ctUrl = `https://clinicaltrials.gov/api/v2/studies?query.term=${encodeURIComponent(query)}&pageSize=5`;
      const ctRes = await fetch(ctUrl);
      if (!ctRes.ok) {
        return res.status(404).json({ error: 'ClinicalTrials.gov query failed.' });
      }
      const data = await ctRes.json();
      const studies = (data.studies || []).map((s: any) => ({
        nctId: s.protocolSection?.identificationModule?.nctId,
        title: s.protocolSection?.identificationModule?.briefTitle,
        status: s.protocolSection?.statusModule?.overallStatus,
        conditions: s.protocolSection?.conditionsModule?.conditions || [],
        phases: s.protocolSection?.designModule?.phases || []
      }));

      return res.json({
        type: 'clinicaltrials',
        query,
        studies,
        provenance: 'ClinicalTrials.gov REST API v2 [U.S. National Library of Medicine]'
      });
    }

    return res.status(400).json({ error: `Unsupported science type "${type}". Supported: pubchem, pdb, uniprot, clinicaltrials` });
  } catch (err: any) {
    return res.status(500).json({ error: `Science API query failed: ${err.message}` });
  }
});

// Setup WebSocket server for Gemini Live API real-time voice streaming
const wss = new WebSocketServer({ server, path: '/live' });

wss.on('connection', (clientWs: WebSocket) => {
  let liveSession: any = null;

  clientWs.on('message', async (data: Buffer | string) => {
    try {
      const msg = JSON.parse(data.toString());

      if (msg.type === 'start') {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
          clientWs.send(JSON.stringify({
            error: 'GEMINI_API_KEY not set. Real-time Live API requires a valid key.'
          }));
          return;
        }

        // Connect to Gemini 3.8 Live API
        try {
          liveSession = await (ai as any).live.connect({
            model: 'gemini-3.8-live',
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName: msg.voice || 'Zephyr' } }
              },
              systemInstruction: 'You are FOX AI, a real-time conversational partner. Be concise and natural.',
            },
            callbacks: {
              onmessage: (serverMsg: any) => {
                const audio = serverMsg.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
                if (audio) {
                  clientWs.send(JSON.stringify({ type: 'audio', audio }));
                }
                if (serverMsg.serverContent?.interrupted) {
                  clientWs.send(JSON.stringify({ type: 'interrupted' }));
                }
              }
            }
          });
          clientWs.send(JSON.stringify({ type: 'connected' }));
        } catch (connErr: any) {
          clientWs.send(JSON.stringify({ error: `Live connect failed: ${connErr.message}` }));
        }
      } else if (msg.type === 'audio' && liveSession) {
        liveSession.sendRealtimeInput({
          audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' }
        });
      }
    } catch (e: any) {
      console.error('WebSocket Error:', e);
    }
  });

  clientWs.on('close', () => {
    if (liveSession && typeof liveSession.close === 'function') {
      try { liveSession.close(); } catch {}
    }
  });
});

// Vite middleware for development or static serving for production
async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`FOX AI Full-Stack Server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
