import { NextRequest, NextResponse } from 'next/server';
import { getAppDbAsync } from '@/db/index';
import { userAnnotation } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { verifySessionToken } from '@/lib/auth';
import { v4 as uuidv4 } from 'uuid';
import { DEFAULT_READ_STATUS, isReadStatus } from '@/lib/read-status';

function parseRating(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 5) {
    throw new Error(`${field} must be an integer between 0 and 5`);
  }

  return value;
}

async function parseAnnotationBody(req: NextRequest) {
  const body = await req.json();
  const annotation = body.annotation === undefined || typeof body.annotation === 'string' ? body.annotation : null;
  const rating = body.rating === undefined ? undefined : parseRating(body.rating, 'rating');
  const performanceRating = body.performanceRating === undefined
    ? undefined
    : parseRating(body.performanceRating, 'performanceRating');
  const readStatus = body.readStatus ?? DEFAULT_READ_STATUS;

  if (!isReadStatus(readStatus)) {
    throw new Error('readStatus is invalid');
  }

  return {
    annotation,
    rating,
    performanceRating,
    readStatus,
  };
}

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const token = req.cookies.get('auth_token')?.value;
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const payload = verifySessionToken(token);
    const db = await getAppDbAsync();

    const annotation = await db.select().from(userAnnotation)
      .where(and(eq(userAnnotation.userId, payload.userId), eq(userAnnotation.bookId, params.id)))
      .get();

    return NextResponse.json({ annotation: annotation || null });
  } catch (error) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const token = req.cookies.get('auth_token')?.value;
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const payload = verifySessionToken(token);
    const fields = await parseAnnotationBody(req);
    const db = await getAppDbAsync();

    await db.insert(userAnnotation).values({
      id: uuidv4(),
      userId: payload.userId,
      bookId: params.id,
      ...fields,
      createdAt: new Date().toISOString(),
    }).onConflictDoUpdate({
      target: [userAnnotation.userId, userAnnotation.bookId],
      set: fields,
    }).run();

    return NextResponse.json({ message: 'Annotation saved' });
  } catch (error: any) {
    if (error instanceof Error && /must be|invalid/.test(error.message)) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error('Annotation error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
