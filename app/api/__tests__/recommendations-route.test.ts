import { NextRequest } from 'next/server';
import { book, closeDatabase, getAppDbAsync, initDatabase, user, userAnnotation } from '@/db/index';
import { createSessionToken } from '@/lib/auth';
import { GET } from '../recommendations/route';

describe('GET /api/recommendations', () => {
  beforeAll(async () => {
    await initDatabase('test');
  });

  afterAll(() => {
    closeDatabase();
  });

  it('should return 401 when not authenticated', async () => {
    const request = new NextRequest('http://localhost:3000/api/recommendations');
    const response = await GET(request);

    expect(response.status).toBe(401);
    const data = await response.json();
    expect(data.error).toBe('Authentication required');
  });

  it('uses the signed-in reader’s ratings to recommend unseen books', async () => {
    const db = await getAppDbAsync();
    const createdAt = '2026-03-01T00:00:00Z';
    const reader = { id: 'reader', email: 'reader@example.com', createdAt };
    await db.insert(user).values(reader);
    await db.insert(book).values([
      { id: 'rated', url: '/rated', title: 'Dune', genre: 'Sci-Fi' },
      { id: 'new', url: '/new', title: 'Dune Messiah', genre: 'Sci-Fi' },
    ]);
    await db.insert(userAnnotation).values({
      id: 'rating', userId: reader.id, bookId: 'rated', rating: 5, createdAt,
    });

    const token = createSessionToken(reader.id, reader.email);
    const request = new NextRequest('http://localhost:3000/api/recommendations', {
      headers: { cookie: `auth_token=${token}` },
    });
    const response = await GET(request);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      reason: 'hybrid-scoring',
      preferences: { likedGenres: ['sci-fi'] },
      recommendations: [{ id: 'new' }],
    });
  });
});
