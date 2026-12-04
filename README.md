# ResumeForge AI 🚀

**Land more interviews by letting AI tailor your resume to every job — in seconds.**

![ResumeForge AI Preview](apps/web/public/preview.png)

ResumeForge AI is a premium, AI-powered resume optimization platform designed for modern tech professionals. It analyzes your existing resume alongside any job description to produce a high-converting, job-tailored resume optimized for both ATS screening and human recruiters.

---

## ✨ Key Features

- 🎨 **Visual WYSIWYG Editor**: A rich TipTap-based editor that lets you format your resume visually with bolding, lists, and highlighting.
- 🎭 **Premium Templates**: Instantly switch between **Classic, Modern, Minimalist, and Executive** styles with high-fidelity, professional previews.
- 👀 **Live Preview**: Real-time "Page-on-Desk" preview synchronized with your edits.
- 🎯 **AI-Driven Optimization**: Powered by OpenAI, Anthropic, DeepSeek, and Google Gemini to seamlessly inject perfect keywords and bridge skill gaps.
- 🔒 **Local Analysis Mode**: A no-AI engine that runs entirely in your browser — no API key, no upload, nothing leaves your device (see below).
- ⚡ **Sub-Minute Forging**: Generate a perfectly tailored draft from any PDF/DOCX in under 30 seconds.
- 💎 **Smart Badges**: Automatic coloring of key skills and technologies for maximum impact.
- 📥 **Enterprise Export**: High-fidelity PDF and DOCX downloads ready for submission.

### 🔒 Local Analysis Mode (No AI)

Pick **Local Analysis** in the engine selector and ResumeForge skips the AI entirely. A deterministic engine in the browser measures how well your resume covers the skills and keywords named in the job description, produces a match score, rebuilds your resume as clean, consistently formatted Markdown, and surfaces a Skills section built only from skills your resume already mentions. It is ATS analysis and polish, not an AI rewrite — it never rewords your sentences or invents experience, and the same inputs always produce the same score. Your resume is never uploaded.

### 🖼️ Template Previews

| Classic | Modern | Minimalist | Executive |
| :---: | :---: | :---: | :---: |
| ![Classic](apps/web/public/templates/classic.png) | ![Modern](apps/web/public/templates/modern.png) | ![Minimalist](apps/web/public/templates/minimalist.png) | ![Executive](apps/web/public/templates/executive.png) |

---

---

## 🗺️ How It Works

1. **Upload Content** — Drop in your current resume or paste your professional history via the global upload zone.
2. **Target Your Role** — Paste the job description you're aiming for.
3. **AI Forging** — Let your chosen AI (GPT-4o, Claude 3.5, DeepSeek V3, or Gemini) meticulously tailor the content and optimize for ATS compatibility.
4. **Visual Polish** — Use the premium gallery to select your ideal template and refine with the visual editor.
5. **Download** — Export your high-priority PDF and start applying!

---

## 🚀 Technical Stack

### Frontend
- **Framework**: [Next.js 15](https://nextjs.org) (App Router)
- **Styling**: [Tailwind CSS 4](https://tailwindcss.com) (Modern utility-first CSS)
- **Editor**: [TipTap](https://tiptap.dev) (Headless WYSIWYG)
- **State**: [Zustand](https://zustand-demo.pmnd.rs) (with persistence)
- **Icons**: [Lucide React](https://lucide.dev)

### Backend
- **Framework**: [NestJS](https://nestjs.com)
- **AI Engine**: Vercel AI SDK (OpenAI, Anthropic Claude, DeepSeek, Google Gemini)
- **Architecture**: Multi-provider resilience loop with manual UI overrides.
- **Queue**: BullMQ (with Redis)
- **Database**: PostgreSQL (Prisma)
- **Exports**: html2pdf.js & docx.js

---

## 🏗️ Project Structure

```
resumeforge-ai/
├── apps/
│   ├── web/        # Next.js 16 App — Visual Editor & UI
│   └── api/        # NestJS API — AI Logic & PDF Generation
├── packages/
│   └── types/      # Shared TypeScript types
└── package.json    # Monorepo configuration
```

---

## 💡 Get Started

### Prerequisites
- [Node.js 18+](https://nodejs.org)
- [PostgreSQL](https://www.postgresql.org)
- [Redis](https://redis.io)

### Local Setup
1. **Install dependencies**: `npm install`
2. **Configure environment**: Set up `.env` files in both `apps/web` and `apps/api`. Add `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `DEEPSEEK_API_KEY`, and `GEMINI_API_KEY` to `apps/api/.env`.
3. **Run development**: `npm run dev`

> **Bring your own key (optional):** visitors can enter their own provider API key on the
> upload page (pick a specific AI engine first). The key is stored only in their browser,
> sent only with their request, and held in the processing queue just until the job
> finishes, after which the queue entry is removed. When a visitor supplies a key, that
> request runs on that provider with their key only — the server keys above are used
> only for visitors who don't supply one.

Access the portal at **http://localhost:3000**.

---

## 🤝 Contributing

Contributions are welcome! Please open an issue or submit a pull request.

---

## 📄 License

MIT License. See [LICENSE](file:///Users/femisowemimo/Documents/GitHub/resumeforge-ai/LICENSE) for details.
