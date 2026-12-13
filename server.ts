import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import session from 'express-session';
import { accountRouter } from './src/routes/account.js';
import { adminRouter } from './src/routes/admin.js';
import { appointmentsRouter } from './src/routes/appointments.js';
import { homeRouter } from './src/routes/home.js';
import { notificationsRouter } from './src/routes/notifications.js';
import { queueRouter } from './src/routes/queue.js';
import { scheduleRouter } from './src/routes/schedule.js';
import { renderPage } from './src/utils/renderPage.js';

const app = express();
const PORT = 3000;
const HOST = '0.0.0.0';

app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.set('views', path.join(process.cwd(), 'views'));

app.use(express.static(path.join(process.cwd(), 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

const sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const sessionMiddleware = session({
  name: 'vacantee.sid',
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    maxAge: 12 * 60 * 60 * 1000,
    sameSite: 'lax',
    secure: false,
  },
});

app.use((req, res, next) => {
  sessionMiddleware(req, res, (err) => {
    if (err) return next(err);
    const isHttps = req.secure || req.get('x-forwarded-proto') === 'https';
    if (req.session && req.session.cookie) {
      if (isHttps) {
        req.session.cookie.sameSite = 'none';
        req.session.cookie.secure = true;
      } else {
        req.session.cookie.sameSite = 'lax';
        req.session.cookie.secure = false;
      }
    }
    next();
  });
});

app.use('/', homeRouter);
app.use('/Account', accountRouter);
app.use('/Schedule', scheduleRouter);
app.use('/Appointments', appointmentsRouter);
app.use('/Queue', queueRouter);
app.use('/Admin', adminRouter);
app.use('/Notifications', notificationsRouter);

app.use((err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled request error:', err);
  res.status(500);
  renderPage(req, res, 'shared/error', {
    title: 'Error',
    model: { requestId: '' },
  });
});

app.listen(PORT, HOST, () => {
  console.log(`vacanTEE server listening on http://${HOST}:${PORT}`);
});
