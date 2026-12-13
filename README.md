# Quorix AI – Your Smart Assistant

Full-stack AI chatbot: Next.js 15 (App Router) · TypeScript · Tailwind · MongoDB/Mongoose · Firebase Auth · Groq · Cloudflare Workers AI (FLUX) · Cloudflare Images.

## Setup
1. `npm install`
2. Fill `.env.local` (see `.env.example`).
3. Firebase console → Authentication → enable **Email/Password** and **Google**; create a service account for the Admin SDK.
4. MongoDB Atlas → create a cluster, allow your IP, paste the URI.
5. Cloudflare → create an API token with *Workers AI* and *Images: Edit*.
6. `npm run dev` → http://localhost:3000

## API routes
| Route | Method | Purpose |
|---|---|---|
| /api/user | GET | Verify token, upsert & return profile |
| /api/chat | POST | Send message (+attachments) → Groq reply, save, auto-title |
| /api/image | POST | Generate FLUX image → Cloudflare Images → Library → chat |
| /api/chats | GET | List chats (optional `?projectId=`) |
| /api/chats/[id] | GET / PATCH / DELETE | Open, rename/pin/move, delete chat |
| /api/projects | GET / POST | List / create projects |
| /api/projects/[id] | DELETE | Delete project (chats kept) |
| /api/library | GET | List user's saved images |
| /api/library/[id] | DELETE | Delete from Cloudflare + MongoDB |

## Known limitations / next steps
- Replies are not streamed (single JSON response).
- Image attachments and text-file contents are sent for the current prompt only; later turns see the text of the conversation, not the file.
- Deleting a Library image leaves a broken link inside the old chat message.
- Add rate limiting (e.g. Upstash) and usage monitoring before going public.
