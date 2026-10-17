"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const puppeteer_1 = __importDefault(require("puppeteer"));
const app = (0, express_1.default)();
app.use(express_1.default.json({ limit: "10mb" }));
// health check endpoint
app.get('/health', (req, res) => {
    res.json({ status: 'worker is online and ready' });
});
// pdf generation endpoint
app.post('/generate-pdf', async (req, res) => {
    const { htmlContent } = req.body;
    if (!htmlContent) {
        res.status(400).json({ error: 'htmlContent is required' });
        return;
    }
    try {
        console.log('Launching Puppeteer browser...');
        const browser = await puppeteer_1.default.launch({ headless: true });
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
    }
    catch (error) {
        console.error('Error generating PDF:', error);
        res.status(500).json({ error: 'Failed to generate PDF', details: error.message });
    }
});
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
    console.log(`DocEngine TypeScript Worker running on http://localhost:${PORT}`);
});
