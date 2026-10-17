import express, { Request, Response } from 'express';
import puppeteer from 'puppeteer';

const app = express();
app.use(express.json({ limit: "10mb" }));

interface RenderRequest {
    htmlContent: string;
}

// health check endpoint
app.get('/health', (req: Request, res: Response) => {
    res.json({ status: 'worker is online and ready' });
});

// pdf generation endpoint
app.post('/generate-pdf', async (req: Request<{}, {}, RenderRequest>, res: Response) => {
    const { htmlContent } = req.body;

    if (!htmlContent) {
        res.status(400).json({ error: 'htmlContent is required' });
        return;
    }

    try {
        console.log('Launching Puppeteer browser...');
        const browser = await puppeteer.launch({ headless: true });
        const page = await browser.newPage();

        await page.setContent(htmlContent, { waitUntil: 'load' });
        
        // generate pdf buffer
        const pdfBuffer = await page.pdf({ format: 'A4', printBackground: true });

        await browser.close();

        // send pdf back to caller (next.js app)
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename=document.pdf');
        res.send(pdfBuffer);
        
        console.log('PDF generated and sent successfully.');
    } catch (error: any) {
        console.error('Error generating PDF:', error);
        res.status(500).json({ error: 'Failed to generate PDF', details: error.message });
    }
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
    console.log(`DocEngine TypeScript Worker running on http://localhost:${PORT}`);
});