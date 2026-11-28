import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import routes from './routes';
import { errorMiddleware } from './middlewares/error.middleware';
import { env } from './config/env';

const app = express();

// Middlewares globales de seguridad e información
app.use(helmet());
app.use(
  cors({
    origin: env.CORS_ORIGIN,
    credentials: true,
  })
);
app.use(morgan('dev'));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Montar enrutador principal en el prefijo /api
app.use('/api', routes);

// Manejador de errores global
app.use(errorMiddleware);

export default app;


/*ejemplo

import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import helmet from 'helmet';

import { env } from './config/env';
import routes from './routes/index';
import { errorMiddleware } from './middlewares/error.middleware';

const app = express();

// ===============================
// Middlewares globales
// ===============================
app.use(helmet({
  frameguard: false,
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      'frame-ancestors': ["'self'", 'http://localhost:4200']
    }
  }
}));
app.use(cors({
  origin: env.CORS_ORIGIN,
  credentials: true,
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Logs
app.use(morgan(env.LOG_LEVEL));

// ===============================
// Rutas
// ===============================
app.use('/api', routes);

// ===============================
// Middleware de errores (SIEMPRE al final)
// ===============================
app.use(errorMiddleware);

export default app;

*/