import { NextRequest } from 'next/server';
import { book, closeDatabase, getAppDbAsync, initDatabase, user, userAnnotation } from '@/db/index';
import { createSessionToken } from '@/lib/auth';
import { GET } from '../recommendations/route';

describe('GET /api/recommendations', () => {
  beforeEach(async () => {
    await initDatabase('test');
  });

  afterEach(() => {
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

  it('combines preference tags before limiting results and keeps the original tag list', async () => {
    const db = await getAppDbAsync();
    const createdAt = '2026-03-01T00:00:00Z';
    const reader = { id: 'reader', email: 'reader@example.com', createdAt };
    const common = { authorName: 'Атаманов Михаил', performer: 'Влад Римский', genre: 'LitRPG' };
    await db.insert(user).values(reader);
    await db.insert(book).values([
      { ...common, id: 'rated', url: '/rated', title: 'Rated', genre: 'LitRPG, Фэнтези, Детектив' },
      { ...common, id: 'a', url: '/a', title: 'First', genre: 'Роман / ФЭНТЕЗИ' },
      { ...common, id: 'b', url: '/b', title: 'Second' },
      { ...common, id: 'c', url: '/c', title: 'Third' },
      { ...common, id: 'd', url: '/d', title: 'Other author', authorName: 'Другой автор' },
      { ...common, id: 'e', url: '/e', title: 'Other performer', performer: 'Другой чтец' },
      { ...common, id: 'f', url: '/f', title: 'Different genre', genre: 'Боевое фэнтези' },
    ]);
    await db.insert(userAnnotation).values({
      id: 'rating', userId: reader.id, bookId: 'rated', rating: 5, createdAt,
    });

    const token = createSessionToken(reader.id, reader.email);
    const params = new URLSearchParams({ author: 'атаманов михаил', performer: 'влад римский' });
    params.append('genre', 'litrpg');
    params.append('genre', 'фэнтези');
    const request = new NextRequest(`http://localhost:3000/api/recommendations?${params}`, {
      headers: { cookie: `auth_token=${token}` },
    });
    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.preferences.likedGenres).toEqual(['litrpg', 'фэнтези', 'детектив']);
    expect(data.recommendations.map((item: { id: string }) => item.id).sort()).toEqual(['a', 'b', 'c']);
  });
});
