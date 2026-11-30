import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'path';
import { fileURLToPath } from 'url';
import { connectDB } from './config/db.js';
import { seedIfEmpty } from './seed/seedData.js';
import Company from './models/Company.js';
import { Category } from './models/Taxonomy.js';

import authRoutes from './routes/auth.js';
import companyRoutes from './routes/companies.js';
import taxonomyRoutes from './routes/taxonomy.js';
import inquiryRoutes from './routes/inquiries.js';
import verificationRoutes from './routes/verification.js';
import reportRoutes from './routes/reports.js';
import adminRoutes from './routes/admin.js';
import contentRoutes from './routes/content.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', platform: 'GSHA Company Directory' });
});

// Serve public company logo uploads (separate from private_uploads verification docs)
app.use('/api/uploads', express.static(path.resolve(__dirname, '../public_uploads')));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/companies', companyRoutes);
app.use('/api/taxonomy', taxonomyRoutes);
app.use('/api/inquiries', inquiryRoutes);
app.use('/api/verification', verificationRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/content', contentRoutes);

// PL-SEO-01: Dynamic Sitemap & Robots.txt
app.get('/sitemap.xml', async (req, res) => {
  try {
    const baseUrl = process.env.CLIENT_URL || `${req.protocol}://${req.get('host')}`;
    const [companies, categories] = await Promise.all([
      Company.find({ listingStatus: 'approved' }).select('slug updatedAt').lean(),
      Category.find({ isRetired: false }).select('slug type').lean()
    ]);

    const urls = [
      `${baseUrl}/`,
      `${baseUrl}/directory`,
      `${baseUrl}/city/gujranwala`,
      `${baseUrl}/page/verification-levels`,
      `${baseUrl}/page/eligibility`,
      ...categories.map((c) => `${baseUrl}/${c.type === 'product' ? 'products' : 'services'}/${c.slug}`),
      ...companies.map((c) => `${baseUrl}/companies/${c.slug}`)
    ];

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}
</urlset>`;

    res.header('Content-Type', 'application/xml');
    res.send(xml);
  } catch (err) {
    res.status(500).send(err.message);
  }
});

app.get('/robots.txt', (req, res) => {
  const baseUrl = process.env.CLIENT_URL || `${req.protocol}://${req.get('host')}`;
  res.type('text/plain').send(`User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`);
});

// Serve built React client in production if present
const clientDist = path.resolve(__dirname, '../../client/dist');
app.use(express.static(clientDist));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(clientDist, 'index.html'), (err) => {
    if (err) res.status(404).json({ error: 'Not found' });
  });
});

const PORT = process.env.PORT || 5000;

async function start() {
  await connectDB();
  const seeded = await seedIfEmpty();
  if (seeded) {
    console.log('[SEED] Database was empty — seeded initial GSHA Phase 1 data.');
  }
  app.listen(PORT, () => {
    console.log(`[SERVER] GSHA Directory API listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('[SERVER] Fatal startup error:', err);
  process.exit(1);
});
