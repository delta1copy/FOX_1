import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isSafePublicUrl,
  extractSkillsFromText,
  calculateJobMatch,
  verifyConfirmationEmail,
  getResumeTemplates,
  validateScienceIdentifier,
  getMochiPuffPresets,
  matchJobEmailEvent,
  validateTestEmailRequest,
  getToolRegistry,
  auditFirestoreRulesContent,
  resolveToolExecutionState,
  canExecuteTool,
  parseJobPostingHtml,
  decodeHtmlEntities,
  cleanHtmlToText,
  detectClientSideSpa,
  resolveSafeRedirectTarget,
  safeFetchWithSsrfGuard,
  readBoundedResponseBody,
  DEFAULT_MAX_RESPONSE_BYTES
} from './rules';

test('SSRF Guard: blocks localhost and loopback addresses', () => {
  assert.equal(isSafePublicUrl('http://localhost:3000').safe, false);
  assert.equal(isSafePublicUrl('http://127.0.0.1:8080').safe, false);
  assert.equal(isSafePublicUrl('http://169.254.169.254/latest/meta-data').safe, false);
  assert.equal(isSafePublicUrl('http://192.168.1.1').safe, false);
  assert.equal(isSafePublicUrl('http://10.0.0.1').safe, false);
});

test('SSRF Guard: permits valid public HTTPS URLs', () => {
  assert.equal(isSafePublicUrl('https://careers.google.com/jobs/results/123').safe, true);
  assert.equal(isSafePublicUrl('https://pubchem.ncbi.nlm.nih.gov').safe, true);
});

test('Skill Extraction: identifies known keywords accurately', () => {
  const sample = 'We are looking for a senior React engineer with strong TypeScript, Node.js, and Three.js experience.';
  const skills = extractSkillsFromText(sample);
  assert.ok(skills.includes('React'));
  assert.ok(skills.includes('Typescript'));
  assert.ok(skills.includes('Node.js'));
  assert.ok(skills.includes('Three.js'));
  assert.equal(skills.includes('Genomics'), false);
});

test('Job Matching: scores match percentage and flags missing requirements', () => {
  const resumeSkills = ['React', 'Typescript', 'Node.js', 'Git'];
  const jobText = 'Requires React, TypeScript, Python, and Docker.';
  const result = calculateJobMatch(resumeSkills, jobText);

  assert.ok(result.score > 0 && result.score <= 100);
  assert.ok(result.matchedSkills.some(s => s.toLowerCase() === 'react'));
  assert.ok(result.missingSkills.some(s => s.toLowerCase() === 'python' || s.toLowerCase() === 'docker'));
  assert.ok(result.truthfulNotice.includes('Truthfulness'));
});

test('Email Confirmation Verifier: identifies matching confirmation message', () => {
  const emailSample = 'Dear Alex, Thank you for applying to Anthropic for the Systems Engineer role. Your application reference is REQ-98124. We have received your application.';
  const result = verifyConfirmationEmail(emailSample, 'Anthropic', 'Systems Engineer');

  assert.equal(result.isConfirmed, true);
  assert.ok(result.referenceNumber);
  assert.ok(result.evidenceSnippet?.includes('Anthropic'));
});

test('Email Confirmation Verifier: rejects unrelated message', () => {
  const newsletter = 'Weekly tech digest: Top trends in AI, React 19, and cloud infrastructure.';
  const result = verifyConfirmationEmail(newsletter, 'Google', 'Software Engineer');

  assert.equal(result.isConfirmed, false);
  assert.equal(result.message, 'Application submitted; confirmation email not found yet.');
});

test('Resume Templates: provides design-preserving templates', () => {
  const templates = getResumeTemplates();
  assert.equal(templates.length, 4);
  const ids = templates.map(t => t.id);
  assert.ok(ids.includes('executive-modern'));
  assert.ok(ids.includes('technical-slate'));
});

test('Science Identifier: validates PDB, UniProt, and PubChem codes', () => {
  assert.equal(validateScienceIdentifier('pdb', '1cbs').valid, true);
  assert.equal(validateScienceIdentifier('pdb', '1CBS').normalized, '1CBS');
  assert.equal(validateScienceIdentifier('pdb', 'invalid_pdb_code').valid, false);

  assert.equal(validateScienceIdentifier('uniprot', 'P04637').valid, true);
  assert.equal(validateScienceIdentifier('pubchem', '2244').valid, true);
  assert.equal(validateScienceIdentifier('pubchem', 'aspirin').valid, true);
});

test('Mochi-Puff Presets: returns all 8 required themes', () => {
  const presets = getMochiPuffPresets();
  assert.equal(presets.length, 8);
  const ids = presets.map(p => p.id);
  assert.ok(ids.includes('golden-fluff'));
  assert.ok(ids.includes('sakura-mochi'));
});

test('Job Email Event Matcher: categorizes interview invitation', () => {
  const email = {
    subject: 'Anthropic Interview Invitation: Full-Stack Systems Engineer',
    body: 'Hi Alex, we would like to schedule a call for an interview next week. Ref: REQ-9912.',
    sender: 'recruiting@anthropic.com'
  };
  const apps = [
    { id: 'app-1', company: 'Anthropic', role: 'Full-Stack Systems Engineer', referenceNumber: 'REQ-9912' }
  ];
  const res = matchJobEmailEvent(email, apps);
  assert.equal(res.category, 'Interview invitation');
  assert.equal(res.company, 'Anthropic');
  assert.equal(res.matchedApplicationId, 'app-1');
  assert.equal(res.confidence, 'high');
  assert.equal(res.isAmbiguous, false);
});

test('Job Email Event Matcher: categorizes assessment invitation', () => {
  const email = {
    subject: 'Next Steps: Coding Challenge for DeepMind',
    body: 'Please complete this HackerRank online evaluation assessment within 5 days.',
    sender: 'careers@deepmind.com'
  };
  const apps = [
    { id: 'app-2', company: 'DeepMind', role: 'Bioinformatics Engineer' }
  ];
  const res = matchJobEmailEvent(email, apps);
  assert.equal(res.category, 'Assessment invitation');
  assert.equal(res.company, 'DeepMind');
});

test('Job Email Event Matcher: categorizes status update / rejection without false confirmation', () => {
  const email = {
    subject: 'Update regarding your application to OpenAI',
    body: 'Thank you for your interest. Unfortunately, after careful review, we are moving forward with other candidates at this time.',
    sender: 'jobs@openai.com'
  };
  const apps = [{ id: 'app-3', company: 'OpenAI', role: 'Research Engineer' }];
  const res = matchJobEmailEvent(email, apps);
  assert.equal(res.category, 'Rejection or status update');
  assert.equal(res.company, 'OpenAI');
});

test('Test Email Request Validator: requires approval and blocks sensitive strings', () => {
  // Unapproved
  const unapproved = validateTestEmailRequest({ recipient: 'test@example.com', subject: 'Test', approved: false });
  assert.equal(unapproved.valid, false);

  // Prohibited keyword
  const secretLeak = validateTestEmailRequest({
    recipient: 'test@example.com',
    subject: 'Test',
    body: 'Here is my password: 12345',
    approved: true
  });
  assert.equal(secretLeak.valid, false);
  assert.ok(secretLeak.error?.includes('password'));

  // Valid harmless test
  const valid = validateTestEmailRequest({
    recipient: 'tester@example.com',
    subject: 'FOX AI email integration test',
    body: 'Harmless test message ping.',
    approved: true
  });
  assert.equal(valid.valid, true);
});

test('Tool Registry: validates 7 core capabilities with privacy exclusion for FaceCheck', () => {
  const tools = getToolRegistry();
  assert.equal(tools.length, 7);

  const faceTool = tools.find((t: any) => t.id === 'facecheck-id-face-search');
  assert.ok(faceTool);
  assert.equal(faceTool.compatibilityStatus, 'Excluded by Policy');
  assert.equal(faceTool.isEnabled, false);

  const obscuraTool = tools.find((t: any) => t.id === 'obscura-browser-automation');
  assert.ok(obscuraTool);
  assert.equal(obscuraTool.compatibilityStatus, 'Evaluated & Documented');
  assert.equal(obscuraTool.healthStatus, 'Ready');
  assert.equal(obscuraTool.isEnabled, false);

  const aviationTool = tools.find((t: any) => t.id === 'airplanes-live-aviation');
  assert.ok(aviationTool);
  assert.equal(aviationTool.healthStatus, 'Provider Notice / Cloud IP Limit');
});

test('Firestore Security Static Assertions: validates hardened firestore.rules posture', () => {
  // Read actual project firestore.rules
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  assert.ok(fs.existsSync(rulesPath), 'firestore.rules must exist at project root');
  const rulesContent = fs.readFileSync(rulesPath, 'utf8');

  // Perform static audit
  const audit = auditFirestoreRulesContent(rulesContent);

  // Assertions
  assert.equal(audit.hasCatchAllDeny, true, 'Must enforce global catch-all deny');
  assert.equal(audit.hasNoPublicWrites, true, 'Must have zero unauthenticated public writes');
  assert.equal(audit.hasNoPublicReads, true, 'Must have zero unauthenticated public reads');
  assert.equal(audit.testCollectionRequiresAuth, true, '/test/{testId} read must require isSignedIn()');
  assert.equal(audit.usesOwnerChecks, true, 'User documents and private data must check owner identity');
  assert.equal(audit.allChecksPassed, true, `Audit findings: ${audit.findings.join('; ')}`);
});

test('Firestore Security Static Assertions: catches insecure rules patterns and public wildcards', () => {
  const insecureRulesMock = `
    rules_version = '2';
    service cloud.firestore {
      match /databases/{database}/documents {
        match /{document=**} {
          allow read, write: if false;
        }
        match /test/{testId} {
          allow read: if true;
        }
        match /publicData/{id} {
          allow write: if true;
        }
      }
    }
  `;

  const audit = auditFirestoreRulesContent(insecureRulesMock);
  assert.equal(audit.hasNoPublicReads, false, 'Must flag allow read: if true');
  assert.equal(audit.hasNoPublicWrites, false, 'Must flag allow write: if true');
  assert.equal(audit.testCollectionRequiresAuth, false, 'Must flag unauthenticated test read');
  assert.equal(audit.allChecksPassed, false, 'Insecure mock rules must fail overall audit');
  assert.ok(audit.findings.length >= 2, 'Must record specific findings for insecure patterns');
});

test('Tool Execution Readiness: resolves all 7 tool IDs to verified operational tiers', () => {
  // Executable backend tools
  assert.equal(resolveToolExecutionState('airplanes-live-aviation').tier, 'executable-backend');
  assert.equal(resolveToolExecutionState('airplanes-live-aviation').runtimeLocation, 'server');
  assert.equal(resolveToolExecutionState('deepmind-science-workbench').tier, 'executable-backend');
  assert.equal(resolveToolExecutionState('deepmind-science-workbench').runtimeLocation, 'server');
  assert.equal(resolveToolExecutionState('gemini-neural-ai').tier, 'executable-backend');
  assert.equal(resolveToolExecutionState('gemini-neural-ai').runtimeLocation, 'server');

  // Executable client tool
  assert.equal(resolveToolExecutionState('mochi-puff-3d').tier, 'executable-client');
  assert.equal(resolveToolExecutionState('mochi-puff-3d').runtimeLocation, 'browser');

  // Evaluated reference tools (no execution bridge)
  assert.equal(resolveToolExecutionState('obscura-browser-automation').tier, 'evaluated-reference');
  assert.equal(resolveToolExecutionState('obscura-browser-automation').runtimeLocation, 'none');
  assert.equal(resolveToolExecutionState('robin-research-intel').tier, 'evaluated-reference');
  assert.equal(resolveToolExecutionState('robin-research-intel').runtimeLocation, 'none');

  // Policy-blocked tool
  assert.equal(resolveToolExecutionState('facecheck-id-face-search').tier, 'policy-blocked');
  assert.equal(resolveToolExecutionState('facecheck-id-face-search').runtimeLocation, 'none');
  assert.equal(resolveToolExecutionState('facecheck-id-face-search').verificationStatus, 'policy-prohibited');

  // Unrecognized ID
  const unknown = resolveToolExecutionState('unregistered-arbitrary-tool');
  assert.equal(unknown.tier, 'unknown');
  assert.equal(unknown.isRegistered, false);
});

test('Tool Execution Guard: safely denies unknown IDs, policy-blocked tools, and evaluated references', () => {
  // Unknown ID denial
  const unknownResult = canExecuteTool('random-fake-tool');
  assert.equal(unknownResult.allowed, false);
  assert.equal(unknownResult.tier, 'unknown');
  assert.ok(unknownResult.reason?.includes('unrecognized'));

  // Policy-blocked denial
  const faceCheckResult = canExecuteTool('facecheck-id-face-search');
  assert.equal(faceCheckResult.allowed, false);
  assert.equal(faceCheckResult.tier, 'policy-blocked');
  assert.ok(faceCheckResult.reason?.includes('strictly prohibited by policy'));

  // Evaluated reference denial (Obscura and Robin)
  const obscuraResult = canExecuteTool('obscura-browser-automation');
  assert.equal(obscuraResult.allowed, false);
  assert.equal(obscuraResult.tier, 'evaluated-reference');
  assert.ok(obscuraResult.reason?.includes('evaluated reference only'));

  const robinResult = canExecuteTool('robin-research-intel');
  assert.equal(robinResult.allowed, false);
  assert.equal(robinResult.tier, 'evaluated-reference');
  assert.ok(robinResult.reason?.includes('evaluated reference only'));
});

test('Tool Execution Guard: permits verified working backend and client tools', () => {
  const aviation = canExecuteTool('airplanes-live-aviation');
  assert.equal(aviation.allowed, true);
  assert.equal(aviation.tier, 'executable-backend');
  assert.equal(aviation.reason, undefined);

  const science = canExecuteTool('deepmind-science-workbench');
  assert.equal(science.allowed, true);
  assert.equal(science.tier, 'executable-backend');

  const gemini = canExecuteTool('gemini-neural-ai');
  assert.equal(gemini.allowed, true);
  assert.equal(gemini.tier, 'executable-backend');

  const mochi = canExecuteTool('mochi-puff-3d');
  assert.equal(mochi.allowed, true);
  assert.equal(mochi.tier, 'executable-client');
});

test('Job Extraction: parses valid JobPosting JSON-LD with company, title, salary, location, and skills', () => {
  const jsonLdHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Careers at Anthropic</title>
        <script type="application/ld+json">
        {
          "@context": "https://schema.org",
          "@type": "JobPosting",
          "title": "Senior Full-Stack Engineer",
          "hiringOrganization": {
            "@type": "Organization",
            "name": "Anthropic"
          },
          "jobLocation": {
            "@type": "Place",
            "address": {
              "addressLocality": "San Francisco",
              "addressRegion": "CA",
              "addressCountry": "USA"
            }
          },
          "baseSalary": {
            "@type": "MonetaryAmount",
            "currency": "USD",
            "value": {
              "@type": "QuantitativeValue",
              "minValue": 180000,
              "maxValue": 240000,
              "unitText": "YEAR"
            }
          },
          "description": "<p>We are seeking an experienced engineer proficient in <strong>TypeScript</strong>, <strong>React</strong>, <strong>Node.js</strong>, and <strong>Docker</strong> to scale our research systems.</p>"
        }
        </script>
      </head>
      <body>
        <p>Careers Portal</p>
      </body>
    </html>
  `;

  const result = parseJobPostingHtml(jsonLdHtml);
  assert.equal(result.title, 'Senior Full-Stack Engineer');
  assert.equal(result.company, 'Anthropic');
  assert.equal(result.location, 'San Francisco, CA, USA');
  assert.ok(result.salary?.includes('180000 - 240000 / YEAR'));
  assert.equal(result.extractionSource, 'json-ld');
  assert.equal(result.spaDetected, false);
  assert.ok(result.extractedSkills.includes('Typescript'));
  assert.ok(result.extractedSkills.includes('React'));
  assert.ok(result.extractedSkills.includes('Node.js'));
  assert.ok(result.extractedSkills.includes('Docker'));
});

test('Job Extraction: safely handles JSON-LD arrays, graph arrays, and malformed JSON scripts', () => {
  const mixedHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <!-- Broken JSON script that must not crash parser -->
        <script type="application/ld+json">
          { "@type": "JobPosting", "title": broken json here...
        </script>
        <!-- Valid array with multiple schemas and @graph -->
        <script type="application/ld+json">
        [
          {
            "@type": "WebSite",
            "name": "DeepMind Careers"
          },
          {
            "@type": ["JobPosting"],
            "title": "Staff ML Scientist",
            "hiringOrganization": {
              "legalName": "Google DeepMind"
            },
            "description": "Requires strong PyTorch, Machine Learning, Python, and Linux background.",
            "applicantLocationRequirements": "Remote, Global"
          }
        ]
        </script>
      </head>
      <body></body>
    </html>
  `;

  const result = parseJobPostingHtml(mixedHtml);
  assert.equal(result.title, 'Staff ML Scientist');
  assert.equal(result.company, 'Google DeepMind');
  assert.equal(result.location, 'Remote, Global');
  assert.equal(result.extractionSource, 'json-ld');
  assert.ok(result.extractedSkills.includes('Pytorch'));
  assert.ok(result.extractedSkills.includes('Python'));
  assert.ok(result.extractedSkills.includes('Machine learning'));
});

test('Job Extraction: falls back to OpenGraph and meta tags when JSON-LD is absent', () => {
  const metaHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta property="og:title" content="Lead Bioinformatics Engineer | Genentech Careers" />
        <meta property="og:description" content="Join our cancer genomics computational team. Requirements include deep knowledge of Python, Docker, Next.js, and CI/CD automated bioinformatics pipelines." />
        <meta name="author" content="Genentech" />
      </head>
      <body></body>
    </html>
  `;

  const result = parseJobPostingHtml(metaHtml);
  assert.equal(result.title, 'Lead Bioinformatics Engineer');
  assert.equal(result.company, 'Genentech');
  assert.equal(result.extractionSource, 'opengraph');
  assert.ok(result.extractedSkills.includes('Python'));
  assert.ok(result.extractedSkills.includes('Docker'));
  assert.ok(result.extractedSkills.includes('Next.js'));
  assert.ok(result.extractedSkills.includes('Ci/cd'));
  assert.equal(result.spaDetected, false);
});

test('Job Extraction: extracts semantic ATS container content when metadata is absent', () => {
  const atsHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Careers at CloudScale</title>
      </head>
      <body>
        <h1>Staff Cloud Infrastructure Architect</h1>
        <div data-automation-id="jobPostingDescription">
          <h3>About the role</h3>
          <p>We are hiring an architect to design scalable cloud infrastructure.</p>
          <ul>
            <li>Expertise with Linux, Bash scripting, and Docker containerization.</li>
            <li>Hands-on experience with PostgreSQL databases and CI/CD pipelines.</li>
          </ul>
        </div>
      </body>
    </html>
  `;

  const result = parseJobPostingHtml(atsHtml);
  assert.equal(result.title, 'Staff Cloud Infrastructure Architect');
  assert.equal(result.extractionSource, 'semantic-html');
  assert.ok(result.extractedSkills.includes('Linux'));
  assert.ok(result.extractedSkills.includes('Bash'));
  assert.ok(result.extractedSkills.includes('Docker'));
  assert.ok(result.extractedSkills.includes('Postgresql'));
  assert.equal(result.company, undefined);
});

test('Job Extraction: falls back to sanitized plain text when no semantic structures exist', () => {
  const plainHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Senior Systems Developer - Acme Corp</title>
      </head>
      <body>
        <div>
          <p>Welcome to Acme. We are looking for experienced software developers.</p>
          <p>Core competencies include TypeScript, Express, Tailwind CSS, and Git version control.</p>
        </div>
      </body>
    </html>
  `;

  const result = parseJobPostingHtml(plainHtml);
  assert.equal(result.title, 'Senior Systems Developer');
  assert.equal(result.extractionSource, 'text-fallback');
  assert.ok(result.extractedSkills.includes('Typescript'));
  assert.ok(result.extractedSkills.includes('Express'));
  assert.ok(result.extractedSkills.includes('Tailwind css'));
  assert.ok(result.extractedSkills.includes('Git'));
});

test('Job Extraction: detects client-side SPA rendering on sparse pages', () => {
  const spaHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Dynamic Careers Portal</title>
      </head>
      <body>
        <div id="root"></div>
        <script src="/static/js/main.chunk.js"></script>
        <noscript>You need to enable JavaScript to run this app.</noscript>
      </body>
    </html>
  `;

  const result = parseJobPostingHtml(spaHtml);
  assert.equal(result.spaDetected, true);
  assert.ok(result.rawText.length < 200);
});

test('Job Extraction: decodes HTML entities and safely neutralizes nested scripts', () => {
  assert.equal(decodeHtmlEntities('AT&amp;T &quot;Tech&#39;s&quot; &lt;Cloud&gt; &amp; AI'), 'AT&T "Tech\'s" <Cloud> & AI');
  assert.equal(decodeHtmlEntities('Salary &#36;150&#44;000 &#x26; Bonus'), 'Salary $150,000 & Bonus');

  const nestedHtml = `
    <div>
      <p>Job description with &lt;script&gt;alert("hack")&lt;/script&gt; and embedded script:</p>
      <script>var secret = "leak";</script>
      <p>Requires Python &amp; React experience.</p>
    </div>
  `;
  const cleaned = cleanHtmlToText(nestedHtml);
  assert.ok(!cleaned.includes('var secret'));
  assert.ok(cleaned.includes('Python & React'));
});

test('Job Extraction: preserves absence of company or title without fabricating defaults', () => {
  const anonymousJobHtml = `
    <html>
      <body>
        <p>A fast-growing stealth startup is looking for an experienced developer with Python and GraphQL skills.</p>
      </body>
    </html>
  `;

  const result = parseJobPostingHtml(anonymousJobHtml);
  // Must NOT invent "Software Engineer" or "Innovative Tech Corp"
  assert.equal(result.company, undefined);
  assert.equal(result.title, '');
  assert.ok(result.extractedSkills.includes('Python'));
  assert.ok(result.extractedSkills.includes('Graphql'));
});

test('Redirect SSRF Guard: blocks redirects targeting localhost, internal hosts, private IPs, and cloud metadata', () => {
  const base = 'https://jobs.example.com/posting/123';

  // Localhost / Loopback targets
  assert.equal(resolveSafeRedirectTarget(base, 'http://localhost:3000/api/keys').safe, false);
  assert.equal(resolveSafeRedirectTarget(base, 'http://127.0.0.1:8080/metrics').safe, false);
  assert.equal(resolveSafeRedirectTarget(base, 'http://[::1]:9000').safe, false);

  // Cloud metadata endpoint
  assert.equal(resolveSafeRedirectTarget(base, 'http://169.254.169.254/latest/meta-data/iam').safe, false);

  // Private network ranges (RFC 1918)
  assert.equal(resolveSafeRedirectTarget(base, 'http://10.0.0.1/admin').safe, false);
  assert.equal(resolveSafeRedirectTarget(base, 'http://192.168.1.254/status').safe, false);
  assert.equal(resolveSafeRedirectTarget(base, 'http://172.16.0.5/secrets').safe, false);

  // Dangerous / Non-HTTP protocols
  assert.equal(resolveSafeRedirectTarget(base, 'file:///etc/passwd').safe, false);
  assert.equal(resolveSafeRedirectTarget(base, 'javascript:alert(1)').safe, false);
});

test('Redirect SSRF Guard: resolves safe relative and absolute public redirects correctly', () => {
  const base = 'https://careers.company.com/openings';

  // Relative path resolution
  const rel = resolveSafeRedirectTarget(base, '/jobs/senior-react-engineer');
  assert.equal(rel.safe, true);
  assert.equal(rel.nextUrl, 'https://careers.company.com/jobs/senior-react-engineer');

  // Absolute public URL
  const abs = resolveSafeRedirectTarget(base, 'https://boards.greenhouse.io/company/jobs/992');
  assert.equal(abs.safe, true);
  assert.equal(abs.nextUrl, 'https://boards.greenhouse.io/company/jobs/992');

  // Missing or empty location header
  assert.equal(resolveSafeRedirectTarget(base, null).safe, false);
  assert.equal(resolveSafeRedirectTarget(base, '   ').safe, false);
});

test('Redirect SSRF Guard: safeFetchWithSsrfGuard intercepts and blocks redirect to private IP via mock fetch', async () => {
  const mockFetch: typeof fetch = async (input, init) => {
    const urlStr = String(input);
    if (urlStr === 'https://public-job-board.com/careers/entry') {
      return new Response(null, {
        status: 302,
        headers: { location: 'http://169.254.169.254/latest/meta-data' }
      });
    }
    return new Response('Should not be reached', { status: 200 });
  };

  const result = await safeFetchWithSsrfGuard('https://public-job-board.com/careers/entry', {
    fetchFn: mockFetch
  });

  assert.equal(result.ok, false);
  assert.equal(result.status, 400);
  assert.ok(result.error?.includes('Security Warning: Redirect target prohibited'));
});

test('Redirect SSRF Guard: safeFetchWithSsrfGuard limits redirect hops to configured maximum', async () => {
  let hop = 0;
  const mockFetch: typeof fetch = async (input) => {
    hop++;
    return new Response(null, {
      status: 302,
      headers: { location: `https://public-job-board.com/hop-${hop}` }
    });
  };

  const result = await safeFetchWithSsrfGuard('https://public-job-board.com/hop-0', {
    maxRedirects: 3,
    fetchFn: mockFetch
  });

  assert.equal(result.ok, false);
  assert.equal(result.status, 422);
  assert.ok(result.error?.includes('Exceeded maximum allowed redirects (3)'));
});

test('Redirect SSRF Guard: safeFetchWithSsrfGuard catches and terminates redirect loops safely', async () => {
  const mockFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url === 'https://example.com/step-a') {
      return new Response(null, { status: 301, headers: { location: 'https://example.com/step-b' } });
    }
    if (url === 'https://example.com/step-b') {
      return new Response(null, { status: 302, headers: { location: 'https://example.com/step-a' } });
    }
    return new Response('ok', { status: 200 });
  };

  const result = await safeFetchWithSsrfGuard('https://example.com/step-a', {
    fetchFn: mockFetch
  });

  assert.equal(result.ok, false);
  assert.equal(result.status, 422);
  assert.ok(result.error?.includes('Redirect loop detected'));
});

test('Redirect SSRF Guard: safeFetchWithSsrfGuard successfully follows safe public redirection to completion', async () => {
  const mockFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url === 'https://careers.google.com/jobs/short') {
      return new Response(null, {
        status: 301,
        headers: { location: 'https://careers.google.com/jobs/results/99248' }
      });
    }
    return new Response('<h1>Cloud AI Engineer</h1><p>Requires TypeScript and Python</p>', {
      status: 200,
      headers: { 'content-type': 'text/html' }
    });
  };

  const result = await safeFetchWithSsrfGuard('https://careers.google.com/jobs/short', {
    fetchFn: mockFetch
  });

  assert.equal(result.ok, true);
  assert.equal(result.status, 200);
  assert.equal(result.finalUrl, 'https://careers.google.com/jobs/results/99248');
  assert.equal(result.redirectCount, 1);
  assert.ok(result.text?.includes('Cloud AI Engineer'));
});

test('SSRF Guard: safely rejects IPv4-mapped IPv6, ULA, link-local, and unspecified addresses', () => {
  // IPv4-mapped loopback & localhost
  assert.equal(isSafePublicUrl('http://[::ffff:127.0.0.1]:8080').safe, false);
  assert.equal(isSafePublicUrl('http://[::ffff:127.0.0.1]').safe, false);
  assert.equal(isSafePublicUrl('http://[::127.0.0.1]').safe, false); // IPv4-compatible loopback

  // IPv4-mapped private IP ranges (RFC 1918)
  assert.equal(isSafePublicUrl('http://[::ffff:10.0.0.1]').safe, false);
  assert.equal(isSafePublicUrl('http://[::ffff:192.168.1.1]').safe, false);
  assert.equal(isSafePublicUrl('http://[::ffff:172.16.5.1]').safe, false);

  // IPv4-mapped cloud metadata & link-local
  assert.equal(isSafePublicUrl('http://[::ffff:169.254.169.254]').safe, false);
  assert.equal(isSafePublicUrl('http://[::ffff:0.0.0.0]').safe, false);

  // IPv6 native private, link-local, and unspecified
  assert.equal(isSafePublicUrl('http://[::]').safe, false);
  assert.equal(isSafePublicUrl('http://[fe80::1]').safe, false);
  assert.equal(isSafePublicUrl('http://[fc00::1]').safe, false);
  assert.equal(isSafePublicUrl('http://[fd12:3456:789a::1]').safe, false);

  // Redirect target validation also rejects IPv4-mapped targets
  const base = 'https://careers.example.com/apply';
  assert.equal(resolveSafeRedirectTarget(base, 'http://[::ffff:127.0.0.1]:8080').safe, false);
  assert.equal(resolveSafeRedirectTarget(base, 'http://[::ffff:169.254.169.254]').safe, false);
  assert.equal(resolveSafeRedirectTarget(base, 'http://[::ffff:10.0.0.1]').safe, false);

  // Legitimate public URLs remain permitted
  assert.equal(isSafePublicUrl('https://boards.greenhouse.io/anthropic/jobs/456').safe, true);
  assert.equal(isSafePublicUrl('https://jobs.lever.co/stripe/abc').safe, true);
  assert.equal(isSafePublicUrl('https://careers.google.com/results').safe, true);
  assert.equal(isSafePublicUrl('http://[::ffff:8.8.8.8]').safe, true); // Public mapped IP
});

test('Bounded Body Stream: reads standard response body within limits successfully', async () => {
  const content = '<html><body><h1>Software Engineer</h1><p>Node.js & TypeScript</p></body></html>';
  const res = new Response(content, {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8' }
  });

  const result = await readBoundedResponseBody(res, DEFAULT_MAX_RESPONSE_BYTES);
  assert.equal(result.ok, true);
  assert.equal(result.text, content);
  assert.equal(result.bytesRead, new TextEncoder().encode(content).byteLength);
  assert.equal(result.error, undefined);
});

test('Bounded Body Stream: handles content exactly at the maximum byte limit', async () => {
  const exactBytes = new Uint8Array(512).fill(65); // 512 bytes of 'A'
  const stream = new ReadableStream<Uint8Array>({
    start(ctrl) {
      ctrl.enqueue(exactBytes);
      ctrl.close();
    }
  });
  const res = new Response(stream);

  const result = await readBoundedResponseBody(res, 512);
  assert.equal(result.ok, true);
  assert.equal(result.bytesRead, 512);
  assert.equal(result.text.length, 512);
});

test('Bounded Body Stream: cancels reader and halts stream immediately when byte limit exceeded', async () => {
  let streamCanceled = false;
  let cancelReason: any = null;
  let chunksDelivered = 0;

  const stream = new ReadableStream<Uint8Array>({
    pull(ctrl) {
      chunksDelivered++;
      // Enqueue 400 bytes per chunk
      ctrl.enqueue(new Uint8Array(400).fill(88));
      if (chunksDelivered >= 10) {
        ctrl.close();
      }
    },
    cancel(reason) {
      streamCanceled = true;
      cancelReason = String(reason);
    }
  });

  const res = new Response(stream);
  // Max 600 bytes limit: chunk 1 (400B) ok, chunk 2 (400B -> 800B total) exceeds limit!
  const result = await readBoundedResponseBody(res, 600);

  assert.equal(result.ok, false);
  assert.equal(result.text, '');
  assert.equal(result.bytesRead, 800);
  assert.equal(streamCanceled, true);
  assert.ok(cancelReason?.includes('exceeded maximum allowed limit of 600 bytes'));
  assert.ok(result.error?.includes('exceeded maximum allowed limit of 600 bytes'));
  // Confirm it stopped early and did not consume all 10 chunks (4,000 bytes)
  assert.ok(chunksDelivered < 5);
});

test('Bounded Body Stream: safely handles null or empty response bodies', async () => {
  // Empty Response with null body (e.g. 204 No Content)
  const emptyRes = new Response(null, { status: 204 });
  const result = await readBoundedResponseBody(emptyRes, 1024);
  assert.equal(result.ok, true);
  assert.equal(result.text, '');
  assert.equal(result.bytesRead, 0);

  // Zero-byte stream
  const zeroStream = new ReadableStream<Uint8Array>({
    start(ctrl) {
      ctrl.close();
    }
  });
  const zeroRes = new Response(zeroStream);
  const zeroResult = await readBoundedResponseBody(zeroRes, 1024);
  assert.equal(zeroResult.ok, true);
  assert.equal(zeroResult.text, '');
  assert.equal(zeroResult.bytesRead, 0);
});

test('Bounded Body Stream: handles multi-byte UTF-8 sequences split across chunk boundaries', async () => {
  const fullText = 'Leading tech: 🚀 Artificial Intelligence 🦊 2026';
  const fullBytes = new TextEncoder().encode(fullText);

  // Identify index inside the 4-byte rocket emoji '🚀'
  const rocketIndex = fullText.indexOf('🚀');
  const splitPoint = new TextEncoder().encode(fullText.slice(0, rocketIndex)).byteLength + 2; // Split mid-character

  const chunk1 = fullBytes.subarray(0, splitPoint);
  const chunk2 = fullBytes.subarray(splitPoint);

  const stream = new ReadableStream<Uint8Array>({
    start(ctrl) {
      ctrl.enqueue(chunk1);
      ctrl.enqueue(chunk2);
      ctrl.close();
    }
  });

  const res = new Response(stream);
  const result = await readBoundedResponseBody(res, 2048);

  assert.equal(result.ok, true);
  assert.equal(result.text, fullText);
  assert.equal(result.bytesRead, fullBytes.byteLength);
});

test('Bounded Body Stream: aborts and cancels reader when signal fires during streaming', async () => {
  const controller = new AbortController();
  let streamCanceled = false;
  let pullCount = 0;

  const stream = new ReadableStream<Uint8Array>({
    async pull(ctrl) {
      pullCount++;
      if (pullCount === 1) {
        ctrl.enqueue(new TextEncoder().encode('Partial header chunk'));
      } else {
        // Await indefinitely to simulate slow network/stream waiting for abort
        await new Promise(() => {});
      }
    },
    cancel() {
      streamCanceled = true;
    }
  });

  const res = new Response(stream);

  // Trigger abort after brief delay
  setTimeout(() => {
    controller.abort(new Error('Shared 6-second timeout expired'));
  }, 25);

  await assert.rejects(
    async () => {
      await readBoundedResponseBody(res, 1048576, controller.signal);
    },
    /Shared 6-second timeout expired|aborted/i
  );

  assert.equal(streamCanceled, true);
});

test('Bounded Body Stream: handles stream error or connection drop cleanly', async () => {
  const stream = new ReadableStream<Uint8Array>({
    pull() {
      throw new Error('ECONNRESET: Connection dropped by peer');
    }
  });

  const res = new Response(stream);

  await assert.rejects(
    async () => {
      await readBoundedResponseBody(res, 1024);
    },
    /ECONNRESET/
  );
});

test('Redirect SSRF Guard: safeFetchWithSsrfGuard returns 413 Payload Too Large on oversized body', async () => {
  const largeBody = 'Z'.repeat(15000);
  const mockFetch: typeof fetch = async () => {
    return new Response(largeBody, {
      status: 200,
      headers: { 'content-type': 'text/html' }
    });
  };

  const result = await safeFetchWithSsrfGuard('https://careers.google.com/jobs/huge', {
    fetchFn: mockFetch,
    maxBodyBytes: 5000
  });

  assert.equal(result.ok, false);
  assert.equal(result.status, 413);
  assert.equal(result.statusText, 'Payload Too Large');
  assert.ok(result.error?.includes('exceeded maximum allowed limit of 5000 bytes'));
});

test('Redirect SSRF Guard: safeFetchWithSsrfGuard succeeds within maxBodyBytes limit', async () => {
  const body = '<h1>Senior Staff Systems Engineer</h1>';
  const mockFetch: typeof fetch = async () => {
    return new Response(body, {
      status: 200,
      headers: { 'content-type': 'text/html' }
    });
  };

  const result = await safeFetchWithSsrfGuard('https://careers.google.com/jobs/ok-size', {
    fetchFn: mockFetch,
    maxBodyBytes: 5000
  });

  assert.equal(result.ok, true);
  assert.equal(result.status, 200);
  assert.equal(result.text, body);
});
