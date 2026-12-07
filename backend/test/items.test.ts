import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, makeApp, PNG_1PX, PNG_DATA_URL, signUp, useTestDb } from './setup.js';

useTestDb();

const tags = {
  name: 'White tee',
  category: 'top',
  subType: 't-shirt',
  colors: [{ hex: '#FAFAFA', share: 1 }],
  pattern: 'solid',
  fabric: 'cotton',
  formality: 'casual',
  warmth: 2,
  description: 'Plain crew neck.',
};

function upload(cookie: string, body: Buffer = PNG_1PX, type = 'image/png') {
  return request(app).post('/api/images').set('Cookie', cookie).set('Content-Type', type).send(body);
}

describe('images (mongo driver)', () => {
  it('stores a real image and serves it only to its owner', async () => {
    const alice = await signUp();
    const bob = await signUp();
    const up = await upload(alice).expect(201);
    expect(up.body.url).toMatch(/^\/api\/images\/[a-f0-9]{24}$/);
    const got = await request(app).get(up.body.url).set('Cookie', alice).expect(200);
    expect(got.headers['content-type']).toBe('image/png');
    await request(app).get(up.body.url).set('Cookie', bob).expect(404);
    await request(app).get(up.body.url).expect(401);
  });

  it('rejects files that are not really images', async () => {
    const alice = await signUp();
    await upload(alice, Buffer.from('<script>alert(1)</script> pretending'), 'image/png').expect(415);
  });

  it('reports the upload target for the configured driver', async () => {
    const alice = await signUp();
    const res = await request(app).get('/api/images/upload-target').set('Cookie', alice).expect(200);
    expect(res.body).toEqual({ driver: 'mongo', uploadUrl: '/api/images' });
  });
});

describe('items', () => {
  it('creates, lists, updates and deletes an item (and its image)', async () => {
    const alice = await signUp();
    const { body: img } = await upload(alice).expect(201);
    const created = await request(app)
      .post('/api/items')
      .set('Cookie', alice)
      .send({ ...tags, imageUrl: img.url, imageKey: img.key, price: 499, tagSource: 'ai' })
      .expect(201);
    expect(created.body.item).toMatchObject({ name: 'White tee', colors: [{ hex: '#fafafa', share: 1 }], wearCount: 0, favorite: false });
    const id = created.body.item.id;

    const list = await request(app).get('/api/items').set('Cookie', alice).expect(200);
    expect(list.body.items).toHaveLength(1);

    const upd = await request(app).patch(`/api/items/${id}`).set('Cookie', alice).send({ favorite: true, price: null, warmth: 3 }).expect(200);
    expect(upd.body.item).toMatchObject({ favorite: true, warmth: 3 });
    expect(upd.body.item.price).toBeUndefined();

    await request(app).delete(`/api/items/${id}`).set('Cookie', alice).expect(204);
    await request(app).get(img.url).set('Cookie', alice).expect(404);
  });

  it("refuses someone else's image URL and invalid tags", async () => {
    const alice = await signUp();
    const bob = await signUp();
    const { body: img } = await upload(alice).expect(201);
    await request(app).post('/api/items').set('Cookie', bob).send({ ...tags, imageUrl: img.url }).expect(400);
    await request(app).post('/api/items').set('Cookie', bob).send({ ...tags, imageUrl: 'https://evil.test/x.png' }).expect(400);
    const bad = await request(app).post('/api/items').set('Cookie', alice).send({ ...tags, category: 'hat', warmth: 9, imageUrl: img.url }).expect(400);
    expect(Object.keys(bad.body.details)).toEqual(expect.arrayContaining(['category', 'warmth']));
  });

  it("can't touch another user's items", async () => {
    const alice = await signUp();
    const bob = await signUp();
    const { body: img } = await upload(alice).expect(201);
    const { body } = await request(app).post('/api/items').set('Cookie', alice).send({ ...tags, imageUrl: img.url }).expect(201);
    await request(app).patch(`/api/items/${body.item.id}`).set('Cookie', bob).send({ favorite: true }).expect(404);
    await request(app).delete(`/api/items/${body.item.id}`).set('Cookie', bob).expect(404);
    const bobs = await request(app).get('/api/items').set('Cookie', bob).expect(200);
    expect(bobs.body.items).toHaveLength(0);
  });
});

describe('POST /api/ai/tag', () => {
  it('returns AI tags through the provider interface', async () => {
    const fake = {
      name: 'fake',
      model: 'fake-1',
      complete: async () =>
        JSON.stringify({ name: 'Blue jeans', category: 'bottom', subType: 'jeans', colors: ['#2b4a7a'], pattern: 'solid', fabric: 'denim', formality: 'casual', warmth: 3, description: 'Straight fit.' }),
    };
    const aiApp = makeApp({ ai: fake });
    const cookie = await signUp(aiApp);
    const res = await request(aiApp).post('/api/ai/tag').set('Cookie', cookie).send({ image: PNG_DATA_URL, colors: [] }).expect(200);
    expect(res.body).toMatchObject({ source: 'ai', model: 'fake-1', tags: { category: 'bottom', colors: [{ hex: '#2b4a7a' }] } });
  });

  it('falls back without a provider and validates the image', async () => {
    const cookie = await signUp();
    const res = await request(app).post('/api/ai/tag').set('Cookie', cookie).send({ image: PNG_DATA_URL, colors: [{ hex: '#000000', share: 1 }] }).expect(200);
    expect(res.body).toMatchObject({ source: 'fallback', tags: { name: 'Black item' } });
    await request(app).post('/api/ai/tag').set('Cookie', cookie).send({ image: 'https://example.com/x.png' }).expect(400);
    await request(app).post('/api/ai/tag').send({ image: PNG_DATA_URL }).expect(401);
  });
});
