import express from 'express';
import puppeteer from 'puppeteer';

const app = express();
app.use(express.static('.'));

app.listen(3001, async () => {
  console.log("Server running on 3001");
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  const page = await browser.newPage();
  await page.goto('http://localhost:3001/test_html2canvas.html');
  await page.waitForFunction(() => document.querySelector('#output canvas') !== null, { timeout: 10000 });
  await page.screenshot({ path: 'screenshot.png' });
  await browser.close();
  process.exit(0);
});
