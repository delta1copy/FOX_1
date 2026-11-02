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
  DEFAULT_MAX_RESPONSE_BYTES,
  cleanResumeDocumentText,
  detectAtsLayoutTraps,
  MAX_RESUME_INPUT_CHARS,
  isPrivateOrReservedIp,
  checkIpProhibition,
  parseIpv4,
  parseIpv6,
  validateHostnameDns,
  SlidingWindowRateLimiter,
  isAuthorizedStagingEmail,
  validateTokenClaimsPayload,
  parseJwtClaims,
  validateFirebaseJwtClaims,
  isSecureLocalDevRequest,
  checkStagingApiAccess,
  checkDevAgentExecutionAccess,
  sanitizeAuthStatusResponse,
  resolveAccessMode,
  DEFAULT_STAGING_OWNER_EMAIL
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

// ============================================================================
// Task 4A: Safe Resume Text Normalization Tests
// ============================================================================

test('Resume Text Cleaner: handles empty and whitespace-only input safely', () => {
  const emptyRes = cleanResumeDocumentText('');
  assert.equal(emptyRes.sanitizedText, '');
  assert.deepEqual(emptyRes.detectedSections, []);
  assert.equal(emptyRes.wordCount, 0);
  assert.equal(emptyRes.hasLayoutTraps, false);

  const whitespaceRes = cleanResumeDocumentText('   \n\t\r\n   ');
  assert.equal(whitespaceRes.sanitizedText, '');
  assert.deepEqual(whitespaceRes.detectedSections, []);
  assert.equal(whitespaceRes.wordCount, 0);
  assert.equal(whitespaceRes.hasLayoutTraps, false);

  const zeroWidthOnly = cleanResumeDocumentText('\u200B\uFEFF\u00A0 \u202F\u2060');
  assert.equal(zeroWidthOnly.sanitizedText, '');
  assert.deepEqual(zeroWidthOnly.detectedSections, []);
  assert.equal(zeroWidthOnly.wordCount, 0);
  assert.equal(zeroWidthOnly.hasLayoutTraps, false);
});

test('Resume Text Cleaner: normalizes NBSP, Unicode spaces, and zero-width characters', () => {
  const raw = 'Senior\u00A0Software\u202FEngineer\u200Bat\uFEFFTechCorp\u2060Systems';
  const res = cleanResumeDocumentText(raw);

  assert.equal(res.sanitizedText, 'Senior Software Engineer at TechCorp Systems');
  assert.equal(res.wordCount, 6);
  assert.equal(/[\u200B\uFEFF\u2060\u00A0\u202F]/.test(res.sanitizedText), false);
});

test('Resume Text Cleaner: normalizes smart quotes and Unicode dash variants without meaning change', () => {
  const raw = '“Lead Developer” – CloudNova ‘2022—Present’ − System Architect';
  const res = cleanResumeDocumentText(raw);

  assert.equal(res.sanitizedText, '"Lead Developer" - CloudNova \'2022-Present\' - System Architect');
  assert.equal(/[\u201C\u201D\u2018\u2019\u2013\u2014\u2212]/.test(res.sanitizedText), false);
});

test('Resume Text Cleaner: normalizes line endings and collapses excessive blank lines', () => {
  const raw = 'SUMMARY\r\n\r\n\r\n\r\nSoftware Engineer with 8 years experience.\r\n\r\n\r\n\r\nEXPERIENCE\r\nCloud Corp';
  const res = cleanResumeDocumentText(raw);

  assert.ok(!res.sanitizedText.includes('\r'));
  assert.ok(!res.sanitizedText.includes('\n\n\n'));
  assert.equal(res.sanitizedText, 'SUMMARY\n\nSoftware Engineer with 8 years experience.\n\nEXPERIENCE\nCloud Corp');
  assert.deepEqual(res.detectedSections, ['Summary', 'Experience']);
});

test('Resume Text Cleaner: detects common section headings without inventing missing sections', () => {
  const resume = `
    Alex Morgan
    alex@example.com

    PROFESSIONAL SUMMARY:
    Senior systems architect specializing in high-throughput cloud infrastructure.

    WORK EXPERIENCE:
    Lead Engineer at CloudNova (2020 - Present)
    - Designed distributed systems.

    EDUCATION:
    B.S. in Computer Science, UC Berkeley

    TECHNICAL SKILLS:
    TypeScript, Node.js, React, Express, Firebase

    KEY PROJECTS:
    High-Performance Event Bus

    CERTIFICATIONS:
    Google Cloud Professional Cloud Architect
  `;

  const res = cleanResumeDocumentText(resume);
  assert.deepEqual(res.detectedSections, [
    'Summary',
    'Experience',
    'Education',
    'Skills',
    'Projects',
    'Certifications'
  ]);

  // Negative test: verify ordinary sentence mentioning 'experience' or 'skills' does NOT trigger section heading
  const nonHeading = `
    Alex Morgan
    I have extensive experience and diverse skills in building web applications.
  `;
  const nonHeadingRes = cleanResumeDocumentText(nonHeading);
  assert.deepEqual(nonHeadingRes.detectedSections, []);
});

test('Resume Text Cleaner: calculates consistent and documented word count', () => {
  const text = 'Senior Full-Stack & AI Systems Engineer with 6+ years of experience.';
  const res = cleanResumeDocumentText(text);

  // 10 non-empty whitespace tokens: Senior, Full-Stack, &, AI, Systems, Engineer, with, 6+, years, of, experience. -> 11 words
  const expectedTokens = text.trim().split(/\s+/).filter(Boolean).length;
  assert.equal(res.wordCount, expectedTokens);
  assert.equal(res.wordCount, 11);
});

test('Resume Text Cleaner: detects tab-heavy and repeated-pipe layout risks', () => {
  // 1. Table with repeated pipes
  const tableRaw = `
    | Skill | Level | Experience |
    |---|---|---|
    | TypeScript | Expert | 6 years |
    | Node.js | Advanced | 5 years |
  `;
  const tableRes = cleanResumeDocumentText(tableRaw);
  assert.equal(tableRes.hasLayoutTraps, true);
  assert.equal(detectAtsLayoutTraps(tableRaw), true);

  // 2. Tab-heavy multi-column layout
  const tabRaw = "Company\tRole\tDates\nAcme Corp\tSenior Dev\t2020-2024";
  const tabRes = cleanResumeDocumentText(tabRaw);
  assert.equal(tabRes.hasLayoutTraps, true);
  assert.equal(detectAtsLayoutTraps(tabRaw), true);

  // 3. Safe contact line with 1 or 2 pipes (standard non-tabular resume format)
  const safeContact = "Alex Morgan | alex@example.com | (555) 234-5678 | San Francisco, CA";
  // Note: safeContact has 3 pipes which indicates 4 fields, let's test 2 pipes (email | phone | city)
  const standardContact = "alex@example.com | (555) 234-5678 | San Francisco, CA";
  const contactRes = cleanResumeDocumentText(standardContact);
  assert.equal(contactRes.hasLayoutTraps, false);
  assert.equal(detectAtsLayoutTraps(standardContact), false);
});

test('Resume Text Cleaner: preserves names, employers, dates, contact details, and achievements unaltered', () => {
  const masterResume = `Alex Morgan
alex.morgan@example.com | (555) 234-5678 | San Francisco, CA | https://github.com/alexmorgan

PROFESSIONAL SUMMARY
Senior Full-Stack & AI Systems Engineer with 6+ years of experience designing high-throughput web applications.

WORK EXPERIENCE
Senior Full-Stack Engineer | CloudNova Solutions (2022 - Present)
- Engineered scalable React/Node.js web portals serving 250,000+ active users with sub-100ms response latencies.
- Built interactive 3D WebGL data visualizations using Three.js with custom GLSL shaders, reducing render memory consumption by 35%.

Software Engineer | Quantum Data Labs (2019 - 2022)
- Developed responsive web interfaces in TypeScript and Tailwind CSS.
- Automated document ingestion pipelines, extracting semi-structured metadata from over 50,000 documents weekly.

EDUCATION
B.S. in Computer Science | University of California, Berkeley (2015 - 2019)
GPA: 3.85 / 4.0

TECHNICAL SKILLS
C++, C#, .NET, TypeScript, React, Node.js, Express, Three.js, WebGL, Docker, Firebase, PostgreSQL`;

  const res = cleanResumeDocumentText(masterResume);

  // Verify exact factual details are preserved without modification
  assert.ok(res.sanitizedText.includes('Alex Morgan'));
  assert.ok(res.sanitizedText.includes('alex.morgan@example.com'));
  assert.ok(res.sanitizedText.includes('(555) 234-5678'));
  assert.ok(res.sanitizedText.includes('https://github.com/alexmorgan'));
  assert.ok(res.sanitizedText.includes('CloudNova Solutions (2022 - Present)'));
  assert.ok(res.sanitizedText.includes('Quantum Data Labs (2019 - 2022)'));
  assert.ok(res.sanitizedText.includes('250,000+ active users'));
  assert.ok(res.sanitizedText.includes('sub-100ms response latencies'));
  assert.ok(res.sanitizedText.includes('reducing render memory consumption by 35%'));
  assert.ok(res.sanitizedText.includes('GPA: 3.85 / 4.0'));
  assert.ok(res.sanitizedText.includes('C++, C#, .NET'));
  assert.equal(res.detectedSections.includes('Summary'), true);
  assert.equal(res.detectedSections.includes('Experience'), true);
  assert.equal(res.detectedSections.includes('Education'), true);
  assert.equal(res.detectedSections.includes('Skills'), true);
});

test('Resume Text Cleaner: safely handles input at and above the 30,000 character limit', () => {
  assert.equal(MAX_RESUME_INPUT_CHARS, 30000);

  // 1. Exactly 30,000 characters
  const exactInput = 'A'.repeat(30000);
  const exactRes = cleanResumeDocumentText(exactInput);
  assert.equal(exactRes.sanitizedText.length, 30000);
  assert.equal(exactRes.wordCount, 1);

  // 2. Oversized input (35,000 characters): safely truncated to 30,000 characters
  const oversized = 'B'.repeat(35000);
  const overRes = cleanResumeDocumentText(oversized);
  assert.equal(overRes.sanitizedText.length, 30000);
  assert.equal(overRes.wordCount, 1);

  // 3. Oversized structured resume: first 30,000 characters are sanitized, remainder safely discarded
  const structuredOversized = 'SUMMARY\nLeading Engineer\n\nEXPERIENCE\n' + 'Relevant bullet points.\n'.repeat(1800);
  assert.ok(structuredOversized.length > 30000);
  const structRes = cleanResumeDocumentText(structuredOversized);
  assert.ok(structRes.sanitizedText.length <= 30000);
  assert.ok(structRes.sanitizedText.startsWith('SUMMARY\nLeading Engineer\n\nEXPERIENCE'));
});

test('Resume Text Cleaner: handles malformed, mixed Unicode, and code-like inputs without execution', () => {
  const codeInjection = `
    Alex Morgan
    <script>alert("xss")</script>
    SELECT * FROM candidate_resumes WHERE '1'='1';
    rm -rf /tmp/test
    Résumé & Café • 🚀 Systems Engineer
  `;

  const res = cleanResumeDocumentText(codeInjection);
  // Pure string: tags are treated as literal text, never executed
  assert.ok(res.sanitizedText.includes('<script>alert("xss")</script>'));
  assert.ok(res.sanitizedText.includes("SELECT * FROM candidate_resumes WHERE '1'='1';"));
  assert.ok(res.sanitizedText.includes('Résumé & Café • 🚀 Systems Engineer'));
  assert.ok(res.wordCount > 10);
});

test('Resume Text Cleaner: preserves U+200C (ZWNJ) and U+200D (ZWJ) in Indic text and emoji sequences', () => {
  // 1. Indic Malayalam script with ZWNJ (U+200C) and Devanagari with ZWJ (U+200D)
  const indicText = 'സം\u200Cയോ\u200Dഗം Developer';
  const indicRes = cleanResumeDocumentText(indicText);
  assert.equal(indicRes.sanitizedText, 'സം\u200Cയോ\u200Dഗം Developer');
  assert.ok(indicRes.sanitizedText.includes('\u200C'));
  assert.ok(indicRes.sanitizedText.includes('\u200D'));
  assert.equal(indicRes.wordCount, 2);

  // 2. Composite Emoji sequence with ZWJ (U+200D) - should remain a single unit, NOT split by space
  const emojiSequence = 'Software Engineer \u{1F468}\u200D\u{1F4BB}';
  const emojiRes = cleanResumeDocumentText(emojiSequence);
  assert.equal(emojiRes.sanitizedText, 'Software Engineer \u{1F468}\u200D\u{1F4BB}');
  assert.ok(emojiRes.sanitizedText.includes('\u200D'));
  assert.ok(!emojiRes.sanitizedText.includes('\u{1F468} \u{1F4BB}')); // Ensure no space was inserted between emoji components
  assert.equal(emojiRes.wordCount, 3);

  // 3. Spacing noise (U+200B) in the same text still properly converts to space without clumping
  const mixedText = 'Senior\u200BEngineer സം\u200Cയോ\u200Dഗം \u{1F468}\u200D\u{1F4BB}';
  const mixedRes = cleanResumeDocumentText(mixedText);
  assert.equal(mixedRes.sanitizedText, 'Senior Engineer സം\u200Cയോ\u200Dഗം \u{1F468}\u200D\u{1F4BB}');
  assert.ok(mixedRes.sanitizedText.includes('\u200C'));
  assert.ok(mixedRes.sanitizedText.includes('\u200D'));
  assert.equal(/[\u200B\uFEFF\u2060]/.test(mixedRes.sanitizedText), false);
  assert.equal(mixedRes.wordCount, 4);
});

test('Special-Purpose IP: IPv4 Carrier-Grade NAT (100.64.0.0/10) boundary and exclusion checks', () => {
  // Inside CGNAT range (100.64.0.0 to 100.127.255.255)
  assert.equal(isPrivateOrReservedIp('100.64.0.0'), true, 'Start boundary 100.64.0.0 must be blocked');
  assert.equal(isPrivateOrReservedIp('100.64.0.1'), true, 'First usable host must be blocked');
  assert.equal(isPrivateOrReservedIp('100.100.50.25'), true, 'Mid-range address must be blocked');
  assert.equal(isPrivateOrReservedIp('100.127.255.255'), true, 'End boundary 100.127.255.255 must be blocked');

  // Reason verification
  const checkStart = checkIpProhibition('100.64.0.1');
  assert.equal(checkStart.prohibited, true);
  assert.ok(checkStart.reason?.includes('Carrier-Grade NAT'));

  // Immediately outside CGNAT range
  assert.equal(isPrivateOrReservedIp('100.63.255.255'), false, '100.63.255.255 immediately before range is allowed');
  assert.equal(isPrivateOrReservedIp('100.128.0.0'), false, '100.128.0.0 immediately after range is allowed');
  assert.equal(isPrivateOrReservedIp('101.64.0.1'), false, '101.64.0.1 with different first octet is allowed');
  assert.equal(isPrivateOrReservedIp('99.64.0.1'), false, '99.64.0.1 is allowed');

  // IPv4-mapped IPv6 CGNAT addresses
  assert.equal(isPrivateOrReservedIp('::ffff:100.64.0.1'), true, 'IPv4-mapped CGNAT must be blocked');
  assert.equal(isPrivateOrReservedIp('::ffff:100.127.255.255'), true, 'IPv4-mapped CGNAT upper boundary must be blocked');
  assert.equal(checkIpProhibition('::ffff:100.64.0.1').reason?.includes('Carrier-Grade NAT'), true);

  // URL level checks via isSafePublicUrl
  assert.equal(isSafePublicUrl('http://100.64.0.1/jobs').safe, false);
  assert.equal(isSafePublicUrl('http://100.127.255.255:8080/apply').safe, false);
  assert.equal(isSafePublicUrl('http://[::ffff:100.64.0.1]/careers').safe, false);
  assert.equal(isSafePublicUrl('http://100.63.255.255/jobs').safe, true);
  assert.equal(isSafePublicUrl('http://100.128.0.1/jobs').safe, true);
});

test('Special-Purpose IP: IPv4 Benchmarking (198.18.0.0/15) boundary and exclusion checks', () => {
  // Inside Benchmarking range (198.18.0.0 to 198.19.255.255)
  assert.equal(isPrivateOrReservedIp('198.18.0.0'), true, 'Start boundary 198.18.0.0 must be blocked');
  assert.equal(isPrivateOrReservedIp('198.18.0.1'), true, 'First host 198.18.0.1 must be blocked');
  assert.equal(isPrivateOrReservedIp('198.18.254.10'), true, 'Mid-range address must be blocked');
  assert.equal(isPrivateOrReservedIp('198.19.0.1'), true, 'Second octet 19 must be blocked');
  assert.equal(isPrivateOrReservedIp('198.19.255.255'), true, 'End boundary 198.19.255.255 must be blocked');

  // Reason verification
  const checkBench = checkIpProhibition('198.18.0.1');
  assert.equal(checkBench.prohibited, true);
  assert.ok(checkBench.reason?.includes('Benchmarking'));

  // Immediately outside Benchmarking range
  assert.equal(isPrivateOrReservedIp('198.17.255.255'), false, '198.17.255.255 immediately before range is allowed');
  assert.equal(isPrivateOrReservedIp('198.20.0.0'), false, '198.20.0.0 immediately after range is allowed');
  assert.equal(isPrivateOrReservedIp('197.18.0.1'), false, '197.18.0.1 is allowed');
  assert.equal(isPrivateOrReservedIp('199.18.0.1'), false, '199.18.0.1 is allowed');

  // IPv4-mapped IPv6 Benchmarking addresses
  assert.equal(isPrivateOrReservedIp('::ffff:198.18.0.1'), true, 'IPv4-mapped benchmarking must be blocked');
  assert.equal(isPrivateOrReservedIp('::ffff:198.19.255.255'), true, 'IPv4-mapped benchmarking upper boundary must be blocked');

  // URL level checks via isSafePublicUrl
  assert.equal(isSafePublicUrl('http://198.18.0.1/test').safe, false);
  assert.equal(isSafePublicUrl('http://198.19.255.255:3000/metrics').safe, false);
  assert.equal(isSafePublicUrl('http://[::ffff:198.18.0.1]/test').safe, false);
  assert.equal(isSafePublicUrl('http://198.17.255.255/test').safe, true);
  assert.equal(isSafePublicUrl('http://198.20.0.1/test').safe, true);
});

test('Special-Purpose IP: IPv6 6to4 relay (2002::/16) and IPv6 Documentation (2001:db8::/32)', () => {
  // 1. IPv6 6to4 relay (2002::/16)
  assert.equal(isPrivateOrReservedIp('2002::'), true, 'Start boundary 2002:: must be blocked');
  assert.equal(isPrivateOrReservedIp('2002::1'), true, '2002::1 must be blocked');
  assert.equal(isPrivateOrReservedIp('2002:c0a8:101::1'), true, '6to4 embedding 192.168.1.1 must be blocked');
  assert.equal(isPrivateOrReservedIp('2002:6440::1'), true, '6to4 embedding 100.64.0.0 must be blocked');
  assert.equal(isPrivateOrReservedIp('2002:ffff:ffff:ffff:ffff:ffff:ffff:ffff'), true, 'Upper boundary must be blocked');

  const check6to4 = checkIpProhibition('2002::1');
  assert.equal(check6to4.prohibited, true);
  assert.ok(check6to4.reason?.includes('6to4 relay'));

  // Immediately outside 2002::/16
  assert.equal(isPrivateOrReservedIp('2003::1'), false, '2003::1 outside 6to4 is allowed');

  // 2. IPv6 Documentation range (2001:db8::/32)
  assert.equal(isPrivateOrReservedIp('2001:db8::'), true, 'Start boundary 2001:db8:: must be blocked');
  assert.equal(isPrivateOrReservedIp('2001:db8::1'), true, '2001:db8::1 must be blocked');
  assert.equal(isPrivateOrReservedIp('2001:0db8::1'), true, 'Leading zero format 2001:0db8::1 must be blocked');
  assert.equal(isPrivateOrReservedIp('2001:db8:ffff:ffff:ffff:ffff:ffff:ffff'), true, 'Upper boundary must be blocked');
  assert.equal(isPrivateOrReservedIp('2001:0db8:0000:0000:0000:0000:0000:0001'), true, 'Fully expanded must be blocked');

  const checkDoc = checkIpProhibition('2001:db8::1');
  assert.equal(checkDoc.prohibited, true);
  assert.ok(checkDoc.reason?.includes('documentation'));

  // Critical non-prefix false-positive check: 2001:db88::1 is NOT in 2001:db8::/32!
  assert.equal(isPrivateOrReservedIp('2001:db88::1'), false, '2001:db88::1 (0xdb88 != 0x0db8) must NOT be blocked');
  assert.equal(isSafePublicUrl('http://[2001:db88::1]/test').safe, true, '2001:db88::1 URL must be permitted');

  // Outside 2001:db8::/32
  assert.equal(isPrivateOrReservedIp('2001:db7:ffff:ffff:ffff:ffff:ffff:ffff'), false, 'Immediately before db8 is allowed');
  assert.equal(isPrivateOrReservedIp('2001:db9::'), false, 'Immediately after db8 is allowed');

  // URL checks
  assert.equal(isSafePublicUrl('http://[2002::1]/apply').safe, false);
  assert.equal(isSafePublicUrl('http://[2002:c0a8:1::1]:8080/apply').safe, false);
  assert.equal(isSafePublicUrl('http://[2001:db8::1]/test').safe, false);
  assert.equal(isSafePublicUrl('http://[2001:0db8::1]/test').safe, false);
  assert.equal(isSafePublicUrl('http://[2003::1]/apply').safe, true);
});

test('Special-Purpose IP: validates redirect guard targets and preserves ordinary public IPs', () => {
  const base = 'https://careers.company.com/openings';

  // Redirect targets targeting hardened ranges must be rejected
  assert.equal(resolveSafeRedirectTarget(base, 'http://100.64.0.1/redirect').safe, false);
  assert.equal(resolveSafeRedirectTarget(base, 'http://198.18.0.1/redirect').safe, false);
  assert.equal(resolveSafeRedirectTarget(base, 'http://[2002::1]/redirect').safe, false);
  assert.equal(resolveSafeRedirectTarget(base, 'http://[2001:db8::1]/redirect').safe, false);

  // Safe redirect targets continue to pass
  assert.equal(resolveSafeRedirectTarget(base, 'http://[2001:db88::1]/redirect').safe, true);
  assert.equal(resolveSafeRedirectTarget(base, 'https://careers.google.com/results').safe, true);

  // Preserved RFC 1918, loopback, and public IPs
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('10.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('172.16.0.1'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.1'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('[::1]'), true);
  assert.equal(isPrivateOrReservedIp('fe80::1'), true);
  assert.equal(isPrivateOrReservedIp('fc00::1'), true);
  assert.equal(isPrivateOrReservedIp('fd00::1'), true);

  // Ordinary public IPs must remain allowed
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
  assert.equal(isPrivateOrReservedIp('1.1.1.1'), false);
  assert.equal(isPrivateOrReservedIp('93.184.216.34'), false);
  assert.equal(isPrivateOrReservedIp('2606:4700:4700::1111'), false);
});

test('DNS Rebinding Guard: validateHostnameDns identifies and rejects private or reserved IPs returned by DNS', async () => {
  // 1. Literal private IP inputs
  const loopbackRes = await validateHostnameDns('127.0.0.1');
  assert.equal(loopbackRes.safe, false);

  const cgnatRes = await validateHostnameDns('100.64.0.1');
  assert.equal(cgnatRes.safe, false);

  // 2. Mock DNS resolving to loopback / internal IPs
  const mockLoopbackLookup = async (host: string) => ['127.0.0.1'];
  const res1 = await validateHostnameDns('evil-rebind.attacker.com', mockLoopbackLookup);
  assert.equal(res1.safe, false);
  assert.ok(res1.reason?.includes('prohibited address 127.0.0.1'));

  // 3. Mock DNS resolving to cloud metadata IP
  const mockMetadataLookup = async (host: string) => ['169.254.169.254'];
  const res2 = await validateHostnameDns('cloud-metadata.attacker.com', mockMetadataLookup);
  assert.equal(res2.safe, false);
  assert.ok(res2.reason?.includes('prohibited address 169.254.169.254'));

  // 4. Mock DNS returning mixed records (one public, one private) - must be rejected!
  const mockMixedLookup = async (host: string) => [
    { address: '93.184.216.34', family: 4 },
    { address: '10.0.0.1', family: 4 }
  ];
  const res3 = await validateHostnameDns('mixed.attacker.com', mockMixedLookup);
  assert.equal(res3.safe, false);
  assert.ok(res3.reason?.includes('prohibited address 10.0.0.1'));

  // 5. Mock DNS resolving to IPv6 6to4 or ULA
  const mockIpv6UlaLookup = async (host: string) => ['fc00::1'];
  const res4 = await validateHostnameDns('ipv6-ula.attacker.com', mockIpv6UlaLookup);
  assert.equal(res4.safe, false);
  assert.ok(res4.reason?.includes('prohibited address fc00::1'));
});

test('DNS Rebinding Guard: validateHostnameDns safely permits verified public IPs', async () => {
  // Public IPv4 record
  const mockPublicLookup = async (host: string) => ['142.250.190.46'];
  const res1 = await validateHostnameDns('careers.google.com', mockPublicLookup);
  assert.equal(res1.safe, true);
  assert.deepEqual(res1.addresses, ['142.250.190.46']);

  // Public Dual-stack A/AAAA records
  const mockDualStackLookup = async (host: string) => [
    { address: '142.250.190.46', family: 4 },
    { address: '2607:f8b0:4005:805::200e', family: 6 }
  ];
  const res2 = await validateHostnameDns('careers.google.com', mockDualStackLookup);
  assert.equal(res2.safe, true);
  assert.equal(res2.addresses?.length, 2);
});

test('DNS Rebinding Guard: safeFetchWithSsrfGuard intercepts and blocks initial domain resolving to private IP', async () => {
  const mockFetch: typeof fetch = async () => new Response('Internal admin secret', { status: 200 });

  const mockRebindLookup = async (host: string) => {
    if (host === 'rebind.attacker.com') return ['127.0.0.1'];
    return ['93.184.216.34'];
  };

  const result = await safeFetchWithSsrfGuard('http://rebind.attacker.com/internal-secret', {
    fetchFn: mockFetch,
    dnsLookupFn: mockRebindLookup
  });

  assert.equal(result.ok, false);
  assert.equal(result.status, 400);
  assert.ok(result.error?.includes('DNS rebinding protection'));
});

test('DNS Rebinding Guard: safeFetchWithSsrfGuard intercepts and blocks redirect domain resolving to private IP', async () => {
  const mockFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url === 'https://legit-redirector.com/forward') {
      return new Response(null, {
        status: 302,
        headers: { location: 'http://sneaky-rebind.com/admin' }
      });
    }
    return new Response('Should not be reached', { status: 200 });
  };

  const mockDnsLookup = async (host: string) => {
    if (host === 'legit-redirector.com') return ['93.184.216.34'];
    if (host === 'sneaky-rebind.com') return ['192.168.1.50'];
    return ['8.8.8.8'];
  };

  const result = await safeFetchWithSsrfGuard('https://legit-redirector.com/forward', {
    fetchFn: mockFetch,
    dnsLookupFn: mockDnsLookup
  });

  assert.equal(result.ok, false);
  assert.equal(result.status, 400);
  assert.ok(result.error?.includes('DNS rebinding protection'));
  assert.ok(result.error?.includes('192.168.1.50'));
});

test('DNS Rebinding Guard: safeFetchWithSsrfGuard allows safe public domain and preserves bounded response and headers', async () => {
  const expectedBody = '<h1>Staff Infrastructure Engineer</h1><p>Kubernetes, Go, TypeScript</p>';
  const mockFetch: typeof fetch = async () => {
    return new Response(expectedBody, {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' }
    });
  };

  const mockDnsLookup = async () => ['142.250.190.46'];

  const result = await safeFetchWithSsrfGuard('https://careers.google.com/jobs/results/99248', {
    fetchFn: mockFetch,
    dnsLookupFn: mockDnsLookup,
    maxBodyBytes: 10000
  });

  assert.equal(result.ok, true);
  assert.equal(result.status, 200);
  assert.equal(result.finalUrl, 'https://careers.google.com/jobs/results/99248');
  assert.equal(result.text, expectedBody);
});

test('Email Event Matcher: accurately extracts reference numbers and avoids false positive substring matches', () => {
  const emailWithRef = {
    subject: 'Thank you for applying to DeepMind - Application Received',
    body: 'We have received your application for Bioinformatics Research Engineer. Ref: DM-1234.'
  };

  const apps = [
    { id: 'app-1', company: 'DeepMind', role: 'Bioinformatics Research Engineer' }
  ];

  const res1 = matchJobEmailEvent(emailWithRef, apps);
  assert.equal(res1.category, 'Application received');
  assert.equal(res1.company, 'DeepMind');
  assert.equal(res1.referenceNumber, 'DM-1234');
  assert.notEqual(res1.referenceNumber, 'LYING');

  // Email with "applying" but NO reference code should have undefined referenceNumber (not "LYING")
  const emailWithoutRef = {
    subject: 'Thank you for applying to DeepMind - Application Received',
    body: 'We have received your application and will review it shortly.'
  };

  const res2 = matchJobEmailEvent(emailWithoutRef, apps);
  assert.equal(res2.category, 'Application received');
  assert.equal(res2.referenceNumber, undefined);

  // verifyConfirmationEmail correctly extracts reference number
  const confSample = 'Dear Alex, Thank you for applying to Anthropic. Your application reference is REQ-98124.';
  const confRes = verifyConfirmationEmail(confSample, 'Anthropic', 'Systems Engineer');
  assert.equal(confRes.isConfirmed, true);
  assert.equal(confRes.referenceNumber, 'REQ-98124');
  assert.notEqual(confRes.referenceNumber, 'LYING');
});

test('Rate Limiter: SlidingWindowRateLimiter enforces request limits and window resets', () => {
  const limiter = new SlidingWindowRateLimiter({ windowMs: 60000, maxRequests: 3 });
  const t0 = 1000000;

  // Request 1: allowed
  const r1 = limiter.check('client-1', t0);
  assert.equal(r1.allowed, true);
  assert.equal(r1.remaining, 2);

  // Request 2: allowed
  const r2 = limiter.check('client-1', t0 + 1000);
  assert.equal(r2.allowed, true);
  assert.equal(r2.remaining, 1);

  // Request 3: allowed (at limit)
  const r3 = limiter.check('client-1', t0 + 2000);
  assert.equal(r3.allowed, true);
  assert.equal(r3.remaining, 0);

  // Request 4: rejected (exceeded)
  const r4 = limiter.check('client-1', t0 + 3000);
  assert.equal(r4.allowed, false);
  assert.equal(r4.remaining, 0);

  // Other client is isolated and allowed
  const rOther = limiter.check('client-2', t0 + 3000);
  assert.equal(rOther.allowed, true);
  assert.equal(rOther.remaining, 2);

  // After window expires (t0 + 60001), original request slides out and new request is allowed
  const rAfter = limiter.check('client-1', t0 + 60001);
  assert.equal(rAfter.allowed, true);

  // Manual reset clears state
  limiter.reset('client-1');
  const rReset = limiter.check('client-1', t0 + 60002);
  assert.equal(rReset.allowed, true);
  assert.equal(rReset.remaining, 2);
});

test('Staging Authorization: validates owner, authorized test accounts, and token claims structure', () => {
  // Owner is always authorized
  assert.equal(isAuthorizedStagingEmail('charanvarma008@gmail.com'), true);
  assert.equal(isAuthorizedStagingEmail('CHARANVARMA008@GMAIL.COM '), true);

  // Unlisted emails are rejected
  assert.equal(isAuthorizedStagingEmail('attacker@evil.com'), false);
  assert.equal(isAuthorizedStagingEmail('random.user@example.com'), false);
  assert.equal(isAuthorizedStagingEmail(''), false);
  assert.equal(isAuthorizedStagingEmail(null as any), false);
  assert.equal(isAuthorizedStagingEmail(undefined as any), false);

  // Custom staging allowlist
  const allowlist = ['qa-lead@foxai.dev', 'staging-tester@foxai.dev'];
  assert.equal(isAuthorizedStagingEmail('qa-lead@foxai.dev', allowlist), true);
  assert.equal(isAuthorizedStagingEmail('unknown@foxai.dev', allowlist), false);

  // Token claims validation
  const validOwnerClaims = {
    sub: 'google-uid-12345',
    email: 'charanvarma008@gmail.com',
    email_verified: true,
    name: 'Charan Varma'
  };
  const verifiedOwner = validateTokenClaimsPayload(validOwnerClaims);
  assert.notEqual(verifiedOwner, null);
  assert.equal(verifiedOwner?.uid, 'google-uid-12345');
  assert.equal(verifiedOwner?.email, 'charanvarma008@gmail.com');
  assert.equal(verifiedOwner?.isOwner, true);
  assert.equal(verifiedOwner?.isStagingAuthorized, true);

  // Non-owner valid token
  const validUserClaims = {
    sub: 'google-uid-67890',
    email: 'guest.tester@gmail.com',
    email_verified: true,
    name: 'Guest Tester'
  };
  const verifiedUser = validateTokenClaimsPayload(validUserClaims);
  assert.notEqual(verifiedUser, null);
  assert.equal(verifiedUser?.isOwner, false);
  assert.equal(verifiedUser?.isStagingAuthorized, false);

  // Malformed claims
  assert.equal(validateTokenClaimsPayload(null), null);
  assert.equal(validateTokenClaimsPayload({}), null);
  assert.equal(validateTokenClaimsPayload({ email: 'no-sub@example.com' }), null);
});

// Helper to construct base64url test JWT tokens
function createTestJwt(header: object, payload: object, signature: string = 'mock-signature'): string {
  const encHeader = Buffer.from(JSON.stringify(header)).toString('base64url');
  const encPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${encHeader}.${encPayload}.${signature}`;
}

test('Auth Repair 1: parseJwtClaims decodes valid 3-part base64url JWT tokens', () => {
  const header = { alg: 'RS256', kid: 'key-123', typ: 'JWT' };
  const payload = { sub: 'uid-456', email: 'tester@example.com', aud: 'resolute-tooling-lnm9t' };
  const token = createTestJwt(header, payload);

  const parsed = parseJwtClaims(token);
  assert.notEqual(parsed, null);
  assert.equal(parsed?.header.kid, 'key-123');
  assert.equal(parsed?.payload.sub, 'uid-456');
  assert.equal(parsed?.payload.email, 'tester@example.com');
});

test('Auth Repair 2: parseJwtClaims rejects malformed, truncated, and non-JSON tokens', () => {
  assert.equal(parseJwtClaims(''), null);
  assert.equal(parseJwtClaims('single-segment-token'), null);
  assert.equal(parseJwtClaims('two.segments'), null);
  assert.equal(parseJwtClaims('four.segments.are.invalid'), null);
  assert.equal(parseJwtClaims('not_base64!.not_base64!.sig'), null);
  assert.equal(parseJwtClaims(null as any), null);
});

test('Auth Repair 3: validateFirebaseJwtClaims authorizes valid token with matching audience and issuer', () => {
  const projectId = 'resolute-tooling-lnm9t';
  const now = 1700000000;
  const claims = {
    iss: `https://securetoken.google.com/${projectId}`,
    aud: projectId,
    sub: 'user-valid-1',
    email: 'charanvarma008@gmail.com',
    email_verified: true,
    exp: now + 3600,
    iat: now - 60
  };

  const res = validateFirebaseJwtClaims(claims, projectId, now);
  assert.equal(res.valid, true);
  assert.equal(res.identity?.uid, 'user-valid-1');
  assert.equal(res.identity?.isOwner, true);
});

test('Auth Repair 4: validateFirebaseJwtClaims identifies owner account with isOwner=true and isStagingAuthorized=true', () => {
  const projectId = 'resolute-tooling-lnm9t';
  const now = 1700000000;
  const claims = {
    iss: `https://securetoken.google.com/${projectId}`,
    aud: projectId,
    sub: 'owner-uid',
    email: 'charanvarma008@gmail.com',
    email_verified: true,
    exp: now + 3600,
    iat: now
  };

  const res = validateFirebaseJwtClaims(claims, projectId, now);
  assert.equal(res.valid, true);
  assert.equal(res.identity?.isOwner, true);
  assert.equal(res.identity?.isStagingAuthorized, true);
});

test('Auth Repair 5: validateFirebaseJwtClaims authorizes allowlisted staging tester with isStagingAuthorized=true', () => {
  const projectId = 'resolute-tooling-lnm9t';
  const now = 1700000000;
  const allowlist = ['qa-tester@foxai.dev', 'security-auditor@foxai.dev'];
  const claims = {
    iss: `https://securetoken.google.com/${projectId}`,
    aud: projectId,
    sub: 'tester-uid',
    email: 'qa-tester@foxai.dev',
    email_verified: true,
    exp: now + 3600,
    iat: now
  };

  const res = validateFirebaseJwtClaims(claims, projectId, now, DEFAULT_STAGING_OWNER_EMAIL, allowlist);
  assert.equal(res.valid, true);
  assert.equal(res.identity?.isOwner, false);
  assert.equal(res.identity?.isStagingAuthorized, true);
});

test('Auth Repair 6: validateFirebaseJwtClaims marks unlisted email account as isStagingAuthorized=false', () => {
  const projectId = 'resolute-tooling-lnm9t';
  const now = 1700000000;
  const allowlist = ['qa-tester@foxai.dev'];
  const claims = {
    iss: `https://securetoken.google.com/${projectId}`,
    aud: projectId,
    sub: 'stranger-uid',
    email: 'stranger@external.com',
    email_verified: true,
    exp: now + 3600,
    iat: now
  };

  const res = validateFirebaseJwtClaims(claims, projectId, now, DEFAULT_STAGING_OWNER_EMAIL, allowlist);
  assert.equal(res.valid, true);
  assert.equal(res.identity?.isOwner, false);
  assert.equal(res.identity?.isStagingAuthorized, false);
});

test('Auth Repair 7: validateFirebaseJwtClaims rejects expired tokens', () => {
  const projectId = 'resolute-tooling-lnm9t';
  const now = 1700000000;
  const claims = {
    iss: `https://securetoken.google.com/${projectId}`,
    aud: projectId,
    sub: 'user-expired',
    email: 'charanvarma008@gmail.com',
    email_verified: true,
    exp: now - 100, // Expired in the past
    iat: now - 3700
  };

  const res = validateFirebaseJwtClaims(claims, projectId, now);
  assert.equal(res.valid, false);
  assert.ok(res.error?.includes('expired'));
});

test('Auth Repair 8: validateFirebaseJwtClaims rejects mismatched project audience', () => {
  const expectedProjectId = 'resolute-tooling-lnm9t';
  const now = 1700000000;
  const claims = {
    iss: `https://securetoken.google.com/malicious-foreign-project`,
    aud: 'malicious-foreign-project',
    sub: 'attacker-sub',
    email: 'attacker@evil.com',
    exp: now + 3600,
    iat: now
  };

  const res = validateFirebaseJwtClaims(claims, expectedProjectId, now);
  assert.equal(res.valid, false);
  assert.ok(res.error?.includes('audience'));
});

test('Auth Repair 9: validateFirebaseJwtClaims rejects invalid token issuer (e.g. accounts.google.com or arbitrary URL)', () => {
  const projectId = 'resolute-tooling-lnm9t';
  const now = 1700000000;
  const claims = {
    iss: 'https://accounts.google.com', // Wrong issuer for Firebase Auth ID token
    aud: projectId,
    sub: 'user-1',
    email: 'charanvarma008@gmail.com',
    exp: now + 3600,
    iat: now
  };

  const res = validateFirebaseJwtClaims(claims, projectId, now);
  assert.equal(res.valid, false);
  assert.ok(res.error?.includes('issuer'));
});

test('Auth Repair 10: validateFirebaseJwtClaims rejects tokens with missing or empty sub', () => {
  const projectId = 'resolute-tooling-lnm9t';
  const now = 1700000000;
  const claims = {
    iss: `https://securetoken.google.com/${projectId}`,
    aud: projectId,
    sub: '',
    email: 'charanvarma008@gmail.com',
    exp: now + 3600,
    iat: now
  };

  const res = validateFirebaseJwtClaims(claims, projectId, now);
  assert.equal(res.valid, false);
  assert.ok(res.error?.includes('subject'));
});

test('Auth Repair 11: isSecureLocalDevRequest ignores spoofed X-Forwarded-For headers and inspects only socket address', () => {
  // In development, an external attacker spoofing X-Forwarded-For: 127.0.0.1 or ::1
  // will have an actual socket address of e.g. 198.51.100.5
  const isDev = false; // not production or staging

  // External socket with spoofed loopback header
  assert.equal(
    isSecureLocalDevRequest({ isProductionOrStaging: isDev, socketRemoteAddress: '198.51.100.5' }),
    false,
    'External socket must be rejected regardless of any forwarded headers'
  );

  assert.equal(
    isSecureLocalDevRequest({ isProductionOrStaging: isDev, socketRemoteAddress: '10.0.0.2' }),
    false,
    'Private subnet socket must be rejected'
  );

  assert.equal(
    isSecureLocalDevRequest({ isProductionOrStaging: isDev, socketRemoteAddress: undefined }),
    false,
    'Undefined socket must be rejected'
  );
});

test('Auth Repair 12: isSecureLocalDevRequest denies ALL loopback bypasses in production or staging mode', () => {
  // CRITICAL ZERO-TRUST RULE:
  // When isProductionOrStaging is true, even legitimate loopback sockets MUST NOT bypass auth
  assert.equal(
    isSecureLocalDevRequest({ isProductionOrStaging: true, socketRemoteAddress: '127.0.0.1' }),
    false,
    'Loopback IPv4 must not bypass in production/staging'
  );

  assert.equal(
    isSecureLocalDevRequest({ isProductionOrStaging: true, socketRemoteAddress: '::1' }),
    false,
    'Loopback IPv6 must not bypass in production/staging'
  );

  assert.equal(
    isSecureLocalDevRequest({ isProductionOrStaging: true, socketRemoteAddress: '::ffff:127.0.0.1' }),
    false,
    'IPv4-mapped loopback must not bypass in production/staging'
  );
});

test('Auth Repair 13: isSecureLocalDevRequest permits raw loopback socket ONLY in local development mode', () => {
  const isDev = false; // isProductionOrStaging = false

  assert.equal(
    isSecureLocalDevRequest({ isProductionOrStaging: isDev, socketRemoteAddress: '127.0.0.1' }),
    true,
    'IPv4 127.0.0.1 allowed in local dev'
  );

  assert.equal(
    isSecureLocalDevRequest({ isProductionOrStaging: isDev, socketRemoteAddress: '::1' }),
    true,
    'IPv6 ::1 allowed in local dev'
  );

  assert.equal(
    isSecureLocalDevRequest({ isProductionOrStaging: isDev, socketRemoteAddress: '::ffff:127.0.0.1' }),
    true,
    'IPv4-mapped ::ffff:127.0.0.1 allowed in local dev'
  );
});

test('Auth Repair 14: checkStagingApiAccess strictly gates protected routes in staging mode', () => {
  const ownerIdentity = {
    uid: 'owner-1',
    email: 'charanvarma008@gmail.com',
    emailVerified: true,
    isOwner: true,
    isStagingAuthorized: true
  };

  const testerIdentity = {
    uid: 'tester-1',
    email: 'qa@foxai.dev',
    emailVerified: true,
    isOwner: false,
    isStagingAuthorized: true
  };

  const unauthorizedIdentity = {
    uid: 'unauth-1',
    email: 'stranger@evil.com',
    emailVerified: true,
    isOwner: false,
    isStagingAuthorized: false
  };

  // 1. Non-staging mode allows all requests
  assert.equal(
    checkStagingApiAccess({ isStaging: false, isPublicRoute: false, identity: null }).allowed,
    true
  );

  // 2. Staging mode allows public routes (health, auth status) even unauthenticated
  assert.equal(
    checkStagingApiAccess({ isStaging: true, isPublicRoute: true, identity: null }).allowed,
    true
  );

  // 3. Staging mode rejects unauthenticated requests on protected routes with HTTP 401
  const unauthCheck = checkStagingApiAccess({ isStaging: true, isPublicRoute: false, identity: null });
  assert.equal(unauthCheck.allowed, false);
  assert.equal(unauthCheck.status, 401);
  assert.ok(unauthCheck.error?.includes('Authentication is required'));

  // 4. Staging mode rejects authenticated but unauthorized accounts with HTTP 403
  const forbiddenCheck = checkStagingApiAccess({ isStaging: true, isPublicRoute: false, identity: unauthorizedIdentity });
  assert.equal(forbiddenCheck.allowed, false);
  assert.equal(forbiddenCheck.status, 403);
  assert.ok(forbiddenCheck.error?.includes('not authorized'));

  // 5. Staging mode permits authorized tester
  const testerCheck = checkStagingApiAccess({ isStaging: true, isPublicRoute: false, identity: testerIdentity });
  assert.equal(testerCheck.allowed, true);

  // 6. Staging mode permits owner
  const ownerCheck = checkStagingApiAccess({ isStaging: true, isPublicRoute: false, identity: ownerIdentity });
  assert.equal(ownerCheck.allowed, true);
});

test('Dev Agent Access: denies unauthorized accounts and testers in staging, allows only verified owner', () => {
  const ownerIdentity = {
    uid: 'owner-uid',
    email: 'charanvarma008@gmail.com',
    emailVerified: true,
    isOwner: true,
    isStagingAuthorized: true
  };

  const testerIdentity = {
    uid: 'tester-uid',
    email: 'qa@foxai.dev',
    emailVerified: true,
    isOwner: false,
    isStagingAuthorized: true
  };

  const unauthIdentity = {
    uid: 'unauth-uid',
    email: 'stranger@evil.com',
    emailVerified: true,
    isOwner: false,
    isStagingAuthorized: false
  };

  // 1. In staging, unauthenticated request is rejected with 401
  const r1 = checkDevAgentExecutionAccess({ isProductionOrStaging: true, identity: null });
  assert.equal(r1.allowed, false);
  assert.equal(r1.status, 401);
  assert.ok(r1.error?.includes('Authentication required'));

  // 2. In staging, authorized tester (non-owner) is rejected with 403 Forbidden
  const r2 = checkDevAgentExecutionAccess({ isProductionOrStaging: true, identity: testerIdentity });
  assert.equal(r2.allowed, false);
  assert.equal(r2.status, 403);
  assert.ok(r2.error?.includes('Forbidden'));

  // 3. In staging, unauthorized user is rejected with 403
  const r3 = checkDevAgentExecutionAccess({ isProductionOrStaging: true, identity: unauthIdentity });
  assert.equal(r3.allowed, false);
  assert.equal(r3.status, 403);

  // 4. In staging, verified owner is permitted
  const r4 = checkDevAgentExecutionAccess({ isProductionOrStaging: true, identity: ownerIdentity });
  assert.equal(r4.allowed, true);

  // 5. In local development, loopback socket is permitted
  const r5 = checkDevAgentExecutionAccess({ isProductionOrStaging: false, identity: null, socketRemoteAddress: '127.0.0.1' });
  assert.equal(r5.allowed, true);

  // 6. In local development, non-loopback socket is rejected with 401
  const r6 = checkDevAgentExecutionAccess({ isProductionOrStaging: false, identity: null, socketRemoteAddress: '192.168.1.5' });
  assert.equal(r6.allowed, false);
  assert.equal(r6.status, 401);
});

test('Auth Status Sanitization: never leaks owner email, tester allowlist, or secrets', () => {
  const sanitizedStaging = sanitizeAuthStatusResponse({
    identity: null,
    isStagingMode: true,
    isProduction: false
  });

  // Verify accessMode
  assert.equal(sanitizedStaging.accessMode, 'staging');
  assert.equal(sanitizedStaging.stagingRestricted, true);
  assert.equal(sanitizedStaging.authenticated, false);
  assert.equal(sanitizedStaging.user, null);

  // Critical leak checks: properties MUST NOT exist on the response object
  assert.equal((sanitizedStaging as any).ownerEmail, undefined, 'ownerEmail must not be leaked');
  assert.equal((sanitizedStaging as any).stagingAllowlist, undefined, 'allowlist must not be leaked');
  assert.equal((sanitizedStaging as any).apiKey, undefined, 'apiKey must not be leaked');
  assert.equal((sanitizedStaging as any).token, undefined, 'token must not be leaked');
});

test('Access Mode Resolver: defaults to staging in production when FOX_AI_ACCESS_MODE is missing', () => {
  // Scenario: AI Studio automatically sets NODE_ENV=production but FOX_AI_ACCESS_MODE is undefined
  const res = resolveAccessMode({
    nodeEnv: 'production',
    rawAccessMode: undefined
  });

  assert.equal(res.mode, 'staging');
  assert.equal(res.isStagingRestricted, true);
  assert.equal(res.isGuestAllowed, false);
  assert.ok(res.reason.includes('defaulted to secure staging gate'));
});

test('Access Mode Resolver: fails closed to staging in production for empty, whitespace, or invalid modes', () => {
  // Empty or whitespace
  const emptyRes = resolveAccessMode({ nodeEnv: 'production', rawAccessMode: '' });
  assert.equal(emptyRes.mode, 'staging');
  assert.equal(emptyRes.isStagingRestricted, true);
  assert.equal(emptyRes.isGuestAllowed, false);

  // Attack/bypass attempts: 'development', 'guest', 'bypass', 'unknown'
  const devRes = resolveAccessMode({ nodeEnv: 'production', rawAccessMode: 'development' });
  assert.equal(devRes.mode, 'staging');
  assert.equal(devRes.isStagingRestricted, true);
  assert.equal(devRes.isGuestAllowed, false);

  const bypassRes = resolveAccessMode({ nodeEnv: 'production', rawAccessMode: 'bypass_security' });
  assert.equal(bypassRes.mode, 'staging');
  assert.equal(bypassRes.isStagingRestricted, true);
  assert.equal(bypassRes.isGuestAllowed, false);
});

test('Access Mode Resolver: denies public production guest mode without explicit dual authorization', () => {
  // rawAccessMode is public_production but explicit authorization flag is false/omitted
  const unauthPublic = resolveAccessMode({
    nodeEnv: 'production',
    rawAccessMode: 'public_production',
    explicitPublicProductionAuthorized: false
  });

  assert.equal(unauthPublic.mode, 'staging');
  assert.equal(unauthPublic.isStagingRestricted, true);
  assert.equal(unauthPublic.isGuestAllowed, false);

  // When explicit authorization is true, public production mode is granted
  const authPublic = resolveAccessMode({
    nodeEnv: 'production',
    rawAccessMode: 'public_production',
    explicitPublicProductionAuthorized: true
  });

  assert.equal(authPublic.mode, 'production_public');
  assert.equal(authPublic.isStagingRestricted, false);
  assert.equal(authPublic.isGuestAllowed, true);
});

test('Access Mode Resolver: preserves easy guest mode in local development', () => {
  const devRes = resolveAccessMode({ nodeEnv: 'development' });
  assert.equal(devRes.mode, 'development');
  assert.equal(devRes.isStagingRestricted, false);
  assert.equal(devRes.isGuestAllowed, true);

  // Honored staging override in local dev
  const stagingDevRes = resolveAccessMode({ nodeEnv: 'development', rawAccessMode: 'staging' });
  assert.equal(stagingDevRes.mode, 'staging');
  assert.equal(stagingDevRes.isStagingRestricted, true);
  assert.equal(stagingDevRes.isGuestAllowed, false);
});








