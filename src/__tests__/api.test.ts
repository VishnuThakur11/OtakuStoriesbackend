import fs from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

let mongoServer: MongoMemoryServer;
const app = createApp();

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  await User.create({
    name: 'Admin Author',
    email: 'admin@test.local',
    passwordHash: await bcrypt.hash('AdminPass123!', 10),
    role: 'admin',
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('Otaku Story Backend API', () => {
  it('enforces watcher registration role and blocks watcher from admin routes', async () => {
    const watcherAgent = request.agent(app);
    const regRes = await watcherAgent.post('/api/auth/register').send({
      name: 'Reader One',
      email: 'reader@test.local',
      password: 'ReaderPass123!',
      role: 'admin', // should be ignored by server
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.user.role).toBe('watcher');

    const blockedRes = await watcherAgent.post('/api/novels').send({
      title: 'Unauthorized Book',
      synopsis: 'Should not be created by a watcher.',
    });
    expect(blockedRes.status).toBe(403);
  });

  it('supports full admin novel, chapter, image upload, and watcher reading progress flow', async () => {
    const adminAgent = request.agent(app);
    const loginRes = await adminAgent.post('/api/auth/login').send({
      email: 'admin@test.local',
      password: 'AdminPass123!',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.role).toBe('admin');

    // Upload a tiny PNG image
    const pngBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64'
    );
    const uploadRes = await adminAgent
      .post('/api/media/upload')
      .attach('image', pngBuffer, { filename: 'cover.png', contentType: 'image/png' });

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.asset.url).toContain('/uploads/');
    const uploadedFilename = uploadRes.body.asset.filename as string;

    // Create draft novel
    const createNovelRes = await adminAgent.post('/api/novels').send({
      title: 'Chronicles of Dawn',
      synopsis: 'A young swordsman travels across floating islands to find the last inkwell.',
      coverImageUrl: uploadRes.body.asset.url,
      genres: ['Fantasy', 'Adventure'],
      status: 'draft',
    });
    expect(createNovelRes.status).toBe(201);
    const novelId = createNovelRes.body.novel._id as string;
    const slug = createNovelRes.body.novel.slug as string;

    // Public/watcher cannot see draft novel
    const publicDraftRes = await request(app).get(`/api/novels/${slug}`);
    expect(publicDraftRes.status).toBe(404);

    // Publish novel
    const publishRes = await adminAgent
      .patch(`/api/novels/${novelId}`)
      .send({ status: 'published' });
    expect(publishRes.status).toBe(200);
    expect(publishRes.body.novel.status).toBe('published');

    // Create two chapters with script tag to verify sanitization
    const ch1Res = await adminAgent.post(`/api/novels/${novelId}/chapters`).send({
      title: 'The Floating Harbor',
      content: '<p>Morning mist rose.</p><script>alert("xss")</script>',
      status: 'published',
    });
    expect(ch1Res.status).toBe(201);
    expect(ch1Res.body.chapter.content).not.toContain('<script>');
    expect(ch1Res.body.chapter.chapterNumber).toBe(1);

    const ch2Res = await adminAgent.post(`/api/novels/${novelId}/chapters`).send({
      title: 'Echoes in Brass',
      content: '<p>The compass spun north.</p>',
      status: 'published',
    });
    expect(ch2Res.status).toBe(201);
    expect(ch2Res.body.chapter.chapterNumber).toBe(2);

    // Reorder chapters
    const reorderRes = await adminAgent
      .put(`/api/novels/${novelId}/chapters/reorder`)
      .send({
        orderedChapterIds: [ch2Res.body.chapter._id, ch1Res.body.chapter._id],
      });
    expect(reorderRes.status).toBe(200);
    expect(reorderRes.body.chapters[0].title).toBe('Echoes in Brass');
    expect(reorderRes.body.chapters[0].chapterNumber).toBe(1);

    // Watcher reads & saves progress + bookmark
    const watcherAgent = request.agent(app);
    await watcherAgent.post('/api/auth/login').send({
      email: 'reader@test.local',
      password: 'ReaderPass123!',
    });

    const readRes = await watcherAgent.get(`/api/novels/${slug}/chapters/1`);
    expect(readRes.status).toBe(200);
    expect(readRes.body.chapter.title).toBe('Echoes in Brass');
    expect(readRes.body.navigation.nextChapterNumber).toBe(2);

    const progressRes = await watcherAgent.put(`/api/progress/${novelId}`).send({
      currentChapterNumber: 1,
      currentPage: 2,
      scrollPercent: 50,
    });
    expect(progressRes.status).toBe(200);
    expect(progressRes.body.progress.currentPage).toBe(2);

    const bookmarkRes = await watcherAgent
      .post(`/api/progress/${novelId}/bookmarks`)
      .send({ chapterNumber: 1, pageNumber: 2, label: 'Compass scene' });
    expect(bookmarkRes.status).toBe(201);
    expect(bookmarkRes.body.progress.bookmarks).toHaveLength(1);

    // Clean up uploaded file
    await fs.unlink(path.join(env.UPLOAD_PATH, uploadedFilename)).catch(() => undefined);
  });

  it('provides admin user management listing, stats, suspension, and self-protection', async () => {
    const adminAgent = request.agent(app);
    await adminAgent.post('/api/auth/login').send({
      email: 'admin@test.local',
      password: 'AdminPass123!',
    });

    // Watcher cannot access /api/users
    const watcherAgent = request.agent(app);
    await watcherAgent.post('/api/auth/login').send({
      email: 'reader@test.local',
      password: 'ReaderPass123!',
    });
    const forbiddenUsers = await watcherAgent.get('/api/users');
    expect(forbiddenUsers.status).toBe(403);

    // Admin lists users & stats
    const listRes = await adminAgent.get('/api/users');
    expect(listRes.status).toBe(200);
    expect(listRes.body.stats.totalUsers).toBeGreaterThanOrEqual(2);
    expect(listRes.body.stats.newLast7Days).toBeGreaterThanOrEqual(2);

    const reader = listRes.body.users.find(
      (u: { email: string }) => u.email === 'reader@test.local'
    );
    expect(reader).toBeDefined();
    expect(reader.isNew).toBe(true);
    expect(reader.booksStarted).toBe(1);

    const adminUser = listRes.body.users.find(
      (u: { email: string }) => u.email === 'admin@test.local'
    );

    // Admin cannot suspend themselves
    const selfSuspend = await adminAgent
      .patch(`/api/users/${adminUser.id}`)
      .send({ status: 'suspended' });
    expect(selfSuspend.status).toBe(400);

    // Admin suspends watcher, blocking login
    const suspendRes = await adminAgent
      .patch(`/api/users/${reader.id}`)
      .send({ status: 'suspended' });
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.user.status).toBe('suspended');

    const blockedLogin = await request(app).post('/api/auth/login').send({
      email: 'reader@test.local',
      password: 'ReaderPass123!',
    });
    expect(blockedLogin.status).toBe(403);

    // Reactivate watcher
    const reactivateRes = await adminAgent
      .patch(`/api/users/${reader.id}`)
      .send({ status: 'active' });
    expect(reactivateRes.status).toBe(200);
  });

  it('blocks suspended tokens immediately, guards admin endpoints, and rejects javascript: URLs', async () => {
    const adminAgent = request.agent(app);
    await adminAgent.post('/api/auth/login').send({
      email: 'admin@test.local',
      password: 'AdminPass123!',
    });

    const watcherReg = await request(app).post('/api/auth/register').send({
      name: 'Watcher Two',
      email: 'watcher2@test.local',
      password: 'WatcherPass123!',
    });
    expect(watcherReg.status).toBe(201);
    const watcherToken = watcherReg.body.token as string;
    const watcherId = watcherReg.body.user.id as string;

    // Watcher blocked from all admin endpoints
    expect((await request(app).get('/api/novels/admin/all').set('Authorization', `Bearer ${watcherToken}`)).status).toBe(403);
    expect((await request(app).get('/api/videos/admin/all').set('Authorization', `Bearer ${watcherToken}`)).status).toBe(403);
    expect((await request(app).get('/api/media').set('Authorization', `Bearer ${watcherToken}`)).status).toBe(403);
    expect((await request(app).post('/api/videos').set('Authorization', `Bearer ${watcherToken}`).send({ title: 'Blocked', videoUrl: 'https://youtu.be/abc12345' })).status).toBe(403);

    // Suspending user revokes their active Bearer token immediately
    const suspend = await adminAgent.patch(`/api/users/${watcherId}`).send({ status: 'suspended' });
    expect(suspend.status).toBe(200);

    const revokedProgress = await request(app)
      .get('/api/progress')
      .set('Authorization', `Bearer ${watcherToken}`);
    expect(revokedProgress.status).toBe(401);

    // Unsafe javascript: URLs rejected on admin creation routes
    const badNovel = await adminAgent.post('/api/novels').send({
      title: 'Unsafe Novel',
      synopsis: 'Testing invalid javascript cover URL rejection.',
      coverImageUrl: 'javascript:alert(1)',
    });
    expect(badNovel.status).toBe(400);

    const badVideo = await adminAgent.post('/api/videos').send({
      title: 'Unsafe Video',
      videoUrl: 'javascript:alert(1)',
    });
    expect(badVideo.status).toBe(400);
  });

  it('blocks NoSQL operator injection payloads and spoofed file uploads', async () => {
    const adminAgent = request.agent(app);
    await adminAgent.post('/api/auth/login').send({
      email: 'admin@test.local',
      password: 'AdminPass123!',
    });

    // NoSQL operator injection login attempt ($gt / $ne) must be stripped & fail validation
    const nosqlLogin = await request(app).post('/api/auth/login').send({
      email: { $ne: null },
      password: { $gt: '' },
    });
    expect(nosqlLogin.status).toBe(400);

    // Spoofed script disguised as image/png must be rejected by magic-byte check
    const fakePng = Buffer.from('<script>alert("xss")</script>paddingbytes', 'utf8');
    const spoofUpload = await adminAgent
      .post('/api/media/upload')
      .attach('image', fakePng, { filename: 'spoof.png', contentType: 'image/png' });
    expect(spoofUpload.status).toBe(400);
  });

  it('allows admin to create admin and customer users and supports fresh-novel bookmarking', async () => {
    const adminAgent = request.agent(app);
    await adminAgent.post('/api/auth/login').send({
      email: 'admin@test.local',
      password: 'AdminPass123!',
    });

    // Admin creates a customer (watcher) and a second admin
    const createCustomer = await adminAgent.post('/api/users').send({
      name: 'Customer One',
      email: 'customer1@test.local',
      password: 'CustomerPass123!',
      role: 'watcher',
    });
    expect(createCustomer.status).toBe(201);
    expect(createCustomer.body.user.role).toBe('watcher');

    const createAdmin2 = await adminAgent.post('/api/users').send({
      name: 'Second Admin',
      email: 'admin2@test.local',
      password: 'Admin2Pass123!',
      role: 'admin',
    });
    expect(createAdmin2.status).toBe(201);
    expect(createAdmin2.body.user.role).toBe('admin');

    // Duplicate email rejected with 409
    const dupRes = await adminAgent.post('/api/users').send({
      name: 'Dup',
      email: 'customer1@test.local',
      password: 'CustomerPass123!',
      role: 'watcher',
    });
    expect(dupRes.status).toBe(409);

    // Created customer can log in and bookmark a novel immediately without prior progress doc
    const custLogin = await request(app).post('/api/auth/login').send({
      email: 'customer1@test.local',
      password: 'CustomerPass123!',
    });
    expect(custLogin.status).toBe(200);
    const custToken = custLogin.body.token as string;

    // Customer cannot create users (403)
    const custCreateForbidden = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        name: 'Rogue',
        email: 'rogue@test.local',
        password: 'RoguePass123!',
        role: 'admin',
      });
    expect(custCreateForbidden.status).toBe(403);

    const novelRes = await adminAgent.post('/api/novels').send({
      title: 'Bookmark Fresh Novel',
      synopsis: 'Testing immediate bookmark creation without prior progress doc.',
      status: 'published',
    });
    expect(novelRes.status).toBe(201);
    const freshNovelId = novelRes.body.novel._id as string;

    const bmRes = await request(app)
      .post(`/api/progress/${freshNovelId}/bookmarks`)
      .set('Authorization', `Bearer ${custToken}`)
      .send({ chapterNumber: 1, pageNumber: 1, label: 'Ch. 1: Start' });
    expect(bmRes.status).toBe(201);
    expect(bmRes.body.progress.bookmarks).toHaveLength(1);

    // Duplicate bookmark click does not duplicate entry
    const bmDup = await request(app)
      .post(`/api/progress/${freshNovelId}/bookmarks`)
      .set('Authorization', `Bearer ${custToken}`)
      .send({ chapterNumber: 1, pageNumber: 1, label: 'Ch. 1: Start' });
    expect(bmDup.status).toBe(200);
    expect(bmDup.body.progress.bookmarks).toHaveLength(1);

    const bmId = bmRes.body.progress.bookmarks[0]._id as string;
    const bmDel = await request(app)
      .delete(`/api/progress/${freshNovelId}/bookmarks/${bmId}`)
      .set('Authorization', `Bearer ${custToken}`);
    expect(bmDel.status).toBe(200);
    expect(bmDel.body.progress.bookmarks).toHaveLength(0);
  });
});
