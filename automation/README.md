# AI Automation (25 pts) + WhatsApp Status Bonus (+10 pts)

## 1. Start n8n & WAHA (Docker)
```bash
cd automation
docker compose up -d
```
- **n8n UI**: http://localhost:5678
- **WAHA Swagger**: http://localhost:3000 (scan QR with a secondary WhatsApp number)

## 2. Import Workflow
1. Open n8n → **Workflows** → **Import from File** → select `n8n-daily-instagram-workflow.json`.
2. Configure credentials/env vars in the nodes:
   - **Google Sheets**: Sheet with columns `product_name`, `category`, `price`, `posted` (`false`).
   - **Gemini / Groq API**: Generates engaging Instagram caption + hashtags.
   - **Hugging Face Inference API**: Generates a clean product promo image (`black-forest-labs/FLUX.1-schnell` or `stabilityai/stable-diffusion-xl-base-1.0`).
   - **Cloudinary**: Uploads the binary image to get a public HTTPS URL.
   - **Meta Graph API**: Calls `/{ig-user-id}/media` then `/{ig-user-id}/media_publish`.
   - **WAHA (Bonus)**: `POST http://waha:3000/api/default/status/image` to post the same image + caption to WhatsApp Status.
