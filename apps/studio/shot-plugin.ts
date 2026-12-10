import type { Plugin } from 'vite';

/**
 * Dev-only endpoint: GET /api/shot?url=https://... returns a 1920x1080 PNG screenshot of the page,
 * taken locally with Playwright. Lets the studio use any web page as a background.
 */
export function shotPlugin(): Plugin {
  return {
    name: 'glass-shot',
    configureServer(server) {
      server.middlewares.use('/api/shot', async (req, res) => {
        try {
          const u = new URL(req.url ?? '', 'http://x').searchParams.get('url') ?? '';
          if (!/^https?:\/\//.test(u)) throw new Error('bad url');
          const { chromium } = await import('playwright');
          const browser = await chromium.launch();
          const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
          await page.goto(u, { waitUntil: 'domcontentloaded', timeout: 20000 });
          await page.waitForTimeout(1500);
          const png = await page.screenshot({ type: 'png' });
          await browser.close();
          res.setHeader('Content-Type', 'image/png');
          res.end(png);
        } catch (e) {
          res.statusCode = 400;
          res.end(String(e));
        }
      });
    },
  };
}
