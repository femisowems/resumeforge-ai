/**
 * localForge — deterministic, fully client-side resume analysis & polish.
 *
 * No AI, no network: the same resume + job description always produce the
 * same result. The engine measures keyword/skill coverage against the job
 * description, rebuilds the resume as clean Markdown (conservative formatting
 * only — it never rewords the user's sentences), surfaces a Skills section
 * built exclusively from skills the resume already mentions, and writes
 * data-driven insights.
 */

export interface LocalForgeResult {
  optimizedText: string;
  matchScore: number;
  insights: string;
  aiModel: string;
}

export const LOCAL_MODEL_NAME = 'Local analysis (no AI)';

/* ------------------------------------------------------------------ */
/* Skills lexicon                                                      */
/* ------------------------------------------------------------------ */

interface SkillDef {
  name: string;
  aliases: string[];
  /** Match case-sensitively (e.g. "Go", "R" — too noisy lowercase). */
  cs?: boolean;
}

const S = (name: string, aliases: string[] = [], cs = false): SkillDef => ({ name, aliases, cs });

const SKILL_DEFS: SkillDef[] = [
  // Languages
  S('JavaScript', ['JS']),
  S('TypeScript'),
  S('Python'),
  S('Java'),
  S('C++'),
  S('C#'),
  S('Go', ['Golang'], true),
  S('Rust'),
  S('Ruby'),
  S('PHP'),
  S('Swift'),
  S('Kotlin'),
  S('Scala'),
  S('R', [], true),
  S('SQL'),
  S('HTML5', ['HTML']),
  S('CSS3', ['CSS']),
  S('Objective-C'),
  S('Dart'),
  S('Perl'),
  S('Bash', ['Shell Scripting']),
  S('PowerShell'),
  S('Elixir'),
  S('MATLAB'),
  // Frontend
  S('React', ['React.js', 'ReactJS']),
  S('React Native'),
  S('Angular', ['AngularJS']),
  S('Vue.js', ['Vue', 'VueJS']),
  S('Next.js', ['NextJS', 'Next']),
  S('Nuxt.js', ['Nuxt']),
  S('Svelte'),
  S('Redux', ['Redux Toolkit']),
  S('Zustand'),
  S('Tailwind CSS', ['Tailwind']),
  S('Sass', ['SCSS']),
  S('Bootstrap'),
  S('Material UI', ['MUI']),
  S('jQuery'),
  S('Webpack'),
  S('Vite'),
  S('Storybook'),
  S('Three.js'),
  S('D3.js'),
  S('GraphQL'),
  S('Apollo'),
  S('Responsive Design'),
  S('Web Accessibility', ['Accessibility', 'WCAG', 'AODA', 'WAI-ARIA', 'ARIA']),
  S('SEO'),
  // Backend
  S('Node.js', ['NodeJS', 'Node']),
  S('Express', ['Express.js']),
  S('NestJS'),
  S('Django'),
  S('Flask'),
  S('FastAPI'),
  S('Spring Boot', ['Spring']),
  S('Ruby on Rails', ['Rails']),
  S('Laravel'),
  S('ASP.NET', ['.NET Core']),
  S('.NET'),
  S('REST APIs', ['REST API', 'RESTful APIs', 'RESTful']),
  S('Microservices'),
  S('Serverless'),
  S('WebSockets'),
  S('gRPC'),
  S('Kafka', ['Apache Kafka']),
  S('RabbitMQ'),
  S('Redis'),
  S('Elasticsearch'),
  // Data & databases
  S('PostgreSQL', ['Postgres']),
  S('MySQL'),
  S('MongoDB'),
  S('SQLite'),
  S('DynamoDB'),
  S('Cassandra'),
  S('Snowflake'),
  S('BigQuery'),
  S('Redshift'),
  S('Prisma'),
  S('TypeORM'),
  S('Firebase'),
  S('Supabase'),
  S('Data Modeling'),
  S('ETL'),
  S('Data Pipelines'),
  S('Pandas'),
  S('NumPy'),
  S('Apache Spark', ['Spark']),
  S('Hadoop'),
  S('Airflow', ['Apache Airflow']),
  // Cloud & DevOps
  S('AWS', ['Amazon Web Services']),
  S('Azure', ['Microsoft Azure']),
  S('Google Cloud', ['GCP', 'Google Cloud Platform']),
  S('Docker'),
  S('Kubernetes', ['K8s']),
  S('Terraform'),
  S('CI/CD', ['Continuous Integration', 'Continuous Deployment']),
  S('GitHub Actions'),
  S('Jenkins'),
  S('GitLab'),
  S('Linux'),
  S('Nginx'),
  S('Git'),
  S('GitHub'),
  S('Vercel'),
  S('Cloudflare'),
  S('AWS Lambda', ['Lambda']),
  S('Ansible'),
  S('Prometheus'),
  S('Grafana'),
  // AI / ML / data science
  S('Machine Learning', ['ML']),
  S('Deep Learning'),
  S('TensorFlow'),
  S('PyTorch'),
  S('scikit-learn'),
  S('NLP', ['Natural Language Processing']),
  S('Computer Vision'),
  S('Generative AI', ['GenAI']),
  S('LLMs', ['Large Language Models', 'LLM']),
  S('Prompt Engineering'),
  S('Data Analysis'),
  S('Data Visualization'),
  S('Statistics'),
  S('A/B Testing'),
  // Testing & QA
  S('Jest'),
  S('Cypress'),
  S('Playwright'),
  S('Testing Library', ['React Testing Library']),
  S('Selenium'),
  S('JUnit'),
  S('Pytest'),
  S('Unit Testing'),
  S('Integration Testing'),
  S('Test Automation'),
  S('TDD', ['Test-Driven Development']),
  // Mobile
  S('iOS'),
  S('Android'),
  S('SwiftUI'),
  S('Flutter'),
  S('Xcode'),
  // Practices, product & design
  S('Agile'),
  S('Scrum'),
  S('Kanban'),
  S('Jira'),
  S('Confluence'),
  S('Code Review'),
  S('Mentoring'),
  S('System Design'),
  S('Distributed Systems'),
  S('API Design'),
  S('Performance Optimization'),
  S('Debugging'),
  S('Technical Documentation', ['Documentation']),
  S('Stakeholder Management'),
  S('Product Management'),
  S('Figma'),
  S('UX Design'),
  S('UI Design'),
  // Security
  S('Cybersecurity', ['Information Security', 'Security']),
  S('OAuth'),
  S('JWT'),
  S('Authentication'),
  S('Encryption'),
  S('OWASP'),
];

/* ------------------------------------------------------------------ */
/* Text matching helpers                                               */
/* ------------------------------------------------------------------ */

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Count occurrences of a term in text, case-insensitively (unless cs),
 * with non-alphanumeric boundaries on both sides so "React" doesn't
 * match inside "Reaction" and "Go" doesn't match "going".
 */
function countOccurrences(text: string, term: string, cs = false): number {
  const raw = cs ? term : term.toLowerCase();
  const pattern = escapeRegExp(raw).replace(/\s+/g, '\\s+');
  const boundary = cs ? '[^A-Za-z0-9]' : '[^a-z0-9]';
  const re = new RegExp(`(^|${boundary})${pattern}(?=${boundary}|$)`, cs ? 'g' : 'gi');
  const haystack = cs ? text : text.toLowerCase();
  const matches = haystack.match(re);
  return matches ? matches.length : 0;
}

function skillCountIn(text: string, skill: SkillDef): number {
  let total = countOccurrences(text, skill.name, skill.cs);
  for (const alias of skill.aliases) {
    total += countOccurrences(text, alias, skill.cs);
  }
  return total;
}

/* ------------------------------------------------------------------ */
/* Generic keyword extraction from the job description                 */
/* ------------------------------------------------------------------ */

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'you', 'your', 'yours', 'our', 'ours', 'are', 'will', 'who',
  'can', 'all', 'any', 'this', 'that', 'these', 'those', 'from', 'into', 'onto', 'about',
  'across', 'within', 'including', 'include', 'includes', 'using', 'used', 'use', 'uses',
  'work', 'working', 'works', 'team', 'teams', 'role', 'job', 'jobs', 'company', 'business',
  'experience', 'experienced', 'years', 'year', 'strong', 'skills', 'skill', 'ability',
  'knowledge', 'understanding', 'environment', 'required', 'requirements', 'requirement',
  'qualifications', 'qualification', 'responsibilities', 'responsibility', 'preferred',
  'plus', 'etc', 'such', 'other', 'others', 'more', 'most', 'well', 'also', 'than', 'then',
  'when', 'where', 'what', 'which', 'while', 'should', 'would', 'could', 'their', 'they',
  'them', 'have', 'has', 'had', 'been', 'being', 'were', 'was', 'not', 'but', 'per', 'via',
  'ensure', 'ensuring', 'help', 'helps', 'support', 'supports', 'across', 'global',
  'opportunity', 'looking', 'seeking', 'join', 'build', 'building', 'built', 'develop',
  'developing', 'design', 'designing', 'deliver', 'delivering', 'drive', 'driving',
  'collaborate', 'collaborating', 'partner', 'across', 'every', 'each', 'both', 'new',
  'high', 'best', 'great', 'good', 'excellent', 'proven', 'track', 'record', 'passion',
  'passionate', 'excited', 'equal', 'employment', 'applicants', 'candidates', 'candidate',
  'position', 'positions', 'description', 'basic', 'minimum', 'related', 'field', 'degree',
  'bachelor', 'masters', 'master', 'computer', 'science', 'equivalent', 'range', 'salary',
  'location', 'remote', 'hybrid', 'office', 'time', 'full', 'part', 'day', 'days', 'week',
  'benefits', 'offer', 'offers', 'offering', 'apply', 'application', 'please', 'note',
  'based', 'world', 'around', 'make', 'making', 'take', 'taking', 'want', 'wants', 'need',
  'needs', 'like', 'get', 'getting', 'way', 'ways', 'things', 'thing', 'people', 'person',
  'customers', 'customer', 'users', 'user', 'products', 'product', 'services', 'service',
  'solutions', 'solution', 'platform', 'platforms', 'systems', 'system', 'software',
  'engineer', 'engineers', 'engineering', 'developer', 'developers', 'manager', 'managers',
  'senior', 'junior', 'lead', 'leader', 'staff', 'principal', 'level', 'levels', 'growth',
  'grow', 'growing', 'scale', 'scaling', 'impact', 'mission', 'values', 'culture', 'learn',
  'learning', 'opportunities', 'challenge', 'challenges', 'problem', 'problems', 'solving',
  'communication', 'written', 'verbal', 'interpersonal', 'organizational', 'detail',
  'oriented', 'self', 'starter', 'motivated', 'fast', 'paced', 'dynamic', 'complex',
  'technical', 'technology', 'technologies', 'tools', 'tool', 'processes', 'process',
  'practices', 'practice', 'standards', 'quality', 'performance', 'reliable', 'reliability',
  'maintain', 'maintaining', 'maintainable', 'improve', 'improving', 'improvements',
  'participate', 'participating', 'reviews', 'review', 'discussions', 'discussion',
  'monitor', 'monitoring', 'resolve', 'resolving', 'issues', 'issue', 'operational',
  'operations', 'production', 'lifecycle', 'codebase', 'code', 'coding', 'programming',
  'language', 'languages', 'frameworks', 'framework', 'libraries', 'library', 'principles',
  'principle', 'patterns', 'pattern', 'architecture', 'architectures', 'infrastructure',
]);

interface KeywordWeight {
  term: string;
  weight: number;
}

function extractGenericKeywords(jd: string, jdSkills: SkillDef[]): KeywordWeight[] {
  // Tokens that belong to a matched skill name/alias shouldn't double-count.
  const skillTokens = new Set<string>();
  for (const s of jdSkills) {
    for (const form of [s.name, ...s.aliases]) {
      for (const tok of form.toLowerCase().split(/[^a-z0-9]+/)) {
        if (tok) skillTokens.add(tok);
      }
    }
  }

  const freq = new Map<string, number>();
  const tokens = jd.toLowerCase().match(/[a-z][a-z0-9+#.-]{3,}/g) || [];
  for (const tok of tokens) {
    const clean = tok.replace(/[.-]+$/, '');
    if (clean.length < 4) continue;
    if (STOPWORDS.has(clean)) continue;
    if (skillTokens.has(clean)) continue;
    if (/^\d+$/.test(clean)) continue;
    freq.set(clean, (freq.get(clean) || 0) + 1);
  }

  const sorted = [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  let picked = sorted.filter(([, n]) => n >= 2).slice(0, 20);
  if (picked.length === 0) picked = sorted.slice(0, 5);
  return picked.map(([term, n]) => ({ term, weight: Math.min(n, 3) }));
}

/* ------------------------------------------------------------------ */
/* Section parsing                                                     */
/* ------------------------------------------------------------------ */

const SECTION_ALIASES: Record<string, string> = {
  summary: 'Summary',
  'professional summary': 'Summary',
  'career summary': 'Summary',
  'executive summary': 'Summary',
  objective: 'Summary',
  'career objective': 'Summary',
  profile: 'Summary',
  'professional profile': 'Summary',
  about: 'Summary',
  'about me': 'Summary',
  experience: 'Experience',
  'work experience': 'Experience',
  'professional experience': 'Experience',
  'work history': 'Experience',
  'employment history': 'Experience',
  employment: 'Experience',
  'career history': 'Experience',
  education: 'Education',
  'academic background': 'Education',
  'education and training': 'Education',
  skills: 'Skills',
  'technical skills': 'Skills',
  'core competencies': 'Skills',
  'technical competencies': 'Skills',
  technologies: 'Skills',
  'tech stack': 'Skills',
  'skills and technologies': 'Skills',
  'technical proficiencies': 'Skills',
  'areas of expertise': 'Skills',
  projects: 'Projects',
  'personal projects': 'Projects',
  'selected projects': 'Projects',
  'side projects': 'Projects',
  certifications: 'Certifications',
  certificates: 'Certifications',
  'certifications and licenses': 'Certifications',
  licenses: 'Certifications',
  awards: 'Awards',
  honors: 'Awards',
  'awards and honors': 'Awards',
  achievements: 'Awards',
  languages: 'Languages',
  publications: 'Publications',
  'volunteer experience': 'Volunteer Experience',
  volunteering: 'Volunteer Experience',
  interests: 'Interests',
  references: 'References',
};

interface Section {
  title: string | null; // null = header block before the first heading
  lines: string[];
}

function headingTitle(rawLine: string): string | null {
  const stripped = rawLine.replace(/^#{1,6}\s*/, '').replace(/:\s*$/, '').trim();
  if (!stripped || stripped.length > 60) return null;
  const canonical = SECTION_ALIASES[stripped.toLowerCase()];
  if (canonical) return canonical;
  // Shouty short lines ("PROJECTS", "WORK HISTORY") we didn't alias.
  if (/^[A-Z][A-Z &/'-]{2,40}$/.test(stripped) && stripped.split(/\s+/).length <= 5) {
    return stripped
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return null;
}

function parseSections(text: string): Section[] {
  const sections: Section[] = [{ title: null, lines: [] }];
  for (const raw of text.split(/\r?\n/)) {
    const title = headingTitle(raw);
    if (title) {
      sections.push({ title, lines: [] });
    } else {
      sections[sections.length - 1].lines.push(raw);
    }
  }
  return sections;
}

/* ------------------------------------------------------------------ */
/* Markdown rebuild (conservative: formatting only, never rewording)   */
/* ------------------------------------------------------------------ */

const TITLE_WORDS = new Set([
  'developer', 'engineer', 'manager', 'designer', 'analyst', 'consultant',
  'specialist', 'administrator', 'technician', 'architect', 'scientist',
  'resume', 'cv', 'curriculum', 'vitae',
]);

function looksLikeName(line: string): boolean {
  const t = line.trim();
  if (!t || t.length > 40) return false;
  if (/[@|]/.test(t) || /https?:|www\.|linkedin|github/i.test(t)) return false;
  if (/\d/.test(t)) return false;
  if (!/^[A-Za-z][A-Za-z .'-]*$/.test(t)) return false;
  const words = t.split(/\s+/);
  if (words.length < 2 || words.length > 5) return false;
  return !words.some((w) => TITLE_WORDS.has(w.toLowerCase().replace(/[^a-z]/g, '')));
}

function normalizeBodyLine(raw: string): string | null {
  const t = raw.replace(/\s+$/, '');
  if (!t.trim()) return null;
  const trimmed = t.trim();
  if (/^[•·▪◦*\-–—]$/.test(trimmed)) return null; // lone bullet marker
  const bullet = trimmed.match(/^[•·▪◦*\-–—]\s+(.*)$/);
  if (bullet) return `- ${bullet[1].trim()}`;
  const numbered = trimmed.match(/^\d{1,2}[.)]\s+(.*)$/);
  if (numbered) return `- ${numbered[1].trim()}`;
  return trimmed;
}

/**
 * Insert a blank line before any plain (non-bullet) line that directly
 * follows a bullet line. Without the separator, Markdown treats the plain
 * line as a lazy continuation of the last bullet item and renders it glued
 * onto the bullet's line — e.g. a job title following the previous role's
 * bullets. With it, the plain line becomes its own paragraph, matching how
 * the first heading line of a section is rendered.
 */
function separatePlainLinesAfterBullets(lines: string[]): string[] {
  const out: string[] = [];
  for (const line of lines) {
    const prev = out[out.length - 1];
    if (prev !== undefined && prev.startsWith('- ') && !line.startsWith('- ')) {
      out.push('');
    }
    out.push(line);
  }
  return out;
}

function splitSkillItems(lines: string[]): string[] {
  const items: string[] = [];
  for (const raw of lines) {
    const cleaned = raw.replace(/^[•·▪◦*\-–—]\s*/, '').trim();
    if (!cleaned) continue;
    for (const part of cleaned.split(/[,|;•]/)) {
      const item = part.trim();
      if (item) items.push(item);
    }
  }
  return items;
}

/* ------------------------------------------------------------------ */
/* Insights                                                            */
/* ------------------------------------------------------------------ */

const WEAK_OPENERS = [
  'responsible for', 'worked on', 'helped with', 'helped', 'assisted with',
  'assisted', 'tasked with', 'duties included', 'in charge of', 'worked as',
  'was responsible', 'handled',
];

function listPhrase(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function buildInsights(args: {
  score: number;
  matchedSkills: string[];
  missingSkills: string[];
  jdSignalCount: number;
  resumeText: string;
  bullets: string[];
  sectionTitles: string[];
}): string {
  const { score, matchedSkills, missingSkills, jdSignalCount, resumeText, bullets, sectionTitles } = args;
  const sentences: string[] = [];

  if (jdSignalCount === 0) {
    sentences.push('The job description did not contain enough recognisable skill or keyword signals to score coverage against.');
  } else {
    sentences.push(`Your resume covers ${score}% of the weighted skills and keywords named in the job description.`);
    if (matchedSkills.length > 0) {
      sentences.push(`Strong matches include ${listPhrase(matchedSkills.slice(0, 4))}.`);
    }
    if (missingSkills.length > 0) {
      sentences.push(
        `The job description asks for ${listPhrase(missingSkills.slice(0, 5))}, which don't appear in your resume — only add them if you genuinely have that experience.`,
      );
    } else if (matchedSkills.length > 0) {
      sentences.push('Every skill named in the job description already appears somewhere in your resume.');
    }
  }

  const flags: string[] = [];
  if (!/[\w.+-]+@[\w-]+\.[\w.]+/.test(resumeText)) flags.push('No email address was found — add one to the header so recruiters can reach you.');
  if (!/linkedin\.com/i.test(resumeText)) flags.push('No LinkedIn URL was found in the header.');
  if (!/(\+?\d[\d\s().-]{7,}\d)/.test(resumeText)) flags.push('No phone number was found in the header.');

  if (bullets.length >= 4) {
    const quantified = bullets.filter((b) => /\d/.test(b)).length;
    const share = Math.round((quantified / bullets.length) * 100);
    if (share < 50) {
      flags.push(`Only ${share}% of your bullet points include a number or metric — quantified results are easier for recruiters and ATS reviewers to scan.`);
    }
  }
  const weak = bullets.filter((b) => {
    const lower = b.toLowerCase();
    return WEAK_OPENERS.some((w) => lower.startsWith(w));
  });
  if (weak.length > 0) {
    flags.push(`${weak.length} bullet point${weak.length === 1 ? '' : 's'} start${weak.length === 1 ? 's' : ''} with weak phrases like "responsible for" — leading with a strong action verb reads better.`);
  }

  if (!sectionTitles.includes('Experience')) flags.push('No Experience section heading was detected, which ATS parsers rely on.');
  if (!sectionTitles.includes('Education')) flags.push('No Education section heading was detected.');

  const words = resumeText.split(/\s+/).filter(Boolean).length;
  if (words < 300) flags.push(`At roughly ${words} words the resume is brief — expanding your experience bullets would give ATS systems more to match against.`);
  if (words > 1300) flags.push(`At roughly ${words} words the resume likely runs past two pages — trimming older or less relevant roles usually helps.`);

  sentences.push(...flags.slice(0, 3));
  return sentences.join(' ');
}

/* ------------------------------------------------------------------ */
/* Main entry point                                                    */
/* ------------------------------------------------------------------ */

export function forgeLocally(resumeText: string, jobDescription: string): LocalForgeResult {
  const resume = resumeText || '';
  const jd = jobDescription || '';

  /* ---- JD analysis ---- */
  const jdSkills: { def: SkillDef; count: number; weight: number }[] = [];
  for (const def of SKILL_DEFS) {
    const count = skillCountIn(jd, def);
    if (count > 0) jdSkills.push({ def, count, weight: 2 + Math.min(count, 3) });
  }
  const keywords = extractGenericKeywords(jd, jdSkills.map((s) => s.def));

  /* ---- Coverage ---- */
  let totalWeight = 0;
  let coveredWeight = 0;
  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];
  for (const { def, weight } of jdSkills) {
    totalWeight += weight;
    if (skillCountIn(resume, def) > 0) {
      coveredWeight += weight;
      matchedSkills.push(def.name);
    } else {
      missingSkills.push(def.name);
    }
  }
  for (const kw of keywords) {
    totalWeight += kw.weight;
    if (countOccurrences(resume, kw.term) > 0) {
      coveredWeight += kw.weight;
    }
  }
  const matchScore = totalWeight === 0 ? 0 : Math.round((100 * coveredWeight) / totalWeight);

  /* ---- Skills present anywhere in the resume (JD-relevant first) ---- */
  const jdSkillNames = new Set(jdSkills.map((s) => s.def.name));
  const present: { name: string; firstIndex: number; jd: boolean }[] = [];
  const lowerResume = resume.toLowerCase();
  for (const def of SKILL_DEFS) {
    if (skillCountIn(resume, def) === 0) continue;
    let idx = lowerResume.indexOf(def.name.toLowerCase());
    if (idx < 0) {
      for (const alias of def.aliases) {
        idx = lowerResume.indexOf(alias.toLowerCase());
        if (idx >= 0) break;
      }
    }
    present.push({ name: def.name, firstIndex: idx < 0 ? Number.MAX_SAFE_INTEGER : idx, jd: jdSkillNames.has(def.name) });
  }
  present.sort((a, b) => Number(b.jd) - Number(a.jd) || a.firstIndex - b.firstIndex);
  const resumeSkills = present.map((p) => p.name);

  /* ---- Parse & rebuild ---- */
  const sections = parseSections(resume);
  const header = sections[0];
  const bodySections = sections.slice(1);

  const headerLines = header.lines.map((l) => l.trim()).filter(Boolean);
  let name = '';
  const contactLines: string[] = [];
  for (const line of headerLines) {
    if (!name && looksLikeName(line)) {
      name = line.replace(/^#{1,6}\s*/, '').trim();
    } else {
      contactLines.push(line.replace(/^#{1,6}\s*/, '').trim());
    }
  }
  if (!name) {
    name = (headerLines[0] || 'Your Name').replace(/^#{1,6}\s*/, '').trim();
    const idx = contactLines.indexOf(name);
    if (idx >= 0) contactLines.splice(idx, 1);
  }

  const out: string[] = [`# ${name}`, ...contactLines];

  const emitSection = (title: string, lines: string[]) => {
    out.push('', `## ${title}`, ...lines);
  };

  let skillsEmitted = false;
  const sectionTitles: string[] = [];
  const allBullets: string[] = [];

  for (const section of bodySections) {
    if (!section.title) continue;
    sectionTitles.push(section.title);

    if (section.title === 'Skills') {
      skillsEmitted = true;
      const existing = splitSkillItems(section.lines);
      const existingLower = new Set(existing.map((i) => i.toLowerCase()));
      const defByName = new Map(SKILL_DEFS.map((d) => [d.name, d]));
      const additions = resumeSkills.filter((s) => {
        const def = defByName.get(s);
        const forms = def ? [def.name, ...def.aliases] : [s];
        return !forms.some((f) => existingLower.has(f.toLowerCase()));
      });
      const merged = [...existing, ...additions];
      const categorized = section.lines.some((l) => /^[A-Za-z][A-Za-z &]{1,30}:/.test(l.trim()));
      if (merged.length === 0) {
        emitSection('Skills', []);
      } else if (categorized && additions.length > 0) {
        const kept = section.lines.map(normalizeBodyLine).filter((l): l is string => !!l);
        emitSection('Skills', separatePlainLinesAfterBullets([...kept, additions.join(', ')]));
      } else {
        emitSection('Skills', [merged.join(', ')]);
      }
      continue;
    }

    const lines = section.lines.map(normalizeBodyLine).filter((l): l is string => !!l);
    for (const l of lines) if (l.startsWith('- ')) allBullets.push(l.slice(2));
    emitSection(section.title, separatePlainLinesAfterBullets(lines));
  }

  if (!skillsEmitted && resumeSkills.length > 0) {
    const skillsSection = ['', '## Skills', resumeSkills.join(', ')];
    // Insert after the header block (and after Summary if it was first).
    const summaryIdx = out.indexOf('## Summary');
    if (summaryIdx >= 0) {
      // Find the end of the summary block: next '## ' or end of array.
      let end = out.length;
      for (let i = summaryIdx + 1; i < out.length; i++) {
        if (out[i].startsWith('## ')) { end = i; break; }
      }
      out.splice(end, 0, ...skillsSection);
    } else {
      // Insert just before the first existing section (which is preceded by
      // a blank separator line in `out`), or append when there are none.
      const firstHeading = out.findIndex((l, i) => i > 0 && l.startsWith('## '));
      if (firstHeading >= 0) {
        out.splice(firstHeading - 1, 0, ...skillsSection);
      } else {
        out.push(...skillsSection);
      }
    }
  }

  const optimizedText = out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim() + '\n';

  const insights = buildInsights({
    score: matchScore,
    matchedSkills,
    missingSkills,
    jdSignalCount: jdSkills.length + keywords.length,
    resumeText: resume,
    bullets: allBullets,
    sectionTitles,
  });

  return { optimizedText, matchScore, insights, aiModel: LOCAL_MODEL_NAME };
}
