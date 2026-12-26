# Book Advisor

A web application for browsing and managing audio book collections from Rutracker. Built with Next.js, Drizzle ORM, and SQLite.
<img width="480" alt="image" src="https://github.com/user-attachments/assets/3ccd0f08-b9b4-4faf-b6a4-479a190245b1" />
<img width="480"  alt="image" src="https://github.com/user-attachments/assets/2a99ee51-0b4c-405c-a348-f088515bce27" />
<img width="480" alt="image" src="https://github.com/user-attachments/assets/e63903d1-7354-4f46-956e-c47d2cbe704b" />

[Live Demo](https://advisor.bconf.com)
## Features

- **Browse Books**: Search and filter audio books by title, author, genre
- **Book Details**: View detailed information including author, performer, duration, audio codec
- **Personal Notes**: Save reading status, ratings, and notes for each book (requires authentication)
- **Recommendations**: Get personalized book recommendations based on your ratings (requires authentication)
- **Crawler**: Automatically crawl Rutracker forum for new audio book torrents

## Tech Stack

- **Frontend**: Next.js 14 (App Router), React, Tailwind CSS
- **Backend**: Next.js API Routes
- **Database**: SQLite with Drizzle ORM
- **Authentication**: JWT-based magic link authentication
- **Crawler**: Custom Rutracker parser

## Getting Started

### Prerequisites

- Node.js 18+
- SQLite (built-in)

### Installation

```bash
# Install dependencies
npm install

# Copy environment variables
cp .env.example .env

# Run database migrations
npm run migrate:run
```

### Development

```bash
# Start development server
npm run dev

# Run tests
npm test
```

### Production Build

```bash
# Build for production
npm run build

# Start production server
npm start
```

## Project Structure

```
bookAdvisor/
├── app/                    # Next.js app router pages
│   ├── api/               # API routes
│   ├── books/             # Books pages
│   └── recommendations/   # Recommendations page
├── components/            # React components
├── crawler/              # Rutracker crawler
│   ├── parsers.ts        # HTML parsing logic
│   ├── repository.ts     # Database operations
│   └── fetcher.ts       # HTTP fetching
├── db/                   # Database schemas and migrations
├── lib/                 # Utility functions (auth, etc.)
└── public/              # Static assets
```

## Environment Variables

| Variable | Description |
|----------|-------------|
| `AUTH_SECRET` | Secret key for JWT tokens |
| `NEXT_PUBLIC_APP_URL` | Application URL |
| `POST_SERVICE_URL` | SMTP server for emails |
| `POST_USER` | SMTP username |
| `POST_PASS` | SMTP password |
| `SMTP_FROM` | From email address |
| `CRAWLER_SOURCE` | Compose selects `atom` for daily imports. The standalone HTML crawler uses the same mirrors for forum pages and topic details. |

### Private SSH gateway

The daily job saves new entries from the [RuTracker Atom feed](https://feed.rutracker.cc/atom/f/2387.atom) at 00:00 UTC. For entries in the current feed without a description it then tries the same topic ID on `rutr.life`, `rutracker.org`, `rutracker.net`, `rutracker.cc`, `rutracker.nl` and `r.iss.one` in order. It stops at the first valid description. The canonical URL, title, author and annotations stay intact. If every host fails, the book remains available and the next run retries it while it is in the feed.

The `gateway` service runs the public `alpine:3.23` image. It installs `openssh-client-default` when missing. A fresh container needs access to Alpine's package repositories. The gateway forwards internal port 443 to the feed and 8443–8448 to the topic hosts in the order above. Each destination uses HTTPS on port 443. No gateway ports are published.

1. Place the dedicated SSH key in `gateway/id_ed25519` with mode 0600. Pin the verified host key in `gateway/known_hosts`.
2. Limit the `bookadvisor` account to key authentication from the application IP. Set `MaxSessions 0`, `AllowTcpForwarding local`, `AllowStreamLocalForwarding no` and `PermitOpen feed.rutracker.cc:443 rutr.life:443 rutracker.org:443 rutracker.net:443 rutracker.cc:443 rutracker.nl:443 r.iss.one:443`. Match these destinations in the key's `permitopen` restrictions.
3. In the server's `.env`, set `CRAWLER_GATEWAY_HOST` to the verified host. Run `docker compose up -d`.

Check `crawl_history` for the feed result and `crawls` for individual topic results. The daily email lists detail successes and failures separately. See [the illustrated overview](docs/crawler.html).

## Crawler Commands

```bash
# Crawl a forum
npm run crawl -- --forum 2387
```

## How recommendations work

Sign in and rate books on their detail pages. **My Books** shows your saved ratings and reading statuses. **Recommended** skips books you have already marked.

Ratings of 4 or 5 stars help identify favorite genres and narrators. All ratings influence how often the same author appears. Marking a book as dropped without a rating lowers that author's score. The ranking also considers narration ratings, downloads and recency. Readers with no ratings or dropped books see popular titles first.

## License

MIT
