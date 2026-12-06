import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import http from 'http';
import morgan from 'morgan';
import { ZodError } from 'zod';

import { config } from './config';
import { startChildAppVersionSyncWorker } from './childAppVersionSync';
import { childPushReceiptRoutes, startChildPushRelayWorker } from './childPushRelay';
import { startChildUserSyncWorker } from './childUserSync';
import { HttpError } from './httpError';
import { startExpoPushReceiptWorker } from './expoPushReceipts';
import { payloadMaskMiddleware } from './payloadMaskMiddleware';
import { prisma } from './prisma';
import { authRoutes } from './routes/authRoutes';
import { internalPushRoutes, startMainPushRelayWorker } from './routes/internalPushRoutes';
import { internalModerationRoutes } from './routes/internalModerationRoutes';
import { attestationRoutes } from './routes/attestationRoutes';
import { callRoutes, publicCallRoutes } from './routes/callRoutes';
import { cleanupExpiredDisappearingMessages, cleanupExpiredViewDisappearingMessages, conversationRoutes, processDueScheduledMessages } from './routes/conversationRoutes';
import { groupWebhookRoutes } from './routes/groupWebhookRoutes';
import { mediaRoutes } from './routes/mediaRoutes';
import { liveLocationRoutes } from './routes/liveLocationRoutes';
import { cleanupExpiredMeetings, meetingRoutes } from './routes/meetingRoutes';
import { reportRoutes } from './routes/reportRoutes';
import { subscriptionRoutes } from './routes/subscriptionRoutes';
import { supportRoutes } from './routes/supportRoutes';
import { cleanupExpiredStatuses, statusRoutes } from './routes/statusRoutes';
import { userRoutes } from './routes/userRoutes';
import { webRoutes } from './routes/webRoutes';
import { createSocketServer } from './socket';
import { requireAuth } from './auth';
import { getClientPolicy, operationalConfig } from './operationalConfig';
import { runOperationalCleanup } from './maintenance';
import { startLiveKitHealthMonitor } from './livekitPool';
import { startMessagePushOutboxWorker } from './messagePushOutbox';
import { withRedisLock } from './redisCache';
import { resolveRequestPublicApiEndpoint } from './publicApiEndpoints';

const app = express();
const server = http.createServer(app);
const io = createSocketServer(server);
const corsOrigins = config.CLIENT_ORIGIN.includes('*') ? true : config.CLIENT_ORIGIN;

app.set('io', io);
app.set('trust proxy', true);
app.use(helmet());
app.use(cors({ origin: corsOrigins }));
app.use(express.json({ limit: '30mb' }));
app.use(payloadMaskMiddleware);
app.use(morgan(config.NODE_ENV === 'production' ? 'combined' : 'dev', {
  skip: (req, res) => (
    req.path === '/health' ||
    (
      config.NODE_ENV === 'production' &&
      res.statusCode === 304 &&
      (
        req.path.endsWith('/status-updates') ||
        req.path.endsWith('/deletions') ||
        req.path.endsWith('/edits') ||
        req.path.endsWith('/messages')
      )
    )
  ),
}));

app.get('/health', async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({
    ok: true,
    service: 'mawadda-api',
    timestamp: new Date().toISOString(),
  });
});

app.get('/terms', (req, res) => {
  const isArabic = String(req.query.lang ?? '').toLowerCase().startsWith('ar');
  const page = isArabic
    ? `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>شروط مودة</title><body style="font-family:system-ui;max-width:760px;margin:40px auto;padding:0 20px;line-height:1.8"><h1>شروط استخدام مودة</h1><p>آخر تحديث: 5 ديسمبر 2026</p><p>مودة خدمة للتواصل والمراسلة. باستخدامك للخدمة، توافق على استخدامها بطريقة قانونية واحترام خصوصية الآخرين وحقوقهم.</p><h2>الاستخدام المقبول</h2><p>يُمنع استخدام الخدمة للتهديد أو التحرش أو الاحتيال أو إرسال الرسائل المزعجة أو نشر محتوى غير قانوني أو انتهاك خصوصية أي شخص.</p><h2>الحساب والبيانات</h2><p>أنت مسؤول عن حماية بيانات دخولك وجهازك. تعالج الخدمة معلومات الحساب والرسائل والوسائط والبيانات التقنية اللازمة لتشغيل الخدمة وحمايتها. لا تفترض أن الرسائل مشفّرة من طرف إلى طرف.</p><h2>السلامة والتوفر</h2><p>قد تُقيّد الحسابات التي تسيء استخدام الخدمة، وقد تتغير بعض الميزات أو تتوقف مؤقتاً لأسباب تقنية أو أمنية.</p><h2>تنبيه</h2><p>لا ترسل عبر الخدمة معلومات حساسة لا تحتاج إلى مشاركتها. هذه الشروط الأولية لا تغني عن مراجعة قانونية محلية قبل الإطلاق العام.</p></body></html>`
    : `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mawadda Terms</title><body style="font-family:system-ui;max-width:760px;margin:40px auto;padding:0 20px;line-height:1.8"><h1>Mawadda Terms of Use</h1><p>Last updated: December 5, 2026</p><p>Mawadda is a communication and messaging service. By using it, you agree to use it lawfully and respect other people's privacy and rights.</p><h2>Acceptable use</h2><p>You may not use the service for threats, harassment, fraud, spam, unlawful content, or violations of another person's privacy.</p><h2>Accounts and data</h2><p>You are responsible for protecting your login credentials and device. The service processes account information, messages, media, and technical data needed to operate and secure the service. Do not assume messages are end-to-end encrypted.</p><h2>Safety and availability</h2><p>Accounts that misuse the service may be restricted. Features may change or become temporarily unavailable for technical or security reasons.</p><h2>Notice</h2><p>Do not send sensitive information that you do not need to share. These initial terms require local legal review before public launch.</p></body></html>`;
  res.status(200).type('html').send(page);
});

app.get('/config/client', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  const endpoint = resolveRequestPublicApiEndpoint(req);
  res.json(getClientPolicy(
    endpoint?.url ?? config.PUBLIC_API_URL,
    endpoint?.shareUrl ?? 'https://mawadda-api-production.up.railway.app',
  ));
});

app.use('/call-receipts', publicCallRoutes);
app.use('/push-receipts', childPushReceiptRoutes);
app.use('/group-webhooks', groupWebhookRoutes);
app.use('/auth', authRoutes);
app.use('/internal', internalPushRoutes);
app.use('/internal/moderation', internalModerationRoutes);
app.use('/attestation', requireAuth, attestationRoutes);
app.use('/subscriptions', subscriptionRoutes);
app.use('/support', supportRoutes);
app.use('/statuses', statusRoutes);
app.use('/calls', requireAuth, callRoutes);
app.use('/meetings', meetingRoutes);
app.use('/users', userRoutes);
app.use('/web', webRoutes);
app.use('/conversations', conversationRoutes);
app.use('/media', mediaRoutes);
app.use('/live-locations', requireAuth, liveLocationRoutes);
app.use('/reports', requireAuth, reportRoutes);

app.use((_req, _res, next) => {
  next(new HttpError(404, 'Route not found'));
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (isIgnorableClientDisconnect(error)) {
    return;
  }

  if (res.headersSent) {
    console.error(error);
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      issues: error.issues,
    });
    return;
  }

  if (error instanceof HttpError) {
    res.status(error.statusCode).json({ error: error.message, ...error.details });
    return;
  }

  console.error(error);
  res.status(500).json({ error: 'Internal server error' });
});

server.listen(config.PORT, () => {
  console.log(`Messenger server listening on port ${config.PORT}`);
});

startLiveKitHealthMonitor(io);
startMainPushRelayWorker();
startChildAppVersionSyncWorker();
startChildPushRelayWorker();
startChildUserSyncWorker();
startMessagePushOutboxWorker();
startExpoPushReceiptWorker();

const disappearingMessagesCleanupTimer = setInterval(() => {
  void withRedisLock('lock:cleanup:disappearing-messages', 55, () => cleanupExpiredDisappearingMessages(io)).catch((error) => {
    console.error('Disappearing message cleanup failed', error);
  });
}, 60_000);
disappearingMessagesCleanupTimer.unref();

const scheduledMessagesTimer = setInterval(() => {
  void withRedisLock('lock:scheduled-messages', 8, () => processDueScheduledMessages(io)).catch((error) => {
    console.error('Scheduled message delivery failed', error);
  });
}, 10_000);
scheduledMessagesTimer.unref();

const viewDisappearingMessagesTimer = setInterval(() => {
  void withRedisLock('lock:cleanup:view-disappearing-messages', 8, () => cleanupExpiredViewDisappearingMessages(io)).catch((error) => {
    console.error('View disappearing message cleanup failed', error);
  });
}, 10_000);
viewDisappearingMessagesTimer.unref();

const statusCleanupTimer = setInterval(() => {
  void withRedisLock('lock:cleanup:statuses', 300, () => cleanupExpiredStatuses(io)).catch((error) => {
    console.error('Status cleanup failed', error);
  });
}, 5 * 60_000);
statusCleanupTimer.unref();

const initialOperationalCleanupTimer = setTimeout(() => {
  void withRedisLock('lock:cleanup:operational', operationalConfig.maintenance.cleanupIntervalMinutes * 60, runOperationalCleanup).catch((error) => {
    console.error('Initial operational cleanup failed', error);
  });
}, 60_000);
initialOperationalCleanupTimer.unref();
const operationalCleanupTimer = setInterval(() => {
  void withRedisLock('lock:cleanup:operational', operationalConfig.maintenance.cleanupIntervalMinutes * 60, runOperationalCleanup).catch((error) => {
    console.error('Operational cleanup failed', error);
  });
}, operationalConfig.maintenance.cleanupIntervalMinutes * 60_000);
operationalCleanupTimer.unref();

const meetingCleanupTimer = setInterval(() => {
  void withRedisLock('lock:cleanup:meetings', 25, cleanupExpiredMeetings).catch((error) => {
    console.error('Meeting cleanup failed', error);
  });
}, 30_000);
meetingCleanupTimer.unref();

async function shutdown() {
  await prisma.$disconnect();
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

function isIgnorableClientDisconnect(error: unknown) {
  return error instanceof Error &&
    'code' in error &&
    (
      (error as NodeJS.ErrnoException).code === 'EPIPE' ||
      (error as NodeJS.ErrnoException).code === 'ECONNABORTED' ||
      (error as NodeJS.ErrnoException).code === 'ECONNRESET'
    );
}
