import { test, expect } from '@playwright/test';

const productShape = {
  id: expect.any(Number),
  title: expect.any(String),
  description: expect.any(String),
  category: expect.any(String),
  price: expect.any(Number),
  rating: expect.any(Number),
  stock: expect.any(Number),
  images: expect.any(Array),
  thumbnail: expect.any(String),
};

test.describe('GET /products', () => {
  test('возвращает список с пагинацией по умолчанию', async ({ request }) => {
    const res = await request.get('/products');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ total: expect.any(Number), skip: 0, limit: 30 });
    expect(body.products).toHaveLength(30);
    expect(body.products[0]).toMatchObject(productShape);
  });

  test('limit и skip работают', async ({ request }) => {
    const first = await (await request.get('/products?limit=5&select=id')).json();
    const next = await (await request.get('/products?limit=5&skip=5&select=id')).json();
    expect(first.products).toHaveLength(5);
    expect(next.skip).toBe(5);
    expect(next.products.map((p: any) => p.id)).not.toEqual(first.products.map((p: any) => p.id));
  });

  test('limit=0 возвращает все продукты', async ({ request }) => {
    const body = await (await request.get('/products?limit=0&select=id')).json();
    expect(body.products).toHaveLength(body.total);
  });

  test('select оставляет только запрошенные поля (+ id)', async ({ request }) => {
    const body = await (await request.get('/products?limit=3&select=title,price')).json();
    for (const p of body.products) {
      expect(Object.keys(p).sort()).toEqual(['id', 'price', 'title']);
    }
  });

  test('сортировка по цене asc/desc', async ({ request }) => {
    const asc = await (await request.get('/products?sortBy=price&order=asc&limit=20&select=price')).json();
    const desc = await (await request.get('/products?sortBy=price&order=desc&limit=20&select=price')).json();
    const a = asc.products.map((p: any) => p.price);
    const d = desc.products.map((p: any) => p.price);
    expect(a).toEqual([...a].sort((x, y) => x - y));
    expect(d).toEqual([...d].sort((x, y) => y - x));
  });
});

test.describe('GET /products/:id', () => {
  test('существующий продукт', async ({ request }) => {
    const res = await request.get('/products/1');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ ...productShape, id: 1 });
    expect(body.reviews).toEqual(expect.any(Array));
  });

  test('несуществующий id -> 404', async ({ request }) => {
    const res = await request.get('/products/99999');
    expect(res.status()).toBe(404);
    expect(await res.json()).toEqual({ message: "Product with id '99999' not found" });
  });

  test('нечисловой id -> 400', async ({ request }) => {
    const res = await request.get('/products/abc');
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
  });
});

test.describe('GET /products/search', () => {
  test('находит продукты по запросу', async ({ request }) => {
    const res = await request.get('/products/search?q=phone');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.total).toBeGreaterThan(0);
    for (const p of body.products) {
      const haystack = JSON.stringify(p).toLowerCase();
      expect(haystack).toContain('phone');
    }
  });

  test('пустой результат для заведомо отсутствующего запроса', async ({ request }) => {
    const body = await (await request.get('/products/search?q=zzzzqqqxxx')).json();
    expect(body).toMatchObject({ products: [], total: 0 });
  });
});

test.describe('categories', () => {
  test('GET /products/category-list возвращает массив строк', async ({ request }) => {
    const res = await request.get('/products/category-list');
    expect(res.status()).toBe(200);
    const list = await res.json();
    expect(list.length).toBeGreaterThan(0);
    expect(list).toContain('smartphones');
    list.forEach((c: unknown) => expect(typeof c).toBe('string'));
  });

  test('GET /products/categories возвращает объекты slug/name/url', async ({ request }) => {
    const list = await (await request.get('/products/categories')).json();
    expect(list[0]).toMatchObject({ slug: expect.any(String), name: expect.any(String), url: expect.any(String) });
  });

  test('GET /products/category/:slug фильтрует по категории', async ({ request }) => {
    const body = await (await request.get('/products/category/smartphones?limit=0')).json();
    expect(body.total).toBeGreaterThan(0);
    expect(body.products.every((p: any) => p.category === 'smartphones')).toBe(true);
  });

  test('неизвестная категория -> пустой список', async ({ request }) => {
    const res = await request.get('/products/category/no-such-category');
    const body = await res.json();
    expect(body.products ?? []).toHaveLength(0);
  });
});

// DummyJSON не сохраняет изменения: запросы имитируются и возвращают результат.
test.describe('мутации (симуляция)', () => {
  test('POST /products/add создаёт продукт', async ({ request }) => {
    const res = await request.post('/products/add', {
      data: { title: 'Test product', price: 123, category: 'test' },
    });
    expect(res.status()).toBe(201);
    expect(await res.json()).toMatchObject({ id: expect.any(Number), title: 'Test product', price: 123, category: 'test' });
  });

  test('PUT /products/:id обновляет поля', async ({ request }) => {
    const res = await request.put('/products/1', { data: { title: 'Updated title' } });
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ id: 1, title: 'Updated title' });
  });

  test('PATCH /products/:id обновляет поля', async ({ request }) => {
    const res = await request.patch('/products/1', { data: { price: 1 } });
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ id: 1, price: 1 });
  });

  test('DELETE /products/:id помечает продукт удалённым', async ({ request }) => {
    const res = await request.delete('/products/1');
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ id: 1, isDeleted: true, deletedOn: expect.any(String) });
  });

  test('PUT и DELETE несуществующего продукта -> 404', async ({ request }) => {
    expect((await request.put('/products/99999', { data: { title: 'x' } })).status()).toBe(404);
    expect((await request.delete('/products/99999')).status()).toBe(404);
  });
});
