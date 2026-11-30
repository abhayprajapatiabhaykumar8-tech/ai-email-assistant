# AI Email Generator & Classifier

A full-stack web app that **generates professional emails** (leave request, complaint, job application, etc.) and **classifies incoming emails** (Spam, Important, Promotional, Complaint...) with priority, summary and suggested action, using the OpenAI API.

## Tech Stack
- Backend: Node.js, Express
- AI: OpenAI Chat Completions API (JSON mode)
- Frontend: HTML, CSS, vanilla JavaScript

## Features
- Email generator with type + tone + custom details
- Email classifier returning category, priority, confidence, summary, action
- Demo mode (works without API key for UI testing)
- Basic rate limiting, input validation, friendly error handling
- API key stored securely in `.env` (never exposed to browser)

## Run locally
```bash
npm install
cp .env.example .env     # Windows: copy .env.example .env
# put your OpenAI key in .env
npm start
```
Open http://localhost:3000

## API
| Method | Endpoint | Body |
|---|---|---|
| POST | /api/generate | type, tone, details, senderName, recipientName |
| POST | /api/classify | email |
| GET | /api/health | - |

## Future improvements
Gmail API integration, user login, email history in MongoDB, multi-language emails, Docker deployment.
