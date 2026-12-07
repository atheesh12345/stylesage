import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, useTestDb } from './setup.js';

useTestDb();

const alice = { name: 'Alice', email: 'Alice@Example.com', password: 'correct-horse', bodyType: 'female' };

function cookieFrom(res: request.Response): string {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  expect(raw?.[0]).toMatch(/ss_session=.+; .*HttpOnly/i);
  expect(raw?.[0]).toMatch(/SameSite=Lax/i);
  return raw![0]!.split(';')[0]!;
}

describe('auth', () => {
  it('signs up, sets an httpOnly cookie and returns the public profile', async () => {
    const res = await request(app).post('/api/auth/signup').send(alice).expect(201);
    expect(res.body.user).toMatchObject({ email: 'alice@example.com', bodyType: 'female', freshnessDays: 7 });
    expect(res.body.user.passwordHash).toBeUndefined();
    const me = await request(app).get('/api/auth/me').set('Cookie', cookieFrom(res)).expect(200);
    expect(me.body.user.name).toBe('Alice');
  });

  it('rejects invalid signup input with field errors', async () => {
    const res = await request(app).post('/api/auth/signup').send({ ...alice, email: 'nope', password: '123' }).expect(400);
    expect(Object.keys(res.body.details)).toEqual(expect.arrayContaining(['email', 'password']));
  });

  it('rejects a duplicate email', async () => {
    await request(app).post('/api/auth/signup').send(alice).expect(201);
    await request(app).post('/api/auth/signup').send(alice).expect(409);
  });

  it('logs in with the right password only', async () => {
    await request(app).post('/api/auth/signup').send(alice).expect(201);
    await request(app).post('/api/auth/login').send({ email: alice.email, password: 'wrong-password' }).expect(401);
    await request(app).post('/api/auth/login').send({ email: 'ghost@example.com', password: 'whatever1' }).expect(401);
    const ok = await request(app).post('/api/auth/login').send({ email: alice.email, password: alice.password }).expect(200);
    cookieFrom(ok);
  });

  it('protects /me and updates the profile', async () => {
    await request(app).get('/api/auth/me').expect(401);
    await request(app).get('/api/auth/me').set('Cookie', 'ss_session=forged.token.value').expect(401);
    const res = await request(app).post('/api/auth/signup').send(alice).expect(201);
    const cookie = cookieFrom(res);
    const upd = await request(app)
      .patch('/api/auth/me')
      .set('Cookie', cookie)
      .send({ bodyType: 'male', freshnessDays: 10, heightPreset: 'tall' })
      .expect(200);
    expect(upd.body.user).toMatchObject({ bodyType: 'male', freshnessDays: 10, heightPreset: 'tall' });
    await request(app).patch('/api/auth/me').set('Cookie', cookie).send({ freshnessDays: -1 }).expect(400);
  });

  it('reports the session without erroring when signed out', async () => {
    expect((await request(app).get('/api/auth/session').expect(200)).body).toEqual({ user: null });
    const res = await request(app).post('/api/auth/signup').send(alice).expect(201);
    const s = await request(app).get('/api/auth/session').set('Cookie', cookieFrom(res)).expect(200);
    expect(s.body.user.email).toBe('alice@example.com');
    await request(app).get('/api/auth/session').set('Cookie', 'ss_session=junk').expect(200);
  });

  it('reports health', async () => {
    const res = await request(app).get('/api/health').expect(200);
    expect(res.body).toMatchObject({ ok: true, db: 'up' });
  });
});
