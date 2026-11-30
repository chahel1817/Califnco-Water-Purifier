// Free integrations: OpenStreetMap Nominatim (Location), EmailJS (Email), TextBee (SMS)

export interface AddressSuggestion {
  display_name: string;
  lat: string;
  lon: string;
}

export async function searchAddresses(query: string): Promise<AddressSuggestion[]> {
  if (!query || query.trim().length < 3) return [];
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=in&q=${encodeURIComponent(
      query.trim()
    )}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "CalifncoWaterPurifierApp/1.0" },
    });
    if (!res.ok) return [];
    return (await res.json()) as AddressSuggestion[];
  } catch {
    return [];
  }
}

export async function sendOrderEmail(params: {
  toEmail: string;
  customerName: string;
  orderId: string;
  totalAmount: number;
}) {
  const serviceId = process.env.EXPO_PUBLIC_EMAILJS_SERVICE_ID;
  const templateId = process.env.EXPO_PUBLIC_EMAILJS_TEMPLATE_ID;
  const publicKey = process.env.EXPO_PUBLIC_EMAILJS_PUBLIC_KEY;
  if (!serviceId || !templateId || !publicKey) return;

  try {
    await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: serviceId,
        template_id: templateId,
        user_id: publicKey,
        template_params: {
          to_email: params.toEmail,
          to_name: params.customerName,
          order_id: params.orderId,
          total_amount: `₹${params.totalAmount}`,
        },
      }),
    });
  } catch {
    // Non-blocking notification
  }
}

export async function sendOrderSms(phone: string, message: string) {
  const apiKey = process.env.EXPO_PUBLIC_TEXTBEE_API_KEY;
  const deviceId = process.env.EXPO_PUBLIC_TEXTBEE_DEVICE_ID;
  if (!apiKey || !deviceId || !phone) return;

  try {
    await fetch(
      `https://api.textbee.dev/api/v1/gateway/devices/${deviceId}/send-sms`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
        },
        body: JSON.stringify({
          recipients: [phone],
          message,
        }),
      }
    );
  } catch {
    // Non-blocking notification
  }
}
